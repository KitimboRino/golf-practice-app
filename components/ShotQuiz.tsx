"use client";

import { useState } from "react";
import { tapFx, doneFx } from "@/lib/haptics";
import { QUIZ, type QuizAnswers } from "@/lib/shotQuiz";
import { Icon } from "./Icon";

// Six questions, one at a time. Picking an answer moves on; the last one
// hands the answers back.
export function ShotQuiz({ initial, onDone, onCancel }: {
  initial?: QuizAnswers | null;
  onDone: (a: QuizAnswers) => void;
  onCancel: () => void;
}) {
  const [i, setI] = useState(0);
  const [a, setA] = useState<QuizAnswers>(initial ?? {});
  const q = QUIZ[i];

  const answer = (opt: number) => {
    const next = { ...a, [q.key]: opt };
    setA(next);
    if (i === QUIZ.length - 1) { doneFx(); onDone(next); return; }
    tapFx();
    setI(i + 1);
  };

  return (
    <div className="sq">
      <div className="sq-top">
        <button className="icon-btn" onClick={() => { tapFx(); if (i) setI(i - 1); else onCancel(); }}
                aria-label={i ? "Previous question" : "Close"}>
          <Icon name={i ? "arrow_back" : "close"} size={20} />
        </button>
        <div className="sq-prog" role="progressbar" aria-valuemin={1} aria-valuemax={QUIZ.length} aria-valuenow={i + 1}
             aria-label={`Question ${i + 1} of ${QUIZ.length}`}>
          {QUIZ.map((x, n) => <i key={x.key} className={n < i ? "done" : n === i ? "cur" : ""} />)}
        </div>
        <span className="sq-count num">{i + 1}/{QUIZ.length}</span>
      </div>
      <div className="sq-q" key={q.key}>
        <h2>{q.q}</h2>
        <p>{q.hint}</p>
      </div>
      <div className="sq-opts" role="group" aria-label={q.q}>
        {q.options.map((o, n) => (
          <button key={o.label} className={"sq-opt" + (a[q.key] === n ? " on" : "") + (o.value === null ? " unsure" : "")}
                  aria-pressed={a[q.key] === n} onClick={() => answer(n)}>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}
