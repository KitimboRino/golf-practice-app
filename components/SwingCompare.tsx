"use client";

import { useMemo, useRef, useState } from "react";
import { Icon } from "./Icon";
import { tapFx } from "@/lib/haptics";
import { SwingReplay, type ReplayCommand } from "./SwingReplay";
import { P_KEYS, P_LABEL, type PKey } from "@/lib/swingPositions";
import { formatMetric, statusFor, SEQ_GOOD, SEQ_LABEL, type SeqPart, type SwingView } from "@/lib/swingBaseline";
import { bodyFit, compareRows, timeMapper } from "@/lib/swingCompare";
import { Gauge } from "./swing/Gauge";
import type { PositionReading, SwingMetrics } from "@/lib/swingMetrics";
import type { PackedFrame } from "@/lib/swingReplay";

// One swing as the results and compare screens show it: just recorded, or
// reopened from the list. `clip` is null when there's no video (not kept, or
// pruned as one of the older ones).
export type SwingShown = {
  swingId: string;
  fresh: boolean;
  date: string;
  view: SwingView;
  metrics: SwingMetrics;
  positions: Partial<Record<PKey, PositionReading>>;
  sequence: SeqPart[] | null;
  backswingMs: number | null;
  downswingMs: number | null;
  thumbs: Partial<Record<PKey, string>>;
  clip: { blob: Blob; frames: PackedFrame[] } | null;
};

type Mode = "side" | "overlay";

export function fmtDay(iso: string) {
  const d = new Date(iso + "T12:00:00");
  return isNaN(d.getTime()) ? iso : d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
}

const marksOf = (s: SwingShown) =>
  P_KEYS.filter((k) => s.positions[k]).map((k) => ({ key: k, label: P_LABEL[k], t: s.positions[k]!.t }));

