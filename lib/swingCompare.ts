import { METRICS, type MetricDef, type SwingView } from "./swingBaseline";
import type { SwingMetrics } from "./swingMetrics";
import { BLAZE_NAMES, poseAtTime, type PackedFrame } from "./swingReplay";

// Helpers for comparing two swings (the compare screen in SwingCheck): lining
// one swing's timeline up with the other's through their P positions, fitting
// one skeleton onto the other golfer's body, and the side-by-side numbers.

export type Mark = { key: string; t: number }; // t = ms into that swing's clip

// Maps a moment in swing A to the matching moment in swing B, piecewise-
// linear between the P positions both swings have: A's top maps to B's top,
// and halfway from A's top to A's impact maps to halfway between B's. Before
// the first shared position and after the last, time runs at the same rate.
export function timeMapper(a: Mark[], b: Mark[]): (tA: number) => number {
  const bBy = new Map(b.map((m) => [m.key, m.t]));
  const pairs = a
    .filter((m) => bBy.has(m.key))
    .map((m) => [m.t, bBy.get(m.key)!] as const)
    .sort((x, y) => x[0] - y[0])
    // both timelines must move forward together
    .filter((p, i, arr) => i === 0 || (p[0] > arr[i - 1][0] && p[1] > arr[i - 1][1]));
  if (!pairs.length) return (t) => t;
  return (t) => {
    if (t <= pairs[0][0]) return pairs[0][1] + (t - pairs[0][0]);
    const last = pairs[pairs.length - 1];
    if (t >= last[0]) return last[1] + (t - last[0]);
    let i = 1;
    while (pairs[i][0] < t) i++;
    const [a0, b0] = pairs[i - 1], [a1, b1] = pairs[i];
    return b0 + ((t - a0) / (a1 - a0)) * (b1 - b0);
  };
}

const IDX = Object.fromEntries(BLAZE_NAMES.map((n, i) => [n, i])) as Record<string, number>;

function body(k: number[] | null) {
  if (!k) return null;
  const at = (n: string) => ({ x: k[IDX[n] * 3], y: k[IDX[n] * 3 + 1], ok: k[IDX[n] * 3 + 2] >= 0.5 });
  const ls = at("left_shoulder"), rs = at("right_shoulder"), lh = at("left_hip"), rh = at("right_hip");
  if (!ls.ok || !rs.ok || !lh.ok || !rh.ok) return null;
  const hip = { x: (lh.x + rh.x) / 2, y: (lh.y + rh.y) / 2 };
  const sh = { x: (ls.x + rs.x) / 2, y: (ls.y + rs.y) / 2 };
  const torso = Math.hypot(sh.x - hip.x, sh.y - hip.y);
  return torso > 1 ? { hip, torso } : null;
}

// Fits swing B's skeleton onto swing A's golfer: B's hips land on A's hips
// and B's torso is scaled to A's length, both measured at address. So a
// golfer filmed closer or further away, or off-centre, still lines up.
export function bodyFit(
  a: PackedFrame[], aT: number, b: PackedFrame[], bT: number,
): ((x: number, y: number) => [number, number]) | null {
  const A = body(poseAtTime(a, aT)), B = body(poseAtTime(b, bT));
  if (!A || !B) return null;
  const s = A.torso / B.torso;
  return (x, y) => [A.hip.x + (x - B.hip.x) * s, A.hip.y + (y - B.hip.y) * s];
}

export type CompareRow = { def: MetricDef; a: number | null; b: number | null; diff: number | null };

// The measurements both swings could have, for A's camera angle. Swings
// filmed from different angles share only the angle-independent ones.
export function compareRows(a: SwingMetrics, aView: SwingView, b: SwingMetrics, bView: SwingView): CompareRow[] {
  return METRICS
    .filter((d) => d.views.includes(aView) && d.views.includes(bView))
    .map((def) => {
      const va = a[def.key] ?? null, vb = b[def.key] ?? null;
      const diff = va != null && vb != null ? Math.round((va - vb) * 10) / 10 : null;
      return { def, a: va, b: vb, diff };
    })
    .filter((r) => r.a != null || r.b != null);
}
