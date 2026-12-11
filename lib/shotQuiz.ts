// "Where you lose shots", before there are rounds to read: six questions about
// a typical round, each answered with a range. The middle of the range becomes
// the stat, and lib/round's estimateReport scores it against the same
// benchmarks as logged rounds. Real rounds replace it once QUIZ_UNTIL are in.
import { estimateReport, type LeakReport, type RoundEstimate } from "./round";
import type { BandKey } from "./benchmarks";

export const QUIZ_KEY = "shotQuiz";
/** Logged rounds needed before they replace the quiz answers. */
export const QUIZ_UNTIL = 2;

type Opt = { label: string; value: number | null };
export type QuizQuestion = { key: keyof RoundEstimate; q: string; hint: string; options: Opt[] };

const NOT_SURE: Opt = { label: "Not sure", value: null };

export const QUIZ: QuizQuestion[] = [
  {
    key: "overPar", q: "What do you usually shoot?", hint: "Over par, for 18 holes",
    options: [{ label: "Under +8", value: 4 }, { label: "+8 to +14", value: 11 },
              { label: "+15 to +22", value: 18 }, { label: "+23 or more", value: 27 }],
  },
  {
    key: "firPct", q: "How many fairways do you hit?", hint: "Out of the 14 par 4s and 5s",
    options: [{ label: "0 to 3", value: 14 }, { label: "4 to 6", value: 36 },
              { label: "7 to 9", value: 57 }, { label: "10 or more", value: 79 }, NOT_SURE],
  },
  {
    key: "girPct", q: "How many greens do you hit in regulation?", hint: "On in one on a par 3, two on a par 4, three on a par 5",
    options: [{ label: "0 to 2", value: 6 }, { label: "3 to 5", value: 22 },
              { label: "6 to 9", value: 42 }, { label: "10 or more", value: 61 }, NOT_SURE],
  },
  {
    key: "scrPct", q: "When you miss a green, how often do you still make par?", hint: "Chip or pitch, then one putt",
    options: [{ label: "Rarely", value: 10 }, { label: "1 in 5", value: 20 },
              { label: "1 in 3", value: 33 }, { label: "About half", value: 50 }, NOT_SURE],
  },
  {
    key: "puttsPerHole", q: "How many putts in a round?", hint: "All 18 holes",
    options: [{ label: "30 or fewer", value: 29.5 / 18 }, { label: "31 to 33", value: 32 / 18 },
              { label: "34 to 36", value: 35 / 18 }, { label: "37 or more", value: 38.5 / 18 }, NOT_SURE],
  },
  {
    key: "threePutts", q: "How many three-putts in a round?", hint: "Or worse",
    options: [{ label: "0 or 1", value: 0.5 }, { label: "2", value: 2 },
              { label: "3 or 4", value: 3.5 }, { label: "5 or more", value: 5.5 }, NOT_SURE],
  },
];

/** Answers by question key: the index of the option picked. */
export type QuizAnswers = Partial<Record<keyof RoundEstimate, number>>;

export function quizEstimate(a: QuizAnswers): RoundEstimate {
  const e = {} as RoundEstimate;
  for (const q of QUIZ) {
    const i = a[q.key];
    e[q.key] = i == null ? null : q.options[i]?.value ?? null;
  }
  return e;
}

export const quizDone = (a: QuizAnswers | null | undefined): a is QuizAnswers =>
  !!a && QUIZ.every((q) => a[q.key] != null);

export function quizReport(a: QuizAnswers, band: BandKey | null = null): LeakReport {
  return estimateReport(quizEstimate(a), band);
}

/** Whether the quiz, not the logged rounds, should drive the report. */
export const quizLeads = (roundsLogged: number, a: QuizAnswers | null | undefined): a is QuizAnswers =>
  roundsLogged < QUIZ_UNTIL && quizDone(a);

export function sanitizeQuiz(v: unknown): QuizAnswers | null {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const out: QuizAnswers = {};
  for (const q of QUIZ) {
    const i = (v as Record<string, unknown>)[q.key];
    if (typeof i === "number" && Number.isInteger(i) && i >= 0 && i < q.options.length) out[q.key] = i;
  }
  return quizDone(out) ? out : null;
}
