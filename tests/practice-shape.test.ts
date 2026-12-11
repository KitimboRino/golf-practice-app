import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { leakReport, type LeakReport } from "@/lib/round";
import { practiceSplit, splitTargets, BASE_SPLIT, MIN_SHARE } from "@/lib/practiceSplit";
import {
  pressurePass, pressurePassed, courseResult, courseMarks, nextMark, COURSE_SHOTS, COURSE_HOLES,
} from "@/lib/sessionShape";
import { allSessions, importBackup, wipeAll } from "@/lib/db";
import { hole, round } from "./helpers";

const sum = (s: ReturnType<typeof practiceSplit>) => s.rows.reduce((n, r) => n + r.share, 0);

describe("practice split", () => {
  it("uses the standard split with no rounds", () => {
    const s = practiceSplit(null);
    expect(s.shifted).toBe(false);
    expect(Object.fromEntries(s.rows.map((r) => [r.area, r.share]))).toEqual(BASE_SPLIT);
    expect(sum(s)).toBe(100);
  });

  it("moves balls toward a leak and keeps the total at 100", () => {
    // greens at 0% against a 10 handicap's 32%: approach is a big leak
    const holes = Array.from({ length: 9 }, () => hole({ par: 4, score: 5, gir: false, upAndDown: true, fairwayHit: true, putts: 1 }));
    const s = practiceSplit(leakReport([round(holes)], "ten"));
    const irons = s.rows.find((r) => r.area === "irons")!;
    expect(s.shifted).toBe(true);
    expect(s.topLeak).toBe("Approach");
    expect(irons.share).toBeGreaterThan(BASE_SPLIT.irons);
    expect(irons.share - BASE_SPLIT.irons).toBeLessThanOrEqual(20);
    expect(sum(s)).toBe(100);
    s.rows.forEach((r) => {
      expect(r.share % 5).toBe(0);
      expect(r.share).toBeGreaterThanOrEqual(MIN_SHARE);
    });
  });

  it("leaves the split alone when every area leaks", () => {
    const fake = {
      categories: (["driving", "approach", "shortGame", "putting"] as const).map((key) => ({
        key, status: "below", costPerRound: 2,
        areas: key === "driving" ? ["driving"] : key === "approach" ? ["irons"] : key === "putting" ? ["putting"] : ["chipping", "pitching"],
        label: key,
      })),
    } as unknown as LeakReport;
    expect(practiceSplit(fake).shifted).toBe(false);
  });

  it("turns shares into ball targets", () => {
    const t = splitTargets(practiceSplit(null));
    expect(t).toEqual({ putting: 15, irons: 13, pitching: 10, chipping: 8, driving: 5 });
  });
});

describe("pressure set", () => {
  it("sets the pass mark from the practice block once there's enough of it", () => {
    expect(pressurePass(2, 4)).toEqual({ pass: 6, fromPractice: false });
    expect(pressurePass(7, 10)).toEqual({ pass: 7, fromPractice: true });
    expect(pressurePass(10, 10).pass).toBe(9);   // never a perfect-only test
    expect(pressurePass(0, 8).pass).toBe(3);     // never a gift either
  });

  it("only passes a finished set at or over the mark", () => {
    expect(pressurePassed({ area: "putting", made: 7, of: 10, pass: 7 })).toBe(true);
    expect(pressurePassed({ area: "putting", made: 6, of: 10, pass: 7 })).toBe(false);
    expect(pressurePassed({ area: "putting", made: 7, of: 8, pass: 7 })).toBe(false);
  });
});

describe("range round", () => {
  it("is nine holes and eighteen shots", () => {
    expect(COURSE_HOLES).toHaveLength(9);
    expect(COURSE_SHOTS).toBe(18);
  });

  it("cycles a shot through hit, miss and clear", () => {
    expect(nextMark(null)).toBe("hit");
    expect(nextMark("hit")).toBe("miss");
    expect(nextMark("miss")).toBeNull();
  });

  it("scores the shots played and rebuilds marks from a saved result", () => {
    const marks = courseMarks({ hit: 3, of: 5 });
    expect(marks).toHaveLength(18);
    expect(courseResult(marks)).toEqual({ hit: 3, of: 5 });
    expect(courseMarks(undefined).every((m) => m === null)).toBe(true);
  });
});

describe("importing the test blocks", () => {
  beforeEach(async () => { await wipeAll(); });

  it("keeps valid results and clamps or drops bad ones", async () => {
    await importBackup(JSON.stringify({
      sessions: [
        { id: "a", date: "2026-12-01", pressure: { area: "putting", made: 7, of: 10, pass: 6 }, course: { hit: 9, of: 18 } },
        { id: "b", date: "2026-12-01", pressure: { area: "bowling", made: 7, of: 10, pass: 6 }, course: { hit: 40, of: 99 } },
      ],
    }));
    const byId = Object.fromEntries((await allSessions()).map((s) => [s.id, s]));
    expect(byId.a.pressure).toEqual({ area: "putting", made: 7, of: 10, pass: 6 });
    expect(byId.a.course).toEqual({ hit: 9, of: 18 });
    expect(byId.b.pressure).toBeUndefined();
    expect(byId.b.course).toEqual({ hit: 18, of: 18 });
  });
});
