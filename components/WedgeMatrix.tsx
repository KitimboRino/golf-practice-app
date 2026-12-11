"use client";

import { useEffect, useState } from "react";
import { getMeta, setMeta } from "@/lib/db";
import { tapFx, bumpFx, doneFx } from "@/lib/haptics";
import {
  WEDGE_KEY, WEDGES, SWINGS, MAX_SAMPLES, CARRY_MIN, CARRY_MAX, GAP_YD, GAP_FLOOR,
  emptyMatrix, sanitizeMatrix, cellKey, carryOf, addCarry, undoCarry, toggleWedge, startCarry,
  shots, gaps, shotLabel, wedgeLabel,
  type WedgeMatrix as Matrix, type WedgeKey, type SwingKey,
} from "@/lib/wedges";
import { Icon } from "./Icon";

type Sel = { w: WedgeKey; s: SwingKey };

export function WedgeMatrix({ onBack }: { onBack: () => void }) {
  const [m, setM] = useState<Matrix | null>(null);
  const [sel, setSel] = useState<Sel | null>(null);
  const [yd, setYd] = useState(60);

  useEffect(() => {
    getMeta(WEDGE_KEY).then((v) => setM(sanitizeMatrix(v) ?? emptyMatrix()));
  }, []);

  const save = (next: Matrix) => { setM(next); setMeta(WEDGE_KEY, next); };

  if (!m) return null;

  const pick = (w: WedgeKey, s: SwingKey) => {
    tapFx();
    if (sel?.w === w && sel.s === s) { setSel(null); return; }
    setSel({ w, s });
    setYd(startCarry(m, w, s));
  };
  const step = (d: number) => {
    const v = Math.max(CARRY_MIN, Math.min(CARRY_MAX, yd + d));
    if (v === yd) { bumpFx(); return; }
    tapFx();
    setYd(v);
  };
  const log = () => {
    if (!sel) return;
    doneFx();
    save(addCarry(m, cellKey(sel.w, sel.s), yd));
  };
  const undo = () => {
    if (!sel) return;
    tapFx();
    const next = undoCarry(m, cellKey(sel.w, sel.s));
    save(next);
    setYd(startCarry(next, sel.w, sel.s));
  };
  const toggle = (w: WedgeKey) => {
    const next = toggleWedge(m, w);
    if (next === m) { bumpFx(); return; }
    tapFx();
    if (sel && !next.bag.includes(sel.w)) setSel(null);
    save(next);
  };

  const bag = WEDGES.filter((w) => m.bag.includes(w.key));
  const ladder = shots(m);
  const holes = gaps(m);
  const samples = sel ? m.carries[cellKey(sel.w, sel.s)] ?? [] : [];
  const selSwing = sel ? SWINGS.find((s) => s.key === sel.s)! : null;
  const filled = ladder.length;
  const total = bag.length * SWINGS.length;

  return (
    <>
      <header className="hdr">
        <div className="hdr-row" style={{ alignItems: "center" }}>
          <button className="icon-btn" onClick={onBack} aria-label="Back">
            <Icon name="arrow_back" size={22} />
          </button>
          <div style={{ flex: 1 }}>
            <h1 className="hdr-title">Wedge matrix</h1>
            <div className="hdr-sub">Carry for every wedge and swing</div>
          </div>
        </div>
      </header>

      <div className="screen">
        <div className="wm-sec">
          <div className="rgrp-lbl">In your bag</div>
          <div className="chips" role="group" aria-label="Wedges in your bag">
            {WEDGES.map((w) => (
              <button key={w.key} className={"chip-btn" + (m.bag.includes(w.key) ? " on" : "")}
                      aria-pressed={m.bag.includes(w.key)} onClick={() => toggle(w.key)}>
                {w.label} <span className="wm-loft num">{w.loft}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="wm-sec">
          <div className="rgrp-lbl-row">
            <div className="rgrp-lbl">Carry, yards</div>
            <span className="wm-count num">{filled} of {total} filled</span>
          </div>
          <div className="wm-grid" role="grid" aria-label="Wedge carries">
            <div role="row" className="wm-row wm-head">
              <span />
              {SWINGS.map((s) => <span key={s.key} role="columnheader">{s.label}</span>)}
            </div>
            {bag.map((w) => (
              <div role="row" className="wm-row" key={w.key}>
                <span role="rowheader" className="wm-club">{w.label}</span>
                {SWINGS.map((s) => {
                  const k = cellKey(w.key, s.key);
                  const c = carryOf(m.carries[k]);
                  const n = m.carries[k]?.length ?? 0;
                  const on = sel?.w === w.key && sel.s === s.key;
                  return (
                    <button key={s.key} role="gridcell" aria-selected={on}
                            className={"wm-cell" + (on ? " on" : "") + (c == null ? " empty" : "")}
                            aria-label={`${w.label} ${s.name} swing: ${c == null ? "not logged" : `${c} yards from ${n} ${n === 1 ? "ball" : "balls"}`}`}
                            onClick={() => pick(w.key, s.key)}>
                      <b className="num">{c ?? <Icon name="add" size={18} />}</b>
                      {n > 0 && (
                        <span className="wm-pips" aria-hidden>
                          {Array.from({ length: MAX_SAMPLES }, (_, i) => <i key={i} className={i < n ? "in" : ""} />)}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>

        {sel && selSwing ? (
          <div className="wm-entry">
            <div className="wm-entry-h">
              <div>
                <b>{wedgeLabel(sel.w)} · {selSwing.name.toLowerCase()} swing</b>
                <span>{selSwing.hint}</span>
              </div>
              <button className="icon-btn" onClick={() => { tapFx(); setSel(null); }} aria-label="Close">
                <Icon name="close" size={20} />
              </button>
            </div>
            <div className="wm-step">
              <button className="num" aria-label="5 yards less" onClick={() => step(-5)}>−5</button>
              <button className="num" aria-label="1 yard less" onClick={() => step(-1)}>−1</button>
              <span className="num" aria-live="polite">{yd}<small> yd</small></span>
              <button className="num" aria-label="1 yard more" onClick={() => step(1)}>+1</button>
              <button className="num" aria-label="5 yards more" onClick={() => step(5)}>+5</button>
            </div>
            <button className="cta" onClick={log}>
              <Icon name="check" size={20} />Log this ball
            </button>
            {samples.length > 0 && (
              <div className="wm-samples">
                <span>Last {samples.length === 1 ? "ball" : `${samples.length} balls`}:</span>
                <span className="num">{samples.join(" · ")}</span>
                <b className="num">typical {carryOf(samples)}</b>
                <button className="wm-undo" onClick={undo}><Icon name="undo" size={15} />Undo</button>
              </div>
            )}
          </div>
        ) : (
          <p className="hcp-hint">
            {filled === 0
              ? "Tap a box, hit three to five balls with that swing, and log where each one lands."
              : "Tap a box to log more balls. It keeps your last five and shows the middle one."}
          </p>
        )}

        {ladder.length > 0 && (
          <div className="wm-sec">
            <div className="rgrp-lbl">Your ladder</div>
            <ol className="wm-ladder">
              {ladder.map((s, i) => {
                const gap = holes.find((g) => g.to === s.carry && (i === 0 || ladder[i - 1].carry <= g.from));
                return (
                  <li key={`${s.wedge}.${s.swing}`}>
                    {gap && (
                      <div className="wm-gap">
                        <Icon name="warning" size={14} />
                        Nothing covers <span className="num">{gap.from}–{gap.to}</span> yd
                      </div>
                    )}
                    <div className="wm-rung">
                      <b className="num">{s.carry}</b>
                      <span>{shotLabel(s)}</span>
                    </div>
                  </li>
                );
              })}
            </ol>
            {ladder.length >= 2 && holes.length === 0 && (
              <p className="hcp-hint">No gaps wider than {GAP_YD} yd between {GAP_FLOOR} yd and your longest wedge.</p>
            )}
            {holes.length > 0 && (
              <p className="hcp-hint">
                Fill a gap with an in-between swing on the stronger wedge, or grip down an inch on a full one.
              </p>
            )}
          </div>
        )}

        <p className="hcp-fine">
          Log carry, where the ball lands, not where it stops. A rangefinder on the landing spot or the range&rsquo;s
          flags is close enough. The hole screen&rsquo;s wind tool names the swing that fits the distance.
        </p>
      </div>
    </>
  );
}
