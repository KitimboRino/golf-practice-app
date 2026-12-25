"use client";

// Recent rounds on the Round tab, as scorecard stubs: the date, the course,
// the gross score, and a strip with one cell per hole coloured by how it
// went, front and back nine apart, so a round's shape reads at a glance.
// Click opens the summary; press and hold (or right-click, or Delete when
// focused) deletes, with the undo toast as the safety net.
import { useRef, useState } from "react";
import type { SavedRound } from "@/lib/db";
import { roundLabel, roundStats } from "@/lib/round";
import { tapFx } from "@/lib/haptics";

type Tone = "under" | "par" | "bogey" | "double" | "none";

const toneOf = (score: number | undefined | null, par: number): Tone =>
  score == null ? "none" : score < par ? "under" : score === par ? "par" : score === par + 1 ? "bogey" : "double";

const LEGEND: [Tone, string][] = [["under", "Birdie+"], ["par", "Par"], ["bogey", "Bogey"], ["double", "Double+"]];

const toParLabel = (n: number) => (n === 0 ? "E" : n > 0 ? `+${n}` : `−${Math.abs(n)}`);

const HOLD_MS = 450;

export function RecentRounds({ rounds, all, onOpen, onDelete }: {
  rounds: SavedRound[]; all: SavedRound[];
  onOpen: (r: SavedRound) => void; onDelete: (r: SavedRound) => void;
}) {
  const timer = useRef<number | null>(null);
  const [leaving, setLeaving] = useState<string | null>(null);
  // fold the card away, then delete (the undo toast brings it back)
  const remove = (r: SavedRound) => {
    setLeaving(r.id);
    window.setTimeout(() => { onDelete(r); setLeaving(null); }, 220);
  };
  const held = useRef(false);

  const cancel = () => {
    if (timer.current !== null) { clearTimeout(timer.current); timer.current = null; }
  };
  const startHold = (r: SavedRound) => {
    held.current = false;
    cancel();
    timer.current = window.setTimeout(() => {
      timer.current = null;
      held.current = true;
      remove(r);
    }, HOLD_MS);
  };

  // the best full round (to par, per 18) once there are a few to pick from
  let bestId: string | null = null;
  if (all.length >= 3) {
    let best = Infinity;
    for (const r of all) {
      const st = roundStats(r.holeData);
      if (st.scoredHoles < r.holes || !st.scoredHoles) continue;
      const per18 = (st.toPar / st.scoredHoles) * 18;
      if (per18 < best) { best = per18; bestId = r.id; }
    }
  }

  return (
    <div className="rr">
      {rounds.map((r) => {
        const st = roundStats(r.holeData);
        const d = new Date(r.date + "T12:00:00");
        const ok = !isNaN(+d);
        const full = st.scoredHoles === r.holes && r.holes > 0;
        const detail = [
          `${r.holes} holes`,
          st.girPct != null ? `GIR ${st.girPct}%` : null,
          st.putts ? `${st.putts} putts` : null,
        ].filter(Boolean).join(" · ");
        const label = `${roundLabel(r)}, ${ok ? d.toLocaleDateString(undefined, { day: "numeric", month: "long" }) : ""}, ` +
          (st.scoredHoles ? `${full ? `${st.strokes}, ` : ""}${toParLabel(st.toPar)}` : "no scores");
        return (
          <button
            key={r.id}
            className={"rr-card" + (leaving === r.id ? " leaving" : "")}
            aria-label={label}
            aria-keyshortcuts="Delete"
            onClick={() => {
              if (held.current) { held.current = false; return; }
              tapFx();
              onOpen(r);
            }}
            onPointerDown={(e) => { if (e.button === 0) startHold(r); }}
            onPointerUp={cancel}
            onPointerLeave={cancel}
            onPointerCancel={cancel}
            onContextMenu={(e) => { e.preventDefault(); cancel(); remove(r); }}
            onKeyDown={(e) => {
              if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); remove(r); }
            }}
          >
            <span className="rr-top">
              <span className="rr-date" aria-hidden="true">
                <span className="rr-day num">{ok ? d.getDate() : "–"}</span>
                <span className="rr-mon">{ok ? d.toLocaleDateString(undefined, { month: "short" }) : ""}</span>
              </span>
              <span className="rr-mid">
                <span className="rr-course-row">
                  <span className="rr-course">{roundLabel(r)}</span>
                  {r.id === bestId && <span className="rr-best">Best</span>}
                </span>
                <span className="rr-detail">{detail}</span>
              </span>
              <span className="rr-score">
                {st.scoredHoles ? (
                  <>
                    <span className="rr-gross num">{full ? st.strokes : toParLabel(st.toPar)}</span>
                    <span className="rr-par num">{full ? toParLabel(st.toPar) : `thru ${st.scoredHoles}`}</span>
                  </>
                ) : <span className="rr-par">No scores</span>}
              </span>
            </span>
            <span className="rr-strip" aria-hidden="true">
              {r.holeData.map((h, i) => (
                <span key={i} className={`rr-cell t-${toneOf(h.score, h.par)}` + (r.holes === 18 && i === 9 ? " back" : "")} />
              ))}
            </span>
          </button>
        );
      })}
      <div className="rr-legend" role="img" aria-label="Strip colours: birdie or better, par, bogey, double bogey or worse">
        {LEGEND.map(([k, lbl]) => (
          <span key={k}><span className={`rr-key t-${k}`} />{lbl}</span>
        ))}
      </div>
      <p className="rr-hint">Press and hold a round to delete it.</p>
    </div>
  );
}
