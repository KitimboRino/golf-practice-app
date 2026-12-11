import type { AreaKey } from "./db";

// The shape of a practice session, in four parts: warm up, practise (the
// area blocks, technique with feedback), then two blocks that test whether
// it holds: a pressure set with a pass mark and no do-overs, and a range
// round played like the course, one ball per shot with a new target each time.

export type ShapeStep = "warmup" | "practice" | "pressure" | "course";

export const SHAPE_STEPS: { key: ShapeStep; label: string; mins: number }[] = [
  { key: "warmup", label: "Warm up", mins: 10 },
  { key: "practice", label: "Practise", mins: 30 },
  { key: "pressure", label: "Pressure", mins: 10 },
  { key: "course", label: "Course", mins: 10 },
];

// ---- pressure ----

export const PRESSURE_BALLS = 10;
/** Pass mark when the practice block hasn't logged enough of the area to set one. */
export const PRESSURE_DEFAULT_PASS = 6;
/** Balls of the area the practice block needs before its rate sets the mark. */
export const PRESSURE_MIN_SAMPLE = 5;

/** The pass mark out of PRESSURE_BALLS: match the practice block's rate in
 *  the area when there's enough of it, so the test is "can you do under
 *  pressure what you just did in practice". Kept between 3 and 9 so it's
 *  never a gift or impossible. */
export function pressurePass(made: number, of: number): { pass: number; fromPractice: boolean } {
  if (of < PRESSURE_MIN_SAMPLE) return { pass: PRESSURE_DEFAULT_PASS, fromPractice: false };
  const pass = Math.min(9, Math.max(3, Math.round((made / of) * PRESSURE_BALLS)));
  return { pass, fromPractice: true };
}

export type PressureResult = { area: AreaKey; made: number; of: number; pass: number };

export const pressurePassed = (p: PressureResult) => p.of >= PRESSURE_BALLS && p.made >= p.pass;

// ---- course ----

export type CourseShot = { label: string; how: string };
export type CourseHole = { n: number; par: 3 | 4 | 5; shots: CourseShot[] };

const TEE: CourseShot = { label: "Tee", how: "Driver or your tee club. Pick two markers as the fairway edges." };
const APPROACH: CourseShot = { label: "Approach", how: "Iron to a flag. Within a green's width of it is on target." };
const LAYUP: CourseShot = { label: "Lay-up", how: "Hybrid or long iron to a zone, setting up the wedge." };
const WEDGE: CourseShot = { label: "Wedge", how: "Wedge to a flag. Inside about 3 steps' worth is on target." };
const PAR3: CourseShot = { label: "Tee", how: "Iron to a flag, the club the hole needs. On the green counts." };

const shotsFor = (par: 3 | 4 | 5): CourseShot[] =>
  par === 3 ? [PAR3] : par === 4 ? [TEE, APPROACH] : [TEE, LAYUP, WEDGE];

/** A nine-hole range round: 18 balls, one per shot. */
export const COURSE_HOLES: CourseHole[] = ([4, 4, 3, 5, 4, 3, 4, 5, 4] as const)
  .map((par, i) => ({ n: i + 1, par, shots: shotsFor(par) }));

export const COURSE_SHOTS = COURSE_HOLES.reduce((n, h) => n + h.shots.length, 0);

export type CourseMark = "hit" | "miss" | null;
export type CourseResult = { hit: number; of: number };

export function courseResult(marks: CourseMark[]): CourseResult {
  return {
    hit: marks.filter((m) => m === "hit").length,
    of: marks.filter((m) => m != null).length,
  };
}

/** Rebuild per-shot marks from a saved result (the order isn't stored). */
export function courseMarks(r: CourseResult | undefined): CourseMark[] {
  const out: CourseMark[] = Array.from({ length: COURSE_SHOTS }, () => null);
  if (!r) return out;
  for (let i = 0; i < Math.min(r.of, COURSE_SHOTS); i++) out[i] = i < r.hit ? "hit" : "miss";
  return out;
}

/** The next state when a shot is tapped: on target, then a miss, then clear. */
export const nextMark = (m: CourseMark): CourseMark => (m === null ? "hit" : m === "hit" ? "miss" : null);
