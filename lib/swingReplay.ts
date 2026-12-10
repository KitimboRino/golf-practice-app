import type { PoseFrame } from "./swingPhases";

// Pure helpers for the swing replay (components/SwingReplay.tsx): packing the
// tracked points to store alongside the clip, finding the pose at any moment
// of playback, and the drawing geometry. No TensorFlow import here, so the
// replay doesn't pull the pose model's code in.

// BlazePose's 33 points, in the model's output order.
export const BLAZE_NAMES = [
  "nose", "left_eye_inner", "left_eye", "left_eye_outer", "right_eye_inner", "right_eye",
  "right_eye_outer", "left_ear", "right_ear", "mouth_left", "mouth_right", "left_shoulder",
  "right_shoulder", "left_elbow", "right_elbow", "left_wrist", "right_wrist", "left_pinky",
  "right_pinky", "left_index", "right_index", "left_thumb", "right_thumb", "left_hip",
  "right_hip", "left_knee", "right_knee", "left_ankle", "right_ankle", "left_heel",
  "right_heel", "left_foot_index", "right_foot_index",
] as const;
const IDX = Object.fromEntries(BLAZE_NAMES.map((n, i) => [n, i])) as Record<string, number>;

// The body lines drawn over the video — the face and fingers are left out,
// they're clutter at this size.
const BONES: [string, string][] = [
  ["left_shoulder", "right_shoulder"], ["left_hip", "right_hip"],
  ["left_shoulder", "left_hip"], ["right_shoulder", "right_hip"],
  ["left_shoulder", "left_elbow"], ["left_elbow", "left_wrist"],
  ["right_shoulder", "right_elbow"], ["right_elbow", "right_wrist"],
  ["left_hip", "left_knee"], ["left_knee", "left_ankle"],
  ["right_hip", "right_knee"], ["right_knee", "right_ankle"],
  ["left_ankle", "left_heel"], ["left_heel", "left_foot_index"], ["left_ankle", "left_foot_index"],
  ["right_ankle", "right_heel"], ["right_heel", "right_foot_index"], ["right_ankle", "right_foot_index"],
];
export const SKELETON: [number, number][] = BONES.map(([a, b]) => [IDX[a], IDX[b]]);
export const HEAD = IDX.nose;
export const JOINTS = [
  "left_shoulder", "right_shoulder", "left_elbow", "right_elbow", "left_wrist", "right_wrist",
  "left_hip", "right_hip", "left_knee", "right_knee", "left_ankle", "right_ankle",
].map((n) => IDX[n]);

export type PackedFrame = { t: number; k: number[] }; // k = [x, y, score] × 33

const r1 = (v: number) => Math.round(v * 10) / 10;
const r2 = (v: number) => Math.round(v * 100) / 100;

export function packFrames(frames: PoseFrame[]): PackedFrame[] {
  return frames.map((f) => {
    const k = new Array<number>(BLAZE_NAMES.length * 3).fill(0);
    for (const p of f.keypoints) {
      const i = p.name != null ? IDX[p.name] : undefined;
      if (i == null) continue;
      k[i * 3] = r1(p.x);
      k[i * 3 + 1] = r1(p.y);
      k[i * 3 + 2] = r2(p.score ?? 0);
    }
    return { t: Math.round(f.t), k };
  });
}

export const MIN_DRAW_SCORE = 0.5;
const MAX_GAP_MS = 120; // past this from the nearest tracked frame, draw nothing rather than guess

// The pose at `tMs`, interpolated between the two tracked frames around it.
// Frames must be sorted by t. A point is only kept if it was seen clearly in
// both frames; null when playback is outside the tracked stretch.
export function poseAtTime(frames: PackedFrame[], tMs: number): number[] | null {
  if (!frames.length) return null;
  let lo = 0, hi = frames.length - 1;
  if (tMs <= frames[0].t) return tMs >= frames[0].t - MAX_GAP_MS ? frames[0].k : null;
  if (tMs >= frames[hi].t) return tMs <= frames[hi].t + MAX_GAP_MS ? frames[hi].k : null;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (frames[m].t <= tMs) lo = m; else hi = m;
  }
  const a = frames[lo], b = frames[hi];
  const span = b.t - a.t;
  if (span > MAX_GAP_MS * 2) {
    // a hole in the tracking: only draw close to one side of it
    if (tMs - a.t <= MAX_GAP_MS) return a.k;
    if (b.t - tMs <= MAX_GAP_MS) return b.k;
    return null;
  }
  const u = span > 0 ? (tMs - a.t) / span : 0;
  const out = new Array<number>(a.k.length);
  for (let i = 0; i < a.k.length; i += 3) {
    const sa = a.k[i + 2], sb = b.k[i + 2];
    if (sa < MIN_DRAW_SCORE || sb < MIN_DRAW_SCORE) {
      out[i] = 0; out[i + 1] = 0; out[i + 2] = 0;
      continue;
    }
    out[i] = a.k[i] + (b.k[i] - a.k[i]) * u;
    out[i + 1] = a.k[i + 1] + (b.k[i + 1] - a.k[i + 1]) * u;
    out[i + 2] = Math.min(sa, sb);
  }
  return out;
}

// Where a video of vw×vh lands inside a box of bw×bh with object-fit: contain.
export function containRect(bw: number, bh: number, vw: number, vh: number) {
  if (!vw || !vh) return { x: 0, y: 0, w: bw, h: bh };
  const s = Math.min(bw / vw, bh / vh);
  const w = vw * s, h = vh * s;
  return { x: (bw - w) / 2, y: (bh - h) / 2, w, h, scale: s };
}

// Angle of a drawn line against the horizontal, 0–90°, for the line tool's label.
export function lineAngle(a: { x: number; y: number }, b: { x: number; y: number }): number {
  const d = Math.abs((Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI);
  return Math.round(d > 90 ? 180 - d : d);
}
