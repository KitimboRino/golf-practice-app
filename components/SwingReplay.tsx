"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "./Icon";
import { tapFx } from "@/lib/haptics";
import {
  containRect, lineAngle, poseAtTime, BLAZE_NAMES, HEAD, JOINTS, SKELETON, MIN_DRAW_SCORE, type PackedFrame,
} from "@/lib/swingReplay";
import type { RangeStatus } from "@/lib/swingBaseline";

export type ReplayMark = { key: string; label: string; t: number }; // t = ms into the clip

// Asked of the player from outside: go to a moment (paused), or play from
// it. `n` makes a repeat of the same command count as a new one.
export type ReplayCommand = { type: "seek" | "play"; t: number; n: number };

// Another swing's skeleton drawn faintly over this one (compare overlay):
// `map` turns this clip's time into the other's, `fit` moves the other
// golfer's points onto this golfer's body.
export type Ghost = {
  frames: PackedFrame[];
  map: (tMs: number) => number;
  fit: (x: number, y: number) => [number, number];
};

// The verdict pill over the video: one reading and whether it's in range.
export type ReplayBadge = { label: string; value: string; status: RangeStatus };

type Pt = { x: number; y: number }; // in video pixels
type Line = { a: Pt; b: Pt };
type Xy = (x: number, y: number) => [number, number];

const SPEEDS = [1, 0.5, 0.25] as const;
const FRAME_S = 1 / 60;
const MAX_LINES = 4;
const LABELLED = new Set(["P1", "P4", "P7", "P10"]); // the rest are ticks only, or the row crowds

// stage palette: the video sits on ink whatever the app theme
const C = {
  bone: "#EEF3F6",
  boneShadow: "rgba(8,11,20,0.6)",
  joint: "#96D6E2",
  ghost: "rgba(255,150,64,0.95)",
  ghostShadow: "rgba(8,11,20,0.35)",
  back: "rgba(238,243,246,", // hand path on the way back (alpha appended)
  down: "rgba(150,214,226,", // ...and on the way down
  line: "#FFD45E",
};

const LW = BLAZE_NAMES.indexOf("left_wrist");
const RW = BLAZE_NAMES.indexOf("right_wrist");

