import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { packFrames, poseAtTime, containRect, lineAngle, BLAZE_NAMES, SKELETON } from "@/lib/swingReplay";
import {
  wipeAll, saveSwing, saveSwingClip, getSwingClip, swingClipIds, deleteSwing, exportBackup, MAX_CLIPS,
  type SwingMeasurement,
} from "@/lib/db";
import type { PoseFrame } from "@/lib/swingPhases";

const frame = (t: number, x: number, score = 0.9): PoseFrame => ({
  t,
  keypoints: BLAZE_NAMES.map((name, i) => ({ name, x: x + i, y: 100 + i, score })),
});

describe("packFrames", () => {
  it("keeps every point's x, y and score, in model order", () => {
    const [p] = packFrames([frame(33.4, 10)]);
    expect(p.t).toBe(33);
    expect(p.k).toHaveLength(33 * 3);
    expect(p.k.slice(0, 3)).toEqual([10, 100, 0.9]); // nose
    expect(p.k.slice(11 * 3, 11 * 3 + 2)).toEqual([21, 111]); // left_shoulder
  });
});

describe("poseAtTime", () => {
  const packed = packFrames([frame(0, 0), frame(100, 50), frame(400, 80)]);

  it("interpolates between the frames either side", () => {
    expect(poseAtTime(packed, 50)![0]).toBeCloseTo(25);
  });

  it("holds the nearest frame just outside the tracked stretch", () => {
    expect(poseAtTime(packed, -50)![0]).toBe(0);
    expect(poseAtTime(packed, 450)![0]).toBe(80);
  });

  it("draws nothing far from any tracked frame", () => {
    expect(poseAtTime(packed, -500)).toBeNull();
    expect(poseAtTime(packed, 250)).toBeNull(); // the middle of a 300ms gap
    expect(poseAtTime(packed, 380)![0]).toBe(80); // near the far side of it
  });

  it("drops a point that was unclear in either frame", () => {
    const p = packFrames([frame(0, 0), frame(100, 50, 0.2)]);
    expect(poseAtTime(p, 50)![2]).toBe(0);
  });

  it("every bone joins two real points", () => {
    for (const [a, b] of SKELETON) {
      expect(a).toBeGreaterThanOrEqual(0);
      expect(b).toBeLessThan(33);
    }
  });
});

describe("containRect", () => {
  it("letterboxes a portrait video in a wider box", () => {
    const r = containRect(400, 400, 720, 1280);
    expect(r.h).toBe(400);
    expect(r.w).toBeCloseTo(225);
    expect(r.x).toBeCloseTo(87.5);
    expect(r.y).toBe(0);
  });
});

describe("lineAngle", () => {
  it("reads 0–90° against the horizontal either way round", () => {
    expect(lineAngle({ x: 0, y: 0 }, { x: 10, y: 0 })).toBe(0);
    expect(lineAngle({ x: 0, y: 0 }, { x: 10, y: -10 })).toBe(45);
    expect(lineAngle({ x: 10, y: 0 }, { x: 0, y: 10 })).toBe(45);
    expect(lineAngle({ x: 0, y: 0 }, { x: 0, y: 10 })).toBe(90);
  });
});

describe("swing clips", () => {
  beforeEach(async () => { await wipeAll(); });
  const m: SwingMeasurement = { spineTiltDeg: 0, shoulderTurnDeg: 0, hipTurnDeg: 0, thumbnailDataUrl: "" };
  const swing = (id: string, createdAt: number) =>
    saveSwing({ id, date: "2026-12-10", createdAt, measurements: { address: m, top: m, impact: m, finish: m }, v: 2 });
  const clip = (id: string, createdAt: number) =>
    saveSwingClip({ id, blob: new Blob(["x"]), frames: [{ t: 0, k: [1, 2, 0.9] }], createdAt });

  it("keeps only the newest clips", async () => {
    for (let i = 0; i < MAX_CLIPS + 3; i++) await clip(`c${i}`, i);
    const ids = await swingClipIds();
    expect(ids.size).toBe(MAX_CLIPS);
    expect(ids.has("c0")).toBe(false);
    expect(ids.has(`c${MAX_CLIPS + 2}`)).toBe(true);
  });

  it("deleting a swing deletes its video", async () => {
    await swing("s1", 1);
    await clip("s1", 1);
    await deleteSwing("s1");
    expect(await getSwingClip("s1")).toBeUndefined();
  });

  it("never puts videos in a backup", async () => {
    await swing("s1", 1);
    await clip("s1", 1);
    const json = await exportBackup();
    expect(json).not.toContain("swingClips");
    expect(JSON.parse(json).swings).toHaveLength(1);
  });
});
