import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import {
  emptyMatrix, addCarry, undoCarry, toggleWedge, carryOf, startCarry, shots, gaps, nearestSwing,
  shotLabel, sanitizeMatrix, MAX_SAMPLES, type WedgeMatrix,
} from "@/lib/wedges";
import { exportBackup, importBackup, getMeta, setMeta, wipeAll, db } from "@/lib/db";

const fill = (entries: [string, number[]][]): WedgeMatrix =>
  entries.reduce((m, [k, ys]) => ys.reduce((mm, y) => addCarry(mm, k as never, y), m), emptyMatrix());

describe("logging carries", () => {
  it("shows the middle of the last five balls", () => {
    expect(carryOf([70, 72, 40])).toBe(70);       // one fat strike doesn't drag it down
    expect(carryOf([70, 74])).toBe(72);
    expect(carryOf(undefined)).toBeNull();
    let m = emptyMatrix();
    for (const y of [60, 61, 62, 63, 64, 65, 66]) m = addCarry(m, "sw.h", y);
    expect(m.carries["sw.h"]).toHaveLength(MAX_SAMPLES);
    expect(m.carries["sw.h"]![0]).toBe(62);
  });

  it("undoes the last ball and empties the box after the last one", () => {
    let m = fill([["gw.t", [80, 84]]]);
    m = undoCarry(m, "gw.t");
    expect(m.carries["gw.t"]).toEqual([80]);
    m = undoCarry(m, "gw.t");
    expect(m.carries["gw.t"]).toBeUndefined();
  });

  it("keeps at least one wedge in the bag", () => {
    let m = emptyMatrix();
    for (const w of ["pw", "gw", "sw"] as const) m = toggleWedge(m, w);
    expect(m.bag).toEqual(["lw"]);
    expect(toggleWedge(m, "lw")).toBe(m);
    expect(toggleWedge(m, "pw").bag).toEqual(["pw", "lw"]);
  });

  it("starts the stepper from your own full carry when it can", () => {
    const m = fill([["sw.f", [90]]]);
    expect(startCarry(m, "sw", "f")).toBe(90);
    expect(startCarry(m, "sw", "h")).toBe(55);     // 90 × 0.62 → nearest 5
    expect(startCarry(emptyMatrix(), "pw", "f")).toBe(110);
  });
});

describe("the ladder", () => {
  const m = fill([["pw.f", [110]], ["pw.t", [92]], ["sw.f", [80]], ["sw.h", [50]], ["lw.q", [20]]]);

  it("sorts swings by carry and finds holes over 12 yd from 30 up", () => {
    expect(shots(m).map((s) => s.carry)).toEqual([20, 50, 80, 92, 110]);
    // 20→50 starts at the 30 yd floor; 80→92 and 92→110 under/over the limit
    expect(gaps(m)).toEqual([{ from: 30, to: 50 }, { from: 50, to: 80 }, { from: 92, to: 110 }]);
  });

  it("ignores wedges taken out of the bag", () => {
    expect(shots(toggleWedge(m, "lw")).some((s) => s.wedge === "lw")).toBe(false);
  });

  it("names the nearest swing only when it's close", () => {
    const s = nearestSwing(m, 85)!;
    expect(shotLabel(s)).toBe("SW Full");
    expect(nearestSwing(m, 65)).toBeNull();
  });
});

describe("stored and imported matrices", () => {
  beforeEach(async () => { await wipeAll(); await db.meta.clear(); });

  it("drops bad cells and values", () => {
    expect(sanitizeMatrix(null)).toBeNull();
    expect(sanitizeMatrix({ bag: ["xx"], carries: { "xx.f": [80] } })).toBeNull();
    expect(sanitizeMatrix({ bag: ["sw", "pw"], carries: { "sw.h": [60, -3, "a", 999, 61.6], "sw.z": [10] } }))
      .toEqual({ bag: ["pw", "sw"], carries: { "sw.h": [60, 62] } });
  });

  it("round-trips through a backup", async () => {
    const m = fill([["gw.h", [66, 70]]]);
    await setMeta("wedgeMatrix", m);
    const json = await exportBackup();
    await db.meta.clear();
    await importBackup(json);
    expect(await getMeta("wedgeMatrix")).toEqual(m);
  });
});
