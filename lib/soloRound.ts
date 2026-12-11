// Solo pressure round: nine short-game "holes" on the practice ground, each a
// chip, pitch or bunker shot from a set lie, played out to the hole. Par is 2
// (up and down). Scored as Stableford points so higher is better and the
// round sits in Games like any other: 3 for holing out, 2 for par, 1 for a
// bogey, 0 for worse. Same seed, same course, so a day's course stays put.

export const SOLO_ID = "solo-nine";
export const SOLO_HOLES = 9;
export const SOLO_PAR = 2;
export const SOLO_MAX = SOLO_HOLES * 3;

export type Station = { shot: "Chip" | "Pitch" | "Bunker"; lie: string; paces: number };

const LIES: Record<Station["shot"], string[]> = {
  Chip: ["fringe", "tight lie", "light rough", "thick rough", "uphill lie", "downhill lie"],
  Pitch: ["fairway", "light rough", "thick rough", "over a bunker", "to a back pin"],
  Bunker: ["good lie", "plugged", "short-sided"],
};
const PACES: Record<Station["shot"], [number, number]> = { Chip: [4, 14], Pitch: [15, 35], Bunker: [5, 15] };
// three chips, three pitches, two bunker shots and one wild card a round
const MIX: Station["shot"][] = ["Chip", "Chip", "Chip", "Pitch", "Pitch", "Pitch", "Bunker", "Bunker"];

/** A small seeded random generator, so a seed always deals the same course. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function seedFor(date: string, deal = 0): number {
  let h = 2166136261;
  for (const ch of `${date}#${deal}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}

export function dealCourse(seed: number): Station[] {
  const r = rng(seed);
  const pick = <T,>(xs: T[]) => xs[Math.floor(r() * xs.length)];
  const shots = [...MIX, pick<Station["shot"]>(["Chip", "Pitch", "Bunker"])];
  for (let i = shots.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [shots[i], shots[j]] = [shots[j], shots[i]];
  }
  return shots.map((shot) => {
    const [lo, hi] = PACES[shot];
    return { shot, lie: pick(LIES[shot]), paces: lo + Math.floor(r() * (hi - lo + 1)) };
  });
}

/** Stableford points for one hole at par 2. */
export const pointsFor = (strokes: number) => Math.max(0, SOLO_PAR + 2 - strokes);

export type SoloTally = { played: number; strokes: number; points: number; toPar: number };
export function tally(scores: (number | null)[]): SoloTally {
  const done = scores.filter((s): s is number => s != null);
  const strokes = done.reduce((n, s) => n + s, 0);
  return {
    played: done.length,
    strokes,
    points: done.reduce((n, s) => n + pointsFor(s), 0),
    toPar: strokes - done.length * SOLO_PAR,
  };
}

/** The pressure line: what the rest of the round needs to beat the best. */
export function pressureLine(t: SoloTally, best: number | null): string {
  const left = SOLO_HOLES - t.played;
  if (best == null) {
    return left === SOLO_HOLES
      ? "First time round: this score becomes the one to beat."
      : `Par in from here is ${t.points + left * 2} points. That's the score to beat next time.`;
  }
  const need = best + 1 - t.points;
  if (need <= 0) return left ? `Past your best of ${best} already. Everything now adds to it.` : `New best, beating ${best}.`;
  if (!left) return need === 1 ? `Level with your best of ${best}.` : `${need - 1} short of your best of ${best}.`;
  if (need > left * 3) return `Your best of ${best} is out of reach today. Play for pars and finish strong.`;
  const perHole = need / left;
  const how = perHole <= 1 ? "bogeys will do it" : perHole <= 2 ? "pars will do it" : "you need some hole-outs";
  return `${need} ${need === 1 ? "point" : "points"} from ${left} ${left === 1 ? "hole" : "holes"} beats your ${best}: ${how}.`;
}
