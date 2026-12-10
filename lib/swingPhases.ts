import type { Keypoint } from "@tensorflow-models/pose-detection";

// t = ms from clip start; h = frame height in px (for scale-free checks).
// keypoints are image pixels; keypoints3D are BlazePose "world" points in
// metres, centred on the hips, x right / y down / z away from the camera.
export type PoseFrame = { keypoints: Keypoint[]; keypoints3D?: Keypoint[]; t: number; h?: number };

export const MIN_SCORE = 0.5;
type Pt = { x: number; y: number };

export function kp(keypoints: Keypoint[] | undefined, name: string, min = MIN_SCORE): Keypoint | undefined {
  const k = keypoints?.find((x) => x.name === name);
  return k && (k.score ?? 1) >= min ? k : undefined;
}

export function mid(a: Pt, b: Pt): Pt {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);

// ---- smoothing --------------------------------------------------------------
// A centred median of three over time, per keypoint and coordinate. The clip
// is analysed after recording, so a centred filter adds no lag (a live filter
// would trail behind the downswing), and a median throws out the one-frame
// glitches a pose model makes without rounding off real peaks.
function median3(a: number, b: number, c: number) {
  return Math.max(Math.min(a, b), Math.min(Math.max(a, b), c));
}

function smoothSet(frames: PoseFrame[], pick: (f: PoseFrame) => Keypoint[] | undefined, scoreFrom: (f: PoseFrame) => Keypoint[] | undefined): Keypoint[][] {
  return frames.map((f, i) => {
    const cur = pick(f);
    if (!cur) return [];
    const prev = i > 0 ? pick(frames[i - 1]) : undefined;
    const next = i < frames.length - 1 ? pick(frames[i + 1]) : undefined;
    return cur.map((k, j) => {
      const ok = (set: Keypoint[] | undefined, src: Keypoint[] | undefined) =>
        set && set[j] && (src?.[j]?.score ?? 1) >= MIN_SCORE ? set[j] : undefined;
      const p = ok(prev, i > 0 ? scoreFrom(frames[i - 1]) : undefined);
      const n = ok(next, i < frames.length - 1 ? scoreFrom(frames[i + 1]) : undefined);
      if (!p || !n || (scoreFrom(f)?.[j]?.score ?? 1) < MIN_SCORE) return k;
      const out: Keypoint = { ...k, x: median3(p.x, k.x, n.x), y: median3(p.y, k.y, n.y) };
      if (k.z != null && p.z != null && n.z != null) out.z = median3(p.z, k.z, n.z);
      return out;
    });
  });
}

export function smoothFrames(frames: PoseFrame[]): PoseFrame[] {
  const k2 = smoothSet(frames, (f) => f.keypoints, (f) => f.keypoints);
  // 3D points carry no reliable score of their own; gate them on the 2D one
  const k3 = smoothSet(frames, (f) => f.keypoints3D, (f) => f.keypoints);
  return frames.map((f, i) => ({
    ...f,
    keypoints: k2[i],
    keypoints3D: f.keypoints3D ? k3[i] : undefined,
  }));
}

// ---- phases -----------------------------------------------------------------
export type PhaseIndices = {
  address: number; // still at the ball, just before the club moves
  takeaway: number; // where the hands start moving (can be the address frame itself)
  top: number;
  impact: number;
  finish: number;
};

// Both wrists, not just the lead one, so the same code works for left- and
// right-handed golfers and from either camera angle.
export function handsAt(f: PoseFrame): Pt | null {
  const l = kp(f.keypoints, "left_wrist"), r = kp(f.keypoints, "right_wrist");
  if (l && r) return mid(l, r);
  return null;
}

function torsoAt(f: PoseFrame): number | null {
  const ls = kp(f.keypoints, "left_shoulder"), rs = kp(f.keypoints, "right_shoulder");
  const lh = kp(f.keypoints, "left_hip"), rh = kp(f.keypoints, "right_hip");
  if (!ls || !rs || !lh || !rh) return null;
  return dist(mid(ls, rs), mid(lh, rh));
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : NaN;
};

