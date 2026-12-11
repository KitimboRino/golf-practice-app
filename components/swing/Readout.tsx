"use client";

import { useState } from "react";
import { Icon } from "../Icon";
import { WatchButton } from "../VideoSheet";
import { tapFx } from "@/lib/haptics";
import {
  METRIC_BY_KEY, formatMetric, statusFor, SEQ_GOOD, SEQ_LABEL,
  type MetricKey, type SeqPart, type SwingView,
} from "@/lib/swingBaseline";
import { drillsForMetric, drillsForSequence } from "@/lib/swingDrills";
import { P_KEYS, P_LABEL, P_HINT, type PKey } from "@/lib/swingPositions";
import type { LibDrill } from "@/lib/library";
import type { SwingShown } from "../SwingCompare";
import { Gauge, STATUS_WORD } from "./Gauge";

// The results readout for one swing: the focus reading as the headline, then
// every reading on its gauge (tap one to make it the focus), the P1–P10
// filmstrip and the downswing sequence.

export const METRIC_GROUPS: { title: string; keys: MetricKey[] }[] = [
  { title: "Timing", keys: ["tempo"] },
  { title: "Rotation", keys: ["shoulderTurnTop", "hipTurnTop", "xFactorTop", "shoulderTiltTop", "hipTurnImpact", "leadArmTop"] },
  {
    title: "Posture and movement",
    keys: ["spineBendAddress", "spineBendChange", "earlyExtension", "sideBendImpact", "hipSwayTop", "hipSlideImpact", "headSwayImpact", "headDropImpact"],
  },
];

// the position each reading is taken at, for "show it in the replay"
export const METRIC_AT: Record<MetricKey, PKey> = {
  tempo: "P4", shoulderTurnTop: "P4", hipTurnTop: "P4", xFactorTop: "P4", shoulderTiltTop: "P4",
  leadArmTop: "P4", hipSwayTop: "P4", hipTurnImpact: "P7", sideBendImpact: "P7", hipSlideImpact: "P7",
  headSwayImpact: "P7", headDropImpact: "P7", spineBendAddress: "P1", spineBendChange: "P7", earlyExtension: "P7",
};

const FOCUS_KEY = (view: SwingView) => `swingFocus:${view}`;

export function savedFocus(view: SwingView): MetricKey | null {
  try { return (localStorage.getItem(FOCUS_KEY(view)) as MetricKey | null) ?? null; } catch { return null; }
}
export function saveFocus(view: SwingView, key: MetricKey | null) {
  try {
    if (key) localStorage.setItem(FOCUS_KEY(view), key);
    else localStorage.removeItem(FOCUS_KEY(view));
  } catch { /* ignore */ }
}

export type FocusWhy = "pick" | "look" | "clean";

// The reading to lead with: the golfer's own pick for this camera angle if
// this swing has it; otherwise the first one outside its range, in reading
// order; otherwise tempo, with everything in range.
export function chooseFocus(shown: SwingShown, pick: MetricKey | null): { key: MetricKey; why: FocusWhy } | null {
  const order = METRIC_GROUPS.flatMap((g) => g.keys).filter((k) => METRIC_BY_KEY[k].views.includes(shown.view));
  if (pick && order.includes(pick) && shown.metrics[pick] != null) return { key: pick, why: "pick" };
  const off = order.find((k) => {
    const v = shown.metrics[k];
    return v != null && statusFor(v, METRIC_BY_KEY[k].range) !== "in";
  });
  if (off) return { key: off, why: "look" };
  const first = order.find((k) => shown.metrics[k] != null);
  return first ? { key: first, why: "clean" } : null;
}

// The pill over the replay: the focus reading and its verdict.
export function focusBadge(shown: SwingShown, key: MetricKey) {
  const def = METRIC_BY_KEY[key];
  const v = shown.metrics[key];
  if (v == null) return null;
  return { label: def.label, value: formatMetric(def, v), status: statusFor(v, def.range) };
}

