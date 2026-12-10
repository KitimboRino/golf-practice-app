import { kp, mid, type PhaseIndices, type PoseFrame } from "./swingPhases";
import type { Handedness } from "./swingBaseline";

// The P1–P10 positions coaches use to break down a swing. Several are
// defined by the club ("shaft parallel to the ground"); the club isn't
// tracked here, so those are approximated from the body: shaft parallel ≈
// the hands passing hip height. The arm-parallel positions are measured
// directly. All of it uses BlazePose's 3D points, whose origin is the centre
// of the hips with y pointing down, so "hip height" is simply y = 0 and
// "arm parallel to the ground" is the wrist level with the shoulder,
// whichever angle the camera is at.

export type PKey = "P1" | "P2" | "P3" | "P4" | "P5" | "P6" | "P7" | "P8" | "P9" | "P10";
export const P_KEYS: PKey[] = ["P1", "P2", "P3", "P4", "P5", "P6", "P7", "P8", "P9", "P10"];

export const P_LABEL: Record<PKey, string> = {
  P1: "Address",
  P2: "Takeaway",
  P3: "Lead arm parallel",
  P4: "Top",
  P5: "Lead arm parallel",
  P6: "Delivery",
  P7: "Impact",
  P8: "Release",
  P9: "Trail arm parallel",
  P10: "Finish",
};

export const P_HINT: Record<PKey, string> = {
  P1: "Set up at the ball",
  P2: "Hands at hip height",
  P3: "Going back",
  P4: "End of the backswing",
  P5: "Coming down",
  P6: "Hands at hip height",
  P7: "Strike",
  P8: "Hands at hip height",
  P9: "Through",
  P10: "Held finish",
};

export type Positions = Record<PKey, number | null>; // frame index, or null if not seen

type Side = "left" | "right";

function p3(f: PoseFrame, name: string) {
  if (!kp(f.keypoints, name)) return undefined;
  const k = f.keypoints3D?.find((x) => x.name === name);
  return k && k.z != null ? k : undefined;
}

// hands' height relative to the hips: 3D if available, else the picture
// (scaled by torso length so the threshold means the same thing)
function handsHeight(f: PoseFrame): number | null {
  const l = p3(f, "left_wrist"), r = p3(f, "right_wrist");
  if (l && r) return (l.y + r.y) / 2;
  const l2 = kp(f.keypoints, "left_wrist"), r2 = kp(f.keypoints, "right_wrist");
  const lh = kp(f.keypoints, "left_hip"), rh = kp(f.keypoints, "right_hip");
  if (!l2 || !r2 || !lh || !rh) return null;
  return mid(l2, r2).y - mid(lh, rh).y;
}

// wrist height relative to its own shoulder; 0 = arm parallel to the ground
function armHeight(f: PoseFrame, side: Side): number | null {
  const s = p3(f, `${side}_shoulder`), w = p3(f, `${side}_wrist`);
  return s && w ? w.y - s.y : null;
}

// First frame in (from, to) where `value` crosses zero in the given
// direction ("up" = going from positive, below, to zero or less, above).
// Returns whichever of the two frames either side of the crossing is nearer.
function crossing(
  frames: PoseFrame[], from: number, to: number, value: (f: PoseFrame) => number | null, dir: "up" | "down",
): number | null {
  let prevI: number | null = null, prevV: number | null = null;
  for (let i = from; i <= to && i < frames.length; i++) {
    const v = value(frames[i]);
    if (v == null) continue;
    if (prevV != null && prevI != null) {
      const crossed = dir === "up" ? prevV > 0 && v <= 0 : prevV < 0 && v >= 0;
      if (crossed) return Math.abs(v) <= Math.abs(prevV) ? i : prevI;
    }
    prevI = i; prevV = v;
  }
  return null;
}

export function detectPositions(frames: PoseFrame[], ph: PhaseIndices, hand: Handedness): Positions {
  const lead: Side = hand === "right" ? "left" : "right";
  const trail: Side = lead === "left" ? "right" : "left";
  const hands = handsHeight;
  const leadArm = (f: PoseFrame) => armHeight(f, lead);
  const trailArm = (f: PoseFrame) => armHeight(f, trail);

  const P2 = crossing(frames, ph.takeaway, ph.top, hands, "up");
  const P3 = crossing(frames, P2 ?? ph.takeaway, ph.top, leadArm, "up");
  const P5 = crossing(frames, ph.top, ph.impact, leadArm, "down");
  const P6 = crossing(frames, P5 ?? ph.top, ph.impact, hands, "down");
  const P8 = crossing(frames, ph.impact, ph.finish, hands, "up");
  const P9 = crossing(frames, P8 ?? ph.impact, ph.finish, trailArm, "up");

  return {
    P1: ph.address, P2, P3, P4: ph.top, P5, P6, P7: ph.impact, P8, P9, P10: ph.finish,
  };
}
