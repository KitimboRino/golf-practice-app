"use client";

import { useState } from "react";
import {
  ALLOWANCES, parseIndex, formatIndex, formatStrokes, validRating, courseHandicap, playingHandicap, ratingKey,
  type CourseRating, type CourseRatings,
} from "@/lib/handicap";
import { tapFx } from "@/lib/haptics";
import { Icon } from "./Icon";

// "Your strokes today" on the round setup screen: handicap index plus the
// course's rating, slope and par give the course and playing handicap.
// The index is kept as a setting; rating, slope and par are remembered per
// course (and hole count) once the course has a name.
export function HandicapCard({
  holes, course, presetPar, index, onIndex, ratings, onRatings,
}: {
  holes: 9 | 18;
  course: string;
  presetPar?: number;
  index: number | null;
  onIndex: (v: number | null) => void;
  ratings: CourseRatings;
  onRatings: (r: CourseRatings) => void;
}) {
  const key = course.trim() ? ratingKey(course, holes) : null;
  const saved = key ? ratings[key] : undefined;

  const [indexText, setIndexText] = useState(index == null ? "" : formatIndex(index));
  // typed values for this course; re-seeded when the course or hole count changes
  const [draft, setDraft] = useState<{ key: string | null; rating: string; slope: string; par: string }>(() => seed());
  const [allow, setAllow] = useState(ALLOWANCES[0].key);
  function seed() {
    return {
      key,
      rating: saved ? String(saved.rating) : "",
      slope: saved ? String(saved.slope) : "",
      par: saved ? String(saved.par) : presetPar ? String(presetPar) : String(holes === 18 ? 72 : 36),
    };
  }
  const d = draft.key === key ? draft : seed();
  if (draft.key !== key) setDraft(d);

  const r: CourseRating = { rating: Number(d.rating), slope: Number(d.slope), par: Number(d.par) };
  const ok = index != null && validRating(r, holes);
  const pct = ALLOWANCES.find((a) => a.key === allow)!.pct;
  const ch = ok ? courseHandicap(index!, r, holes) : null;
  const ph = ok ? playingHandicap(index!, r, holes, pct) : null;

  const setField = (f: "rating" | "slope" | "par", v: string) => {
    const next = { ...d, [f]: v.replace(",", ".") };
    setDraft(next);
    const nr: CourseRating = { rating: Number(next.rating), slope: Number(next.slope), par: Number(next.par) };
    if (key && validRating(nr, holes)) {
      onRatings({ ...ratings, [key]: { rating: Math.round(nr.rating * 10) / 10, slope: Math.round(nr.slope), par: Math.round(nr.par) } });
    }
  };
  const commitIndex = () => {
    const v = parseIndex(indexText);
    if (indexText.trim() === "") { onIndex(null); return; }
    if (v != null) { onIndex(v); setIndexText(formatIndex(v)); }
  };
  const indexBad = indexText.trim() !== "" && parseIndex(indexText) == null;

  return (
    <details className="hcp">
      <summary>
        <Icon name="flag" size={18} color="var(--green)" />
        <span className="hcp-sum">
          <b>Your strokes today</b>
          <span>{ph != null ? `Playing handicap ${formatStrokes(ph)}` : index == null ? "Add your handicap index" : "Add the course rating and slope"}</span>
        </span>
        <Icon name="expand_more" size={20} className="hcp-chev" />
      </summary>

      <div className="hcp-body">
        <div className="hcp-fields">
          <label className="hcp-field wide">
            <span>Handicap index</span>
            <input inputMode="decimal" value={indexText} placeholder="e.g. 18.4 or +1.2"
                   aria-invalid={indexBad}
                   onChange={(e) => setIndexText(e.target.value)} onBlur={commitIndex}
                   onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }} />
          </label>
          <label className="hcp-field">
            <span>Course rating</span>
            <input inputMode="decimal" value={d.rating} placeholder={holes === 18 ? "71.2" : "35.6"}
                   onChange={(e) => setField("rating", e.target.value)} />
          </label>
          <label className="hcp-field">
            <span>Slope</span>
            <input inputMode="numeric" value={d.slope} placeholder="113"
                   onChange={(e) => setField("slope", e.target.value)} />
          </label>
          <label className="hcp-field">
            <span>Par</span>
            <input inputMode="numeric" value={d.par} onChange={(e) => setField("par", e.target.value)} />
          </label>
        </div>
        {indexBad && <p className="hcp-warn">An index runs from +10 to 54. Write a plus handicap as +1.2.</p>}

        <div className="seg hcp-seg" role="group" aria-label="Format">
          {ALLOWANCES.map((a) => (
            <button key={a.key} aria-pressed={allow === a.key} onClick={() => { tapFx(); setAllow(a.key); }}>
              <span>{a.label}</span><span className="hcp-pct num">{a.pct}%</span>
            </button>
          ))}
        </div>

        {ok ? (
          <div className="hcp-out">
            <div><span>Course handicap</span><b className="num">{formatStrokes(ch!)}</b></div>
            <div className="main"><span>Playing handicap</span><b className="num">{formatStrokes(ph!)}</b></div>
            <div><span>Net par</span><b className="num">{r.par + ph!}</b></div>
          </div>
        ) : (
          <p className="hcp-hint">
            {index == null ? "Your index is on your handicap record or app." : "Rating and slope are printed on the scorecard, usually by each set of tees."}
            {holes === 9 && " For nine holes, use the nine-hole rating."}
          </p>
        )}

        <p className="hcp-fine">
          World Handicap System: index × slope ÷ 113, plus rating minus par
          {holes === 9 ? ", with half the index for nine holes" : ""}. {key ? "Rating, slope and par are remembered for this course." : "Name the course above to remember its rating."}
        </p>
      </div>
    </details>
  );
}
