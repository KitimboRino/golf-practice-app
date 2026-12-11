"use client";

import type { AreaKey } from "@/lib/db";
import {
  SHAPE_STEPS, PRESSURE_BALLS, COURSE_HOLES, COURSE_SHOTS, pressurePass, pressurePassed, courseResult, nextMark,
  type ShapeStep, type PressureResult, type CourseMark,
} from "@/lib/sessionShape";

/** The pressure set while it's being played: the shots in order, so the
 *  last one can be taken back. Saved as a PressureResult. */
export type PressureLive = { area: AreaKey; pass: number; shots: boolean[] };

export const pressureOf = (p: PressureLive): PressureResult =>
  ({ area: p.area, pass: p.pass, of: p.shots.length, made: p.shots.filter(Boolean).length });
import { tapFx, bumpFx, doneFx } from "@/lib/haptics";
import { Icon } from "./Icon";

export type StepState = "done" | "now" | "todo";

// The four parts of the session, as a strip under the header. Tapping one
// scrolls to it; warm-up has its own screen before the session, so it only
// reports whether it happened today.
export function ShapeStrip({
  state, onGo, hideCourse = false,
}: {
  state: Record<ShapeStep, StepState>;
  onGo: (s: ShapeStep) => void;
  hideCourse?: boolean;
}) {
  return (
    <ol className="shape" aria-label="Session plan">
      {SHAPE_STEPS.filter((s) => !(hideCourse && s.key === "course")).map((s, i) => (
        <li key={s.key} className={"shape-step " + state[s.key]}>
          <button onClick={() => onGo(s.key)} disabled={s.key === "warmup"}
                  aria-label={`${s.label}, about ${s.mins} minutes${state[s.key] === "done" ? ", done" : ""}`}>
            <span className="shape-top" aria-hidden>
              <span className="shape-n num">{state[s.key] === "done" ? <Icon name="check" size={13} /> : i + 1}</span>
              <span className="shape-min num">{s.mins} min</span>
            </span>
            <span className="shape-lbl">{s.label}</span>
          </button>
        </li>
      ))}
    </ol>
  );
}

export type PressureOption = {
  area: AreaKey;
  name: string;           // "Putting"
  goodLabel: string;      // "Holed"
  made: number;           // this session's practice block, for the pass mark
  of: number;
};

// Ten balls in one area, one go each, against a pass mark set by what the
// golfer just did in the practice block.
export function PressureBlock({
  options, value, suggested, onChange,
}: {
  options: PressureOption[];
  value: PressureLive | undefined;
  suggested: AreaKey;
  onChange: (v: PressureLive | undefined) => void;
}) {
  const area = value?.area ?? suggested;
  const opt = options.find((o) => o.area === area) ?? options[0];
  if (!opt) return null;
  const shots = value?.area === opt.area ? value.shots : [];
  const started = shots.length > 0;
  // the mark follows the practice block until the first pressure ball, then holds
  const mark = started ? { pass: value!.pass, fromPractice: false } : pressurePass(opt.made, opt.of);
  const result = pressureOf({ area: opt.area, pass: mark.pass, shots });
  const { made, of } = result;
  const done = of >= PRESSURE_BALLS;

  const hit = (good: boolean) => {
    if (done) { bumpFx(); return; }
    const next = [...shots, good];
    if (next.length >= PRESSURE_BALLS) doneFx(); else tapFx();
    onChange({ area: opt.area, pass: mark.pass, shots: next });
  };
  const undo = () => {
    if (!started) return;
    tapFx();
    onChange({ area: opt.area, pass: mark.pass, shots: shots.slice(0, -1) });
  };
  const remaining = PRESSURE_BALLS - of;
  const needed = Math.max(0, mark.pass - made);
  const stillPossible = needed <= remaining;

  return (
    <section className="test-block" id="shape-pressure" aria-labelledby="prs-h">
      <div className="test-head">
        <span className="test-kicker">Part 3 · Pressure</span>
        <h2 className="test-title" id="prs-h">{PRESSURE_BALLS} balls, no do-overs</h2>
        <p className="test-sub">
          Full routine before every ball. Pass mark {mark.pass} of {PRESSURE_BALLS}
          {mark.fromPractice ? ", your rate in the practice block." : started ? "." : ". Log a few in practice and it matches your rate."}
        </p>
      </div>

      {!started && options.length > 1 && (
        <div className="chips" role="group" aria-label="Area for the pressure set">
          {options.map((o) => (
            <button key={o.area} className={"chip-btn" + (o.area === opt.area ? " on" : "")} aria-pressed={o.area === opt.area}
                    onClick={() => { tapFx(); onChange({ area: o.area, pass: pressurePass(o.made, o.of).pass, shots: [] }); }}>
              {o.name}
            </button>
          ))}
        </div>
      )}

      <div className="prs-board">
        <div className="prs-count">
          <b className="num">{made}</b><span className="num">/ {of}</span>
        </div>
        <div className="prs-dots" aria-hidden>
          {Array.from({ length: PRESSURE_BALLS }).map((_, i) => (
            <span key={i} className={"prs-dot" + (i < of ? " used" : "") + (i === mark.pass - 1 ? " passline" : "")} />
          ))}
        </div>
        <span className="prs-state" aria-live="polite">
          {done
            ? (pressurePassed(result) ? "Passed" : `Not this time · ${mark.pass} needed`)
            : of === 0 ? `${opt.name}, ${PRESSURE_BALLS} to go`
            : stillPossible ? `${needed} more to pass, ${remaining} left` : "Can't pass now. Finish the set"}
        </span>
      </div>

      {done ? (
        <div className={"test-result " + (pressurePassed(result) ? "pass" : "fail")}>
          <Icon name={pressurePassed(result) ? "check_circle" : "info"} size={18} />
          <span>
            {pressurePassed(result)
              ? `${made} of ${PRESSURE_BALLS} under pressure. It held up.`
              : `${made} of ${PRESSURE_BALLS}, ${mark.pass} needed. The gap between practice and pressure is the thing to work on.`}
          </span>
          <button className="test-link" onClick={() => { tapFx(); onChange(undefined); }}>Reset</button>
        </div>
      ) : (
        <div className="test-actions">
          <button className="test-btn good" onClick={() => hit(true)}>
            <Icon name="check" size={20} />{opt.goodLabel}
          </button>
          <button className="test-btn bad" onClick={() => hit(false)}>
            <Icon name="close" size={20} />Missed
          </button>
        </div>
      )}
      {started && !done && (
        <button className="test-link" onClick={undo}><Icon name="undo" size={16} />Undo last</button>
      )}
    </section>
  );
}