export function FocusCard({
  shown, focus, onShow, onClearPick,
}: {
  shown: SwingShown;
  focus: { key: MetricKey; why: FocusWhy };
  onShow: (() => void) | null;
  onClearPick: () => void;
}) {
  const def = METRIC_BY_KEY[focus.key];
  const v = shown.metrics[focus.key]!;
  const st = statusFor(v, def.range);
  const note = st === "high" ? def.high : st === "low" ? def.low : def.about;
  const kicker = focus.why === "pick" ? "Your focus" : focus.why === "look" ? "Worth a look" : "Everything in range";
  return (
    <section className={`sw-focus ${st}`} aria-live="polite">
      <div className="sw-focus-top">
        <span className="sw-kicker">{kicker}</span>
        {focus.why === "pick" && (
          <button className="sw-textbtn" onClick={() => { tapFx(); onClearPick(); }}>Clear</button>
        )}
      </div>
      <h2 className="sw-focus-name">{def.label}</h2>
      <div className="sw-focus-row">
        <span className="sw-focus-val num">{formatMetric(def, v)}</span>
        <span className={`sw-verdict ${st}`}>
          <Icon name={st === "in" ? "check" : st === "low" ? "arrow_downward" : "arrow_upward"} size={15} />
          {STATUS_WORD[st]}
        </span>
      </div>
      <Gauge def={def} value={v} size="lg" labels />
      <p className="sw-focus-note">
        {note}
        {focus.key === "tempo" && shown.backswingMs != null && shown.downswingMs != null && (
          <> Backswing {(shown.backswingMs / 1000).toFixed(2)}s, downswing {(shown.downswingMs / 1000).toFixed(2)}s.</>
        )}
      </p>
      <div className="sw-focus-actions">
        {onShow && (
          <button className="sw-pillbtn" onClick={() => { tapFx(); onShow(); }}>
            <Icon name="play_arrow" size={15} />See it at {METRIC_AT[focus.key]}
          </button>
        )}
        <DrillTips drills={st === "in" ? [] : drillsForMetric(focus.key, st)} />
      </div>
      {focus.why !== "pick" && <p className="sw-focus-hint">Tap any reading below to make it your focus.</p>}
    </section>
  );
}

export function ReadoutList({
  shown, focusKey, onFocus,
}: {
  shown: SwingShown;
  focusKey: MetricKey | null;
  onFocus: (k: MetricKey) => void;
}) {
  return (
    <section className="sw-readout" aria-label="Every reading">
      {METRIC_GROUPS.map((g) => {
        const keys = g.keys.filter((k) => METRIC_BY_KEY[k].views.includes(shown.view));
        if (!keys.length) return null;
        return (
          <div className="sw-group" key={g.title}>
            <h3 className="sw-group-h">{g.title}</h3>
            {keys.map((k) => {
              const def = METRIC_BY_KEY[k];
              const v = shown.metrics[k];
              const st = v == null ? null : statusFor(v, def.range);
              return (
                <button
                  key={k}
                  className={"sw-row" + (k === focusKey ? " focused" : "") + (st === "in" ? " in" : st ? " off" : "")}
                  onClick={() => { tapFx(); onFocus(k); }}
                  disabled={v == null}
                  aria-pressed={k === focusKey}
                >
                  <span className="sw-row-lbl">{def.label}</span>
                  <span className="sw-row-val num">{v == null ? "–" : formatMetric(def, v)}</span>
                  <Gauge def={def} value={v} />
                  <span className="sw-row-st">{st ? STATUS_WORD[st] : "Not seen clearly"}</span>
                </button>
              );
            })}
          </div>
        );
      })}
    </section>
  );
}

// Turn at a position: + is turned back, − is turned through (open).
function turnTxt(v: number | null) {
  return v == null ? "–" : v < 0 ? `${-v}° open` : `${v}°`;
}

