import { describe, expect, it } from "vitest";
import { milestones, newForRound, parRun, records } from "@/lib/records";
import type { GameAttempt } from "@/lib/db";
import { hole, round, session } from "./helpers";

// 18 holes of par 4 with the given per-hole scores (one number repeats)
const card = (score: number | number[], extra: Partial<Parameters<typeof hole>[0]> = {}) =>
  Array.from({ length: 18 }, (_, i) => hole({ score: Array.isArray(score) ? score[i] : score, ...extra }));

describe("milestones", () => {
  it("shows reached score steps, then only the next one with the best so far", () => {
    const r = round(card(5), { date: "2026-10-01" }); // 90
    const ids = milestones([r], []).filter((m) => m.group === "scoring" && m.id.startsWith("break") || m.id === "par-or-better");
    expect(ids.map((m) => [m.id, !!m.done])).toEqual([["break-100", true], ["break-90", false]]);
    expect(ids[1].detail).toContain("Best so far: 90");
  });

  it("dates a milestone to the first round that reached it", () => {
    const a = round(card(5), { date: "2026-09-01" });
    const b = round(card([4, 4, 4, ...Array(15).fill(5)]), { date: "2026-10-01" }); // 87
    const c = round(card([4, 4, 4, ...Array(15).fill(5)]), { date: "2026-11-01" });
    const m = milestones([c, a, b], []).find((x) => x.id === "break-90")!;
    expect(m.done).toEqual({ date: "2026-10-01", ref: { kind: "round", id: b.id } });
  });

  it("only lists feats that happened", () => {
    const r = round(card([3, 4, 4, ...Array(15).fill(6)]));
    const feats = milestones([r], []).filter((m) => m.group === "round").map((m) => m.id);
    expect(feats).toContain("first-birdie");
    expect(feats).toContain("par-run-3");
    expect(feats).not.toContain("first-eagle");
  });

  it("counts sessions and balls with progress toward the next step", () => {
    const ss = Array.from({ length: 3 }, () => session({ putting: { in: 20, out: 30 } }));
    const ms = milestones([], ss);
    expect(ms.find((m) => m.id === "sessions-1")?.done).toBeTruthy();
    expect(ms.find((m) => m.id === "sessions-10")?.progress?.text).toBe("3 of 10");
    expect(ms.find((m) => m.id === "balls-1000")?.progress?.have).toBe(150);
  });

  it("marks the first pass and counts different drills passed", () => {
    const a = (gameId: string, score: number): GameAttempt =>
      ({ id: gameId + score, gameId, date: "2026-11-01", score, createdAt: 1, updatedAt: 1 });
    const ms = milestones([], [], [a("par-18", 7), a("par-18", 8), a("gate-drill", 2)]);
    expect(ms.find((m) => m.id === "game-pass")?.done).toBeTruthy();
    expect(ms.find((m) => m.id === "game-pass-5")?.progress?.text).toBe("1 of 5");
  });
});

describe("records", () => {
  it("keeps the earliest round on a tie", () => {
    const a = round(card(5), { date: "2026-09-01" });
    const b = round(card(5), { date: "2026-10-01" });
    expect(records([b, a], []).find((r) => r.id === "best-18")?.ref?.id).toBe(a.id);
  });

  it("finds the best nine inside an 18", () => {
    const r = round(card([...Array(9).fill(4), ...Array(9).fill(6)]));
    const nine = records([r], []).find((x) => x.id === "best-9")!;
    expect(nine.value).toBe("36");
    expect(nine.sub).toMatch(/^Front nine/);
  });

  it("needs 20 strikes before a solid-strike rate counts", () => {
    const small = session({ irons: { solid: 5, fat: 0, thin: 0 } });
    const big = session({ irons: { solid: 15, fat: 5, thin: 0 } });
    expect(records([], [small, big]).find((r) => r.id === "solid-strike")?.value).toBe("75% of 20");
  });

  it("parRun counts holes at par or better in a row", () => {
    expect(parRun(card([4, 3, 4, 5, 4, 4, 4, 4, ...Array(10).fill(6)]))).toBe(4);
  });
});

describe("newForRound", () => {
  it("names records this round set over earlier ones, not on the first round", () => {
    const a = round(card(5), { date: "2026-09-01" });
    expect(newForRound(a.id, [a]).records).toEqual([]);
    const b = round(card(4, { putts: 2 }), { date: "2026-10-01" });
    const n = newForRound(b.id, [a, b]);
    expect(n.records.map((r) => r.id)).toContain("best-18");
    expect(n.milestones.map((m) => m.id)).toEqual(expect.arrayContaining(["break-80", "par-or-better", "no-three-putts"]));
  });
});
