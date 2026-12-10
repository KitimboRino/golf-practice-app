import type { SwingMeasurement, SwingPhase } from "./db";
import { kp, mid, type PhaseIndices, type PoseFrame } from "./swingPhases";
import type { Handedness, MetricKey, SwingView } from "./swingBaseline";

// Turns tracked poses into the numbers on the results screen. Every value is
// null rather than a guess when the points it needs weren't seen clearly.
//
// Two kinds of geometry:
//  - rotation (shoulder and hip turn, lead arm) uses BlazePose's 3D points, so
//    a turn away from the camera reads as a turn rather than as the shoulder
//    line tilting in the picture;
//  - posture and movement (bend, sway, head) use the 2D image, which is more
//    precise along the picture's own axes. Pixel distances become centimetres
//    using the model's metric 3D body size measured against its size in the
//    picture.

type P3 = { x: number; y: number; z: number };
type Side = "left" | "right";

const deg = (r: number) => (r * 180) / Math.PI;
const wrap = (d: number) => ((((d + 180) % 360) + 360) % 360) - 180;
const round1 = (v: number) => Math.round(v * 10) / 10;
const dist2 = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
const dist3 = (a: P3, b: P3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

// 3D point, trusted only if the matching 2D point was seen clearly
function kp3(f: PoseFrame, name: string): P3 | undefined {
  if (!kp(f.keypoints, name)) return undefined;
  const k = f.keypoints3D?.find((x) => x.name === name);
  return k && k.z != null ? { x: k.x, y: k.y, z: k.z } : undefined;
}

function pair2(f: PoseFrame, part: string) {
  const l = kp(f.keypoints, `left_${part}`), r = kp(f.keypoints, `right_${part}`);
  return l && r ? { l, r, mid: mid(l, r) } : undefined;
}

// Direction of a body line seen from above (x–z plane), in degrees.
function yaw(f: PoseFrame, part: string): number | null {
  const l = kp3(f, `left_${part}`), r = kp3(f, `right_${part}`);
  if (!l || !r) return null;
  return deg(Math.atan2(r.z - l.z, r.x - l.x));
}

export function turnFrom(address: PoseFrame, at: PoseFrame, part: "shoulder" | "hip"): number | null {
  const a = yaw(address, part), b = yaw(at, part);
  if (a == null || b == null) return null;
  return Math.round(Math.abs(wrap(b - a)));
}

// Angle at the lead elbow between upper arm and forearm, 180° = straight.
export function leadArmAngle(f: PoseFrame, lead: Side): number | null {
  const s = kp3(f, `${lead}_shoulder`), e = kp3(f, `${lead}_elbow`), w = kp3(f, `${lead}_wrist`);
  if (!s || !e || !w) return null;
  const u = { x: s.x - e.x, y: s.y - e.y, z: s.z - e.z };
  const v = { x: w.x - e.x, y: w.y - e.y, z: w.z - e.z };
  const cos = (u.x * v.x + u.y * v.y + u.z * v.z) / (Math.hypot(u.x, u.y, u.z) * Math.hypot(v.x, v.y, v.z));
  if (!isFinite(cos)) return null;
  return Math.round(deg(Math.acos(Math.max(-1, Math.min(1, cos)))));
}

// Spine line (mid-hip to mid-shoulder) against vertical in the picture,
// positive when the shoulders lean toward `towardX` (+1 = picture right).
export function spineLean(f: PoseFrame, towardX: number): number | null {
  const s = pair2(f, "shoulder"), h = pair2(f, "hip");
  if (!s || !h) return null;
  return deg(Math.atan2((s.mid.x - h.mid.x) * towardX, h.mid.y - s.mid.y));
}

// Metres per pixel at address: a body length the model measures in 3D,
// against the same length in the picture. Face-on, the shoulders and hips are
// side-on to the camera; down the line, the legs are.
export function metresPerPx(f: PoseFrame, view: SwingView): number | null {
  const pairs: [string, string][] = view === "face"
    ? [["left_shoulder", "right_shoulder"], ["left_hip", "right_hip"]]
    : [["left_hip", "left_ankle"], ["right_hip", "right_ankle"]];
  const ratios: number[] = [];
  for (const [a, b] of pairs) {
    const a2 = kp(f.keypoints, a), b2 = kp(f.keypoints, b);
    const a3 = kp3(f, a), b3 = kp3(f, b);
    if (!a2 || !b2 || !a3 || !b3) continue;
    const px = dist2(a2, b2);
    if (px > 4) ratios.push(dist3(a3, b3) / px);
  }
  return ratios.length ? ratios.reduce((s, r) => s + r, 0) / ratios.length : null;
}

// Which way is the target (face-on) or the ball (down the line) in the
// picture, worked out from the golfer rather than assumed: +1 = right.
export function targetDirFaceOn(f: PoseFrame, lead: Side): number | null {
  const ld = kp(f.keypoints, `${lead}_shoulder`), tr = kp(f.keypoints, `${lead === "left" ? "right" : "left"}_shoulder`);
  if (!ld || !tr || ld.x === tr.x) return null;
  return Math.sign(ld.x - tr.x);
}

export function ballDirDownLine(f: PoseFrame): number | null {
  // toes point at the ball; the head is out over it too
  let s = 0;
  for (const side of ["left", "right"] as const) {
    const toe = kp(f.keypoints, `${side}_foot_index`), heel = kp(f.keypoints, `${side}_heel`);
    if (toe && heel) s += toe.x - heel.x;
  }
  if (s === 0) {
    const nose = kp(f.keypoints, "nose"), h = pair2(f, "hip");
    if (nose && h) s = nose.x - h.mid.x;
  }
  return s === 0 ? null : Math.sign(s);
}

export type SwingMetrics = Partial<Record<MetricKey, number>>;

export type SwingAnalysis = {
  metrics: SwingMetrics;
  backswingMs: number | null;
  downswingMs: number | null;
  measurements: Record<SwingPhase, SwingMeasurement>;
};

const PHASES: SwingPhase[] = ["address", "top", "impact", "finish"];

export function measureSwing(
  frames: PoseFrame[],
  phases: PhaseIndices,
  view: SwingView,
  hand: Handedness,
  thumbnails: Record<SwingPhase, string>,
): SwingAnalysis | null {
  const lead: Side = hand === "right" ? "left" : "right";
  const at = { address: frames[phases.address], top: frames[phases.top], impact: frames[phases.impact], finish: frames[phases.finish] };
  const addr = at.address;
  const m: SwingMetrics = {};
  const put = (k: MetricKey, v: number | null) => { if (v != null && isFinite(v)) m[k] = v; };

  // tempo
  const back = frames[phases.top].t - frames[phases.takeaway].t;
  const down = frames[phases.impact].t - frames[phases.top].t;
  const timingOk = back >= 300 && back <= 2500 && down >= 100 && down <= 700;
  if (timingOk) put("tempo", round1(back / down));

  // rotation
  put("shoulderTurnTop", turnFrom(addr, at.top, "shoulder"));
  put("hipTurnTop", turnFrom(addr, at.top, "hip"));
  put("hipTurnImpact", turnFrom(addr, at.impact, "hip"));
  put("leadArmTop", leadArmAngle(at.top, lead));

  // posture and movement
  const mpp = metresPerPx(addr, view);
  const cm = (px: number) => (mpp == null ? null : Math.round(px * mpp * 100));
  const nose = (f: PoseFrame) => kp(f.keypoints, "nose");
  const hips = (f: PoseFrame) => pair2(f, "hip")?.mid;

  const nA = nose(addr), nI = nose(at.impact);
  if (nA && nI) put("headDropImpact", cm(nI.y - nA.y));

  const spineByPhase: Partial<Record<SwingPhase, number>> = {};
  if (view === "face") {
    const toTarget = targetDirFaceOn(addr, lead);
    if (toTarget != null) {
      // side bend is leaning away from the target
      for (const p of PHASES) {
        const v = spineLean(at[p], -toTarget);
        if (v != null) spineByPhase[p] = Math.round(v);
      }
      put("sideBendImpact", spineByPhase.impact ?? null);
      const hA = hips(addr), hT = hips(at.top);
      if (hA && hT) put("hipSwayTop", cm((hT.x - hA.x) * -toTarget));
      if (nA && nI) put("headSwayImpact", cm((nI.x - nA.x) * toTarget));
    }
  } else {
    const toBall = ballDirDownLine(addr);
    if (toBall != null) {
      for (const p of PHASES) {
        const v = spineLean(at[p], toBall);
        if (v != null) spineByPhase[p] = Math.round(v);
      }
      put("spineBendAddress", spineByPhase.address ?? null);
      if (spineByPhase.address != null && spineByPhase.impact != null) {
        put("spineBendChange", spineByPhase.impact - spineByPhase.address);
      }
      const hA = hips(addr), hI = hips(at.impact);
      if (hA && hI) put("earlyExtension", cm((hI.x - hA.x) * toBall));
    }
  }

  // nothing readable at all: tell the golfer to try again rather than show blanks
  if (Object.keys(m).length < 3) return null;

  const measurements = {} as Record<SwingPhase, SwingMeasurement>;
  for (const p of PHASES) {
    measurements[p] = {
      spineTiltDeg: spineByPhase[p] ?? 0,
      shoulderTurnDeg: p === "address" ? 0 : turnFrom(addr, at[p], "shoulder") ?? 0,
      hipTurnDeg: p === "address" ? 0 : turnFrom(addr, at[p], "hip") ?? 0,
      thumbnailDataUrl: thumbnails[p],
    };
  }

  return {
    metrics: m,
    backswingMs: timingOk ? Math.round(back) : null,
    downswingMs: timingOk ? Math.round(down) : null,
    measurements,
  };
}