function drawSkeleton(ctx: CanvasRenderingContext2D, k: number[], at: Xy, head: number, look: "main" | "ghost") {
  const P = (i: number) => at(k[i * 3], k[i * 3 + 1]);
  ctx.lineCap = "round";
  const passes: [number, string][] = look === "main"
    ? [[5, C.boneShadow], [2.25, C.bone]]
    : [[5, C.ghostShadow], [2.25, C.ghost]];
  for (const [w, color] of passes) {
    ctx.lineWidth = w;
    ctx.strokeStyle = color;
    ctx.beginPath();
    for (const [a, b] of SKELETON) {
      if (k[a * 3 + 2] < MIN_DRAW_SCORE || k[b * 3 + 2] < MIN_DRAW_SCORE) continue;
      ctx.moveTo(...P(a));
      ctx.lineTo(...P(b));
    }
    ctx.stroke();
  }
  if (look === "main") {
    for (const j of JOINTS) {
      if (k[j * 3 + 2] < MIN_DRAW_SCORE) continue;
      ctx.fillStyle = C.boneShadow;
      ctx.beginPath(); ctx.arc(...P(j), 4.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = C.joint;
      ctx.beginPath(); ctx.arc(...P(j), 2.8, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (k[HEAD * 3 + 2] >= MIN_DRAW_SCORE) {
    ctx.strokeStyle = look === "main" ? C.bone : C.ghost;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(...P(HEAD), head, 0, Math.PI * 2);
    ctx.stroke();
  }
}

// Slow-motion replay drawn like an instrument: the video on an ink stage
// with the tracked skeleton and the hands' path over it, the P positions as
// ticks on the timeline, and a console of controls under it. Everything is
// drawn on a canvas laid exactly over the video's picture, so traces and
// lines stay pinned to the body at any size.
export function SwingReplay({
  clip, frames, marks, command, ghost, mini = false, label, badge, anchorId,
}: {
  clip: Blob;
  frames: PackedFrame[];
  marks: ReplayMark[];
  command?: ReplayCommand | null;
  ghost?: Ghost | null;
  mini?: boolean; // side by side: picture, play and timeline only
  label?: string;
  badge?: ReplayBadge | null;
  anchorId?: string;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(0.25);
  const [t, setT] = useState(0); // seconds
  const [duration, setDuration] = useState(0);
  const [skeleton, setSkeleton] = useState(true);
  const [trace, setTrace] = useState(true);
  const [lineMode, setLineMode] = useState(false);
  const [lines, setLines] = useState<Line[]>([]);
  const [pending, setPending] = useState<Pt | null>(null);

  // the last tracked frame is a usable length when WebM reports no duration
  const trackedEnd = frames.length ? frames[frames.length - 1].t / 1000 : 0;
  const end = duration || trackedEnd || 1;
  const topMs = marks.find((m) => m.key === "P4")?.t ?? null;

  useEffect(() => {
    const u = URL.createObjectURL(clip);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [clip]);

  const draw = useCallback(() => {
    const video = videoRef.current, canvas = canvasRef.current, box = boxRef.current;
    if (!video || !canvas || !box) return;
    const dpr = window.devicePixelRatio || 1;
    const bw = box.clientWidth, bh = box.clientHeight;
    if (canvas.width !== Math.round(bw * dpr) || canvas.height !== Math.round(bh * dpr)) {
      canvas.width = Math.round(bw * dpr);
      canvas.height = Math.round(bh * dpr);
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, bw, bh);
    const vw = video.videoWidth, vh = video.videoHeight;
    if (!vw || !vh) return;
    const r = containRect(bw, bh, vw, vh);
    const sx = (x: number) => r.x + (x / vw) * r.w;
    const sy = (y: number) => r.y + (y / vh) * r.h;
    const nowMs = video.currentTime * 1000;

    // the hands' path so far: pale on the way back, aqua on the way down,
    // older dots fainter, so the shape of the swing builds as it plays
    if (trace) {
      const pts: { x: number; y: number; t: number }[] = [];
      for (const f of frames) {
        if (f.t > nowMs) break;
        const k = f.k;
        if (k[LW * 3 + 2] < MIN_DRAW_SCORE || k[RW * 3 + 2] < MIN_DRAW_SCORE) continue;
        pts.push({ x: (k[LW * 3] + k[RW * 3]) / 2, y: (k[LW * 3 + 1] + k[RW * 3 + 1]) / 2, t: f.t });
      }
      const n = pts.length;
      pts.forEach((p, i) => {
        const age = n > 1 ? i / (n - 1) : 1;
        const alpha = 0.28 + 0.62 * age;
        const down = topMs != null && p.t > topMs;
        ctx.fillStyle = (down ? C.down : C.back) + alpha + ")";
        ctx.beginPath();
        ctx.arc(sx(p.x), sy(p.y), i === n - 1 ? 4.5 : 2.6, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    const head = Math.max(8, r.h * 0.035);
    if (ghost) {
      const g = poseAtTime(ghost.frames, ghost.map(nowMs));
      if (g) drawSkeleton(ctx, g, (x, y) => { const [fx, fy] = ghost.fit(x, y); return [sx(fx), sy(fy)]; }, head, "ghost");
    }
    if (skeleton) {
      const k = poseAtTime(frames, nowMs);
      if (k) drawSkeleton(ctx, k, (x, y) => [sx(x), sy(y)], head, "main");
    }

    // drawn lines, with their angle to the horizontal
    ctx.font = "800 12px system-ui, sans-serif";
    for (const ln of lines) {
      const ax = sx(ln.a.x), ay = sy(ln.a.y), bx = sx(ln.b.x), by = sy(ln.b.y);
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = C.line;
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
      for (const [x, y] of [[ax, ay], [bx, by]]) {
        ctx.fillStyle = C.line; ctx.beginPath(); ctx.arc(x, y, 3.5, 0, Math.PI * 2); ctx.fill();
      }
      const txt = `${lineAngle(ln.a, ln.b)}°`;
      const lx = (ax + bx) / 2 + 8, ly = (ay + by) / 2 - 8;
      const w = ctx.measureText(txt).width + 10;
      ctx.fillStyle = "rgba(8,11,20,0.78)";
      ctx.beginPath(); ctx.roundRect(lx - 5, ly - 13, w, 18, 6); ctx.fill();
      ctx.fillStyle = C.line;
      ctx.fillText(txt, lx, ly);
    }
    if (pending) {
      ctx.fillStyle = C.line;
      ctx.beginPath(); ctx.arc(sx(pending.x), sy(pending.y), 5, 0, Math.PI * 2); ctx.fill();
    }
  }, [frames, skeleton, trace, lines, pending, ghost, topMs]);

  useEffect(() => {
    draw();
    const box = boxRef.current;
    if (!box || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => draw());
    ro.observe(box);
    return () => ro.disconnect();
  }, [draw]);

  useEffect(() => {
    if (!playing) return;
    let id = 0;
    const tick = () => {
      const v = videoRef.current;
      if (v) setT(v.currentTime);
      draw();
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [playing, draw]);

  useEffect(() => {
    if (videoRef.current) videoRef.current.playbackRate = speed;
  }, [speed]);

  useEffect(() => {
    if (!command) return;
    const v = videoRef.current;
    if (!v) return;
    v.pause();
    setPlaying(false);
    v.currentTime = command.t / 1000;
    setT(command.t / 1000);
    if (command.type === "play") {
      v.playbackRate = speed;
      v.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
    }
    // speed is read at the moment of the command, not a reason to re-run it
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [command]);

  const onMeta = () => {
    const v = videoRef.current;
    if (!v) return;
    setDuration(isFinite(v.duration) && v.duration > 0 ? v.duration : trackedEnd);
    v.playbackRate = speed;
    // iOS doesn't paint a paused video until it has been seeked once
    v.currentTime = Math.min(0.001, v.duration || 0.001);
  };

  const seek = (s: number) => {
    const v = videoRef.current;
    if (!v) return;
    const to = Math.max(0, Math.min(end, s));
    v.currentTime = to;
    setT(to);
  };

  const pause = () => {
    videoRef.current?.pause();
    setPlaying(false);
  };

  const togglePlay = () => {
    tapFx();
    const v = videoRef.current;
    if (!v) return;
    if (playing) { pause(); return; }
    if (v.ended || v.currentTime >= end - 0.01) v.currentTime = 0;
    v.playbackRate = speed;
    v.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
  };

  const step = (dir: 1 | -1) => {
    tapFx();
    pause();
    seek((videoRef.current?.currentTime ?? 0) + dir * FRAME_S);
  };

  const jumpTo = (m: ReplayMark) => {
    tapFx();
    pause();
    seek(m.t / 1000);
  };

  const onCanvasTap = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!lineMode) { togglePlay(); return; }
    const v = videoRef.current, box = boxRef.current;
    if (!v || !box || !v.videoWidth) return;
    const rect = box.getBoundingClientRect();
    const r = containRect(rect.width, rect.height, v.videoWidth, v.videoHeight);
    const px = e.clientX - rect.left - r.x, py = e.clientY - rect.top - r.y;
    if (px < 0 || py < 0 || px > r.w || py > r.h) return;
    const p = { x: (px / r.w) * v.videoWidth, y: (py / r.h) * v.videoHeight };
    tapFx();
    if (!pending) { setPending(p); return; }
    setLines((ls) => [...ls, { a: pending, b: p }].slice(-MAX_LINES));
    setPending(null);
  };

  const nearMark = marks.reduce<ReplayMark | null>((best, m) =>
    Math.abs(m.t / 1000 - t) < 0.04 && (!best || Math.abs(m.t / 1000 - t) < Math.abs(best.t / 1000 - t)) ? m : best, null);
  const pct = (s: number) => `${Math.max(0, Math.min(100, (s / end) * 100))}%`;

  return (
    <div className={"rp" + (mini ? " mini" : "")} id={anchorId}>
      <div className="rp-stage" ref={boxRef}>
        {url && (
          <video
            ref={videoRef}
            src={url}
            playsInline
            muted
            preload="auto"
            className="rp-video"
            onLoadedMetadata={onMeta}
            onSeeked={draw}
            onEnded={() => setPlaying(false)}
            onPause={() => setPlaying(false)}
          />
        )}
        <canvas
          ref={canvasRef}
          className={"rp-canvas" + (lineMode ? " drawing" : "")}
          onPointerUp={onCanvasTap}
          aria-label={lineMode ? "Tap two points to draw a line" : "Tap to play or pause"}
        />
        <div className={"rp-pos" + (nearMark ? " on" : "")} aria-live="polite">
          {nearMark && <><b className="num">{nearMark.key}</b>{!mini && <span>{nearMark.label}</span>}</>}
        </div>
        {label && <span className="rp-label">{label}</span>}
        {!mini && !lineMode && badge && (
          <div className={`rp-badge ${badge.status}`}>
            <span className="rp-badge-dot" aria-hidden><Icon name={badge.status === "in" ? "check" : badge.status === "low" ? "arrow_downward" : "arrow_upward"} size={13} /></span>
            <span className="rp-badge-lbl">{badge.label}</span>
            <b className="num">{badge.value}</b>
          </div>
        )}
        {lineMode && (
          <span className="rp-hint">{pending ? "Tap the line's other end" : "Tap where the line starts"}</span>
        )}
      </div>

      <div className="rp-console">
        <div className="rp-transport">
          <button className="rp-play" onClick={togglePlay} aria-label={playing ? "Pause" : "Play"}>
            <Icon name={playing ? "pause" : "play_arrow"} size={mini ? 20 : 24} />
          </button>
          <div className="rp-timeline">
            <div className="rp-track" aria-hidden>
              <span className="rp-fill" style={{ width: pct(t) }} />
              {marks.map((m) => (
                <span key={m.key} className={"rp-tick" + (LABELLED.has(m.key) ? " major" : "")} style={{ left: pct(m.t / 1000) }} />
              ))}
            </div>
            <input
              className="rp-range"
              type="range"
              min={0}
              max={end}
              step={0.001}
              value={t}
              onChange={(e) => { pause(); seek(Number(e.target.value)); }}
              aria-label="Position in the clip"
            />
            {!mini && (
              <div className="rp-ticklbls">
                {marks.filter((m) => LABELLED.has(m.key)).map((m) => (
                  <button key={m.key} className={"num" + (nearMark?.key === m.key ? " on" : "")}
                          style={{ left: pct(m.t / 1000) }} onClick={() => jumpTo(m)}
                          aria-label={`Go to ${m.key}, ${m.label}`}>
                    {m.key}
                  </button>
                ))}
              </div>
            )}
          </div>
          {!mini && <span className="rp-time num">{t.toFixed(2)}<small>s</small></span>}
        </div>

        {!mini && (
          <div className="rp-tools">
            <div className="rp-steps">
              <button onClick={() => step(-1)} aria-label="Back one frame"><Icon name="skip_previous" size={19} /></button>
              <button onClick={() => step(1)} aria-label="Forward one frame"><Icon name="skip_next" size={19} /></button>
            </div>
            <div className="rp-speed" role="group" aria-label="Playback speed">
              {SPEEDS.map((s) => (
                <button key={s} aria-pressed={speed === s} onClick={() => { tapFx(); setSpeed(s); }}>
                  {s === 1 ? "1×" : s === 0.5 ? "½×" : "¼×"}
                </button>
              ))}
            </div>
            <div className="rp-toggles">
              <button aria-pressed={trace} onClick={() => { tapFx(); setTrace((v) => !v); }} aria-label="Hand path">
                <Icon name="conversion_path" size={18} />
              </button>
              <button aria-pressed={skeleton} onClick={() => { tapFx(); setSkeleton((v) => !v); }} aria-label="Skeleton">
                <Icon name="accessibility_new" size={18} />
              </button>
              <button aria-pressed={lineMode}
                      onClick={() => { tapFx(); setLineMode((v) => !v); setPending(null); if (!lineMode) pause(); }}
                      aria-label="Draw lines">
                <Icon name="straighten" size={18} />
              </button>
              {lines.length > 0 && (
                <button onClick={() => { tapFx(); setLines([]); setPending(null); }} aria-label="Clear lines">
                  <Icon name="ink_eraser" size={18} />
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