const STILL_SPEED = 0.6; // torso lengths per second — hands at rest, give or take a waggle
const SWING_SPEED = 4; // the fastest point must reach this or it wasn't a swing
const MOVED = 0.06; // torso lengths of hand travel that counts as the takeaway starting
const BARELY = 0.02; // ...and how little counts as not yet moving, when tracing it back
const IMPACT_WINDOW_MS = 150; // impact is the hands' low point within this of their fastest

// Finds the swing's positions from the path of the hands, scaled by the
// golfer's own torso length so distance from the camera doesn't matter:
//  - the hands' fastest moment is in the downswing, which anchors everything;
//  - top: the hands' highest point before that;
//  - address: the last still moment before the backswing gets going;
//    takeaway: where the hands start to move from there;
//  - impact: the hands' lowest point around their fastest moment;
//  - finish: the hands' highest point after impact.
// Using the fastest moment as the anchor stops the finish, where the hands
// are often as high as at the top, from being mistaken for it.
export function detectPhases(frames: PoseFrame[]): PhaseIndices | null {
  const hands = frames.map(handsAt);
  const valid = hands.map((h, i) => (h ? i : -1)).filter((i) => i >= 0);
  if (valid.length < 10) return null;

  const torsos = frames.map(torsoAt).filter((x): x is number => x != null && x > 0);
  if (torsos.length < 5) return null;
  const scale = median(torsos);

  // speed at each valid frame, from its valid neighbours either side
  const speed = new Map<number, number>();
  for (let n = 0; n < valid.length; n++) {
    const a = valid[Math.max(0, n - 1)], b = valid[Math.min(valid.length - 1, n + 1)];
    const dt = (frames[b].t - frames[a].t) / 1000;
    speed.set(valid[n], dt > 0 ? dist(hands[a]!, hands[b]!) / scale / dt : 0);
  }

  const peak = valid.reduce((best, i) => (speed.get(i)! > speed.get(best)! ? i : best), valid[0]);
  if (speed.get(peak)! < SWING_SPEED) return null;

  const before = valid.filter((i) => i < peak);
  if (before.length < 3) return null;
  const top = before.reduce((best, i) => (hands[i]!.y < hands[best]!.y ? i : best), before[0]);

  const preTop = valid.filter((i) => i < top);
  if (!preTop.length) return null;
  // the hands also stop at the top, so look for stillness before the
  // backswing's own fastest point, not just before the top
  const bsPeak = preTop.reduce((best, i) => (speed.get(i)! > speed.get(best)! ? i : best), preTop[0]);
  const stillOnes = preTop.filter((i) => i < bsPeak && speed.get(i)! < STILL_SPEED);
  const address = stillOnes.length ? stillOnes[stillOnes.length - 1] : preTop[0];
  const rest = hands[address]!;
  // first frame clearly moving, then back to where the movement began — the
  // threshold alone would start the clock late and understate the backswing
  const moved = valid.find((i) => i > address && i <= top && dist(hands[i]!, rest) / scale > MOVED) ?? top;
  let takeaway = moved;
  for (const i of valid.filter((j) => j >= address && j < moved).reverse()) {
    if (dist(hands[i]!, rest) / scale <= BARELY) { takeaway = i; break; }
  }

  const peakT = frames[peak].t;
  const around = valid.filter((i) => i > top && frames[i].t <= peakT + IMPACT_WINDOW_MS);
  if (!around.length) return null;
  const impact = around.reduce((best, i) => (hands[i]!.y > hands[best]!.y ? i : best), around[0]);

  const after = valid.filter((i) => i > impact);
  const finish = after.length
    ? after.reduce((best, i) => (hands[i]!.y < hands[best]!.y ? i : best), after[0])
    : impact;

  if (!(address <= takeaway && takeaway < top && top < impact && impact <= finish)) return null;
  return { address, takeaway, top, impact, finish };
}

// Used between the two analysis passes (lib/swingPose.ts) to know where to
// sample densely: the same detection, on lightly smoothed coarse frames.
export function roughPhases(frames: PoseFrame[]): { top: number; impact: number } | null {
  const p = detectPhases(smoothFrames(frames));
  return p ? { top: p.top, impact: p.impact } : null;
}
