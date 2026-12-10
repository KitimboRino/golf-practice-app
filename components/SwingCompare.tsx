"use client";

import { useMemo, useRef, useState } from "react";
import { Icon } from "./Icon";
import { tapFx } from "@/lib/haptics";
import { SwingReplay, type ReplayCommand } from "./SwingReplay";
import { P_KEYS, P_LABEL, type PKey } from "@/lib/swingPositions";
import { formatMetric, statusFor, SEQ_GOOD, SEQ_LABEL, type SeqPart, type SwingView } from "@/lib/swingBaseline";
import { bodyFit, compareRows, timeMapper } from "@/lib/swingCompare";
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
    <div className="swingcheck-results">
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
            <div className="replay-marks" role="group" aria-label="Show both at a position">
              <button className="chip-btn" onClick={playBoth}><Icon name="play_arrow" size={15} />Play both</button>
              {shared.map((k) => (
                <button key={k} className={"chip-btn" + (at === k ? " on" : "")} onClick={() => goTo(k)}>{k}</button>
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

      <div className="swingcheck-metrics">
        <div className="swcmp-row swcmp-row-head">
          <span />
          <span className="num">{a.fresh ? "This" : "A"}</span>
          <span className="num">B</span>
          <span className="num">Change</span>
        </div>
        {rows.map((r) => {
          const off = (v: number | null) => v != null && statusFor(v, r.def.range) !== "in";
          const diffTxt = r.diff == null ? "–"
            : r.def.unit === ":1" ? `${r.diff > 0 ? "+" : ""}${r.diff.toFixed(1)}`
            : `${r.diff > 0 ? "+" : ""}${Math.round(r.diff)}${r.def.unit === "°" ? "°" : " cm"}`;
          return (
            <div className="swcmp-row" key={r.def.key}>
              <span className="swcmp-lbl">{r.def.label}</span>
              <span className={"num" + (off(r.a) ? " off" : "")}>{r.a == null ? "–" : formatMetric(r.def, r.a)}</span>
              <span className={"num" + (off(r.b) ? " off" : "")}>{r.b == null ? "–" : formatMetric(r.def, r.b)}</span>
              <span className="num swcmp-diff">{diffTxt}</span>
            </div>
          );
        })}
        <div className="swingcheck-metric-sub swcmp-foot">
          Change is this swing minus the other. Values outside the typical range are marked in blue.
        </div>
      </div>

      {(a.sequence || b.sequence) && (
        <div className="swingcheck-seq">
          <div className="rgrp-lbl">Downswing sequence</div>
          {[[aLbl, a.sequence], [bLbl, b.sequence]].map(([lbl, seq]) => (
            <div className="swcmp-seq" key={lbl as string}>
              <span className="swcmp-seq-lbl">{lbl as string}</span>
              {seq ? (seq as SeqPart[]).map((p, i) => (
                <span key={p} className={"swingcheck-seq-chip" + (p === SEQ_GOOD[i] ? " in" : " seq-off")}>{SEQ_LABEL[p]}</span>
              )) : <span className="swingcheck-metric-sub">Not read</span>}
            </div>
          ))}
        </div>
      )}

      <button className="cta" onClick={onBack}>
        <Icon name="arrow_back" size={22} />Back to this swing
      </button>
    </div>
  );
}
