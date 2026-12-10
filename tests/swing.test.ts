import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import type { Keypoint } from "@tensorflow-models/pose-detection";
import { detectPhases, smoothFrames, type PoseFrame } from "@/lib/swingPhases";
import { measureSwing, turnFrom, ballDirDownLine, downswingSequence } from "@/lib/swingMetrics";
import { detectPositions, P_KEYS } from "@/lib/swingPositions";
import { importBackup, allSwings } from "@/lib/db";

// A simulated golfer, so the phase finder and the measurements can be checked
// against known answers. World units are metres (x right, y down, z away from
// the camera); the "camera" projects straight on at 400 px per metre.
const PX = 400, CX = 500, CY = 600;

type Pose = {
  shoulderYaw: number; // degrees from address
  hipYaw: number;
  hands: { x: number; y: number }; // metres, relative to the hip centre at address
  hipShift: number; // metres along x
  lean: number; // spine lean in the picture, degrees, + = toward picture left
  head: { dx: number; dy: number };
  tilt?: number; // shoulder tilt, degrees, + = lead (left) shoulder lower
};

const rad = (d: number) => (d * Math.PI) / 180;

function frameFor(p: Pose, t: number, opts: { flip?: boolean } = {}): PoseFrame {
  const pts: Record<string, { x: number; y: number; z: number }> = {};
  const hip = { x: p.hipShift, y: 0, z: 0 };
  const sh = { x: hip.x - 0.5 * Math.sin(rad(p.lean)), y: -0.5 * Math.cos(rad(p.lean)), z: 0 };
  // right-hander facing the camera: their left side is on the picture's right
  const put = (c: typeof hip, w: number, yawDeg: number, part: string) => {
    const dx = w * Math.cos(rad(yawDeg)), dz = w * Math.sin(rad(yawDeg));
    pts[`left_${part}`] = { x: c.x + dx, y: c.y, z: c.z + dz };
    pts[`right_${part}`] = { x: c.x - dx, y: c.y, z: c.z - dz };
  };
  put(sh, 0.2, p.shoulderYaw, "shoulder");
  const dy = 0.2 * Math.sin(rad(p.tilt ?? 0));
  pts.left_shoulder.y += dy;
  pts.right_shoulder.y -= dy;
  put(hip, 0.15, p.hipYaw, "hip");
  for (const side of ["left", "right"] as const) {
    const s = pts[`${side}_shoulder`];
    const w = { x: p.hands.x + (side === "left" ? 0.02 : -0.02), y: p.hands.y, z: -0.3 };
    pts[`${side}_wrist`] = w;
    pts[`${side}_elbow`] = { x: (s.x + w.x) / 2, y: (s.y + w.y) / 2, z: (s.z + w.z) / 2 };
    pts[`${side}_ankle`] = { x: (side === "left" ? 0.2 : -0.2), y: 0.9, z: 0 };
    pts[`${side}_heel`] = { x: (side === "left" ? 0.2 : -0.2), y: 0.95, z: 0.05 };
    pts[`${side}_foot_index`] = { x: (side === "left" ? 0.22 : -0.22), y: 0.95, z: -0.15 };
  }
  pts.nose = { x: sh.x + p.head.dx, y: sh.y - 0.25 + p.head.dy, z: -0.1 };

  const flip = opts.flip ? -1 : 1;
  const keypoints: Keypoint[] = [];
  const keypoints3D: Keypoint[] = [];
  // a mirrored clip is a left-hander: their left side is where the
  // right-hander's right was, so the names swap as well as the x
  const named = (n: string) => !opts.flip ? n
    : n.startsWith("left_") ? n.replace("left_", "right_") : n.startsWith("right_") ? n.replace("right_", "left_") : n;
  for (const [raw, q] of Object.entries(pts)) {
    const name = named(raw);
    keypoints.push({ name, x: CX + flip * q.x * PX, y: CY + q.y * PX, score: 0.9 });
    keypoints3D.push({ name, x: flip * q.x, y: q.y, z: q.z, score: 0.9 });
  }
  return { keypoints, keypoints3D, t, h: 1200 };
}

const ease = (u: number) => (1 - Math.cos(Math.PI * Math.min(1, Math.max(0, u)))) / 2;
const lerp = (a: number, b: number, u: number) => a + (b - a) * u;

