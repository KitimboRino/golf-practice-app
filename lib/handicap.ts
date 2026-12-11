import type { BandKey } from "./benchmarks";

// Course and playing handicap, World Handicap System formulas.
//
//   Course Handicap  = Handicap Index × (Slope Rating ÷ 113) + (Course Rating − Par)
//   9 holes          = (Handicap Index ÷ 2) × (Slope ÷ 113) + (9-hole Course Rating − Par)
//   Playing Handicap = Course Handicap × allowance, rounded to the nearest whole number
//
// The allowance depends on the format. A plus handicap is stored as a
// negative index (+2.0 → −2), so the same formula gives strokes given back.

export type Allowance = { key: string; label: string; pct: number };

export const ALLOWANCES: Allowance[] = [
  { key: "stroke", label: "Stroke play", pct: 95 },
  { key: "match", label: "Match play", pct: 100 },
  { key: "fourball", label: "Four-ball", pct: 85 },
];

export const SLOPE_MIN = 55, SLOPE_MAX = 155, SLOPE_STANDARD = 113;
export const INDEX_MIN = -10, INDEX_MAX = 54;

export type CourseRating = { rating: number; slope: number; par: number };

/** Ratings a golfer has entered, by normalised course name and hole count. */
export type CourseRatings = Record<string, CourseRating>;

export const ratingKey = (course: string, holes: 9 | 18) =>
  `${course.trim().toLowerCase().replace(/\s+/g, " ")}|${holes}`;

/** "+2.4" → −2.4, "18.2" → 18.2; null if it isn't a usable index. */
export function parseIndex(raw: string): number | null {
  const t = raw.trim().replace(",", ".");
  if (!t) return null;
  const plus = t.startsWith("+");
  const n = Number(plus ? t.slice(1) : t);
  if (!Number.isFinite(n)) return null;
  const v = plus ? -n : n;
  return v < INDEX_MIN || v > INDEX_MAX ? null : Math.round(v * 10) / 10;
}

/** −2.4 → "+2.4", 18 → "18.0" */
export const formatIndex = (v: number) => (v < 0 ? `+${Math.abs(v).toFixed(1)}` : v.toFixed(1));

/** A course handicap as golfers write it: plus handicaps get a "+". */
export const formatStrokes = (v: number) => (v < 0 ? `+${Math.abs(v)}` : `${v}`);

export function validRating(r: CourseRating, holes: 9 | 18): boolean {
  const [lo, hi] = holes === 18 ? [55, 85] : [27, 43];
  return r.slope >= SLOPE_MIN && r.slope <= SLOPE_MAX && r.rating >= lo && r.rating <= hi &&
    r.par >= (holes === 18 ? 54 : 27) && r.par <= (holes === 18 ? 80 : 40);
}

/** Course handicap before rounding. */
export function courseHandicapRaw(index: number, r: CourseRating, holes: 9 | 18): number {
  const idx = holes === 9 ? index / 2 : index;
  return idx * (r.slope / SLOPE_STANDARD) + (r.rating - r.par);
}

export function courseHandicap(index: number, r: CourseRating, holes: 9 | 18): number {
  return Math.round(courseHandicapRaw(index, r, holes));
}

export function playingHandicap(index: number, r: CourseRating, holes: 9 | 18, pct: number): number {
  return Math.round(courseHandicap(index, r, holes) * (pct / 100));
}

/** The benchmark band a handicap index sits nearest (scratch, 10 or 20). */
export function bandForIndex(index: number | null): BandKey | null {
  if (index == null) return null;
  if (index < 5) return "scratch";
  if (index < 15) return "ten";
  return "twenty";
}
