"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "./Icon";
import { tapFx } from "@/lib/haptics";
import {
  containRect, lineAngle, poseAtTime, HEAD, JOINTS, SKELETON, MIN_DRAW_SCORE, type PackedFrame,
} from "@/lib/swingReplay";

export type ReplayMark = { key: string; label: string; t: number }; // t = ms into the clip

type Pt = { x: number; y: number }; // in video pixels
type Line = { a: Pt; b: Pt };

const SPEEDS = [1, 0.5, 0.25] as const;
const FRAME_S = 1 / 60;
const MAX_LINES = 4;

// Slow-motion replay of a recorded swing with the tracked skeleton drawn
// over it, frame stepping, a scrubber, jumps to each P position, and a line
// tool (tap two points; it shows the line's angle). Everything is drawn on a
// canvas laid exactly over the video's picture, so lines and the skeleton
// stay pinned to the body at any size.
export function SwingReplay({
  clip, frames, marks, jump,
}: {
  clip: Blob;
  frames: PackedFrame[];
  marks: ReplayMark[];
  // a jump requested from outside (the position strip); n makes a repeat
  // jump to the same spot count as a new request
  jump?: { t: number; n: number } | null;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(0.25);
  const [t, setT] = useState(0); // seconds, for the scrubber and readout
  const [duration, setDuration] = useState(0);
  const [skeleton, setSkeleton] = useState(true);
  const [lineMode, setLineMode] = useState(false);
  const [lines, setLines] = useState<Line[]>([]);
  const [pending, setPending] = useState<Pt | null>(null);

  // the last tracked frame is a usable length when WebM reports no duration
  const trackedEnd = frames.length ? frames[frames.length - 1].t / 1000 : 0;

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

    if (skeleton) {
      const k = poseAtTime(frames, video.currentTime * 1000);
      if (k) {
        ctx.lineCap = "round";
        for (const [w, color] of [[5, "rgba(11,14,24,0.55)"], [2.5, "#F4F7F2"]] as const) {
          ctx.lineWidth = w;
          ctx.strokeStyle = color;
          ctx.beginPath();
          for (const [a, b] of SKELETON) {
            if (k[a * 3 + 2] < MIN_DRAW_SCORE || k[b * 3 + 2] < MIN_DRAW_SCORE) continue;
            ctx.moveTo(sx(k[a * 3]), sy(k[a * 3 + 1]));
            ctx.lineTo(sx(k[b * 3]), sy(k[b * 3 + 1]));
          }
          ctx.stroke();
        }
        ctx.fillStyle = "#7BD88F";
        for (const j of JOINTS) {
          if (k[j * 3 + 2] < MIN_DRAW_SCORE) continue;
          ctx.beginPath();
          ctx.arc(sx(k[j * 3]), sy(k[j * 3 + 1]), 3.5, 0, Math.PI * 2);
          ctx.fill();
        }
        if (k[HEAD * 3 + 2] >= MIN_DRAW_SCORE) {
          ctx.strokeStyle = "#F4F7F2";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(sx(k[HEAD * 3]), sy(k[HEAD * 3 + 1]), Math.max(8, r.h * 0.035), 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    }

    // drawn lines, with their angle to the horizontal
    ctx.font = "700 12px system-ui, sans-serif";
    for (const ln of lines) {
      const ax = sx(ln.a.x), ay = sy(ln.a.y), bx = sx(ln.b.x), by = sy(ln.b.y);
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = "#FFD45E";
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();
      const label = `${lineAngle(ln.a, ln.b)}°`;
      const lx = (ax + bx) / 2 + 6, ly = (ay + by) / 2 - 6;
      ctx.fillStyle = "rgba(11,14,24,0.7)";
      ctx.fillRect(lx - 3, ly - 12, ctx.measureText(label).width + 6, 16);
      ctx.fillStyle = "#FFD45E";
      ctx.fillText(label, lx, ly);
    }
    if (pending) {
      ctx.fillStyle = "#FFD45E";
      ctx.beginPath();
      ctx.arc(sx(pending.x), sy(pending.y), 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }, [frames, skeleton, lines, pending]);

  // redraw when anything drawn changes, and on resize
  useEffect(() => {
    draw();
    const box = boxRef.current;
    if (!box || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => draw());
    ro.observe(box);
    return () => ro.disconnect();
  }, [draw]);

  // while playing, follow the video every animation frame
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
    if (!jump) return;
    const v = videoRef.current;
    if (!v) return;
    v.pause();
    setPlaying(false);
    v.currentTime = jump.t / 1000;
    setT(jump.t / 1000);
  }, [jump]);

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
    const end = duration || trackedEnd;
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
    if (v.ended || v.currentTime >= (duration || trackedEnd) - 0.01) v.currentTime = 0;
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

  return (
    <div className="replay">
      <div className="replay-stage" ref={boxRef}>
        {url && (
          <video
            ref={videoRef}
            src={url}
            playsInline
            muted
            preload="auto"
            className="replay-video"
            onLoadedMetadata={onMeta}
            onSeeked={draw}
            onEnded={() => setPlaying(false)}
            onPause={() => setPlaying(false)}
          />
        )}
        <canvas
          ref={canvasRef}
          className={"replay-canvas" + (lineMode ? " drawing" : "")}
          onPointerUp={onCanvasTap}
          aria-label={lineMode ? "Tap two points to draw a line" : "Tap to play or pause"}
        />
        {nearMark && <span className="replay-tag num">{nearMark.key} · {nearMark.label}</span>}
        {lineMode && (
          <span className="replay-hint">{pending ? "Tap the line's other end" : "Tap where the line starts"}</span>
        )}
      </div>

      <div className="replay-bar">
        <button className="icon-btn" onClick={() => step(-1)} aria-label="Back one frame">
          <Icon name="skip_previous" size={22} />
        </button>
        <button className="icon-btn replay-play" onClick={togglePlay} aria-label={playing ? "Pause" : "Play"}>
          <Icon name={playing ? "pause" : "play_arrow"} size={26} fill />
        </button>
        <button className="icon-btn" onClick={() => step(1)} aria-label="Forward one frame">
          <Icon name="skip_next" size={22} />
        </button>
        <input
          className="replay-scrub"
          type="range"
          min={0}
          max={duration || trackedEnd || 1}
          step={0.001}
          value={t}
          onChange={(e) => { pause(); seek(Number(e.target.value)); }}
          aria-label="Position in the clip"
        />
        <span className="replay-time num">{t.toFixed(2)}s</span>
      </div>

      <div className="replay-row">
        <div className="seg replay-speed" role="group" aria-label="Playback speed">
          {SPEEDS.map((s) => (
            <button key={s} aria-pressed={speed === s} onClick={() => { tapFx(); setSpeed(s); }}>
              {s === 1 ? "1×" : s === 0.5 ? "½×" : "¼×"}
            </button>
          ))}
        </div>
        <button
          className={"replay-tool" + (skeleton ? " on" : "")}
          aria-pressed={skeleton}
          onClick={() => { tapFx(); setSkeleton((v) => !v); }}
        >
          <Icon name="accessibility_new" size={17} />Skeleton
        </button>
        <button
          className={"replay-tool" + (lineMode ? " on" : "")}
          aria-pressed={lineMode}
          onClick={() => { tapFx(); setLineMode((v) => !v); setPending(null); if (!lineMode) pause(); }}
        >
          <Icon name="straighten" size={17} />Lines
        </button>
        {lines.length > 0 && (
          <button className="replay-tool" onClick={() => { tapFx(); setLines([]); setPending(null); }}>
            <Icon name="ink_eraser" size={17} />Clear
          </button>
        )}
      </div>

      {marks.length > 0 && (
        <div className="replay-marks" role="group" aria-label="Jump to a position">
          {marks.map((m) => (
            <button key={m.key} className={"chip-btn" + (nearMark?.key === m.key ? " on" : "")} onClick={() => jumpTo(m)}>
              {m.key}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