// Address 0–1000ms, backswing 1000–1900, downswing 1900–2200 (3:1 tempo),
// follow-through to 2700, then hold.
const ADDRESS: Pose = { shoulderYaw: 0, hipYaw: 0, hands: { x: 0, y: 0.2 }, hipShift: 0, lean: 8, head: { dx: 0, dy: 0 } };
const TOP: Pose = { shoulderYaw: 90, hipYaw: 45, hands: { x: -0.4, y: -0.6 }, hipShift: -0.03, lean: 10, head: { dx: -0.02, dy: 0 }, tilt: 35 };
const IMPACT: Pose = { shoulderYaw: -20, hipYaw: -40, hands: { x: 0.05, y: 0.2 }, hipShift: 0.05, lean: 25, head: { dx: -0.05, dy: 0.03 } };
const FINISH: Pose = { shoulderYaw: -100, hipYaw: -80, hands: { x: 0.4, y: -0.65 }, hipShift: 0.12, lean: 5, head: { dx: 0.05, dy: 0 } };

function mix(a: Pose, b: Pose, u: number): Pose {
  return {
    shoulderYaw: lerp(a.shoulderYaw, b.shoulderYaw, u),
    hipYaw: lerp(a.hipYaw, b.hipYaw, u),
    hands: { x: lerp(a.hands.x, b.hands.x, u), y: lerp(a.hands.y, b.hands.y, u) },
    hipShift: lerp(a.hipShift, b.hipShift, u),
    lean: lerp(a.lean, b.lean, u),
    head: { dx: lerp(a.head.dx, b.head.dx, u), dy: lerp(a.head.dy, b.head.dy, u) },
    tilt: lerp(a.tilt ?? 0, b.tilt ?? 0, u),
  };
}

function poseAt(t: number): Pose {
  if (t <= 1000) return ADDRESS;
  if (t <= 1900) return mix(ADDRESS, TOP, ease((t - 1000) / 900));
  if (t <= 2200) { const u = (t - 1900) / 300; return mix(TOP, IMPACT, u * u); } // accelerating
  if (t <= 2700) return mix(IMPACT, FINISH, Math.sin(((t - 2200) / 500) * (Math.PI / 2)));
  return FINISH;
}

function clip(opts: { flip?: boolean } = {}): PoseFrame[] {
  const ts = new Set<number>();
  for (let t = 0; t < 4000; t += 50) ts.add(t); // coarse pass
  for (let t = 1780; t <= 2400; t += 1000 / 60) ts.add(Math.round(t)); // dense pass
  return [...ts].sort((a, b) => a - b).map((t) => frameFor(poseAt(t), t, opts));
}

const THUMBS = { address: "", top: "", impact: "", finish: "" };
const near = (frames: PoseFrame[], i: number) => frames[i].t;

describe("detectPhases", () => {
  it("finds address, top, impact and finish from the hands", () => {
    const frames = smoothFrames(clip());
    const p = detectPhases(frames)!;
    expect(p).not.toBeNull();
    expect(near(frames, p.top)).toBeGreaterThanOrEqual(1850);
    expect(near(frames, p.top)).toBeLessThanOrEqual(1950);
    expect(Math.abs(near(frames, p.impact) - 2200)).toBeLessThanOrEqual(20);
    expect(near(frames, p.takeaway)).toBeGreaterThanOrEqual(1000);
    expect(near(frames, p.takeaway)).toBeLessThanOrEqual(1150);
    expect(near(frames, p.finish)).toBeGreaterThanOrEqual(2650);
  });

  it("doesn't mistake a high finish for the top", () => {
    // finish hands higher than at the top
    const frames = smoothFrames(clip());
    const p = detectPhases(frames)!;
    expect(near(frames, p.top)).toBeLessThan(2000);
  });

  it("returns null when nothing swings", () => {
    const still = Array.from({ length: 60 }, (_, i) => frameFor(ADDRESS, i * 50));
    expect(detectPhases(still)).toBeNull();
  });

  it("ignores a one-frame glitch once smoothed", () => {
    const frames = clip();
    const i = frames.findIndex((f) => f.t === 1500);
    // a wild wrist reading, higher than the real top
    frames[i] = { ...frames[i], keypoints: frames[i].keypoints.map((k) => k.name?.endsWith("wrist") ? { ...k, y: 0 } : k) };
    const s = smoothFrames(frames);
    const p = detectPhases(s)!;
    expect(near(s, p.top)).toBeGreaterThanOrEqual(1850);
  });
});

