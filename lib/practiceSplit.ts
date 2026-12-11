import type { AreaKey } from "./db";
import type { LeakReport } from "./round";

// How a session's balls are shared between the five areas, moved toward the
// parts of the game the golfer's rounds say are costing shots.
//
// The default leans on the short game, where most amateur shots go: putting
// and the wedges take two-thirds. Leaks then pull up to SHIFT points their
// way, in proportion to the shots each one costs, taken from the areas that
// aren't leaking.

export const BASE_SPLIT: Record<AreaKey, number> = {
  putting: 30, irons: 25, pitching: 20, chipping: 15, driving: 10,
};

export const SPLIT_AREAS: AreaKey[] = ["putting", "irons", "pitching", "chipping", "driving"];

/** Most points the leaks can move, out of 100. */
export const SHIFT = 20;
/** No area drops below this share, so nothing goes cold. */
export const MIN_SHARE = 5;
/** Balls in a full five-area session at the split. */
export const SESSION_BALLS = 50;

export type SplitRow = {
  area: AreaKey;
  share: number;          // % of the session, multiple of 5
  base: number;           // the default share
  balls: number;          // balls at SESSION_BALLS
  leak: boolean;          // this area is a leak's practice area
};

export type PracticeSplit = {
  rows: SplitRow[];       // in SPLIT_AREAS order
  shifted: boolean;       // false when no leak moved anything (defaults stand)
  topLeak: string | null; // label of the biggest leak, for the read
  leaks: string[];        // every leak that pulled balls, biggest first
};

const balls = (share: number) => Math.max(4, Math.round((SESSION_BALLS * share) / 100));

/** The split for a leak report (null = the defaults, no rounds yet). */
export function practiceSplit(report: LeakReport | null): PracticeSplit {
  const leaks = (report?.categories ?? []).filter((c) => c.status === "below" && c.costPerRound > 0);
  const cost = leaks.reduce((n, c) => n + c.costPerRound, 0);
  const share: Record<AreaKey, number> = { ...BASE_SPLIT };
  const leakAreas = new Set<AreaKey>(leaks.flatMap((c) => c.areas));

  if (cost > 0 && leakAreas.size < SPLIT_AREAS.length) {
    // the bigger the leak, the more it pulls: the full SHIFT from ~3 shots a round
    const move = Math.min(SHIFT, Math.round(cost * 7));
    leaks.forEach((c) => {
      const each = (move * (c.costPerRound / cost)) / c.areas.length;
      c.areas.forEach((a) => { share[a] += each; });
    });
    const donors = SPLIT_AREAS.filter((a) => !leakAreas.has(a));
    const donorBase = donors.reduce((n, a) => n + BASE_SPLIT[a], 0);
    donors.forEach((a) => { share[a] -= move * (BASE_SPLIT[a] / donorBase); });
  }

  // round to 5s, floor at MIN_SHARE, then settle the total on 100 by
  // nudging the largest (or smallest) area
  const r: Record<AreaKey, number> = { ...share };
  SPLIT_AREAS.forEach((a) => { r[a] = Math.max(MIN_SHARE, Math.round(share[a] / 5) * 5); });
  let diff = 100 - SPLIT_AREAS.reduce((n, a) => n + r[a], 0);
  while (diff !== 0) {
    const step = diff > 0 ? 5 : -5;
    const pick = [...SPLIT_AREAS]
      .filter((a) => step > 0 || r[a] - 5 >= MIN_SHARE)
      .sort((a, b) => step > 0
        ? (share[b] - r[b]) - (share[a] - r[a])
        : (r[b] - share[b]) - (r[a] - share[a]))[0];
    r[pick] += step;
    diff -= step;
  }

  const rows = SPLIT_AREAS.map((area) => ({
    area, share: r[area], base: BASE_SPLIT[area], balls: balls(r[area]), leak: leakAreas.has(area),
  }));
  return {
    rows,
    shifted: rows.some((x) => x.share !== x.base),
    topLeak: leaks.length ? [...leaks].sort((a, b) => b.costPerRound - a.costPerRound)[0].label : null,
    leaks: [...leaks].sort((a, b) => b.costPerRound - a.costPerRound).map((c) => c.label),
  };
}

/** Ball targets per area from a split, for the session screen. */
export function splitTargets(split: PracticeSplit): Record<AreaKey, number> {
  return Object.fromEntries(split.rows.map((x) => [x.area, x.balls])) as Record<AreaKey, number>;
}