export function PositionFilm({ shown, onJump }: { shown: SwingShown; onJump: ((k: PKey) => void) | null }) {
  return (
    <section className="sw-film" aria-label="Swing positions">
      <div className="sw-film-head">
        <h3 className="sw-group-h">Positions</h3>
        <span className="sw-film-legend">Shoulders · Hips</span>
      </div>
      <div className="sw-film-strip" role="list">
        {P_KEYS.map((k) => {
          const r = shown.positions[k];
          const src = shown.thumbs[k];
          const can = !!r && !!onJump;
          return (
            <div role="listitem" key={k} className={"sw-frame" + (r ? "" : " missing")}>
              <button disabled={!can} onClick={() => can && onJump!(k)} aria-label={can ? `Show ${k}, ${P_LABEL[k]}, in the replay` : `${k}, not seen`}>
                <span className="sw-frame-pic">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {src ? <img src={src} alt="" /> : null}
                  <span className="sw-frame-k">{k}</span>
                </span>
                <span className="sw-frame-lbl">{P_LABEL[k]}</span>
                <span className="sw-frame-sub num">
                  {!r ? "Not seen" : k === "P1" ? P_HINT[k] : `${turnTxt(r.shoulders)} · ${turnTxt(r.hips)}`}
                </span>
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function SequenceCard({ seq }: { seq: SeqPart[] }) {
  const good = seq.every((p, i) => p === SEQ_GOOD[i]);
  return (
    <section className={"sw-seq" + (good ? "" : " off")}>
      <div className="sw-focus-top">
        <h3 className="sw-group-h">Downswing sequence</h3>
        <span className={`sw-verdict ${good ? "in" : "high"}`}>
          <Icon name={good ? "check" : "info"} size={15} />{good ? "Good order" : "Out of order"}
        </span>
      </div>
      <ol className="sw-seq-track">
        {seq.map((p, i) => (
          <li key={p} className={p === SEQ_GOOD[i] ? "in" : "off"}>
            <span className="sw-seq-n num">{i + 1}</span>
            <span className="sw-seq-name">{SEQ_LABEL[p]}</span>
          </li>
        ))}
      </ol>
      <p className="sw-focus-note">
        {good
          ? "The order each part reached top speed: hips, then shoulders, then arms. That's how good swings unwind."
          : seq[0] !== "hips"
            ? `The ${SEQ_LABEL[seq[0]].toLowerCase()} peaked before the hips. Good swings start down from the hips; ${seq[0] === "arms" ? "arms first is the classic cast" : "shoulders first is the classic over-the-top move"}.`
            : "Hips first, but the arms beat the shoulders: the arms are taking over from the body on the way down."}
        {" "}These are hundredths of a second apart, so judge it over a few swings.
      </p>
      <DrillTips drills={drillsForSequence(seq)} />
    </section>
  );
}

// The library drill(s) for a reading outside its range, folded until asked.
export function DrillTips({ drills }: { drills: LibDrill[] }) {
  const [open, setOpen] = useState(false);
  if (!drills.length) return null;
  return (
    <div className="sw-drills">
      <button className="sw-pillbtn quiet" onClick={() => { tapFx(); setOpen((v) => !v); }} aria-expanded={open}>
        <Icon name="fitness_center" size={15} />
        {open ? "Hide drill" + (drills.length > 1 ? "s" : "") : `Drill: ${drills[0].name}${drills.length > 1 ? ` +${drills.length - 1}` : ""}`}
      </button>
      {open && drills.map((d) => (
        <div className="lib sw-drill" key={d.name}>
          <div className="lib-top"><div className="lib-name">{d.name}</div></div>
          <div className="lib-how"><span className="lib-tag do">Do</span>{d.how}</div>
          {d.why && <div className="lib-why"><span className="lib-tag why">Why</span>{d.why}</div>}
          {d.video && <WatchButton url={d.video} label="Watch the drill" />}
        </div>
      ))}
    </div>
  );
}
