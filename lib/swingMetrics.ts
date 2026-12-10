import type { SwingMeasurement, SwingPhase } from "./db";
import { kp, mid, type PhaseIndices, type PoseFrame } from "./swingPhases";
import type { Handedness, MetricKey, SeqPart, SwingView } from "./swingBaseline";
import { P_KEYS, type PKey, type Positions } from "./swingPositions";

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

// Turn from address with a direction: positive = turned back (the way the
// backswing goes), negative = turned through toward the target. `backSign`
// says which way "back" is for this golfer and camera; see backSignOf.
export function signedTurn(address: PoseFrame, at: PoseFrame, part: "shoulder" | "hip", backSign: number): number | null {
  const a = yaw(address, part), b = yaw(at, part);
  if (a == null || b == null) return null;
  return Math.round(wrap(b - a) * backSign);
}

// The shoulders' turn at the top is big and unambiguous, so its direction
// defines "back"; the hips are the fallback.
export function backSignOf(address: PoseFrame, top: PoseFrame): number | null {
  for (const part of ["shoulder", "hip"] as const) {
    const a = yaw(address, part), b = yaw(top, part);
    if (a != null && b != null && Math.abs(wrap(b - a)) > 5) return Math.sign(wrap(b - a));
  }
  return null;
}

// Shoulder line against the horizontal, positive when the lead shoulder is
// the lower one (y points down).
export function shoulderTilt(f: PoseFrame, lead: Side): number | null {
  const l = kp3(f, `${lead}_shoulder`), t = kp3(f, `${lead === "left" ? "right" : "left"}_shoulder`);
  if (!l || !t) return null;
  return Math.round(deg(Math.atan2(l.y - t.y, Math.hypot(l.x - t.x, l.z - t.z))));
}

// Which segment reaches its top rotational speed first in the downswing.
// Hips and shoulders: rate of turn seen from above. Arms: rate the lead
// arm's direction changes. Needs the dense frames between top and impact;
// null when too few of them were readable.
export function downswingSequence(frames: PoseFrame[], top: number, impact: number, lead: Side): SeqPart[] | null {
  const idx: number[] = [];
  for (let i = top; i <= Math.min(impact + 2, frames.length - 1); i++) idx.push(i);
  if (idx.length < 6) return null;
  const armDir = (f: PoseFrame) => {
    const s = kp3(f, `${lead}_shoulder`), w = kp3(f, `${lead}_wrist`);
    if (!s || !w) return null;
    const v = { x: w.x - s.x, y: w.y - s.y, z: w.z - s.z };
    const n = Math.hypot(v.x, v.y, v.z);
    return n > 0 ? { x: v.x / n, y: v.y / n, z: v.z / n } : null;
  };
  const peakT = (rate: (a: PoseFrame, b: PoseFrame) => number | null): number | null => {
    let best = -1, bestT: number | null = null, n = 0;
    for (let k = 1; k < idx.length; k++) {
      const a = frames[idx[k - 1]], b = frames[idx[k]];
      const dt = (b.t - a.t) / 1000;
      if (dt <= 0) continue;
      const r = rate(a, b);
      if (r == null) continue;
      n++;
      if (r / dt > best) { best = r / dt; bestT = (a.t + b.t) / 2; }
    }
    return n >= 4 ? bestT : null;
  };
  const yawRate = (part: "shoulder" | "hip") => (a: PoseFrame, b: PoseFrame) => {
    const ya = yaw(a, part), yb = yaw(b, part);
    return ya == null || yb == null ? null : Math.abs(wrap(yb - ya));
  };
  const hips = peakT(yawRate("hip"));
  const shoulders = peakT(yawRate("shoulder"));
  const arms = peakT((a, b) => {
    const u = armDir(a), v = armDir(b);
    if (!u || !v) return null;
    return deg(Math.acos(Math.max(-1, Math.min(1, u.x * v.x + u.y * v.y + u.z * v.z))));
  });
  if (hips == null || shoulders == null || arms == null) return null;
  const order: [SeqPart, number][] = [["hips", hips], ["shoulders", shoulders], ["arms", arms]];
  // stable sort keeps hips → shoulders → arms when two peaks share a frame
  return order.sort((a, b) => a[1] - b[1]).map(([k]) => k);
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

// Turn at each P position, signed (see signedTurn), for the position strip.
export type PositionReading = { t: number; shoulders: number | null; hips: number | null };

export type SwingAnalysis = {
  metrics: SwingMetrics;
  positions: Partial<Record<PKey, PositionReading>>;
  sequence: SeqPart[] | null;
  backswingMs: number | null;
  downswingMs: number | null;
  measurements: Record<SwingPhase, SwingMeasurement>;
};

const PHASES: SwingPhase[] = ["address", "top", "impact", "finish"];

export function measureSwing(
  frames: PoseFrame[],
  phases: PhaseIndices,
  positions: Positions,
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
  const backMs = frames[phases.top].t - frames[phases.takeaway].t;
  const downMs = frames[phases.impact].t - frames[phases.top].t;
  const timingOk = backMs >= 300 && backMs <= 2500 && downMs >= 100 && downMs <= 700;
  if (timingOk) put("tempo", round1(backMs / downMs));

  // rotation
  const back = backSignOf(addr, at.top);
  const st = (f: PoseFrame, part: "shoulder" | "hip") => (back == null ? null : signedTurn(addr, f, part, back));
  const shTop = st(at.top, "shoulder"), hipTop = st(at.top, "hip");
  put("shoulderTurnTop", shTop);
  put("hipTurnTop", hipTop);
  if (shTop != null && hipTop != null) put("xFactorTop", shTop - hipTop);
  const hipImp = st(at.impact, "hip");
  put("hipTurnImpact", hipImp == null ? null : -hipImp); // open = turned through
  put("leadArmTop", leadArmAngle(at.top, lead));
  put("shoulderTiltTop", shoulderTilt(at.top, lead));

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
      const hI = hips(at.impact);
      if (hA && hI) put("hipSlideImpact", cm((hI.x - hA.x) * toTarget));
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

  const readings: Partial<Record<PKey, PositionReading>> = {};
  for (const k of P_KEYS) {
    const i = positions[k];
    if (i == null) continue;
    readings[k] = { t: frames[i].t, shoulders: st(frames[i], "shoulder"), hips: st(frames[i], "hip") };
  }

  const measurements = {} as Record<SwingPhase, SwingMeasurement>;
  for (const p of PHASES) {
    measurements[p] = {
      spineTiltDeg: spineByPhase[p] ?? 0,
      shoulderTurnDeg: p === "address" ? 0 : Math.abs(st(at[p], "shoulder") ?? 0),
      hipTurnDeg: p === "address" ? 0 : Math.abs(st(at[p], "hip") ?? 0),
      thumbnailDataUrl: thumbnails[p],
    };
  }

  return {
    metrics: m,
    positions: readings,
    sequence: downswingSequence(frames, phases.top, phases.impact, lead),
    backswingMs: timingOk ? Math.round(backMs) : null,
    downswingMs: timingOk ? Math.round(downMs) : null,
    measurements,
  };
}