// A nine-hole range round: each shot is one ball at a new target, so no two
// balls in a row are the same shot. Tap a shot once for on target, again for
// a miss, a third time to clear.
export function CourseBlock({
  marks, onChange,
}: {
  marks: CourseMark[];
  onChange: (m: CourseMark[]) => void;
}) {
  const r = courseResult(marks);
  let idx = 0;
  const tap = (i: number) => {
    tapFx();
    const next = [...marks];
    next[i] = nextMark(next[i]);
    if (courseResult(next).of === COURSE_SHOTS && r.of < COURSE_SHOTS) doneFx();
    onChange(next);
  };
  return (
    <section className="test-block" id="shape-course" aria-labelledby="rr-h">
      <div className="test-head">
        <span className="test-kicker">Part 4 · Course</span>
        <h2 className="test-title" id="rr-h">Play nine holes on the range</h2>
        <p className="test-sub">
          One ball per shot, a new club and target every time, routine before each.
          Tap a shot once if it found its target, twice if it missed.
        </p>
      </div>

      <div className="rr-holes">
        {COURSE_HOLES.map((h) => (
          <div className="rr-hole" key={h.n}>
            <span className="rr-n num">{h.n}<small>par {h.par}</small></span>
            <span className="rr-shots">
              {h.shots.map((s) => {
                const i = idx++;
                const m = marks[i] ?? null;
                return (
                  <button key={i} className={"rr-shot" + (m ? ` is-${m}` : "")} onClick={() => tap(i)} title={s.how}
                          aria-label={`Hole ${h.n}, ${s.label}: ${m === "hit" ? "on target" : m === "miss" ? "missed" : "not played"}`}>
                    {m === "hit" ? <Icon name="check" size={14} /> : m === "miss" ? <Icon name="close" size={14} /> : null}
                    {s.label}
                  </button>
                );
              })}
            </span>
          </div>
        ))}
      </div>

      <div className="rr-foot">
        <span className="num"><b>{r.hit}</b> of {r.of} on target</span>
        <span className="num">{COURSE_SHOTS - r.of} shot{COURSE_SHOTS - r.of === 1 ? "" : "s"} to play</span>
      </div>
      {r.of > 0 && (
        <button className="test-link" onClick={() => { tapFx(); onChange(marks.map(() => null)); }}>Clear the round</button>
      )}
    </section>
  );
}