describe("measureSwing, face-on", () => {
  const frames = smoothFrames(clip());
  const p = detectPhases(frames)!;
  const r = measureSwing(frames, p, detectPositions(frames, p, "right"), "face", "right", THUMBS)!;

  it("measures real rotation, not the shoulder line's tilt", () => {
    expect(r.metrics.shoulderTurnTop).toBeGreaterThanOrEqual(85);
    expect(r.metrics.shoulderTurnTop).toBeLessThanOrEqual(92);
    expect(r.metrics.hipTurnTop).toBeGreaterThanOrEqual(42);
    expect(r.metrics.hipTurnTop).toBeLessThanOrEqual(47);
    expect(r.metrics.hipTurnImpact).toBeGreaterThanOrEqual(36);
    expect(r.metrics.hipTurnImpact).toBeLessThanOrEqual(42);
  });

  it("reads tempo near 3:1", () => {
    expect(r.metrics.tempo).toBeGreaterThanOrEqual(2.6);
    expect(r.metrics.tempo).toBeLessThanOrEqual(3.2);
  });

  it("measures sway, head movement and side bend in real units", () => {
    expect(r.metrics.hipSwayTop).toBe(3); // 3cm away from the target
    // the head rides on the spine: 5cm of its own, plus the hips' 5cm toward
    // the target, plus 14cm back from the extra side bend = 14cm back
    expect(r.metrics.headSwayImpact).toBe(-14);
    // 3cm of its own plus ~4cm lower from leaning 25° instead of 8°
    expect(r.metrics.headDropImpact).toBe(7);
    expect(r.metrics.sideBendImpact).toBeGreaterThanOrEqual(23);
    expect(r.metrics.sideBendImpact).toBeLessThanOrEqual(26);
    expect(r.metrics.leadArmTop).toBeGreaterThanOrEqual(178);
  });

  it("gives a left-hander the same numbers from a mirrored clip", () => {
    const m = smoothFrames(clip({ flip: true }));
    const lp = detectPhases(m)!;
    const lr = measureSwing(m, lp, detectPositions(m, lp, "left"), "face", "left", THUMBS)!;
    expect(lr.metrics.hipSwayTop).toBe(r.metrics.hipSwayTop);
    expect(lr.metrics.headSwayImpact).toBe(r.metrics.headSwayImpact);
    expect(lr.metrics.sideBendImpact).toBe(r.metrics.sideBendImpact);
    expect(lr.metrics.shoulderTurnTop).toBe(r.metrics.shoulderTurnTop);
  });

  it("leaves out what it can't see rather than guessing", () => {
    const blind = frames.map((f) => ({ ...f, keypoints: f.keypoints.map((k) => k.name === "nose" ? { ...k, score: 0.1 } : k) }));
    const b = measureSwing(blind, p, detectPositions(blind, p, "right"), "face", "right", THUMBS)!;
    expect(b.metrics.headSwayImpact).toBeUndefined();
    expect(b.metrics.headDropImpact).toBeUndefined();
    expect(b.metrics.shoulderTurnTop).toBe(r.metrics.shoulderTurnTop);
  });
});

describe("step 2: positions, coil, tilt, slide", () => {
  const frames = smoothFrames(clip());
  const p = detectPhases(frames)!;
  const pos = detectPositions(frames, p, "right");
  const r = measureSwing(frames, p, pos, "face", "right", THUMBS)!;

  it("finds all ten positions, in order", () => {
    const ts = P_KEYS.map((k) => (pos[k] == null ? null : frames[pos[k]!].t));
    expect(ts.every((t) => t != null)).toBe(true);
    for (let i = 1; i < ts.length; i++) expect(ts[i]!).toBeGreaterThanOrEqual(ts[i - 1]!);
  });

  it("puts the hip-height and arm-parallel positions where the body says", () => {
    const at = (k: keyof typeof pos) => poseAt(frames[pos[k]!].t);
    // hands at hip height (y = 0) for P2, P6, P8 — within a frame's travel
    for (const k of ["P2", "P6", "P8"] as const) expect(Math.abs(at(k).hands.y)).toBeLessThan(0.12);
    // lead arm level with the lead shoulder at P3 and P5
    for (const k of ["P3", "P5"] as const) {
      const f = frames[pos[k]!];
      const s3 = f.keypoints3D!.find((q) => q.name === "left_shoulder")!;
      const w3 = f.keypoints3D!.find((q) => q.name === "left_wrist")!;
      expect(Math.abs(w3.y - s3.y)).toBeLessThan(0.12);
    }
    expect(frames[pos.P3!].t).toBeLessThan(frames[pos.P4!].t);
    expect(frames[pos.P5!].t).toBeGreaterThan(frames[pos.P4!].t);
  });

  it("signs turn: back is positive, through toward the target is negative", () => {
    expect(r.positions.P4!.shoulders).toBeGreaterThan(80);
    expect(r.positions.P7!.hips).toBeLessThan(-30); // hips open at impact
    expect(r.positions.P10!.shoulders).toBeLessThan(-80);
  });

  it("measures X-factor, shoulder tilt and hip slide", () => {
    expect(r.metrics.xFactorTop).toBe(r.metrics.shoulderTurnTop! - r.metrics.hipTurnTop!);
    expect(r.metrics.xFactorTop).toBeGreaterThanOrEqual(40);
    expect(r.metrics.shoulderTiltTop).toBeGreaterThanOrEqual(30);
    expect(r.metrics.shoulderTiltTop).toBeLessThanOrEqual(40);
    expect(r.metrics.hipSlideImpact).toBe(5);
  });

  it("reports hips open at impact as a positive number", () => {
    expect(r.metrics.hipTurnImpact).toBeGreaterThanOrEqual(36);
  });
});

