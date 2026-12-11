"use client";

import { useEffect, useMemo, useState } from "react";
import { localDate } from "@/lib/date";
import { tapFx, doneFx } from "@/lib/haptics";
import {
  SOLO_HOLES, SOLO_PAR, dealCourse, seedFor, pointsFor, tally, pressureLine,
} from "@/lib/soloRound";
import { Icon } from "./Icon";

const DRAFT_KEY = "soloDraft";
type Draft = { date: string; deal: number; scores: (number | null)[] };
const blank = (): (number | null)[] => Array(SOLO_HOLES).fill(null);
const STROKES = [1, 2, 3, 4, 5, 6];

const fmtPar = (n: number) => (n === 0 ? "E" : n > 0 ? `+${n}` : `−${-n}`);

// Nine holes on the practice ground, played one ball at a time. The course is
// dealt from today's date, so it holds still all day; "New course" re-deals.
// The card is kept in localStorage so a phone that sleeps mid-round keeps it.
export function SoloRound({ best, onFinish }: { best: number | null; onFinish: (points: number) => void }) {
  const today = localDate();
  const [deal, setDeal] = useState(0);
  const [scores, setScores] = useState<(number | null)[]>(blank);
  const [cur, setCur] = useState(0);

  useEffect(() => {
    try {
      const d = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? "null") as Draft | null;
      if (d && d.date === today && Array.isArray(d.scores) && d.scores.length === SOLO_HOLES) {
        setDeal(d.deal);
        setScores(d.scores);
        const next = d.scores.findIndex((s) => s == null);
        setCur(next < 0 ? SOLO_HOLES - 1 : next);
      }
    } catch { /* ignore */ }
  }, [today]);

  const keep = (next: Draft | null) => {
    try { if (next) localStorage.setItem(DRAFT_KEY, JSON.stringify(next)); else localStorage.removeItem(DRAFT_KEY); } catch { /* ignore */ }
  };

  const course = useMemo(() => dealCourse(seedFor(today, deal)), [today, deal]);
  const t = tally(scores);
  const started = t.played > 0;
  const finished = t.played === SOLO_HOLES;

  const score = (n: number) => {
    tapFx();
    const next = scores.map((s, i) => (i === cur ? n : s));
    setScores(next);
    keep({ date: today, deal, scores: next });
    const after = next.findIndex((s, i) => s == null && i > cur);
    const any = next.findIndex((s) => s == null);
    setCur(after >= 0 ? after : any >= 0 ? any : cur);
  };
  const redeal = () => {
    tapFx();
    setDeal((d) => d + 1);
    setCur(0);
  };
  const reset = () => {
    setScores(blank());
    setCur(0);
    keep(null);
  };
  const finish = () => {
    doneFx();
    onFinish(t.points);
    reset();
  };

  const s = course[cur];

  return (
    <div className="solo">
      <div className="solo-card" role="group" aria-label="Today's course">
        {course.map((st, i) => {
          const sc = scores[i];
          return (
            <button key={i} className={"solo-hole" + (i === cur && !finished ? " on" : "") + (sc != null ? " done" : "")}
                    aria-label={`Hole ${i + 1}: ${st.shot}, ${st.lie}, ${st.paces} paces${sc != null ? `, ${sc} strokes` : ""}`}
                    aria-pressed={i === cur}
                    onClick={() => { tapFx(); setCur(i); }}>
              <span className="solo-n num">{i + 1}</span>
              {sc != null
                ? <b className={"num pts-" + pointsFor(sc)}>{sc}</b>
                : <span className="solo-shot">{st.shot}</span>}
            </button>
          );
        })}
      </div>

      <div className="solo-tally" aria-live="polite">
        <div><span>Strokes</span><b className="num">{t.strokes}</b></div>
        <div><span>To par</span><b className="num">{started ? fmtPar(t.toPar) : "–"}</b></div>
        <div className="main"><span>Points</span><b className="num">{t.points}</b></div>
      </div>
      <p className="solo-press"><Icon name="emoji_events" size={15} />{pressureLine(t, best)}</p>

      {!finished ? (
        <div className="solo-play">
          <div className="solo-play-h">
            <span className="solo-play-n num">Hole {cur + 1}</span>
            <span className="solo-play-par">Par {SOLO_PAR}</span>
          </div>
          <div className="solo-station">
            <b>{s.shot}</b>
            <span>{s.lie} · <span className="num">{s.paces}</span> paces to the hole</span>
          </div>
          <div className="solo-strokes" role="group" aria-label={`Strokes on hole ${cur + 1}`}>
            {STROKES.map((n) => (
              <button key={n} className={"num" + (scores[cur] === n ? " on" : "") + (n === SOLO_PAR ? " par" : "")}
                      aria-pressed={scores[cur] === n} onClick={() => score(n)}>
                {n === 6 ? "6+" : n}
              </button>
            ))}
          </div>
          <span className="solo-hint">Strokes to hole out, chip and putts together. Par is up and down.</span>
        </div>
      ) : (
        <div className="solo-done">
          <b>Round done: {t.strokes} strokes, {fmtPar(t.toPar)}</b>
          <span>{t.points} points. Save it to set the mark for next time.</span>
        </div>
      )}

      <div className="solo-actions">
        {finished ? (
          <button className="cta" onClick={finish}><Icon name="save" size={20} />Save this round</button>
        ) : !started ? (
          <button className="solo-link" onClick={redeal}><Icon name="shuffle" size={16} />New course</button>
        ) : null}
        {started && (
          <button className="solo-link" onClick={() => { tapFx(); reset(); }}><Icon name="close" size={16} />Start over</button>
        )}
      </div>
    </div>
  );
}