// Two swings against each other: side by side with shared position jumps,
// or one video with the other swing's skeleton drawn over it, timed through
// their P positions and fitted to this golfer's body. Then the numbers.
export function SwingCompare({ a, b, onBack }: { a: SwingShown; b: SwingShown; onBack: () => void }) {
  const both = !!a.clip && !!b.clip;
  const [mode, setMode] = useState<Mode>("side");
  const [cmd, setCmd] = useState<ReplayCommand | null>(null);
  const [cmdB, setCmdB] = useState<ReplayCommand | null>(null);
  const [at, setAt] = useState<PKey | null>(null);
  const seq = useRef(0); // numbers each command so a repeat still counts

  const ghost = useMemo(() => {
    if (!a.clip || !b.clip) return null;
    const aP1 = a.positions.P1?.t, bP1 = b.positions.P1?.t;
    if (aP1 == null || bP1 == null) return null;
    const fit = bodyFit(a.clip.frames, aP1, b.clip.frames, bP1);
    if (!fit) return null;
    return { frames: b.clip.frames, map: timeMapper(marksOf(a), marksOf(b)), fit };
  }, [a, b]);

  const shared = P_KEYS.filter((k) => a.positions[k] && b.positions[k]);
  const goTo = (k: PKey) => {
    tapFx();
    setAt(k);
    const n = ++seq.current;
    setCmd({ type: "seek", t: a.positions[k]!.t, n });
    setCmdB({ type: "seek", t: b.positions[k]!.t, n });
  };
  const playBoth = () => {
    tapFx();
    const n = ++seq.current;
    setAt(null);
    setCmd({ type: "play", t: a.positions.P1?.t ?? 0, n });
    setCmdB({ type: "play", t: b.positions.P1?.t ?? 0, n });
  };

  const rows = compareRows(a.metrics, a.view, b.metrics, b.view);
  const aLbl = a.fresh ? "This swing" : fmtDay(a.date);
  const bLbl = fmtDay(b.date);

  return (
    <div className="sw-results swcmp">
      <div className="swcmp-head">
        <span className="swcmp-key a">{aLbl}</span>
        <span className="swcmp-vs">vs</span>
        <span className="swcmp-key b">{bLbl}</span>
      </div>

      {a.view !== b.view && (
        <div className="fault-note">
          <span className="icon-tile sm dim"><Icon name="info" size={15} /></span>
          <span>
            These were filmed from different angles, so only the measurements that work from both
            are compared, and the overlay isn&apos;t offered.
          </span>
        </div>
      )}

      {both && (
        <>
          {a.view === b.view && ghost && (
            <div className="seg swcmp-modes" role="group" aria-label="Compare how">
              <button aria-pressed={mode === "side"} onClick={() => { tapFx(); setMode("side"); }}>Side by side</button>
              <button aria-pressed={mode === "overlay"} onClick={() => { tapFx(); setMode("overlay"); }}>Overlay</button>
            </div>
          )}

          {mode === "side" || !ghost || a.view !== b.view ? (
            <div className="swcmp-side">
              <SwingReplay clip={a.clip!.blob} frames={a.clip!.frames} marks={marksOf(a)} command={cmd} mini label={aLbl} />
              <SwingReplay clip={b.clip!.blob} frames={b.clip!.frames} marks={marksOf(b)} command={cmdB} mini label={bLbl} />
            </div>
          ) : (
            <>
              <SwingReplay clip={a.clip!.blob} frames={a.clip!.frames} marks={marksOf(a)} command={cmd} ghost={ghost} />
              <div className="swcmp-legend">
                <span><i className="dot main" />{aLbl}</span>
                <span><i className="dot ghost" />{bLbl}, timed to the same positions and fitted to your size</span>
              </div>
            </>
          )}

          {shared.length > 0 && (
            <div className="sw-pchips" role="group" aria-label="Show both at a position">
              <button className="sw-pchip play" onClick={playBoth}><Icon name="play_arrow" size={16} fill />Play both</button>
              {shared.map((k) => (
                <button key={k} className="sw-pchip num" aria-pressed={at === k} onClick={() => goTo(k)}>{k}</button>
              ))}
            </div>
          )}
        </>
      )}

      {!both && (
        <div className="fault-note">
          <span className="icon-tile sm dim"><Icon name="videocam_off" size={15} /></span>
          <span>
            {!a.clip && !b.clip ? "Neither swing has its video" : `${!a.clip ? aLbl : bLbl} has no video`}, so
            only the numbers can be compared.
          </span>
        </div>
      )}

      <section className="sw-readout" aria-label="Readings side by side">
        <div className="swcmp-legend-row">
          <h3 className="sw-group-h">Readings</h3>
          <span className="swcmp-legend">
            <span><i className="sw-needle-key a" />{a.fresh ? "This" : "A"}</span>
            <span><i className="sw-needle-key b" />B</span>
          </span>
        </div>
        <div className="sw-group">
          {rows.map((r) => {
            const diffTxt = r.diff == null ? "–"
              : r.def.unit === ":1" ? `${r.diff > 0 ? "+" : ""}${r.diff.toFixed(1)}`
              : `${r.diff > 0 ? "+" : ""}${Math.round(r.diff)}${r.def.unit === "°" ? "°" : " cm"}`;
            const off = r.a != null && statusFor(r.a, r.def.range) !== "in";
            return (
              <div className={"sw-row static" + (off ? " off" : "")} key={r.def.key}>
                <span className="sw-row-lbl">{r.def.label}</span>
                <span className="sw-row-val num">
                  {r.a == null ? "–" : formatMetric(r.def, r.a)}
                  <small> vs {r.b == null ? "–" : formatMetric(r.def, r.b)}</small>
                </span>
                <Gauge def={r.def} value={r.a} other={r.b} />
                <span className="sw-row-st num">{r.diff == null ? "Not seen in both" : Math.abs(r.diff) < (r.def.unit === ":1" ? 0.05 : 0.5) ? "No change" : `Change ${diffTxt}`}</span>
              </div>
            );
          })}
        </div>
        <p className="sw-fine">Change is this swing minus the other. The aqua band is the typical range.</p>
      </section>

      {(a.sequence || b.sequence) && (
        <section className="sw-seq">
          <h3 className="sw-group-h">Downswing sequence</h3>
          {[[aLbl, a.sequence], [bLbl, b.sequence]].map(([lbl, seq]) => (
            <div className="swcmp-seq" key={lbl as string}>
              <span className="swcmp-seq-lbl">{lbl as string}</span>
              {seq ? (
                <ol className="sw-seq-track">
                  {(seq as SeqPart[]).map((p, i) => (
                    <li key={p} className={p === SEQ_GOOD[i] ? "in" : "off"}>
                      <span className="sw-seq-n num">{i + 1}</span>
                      <span className="sw-seq-name">{SEQ_LABEL[p]}</span>
                    </li>
                  ))}
                </ol>
              ) : <span className="sw-row-st">Not read</span>}
            </div>
          ))}
        </section>
      )}

      <button className="cta" onClick={onBack}>
        <Icon name="arrow_back" size={22} />Back to this swing
      </button>
    </div>
  );
}