describe("downswing sequence", () => {
  // Each segment's turn follows an S-curve whose steepest point (its top
  // speed) is at the given time in a 300ms downswing.
  const sig = (x: number) => 1 / (1 + Math.exp(-x));
  function downswing(peaks: { hips: number; shoulders: number; arms: number }): PoseFrame[] {
    const out: PoseFrame[] = [];
    for (let t = 0; t <= 320; t += 1000 / 60) {
      const s = (c: number) => sig((t - c) / 25);
      out.push(frameFor({
        ...TOP,
        hipYaw: 45 - 85 * s(peaks.hips),
        shoulderYaw: 90 - 110 * s(peaks.shoulders),
        hands: { x: lerp(-0.4, 0.05, s(peaks.arms)), y: lerp(-0.6, 0.2, s(peaks.arms)) },
      }, Math.round(t)));
    }
    return out;
  }

  it("reads hips, shoulders, arms in a good swing", () => {
    const f = downswing({ hips: 90, shoulders: 160, arms: 230 });
    expect(downswingSequence(f, 0, f.length - 1, "left")).toEqual(["hips", "shoulders", "arms"]);
  });

  it("catches the shoulders starting first", () => {
    const f = downswing({ hips: 170, shoulders: 80, arms: 240 });
    expect(downswingSequence(f, 0, f.length - 1, "left")![0]).toBe("shoulders");
  });

  it("needs enough frames to say anything", () => {
    const f = downswing({ hips: 90, shoulders: 160, arms: 230 }).slice(0, 4);
    expect(downswingSequence(f, 0, 3, "left")).toBeNull();
  });
});

describe("swing geometry helpers", () => {
  it("turn wraps past 180 correctly", () => {
    const a = frameFor({ ...ADDRESS, shoulderYaw: 170 }, 0);
    const b = frameFor({ ...ADDRESS, shoulderYaw: -170 }, 0);
    expect(turnFrom(a, b, "shoulder")).toBe(20);
  });

  it("finds the ball side down the line from the feet", () => {
    // simulated down-the-line: toes point toward picture right
    const f = frameFor(ADDRESS, 0);
    f.keypoints = f.keypoints.map((k) =>
      k.name?.endsWith("foot_index") ? { ...k, x: k.x + 60 } : k.name?.endsWith("heel") ? { ...k, x: k.x - 20 } : k);
    expect(ballDirDownLine(f)).toBe(1);
  });
});

describe("backup import of v2 swings", () => {
  it("keeps the new fields and drops junk in them", async () => {
    const m = { spineTiltDeg: 5, shoulderTurnDeg: 90, hipTurnDeg: 45, thumbnailDataUrl: "" };
    await importBackup(JSON.stringify({
      app: "rangecard", version: 4, sessions: [],
      swings: [{
        id: "s1", date: "2026-12-01", createdAt: 1, updatedAt: 1,
        measurements: { address: m, top: m, impact: m, finish: m },
        v: 2, view: "face", hand: "left", backswingMs: 900, downswingMs: 300,
        metrics: { tempo: 3, shoulderTurnTop: 90, hipTurnTop: "lots", bogus: 5 },
        sequence: ["hips", "shoulders", "arms"],
      }],
    }));
    const [s] = await allSwings();
    expect(s.v).toBe(2);
    expect(s.view).toBe("face");
    expect(s.hand).toBe("left");
    expect(s.metrics).toEqual({ tempo: 3, shoulderTurnTop: 90 });
    expect(s.backswingMs).toBe(900);
    expect(s.sequence).toEqual(["hips", "shoulders", "arms"]);
  });
});
