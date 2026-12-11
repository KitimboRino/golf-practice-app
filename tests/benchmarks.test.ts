import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { roundStats, leakReport, benchFor } from "@/lib/round";
import { BANDS, bandForScoring } from "@/lib/benchmarks";
import { allRounds, importBackup, wipeAll } from "@/lib/db";
import { hole, round } from "./helpers";

describe("putts per green hit and first-putt distance", () => {
  it("counts putts only on greens hit that have putts logged", () => {
    const s = roundStats([
      hole({ gir: true, putts: 2, proximity: "10to30" }),
      hole({ gir: true, putts: 1, proximity: "in10" }),
      hole({ gir: true }),                    // no putts yet: out of putts per GIR
      hole({ gir: false, putts: 1 }),          // chip and one putt: not a green hit
    ]);
    expect(s.puttsGirOf).toBe(2);
    expect(s.puttsPerGir).toBe(1.5);
    expect(s.prox).toEqual({ in10: 1, "10to30": 1, out30: 0 });
    expect(s.proxOf).toBe(2);
  });

  it("ignores a stray distance on a missed green", () => {
    const s = roundStats([hole({ gir: false, proximity: "in10" })]);
    expect(s.proxOf).toBe(0);
    expect(s.puttsPerGir).toBeNull();
  });
});

describe("benchmark bands", () => {
  it("picks the band nearest the scoring average", () => {
    expect(bandForScoring(null)).toBeNull();
    expect(bandForScoring(3)).toBe("scratch");
    expect(bandForScoring(7.5)).toBe("ten");
    expect(bandForScoring(14)).toBe("ten");
    expect(bandForScoring(18.5)).toBe("twenty");
    expect(bandForScoring(30)).toBe("twenty");
  });

  it("turns a band into leak targets", () => {
    const b = benchFor("ten");
    expect(b.target).toEqual({ driving: 48, approach: 32, shortGame: 39, putting: 1.73 });
    expect(b.threePuttPer18).toBe(1.3);
  });

  it("scores the same greens differently by band", () => {
    // 25% of greens: under a 10-handicap's 32%, over a 20-handicap's 14%
    const holes = Array.from({ length: 8 }, (_, i) => hole({ par: 4, score: 5, gir: i < 2 }));
    const appr = (band: "ten" | "twenty") =>
      leakReport([round(holes)], band)!.categories.find((c) => c.key === "approach")!;
    expect(appr("ten").status).toBe("below");
    expect(appr("ten").target).toBe(BANDS.ten.gir);
    expect(appr("twenty").status).toBe("above");
  });

  it("reports the scoring band and pooled putting extras", () => {
    const r = leakReport([round(Array.from({ length: 9 }, () => hole({ par: 4, score: 5, gir: true, putts: 2, proximity: "out30" })))], "ten")!;
    expect(r.band).toBe("ten");
    expect(r.scoringBand).toBe("ten"); // +1 a hole is +18 a round, under the +18.5 cut-off
    expect(r.puttsPerGir).toBe(2);
    expect(r.prox.out30).toBe(9);
    const worse = leakReport([round(Array.from({ length: 9 }, () => hole({ par: 4, score: 6 })))])!;
    expect(worse.scoringBand).toBe("twenty"); // +2 a hole is +36 a round
  });
});

describe("putting verdict", () => {
  // 6 greens hit at 2.5 putts, 3 missed greens chipped to one putt: 1.67 putts
  // a hole looks fine, but the putter alone is losing shots
  const holes = [
    ...Array.from({ length: 6 }, (_, i) => hole({ par: 4, score: 5, gir: true, putts: i % 2 ? 3 : 2 })),
    ...Array.from({ length: 3 }, () => hole({ par: 4, score: 4, gir: false, upAndDown: true, putts: 0 })),
  ];
  const putting = (band: "ten" | null) => leakReport([round(holes)], band)!;

  it("reads greens hit once there are enough, with a band", () => {
    const r = putting("ten");
    const c = r.categories.find((x) => x.key === "putting")!;
    expect(r.puttingBasis).toBe("gir");
    expect(c.value).toBe(2.5);
    expect(c.target).toBe(BANDS.ten.puttsPerGir);
    expect(c.noun).toBe("putts per green hit");
    expect(c.status).toBe("below");
  });

  it("falls back to putts a hole without a band", () => {
    const r = putting(null);
    expect(r.puttingBasis).toBe("hole");
    expect(r.categories.find((x) => x.key === "putting")!.noun).toBe("putts a hole");
  });
});

describe("importing first-putt distance", () => {
  beforeEach(async () => { await wipeAll(); });

  it("keeps a valid distance on a green hit and drops anything else", async () => {
    await importBackup(JSON.stringify({
      rounds: [{
        id: "r", date: "2026-12-01", holes: 9, createdAt: 1, updatedAt: 1,
        holeData: [
          { par: 4, gir: true, proximity: "in10" },
          { par: 4, gir: false, proximity: "in10" },
          { par: 4, gir: true, proximity: "a mile" },
        ],
      }],
    }));
    const [r] = await allRounds();
    expect(r.holeData.map((h) => h.proximity)).toEqual([
      "in10", undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined,
    ]);
  });
});
