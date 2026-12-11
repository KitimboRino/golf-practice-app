import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import {
  parseIndex, formatIndex, formatStrokes, courseHandicap, playingHandicap, validRating, bandForIndex, ratingKey,
} from "@/lib/handicap";
import { playsAs, aimNote } from "@/lib/wind";
import { GAMES, gamesForArea, passed, gameById } from "@/lib/games";
import { exportBackup, importBackup, getMeta, setMeta, wipeAll, db } from "@/lib/db";

describe("handicap index input", () => {
  it("reads plus handicaps as negative and rejects nonsense", () => {
    expect(parseIndex("18.4")).toBe(18.4);
    expect(parseIndex("+1.2")).toBe(-1.2);
    expect(parseIndex("12,3")).toBe(12.3);
    expect(parseIndex("")).toBeNull();
    expect(parseIndex("60")).toBeNull();
    expect(parseIndex("abc")).toBeNull();
    expect(formatIndex(-1.2)).toBe("+1.2");
    expect(formatIndex(18)).toBe("18.0");
    expect(formatStrokes(-2)).toBe("+2");
  });
});

describe("course and playing handicap (WHS)", () => {
  const card = { rating: 71.2, slope: 128, par: 72 };

  it("matches the worked formula for 18 holes", () => {
    // 18.4 × 128/113 + (71.2 − 72) = 20.04 → 20
    expect(courseHandicap(18.4, card, 18)).toBe(20);
    expect(playingHandicap(18.4, card, 18, 95)).toBe(19);
    expect(playingHandicap(18.4, card, 18, 100)).toBe(20);
  });

  it("halves the index for nine holes", () => {
    // 18.4 / 2 × 125/113 + (35.4 − 36) = 9.58 → 10
    expect(courseHandicap(18.4, { rating: 35.4, slope: 125, par: 36 }, 9)).toBe(10);
  });

  it("gives strokes back for a plus handicap on a hard course", () => {
    expect(courseHandicap(-2, { rating: 73.5, slope: 135, par: 72 }, 18)).toBe(-1);
  });

  it("only accepts plausible ratings", () => {
    expect(validRating(card, 18)).toBe(true);
    expect(validRating({ ...card, slope: 200 }, 18)).toBe(false);
    expect(validRating(card, 9)).toBe(false); // an 18-hole rating on a nine
  });

  it("maps an index to the nearest benchmark band", () => {
    expect(bandForIndex(null)).toBeNull();
    expect(bandForIndex(-1)).toBe("scratch");
    expect(bandForIndex(9.9)).toBe("ten");
    expect(bandForIndex(15)).toBe("twenty");
  });
});

describe("wind", () => {
  it("adds 1% per mph into the wind and takes off half that downwind", () => {
    expect(playsAs(150, 10, "into")).toBe(165);
    expect(playsAs(150, 10, "helping")).toBe(143);
    expect(playsAs(150, 10, "halfInto")).toBe(161);
    expect(playsAs(150, 20, "across")).toBe(150);
  });

  it("only gives an aim note when there's a real crosswind", () => {
    expect(aimNote(10, "into")).toBeNull();
    expect(aimNote(5, "across")).toBeNull();
    expect(aimNote(10, "across")).toMatch(/a little/);
    expect(aimNote(20, "halfHelp")).toMatch(/well upwind/);
  });
});

describe("scored drills", () => {
  it("has unique ids and a pass mark inside every drill's range", () => {
    expect(new Set(GAMES.map((g) => g.id)).size).toBe(GAMES.length);
    GAMES.forEach((g) => {
      expect(g.target).toBeDefined();
      expect(g.target!).toBeGreaterThan(0);
      expect(g.target!).toBeLessThanOrEqual(g.attempts);
    });
  });

  it("lists drills by area and judges a pass at or over the mark", () => {
    expect(gamesForArea("irons").map((g) => g.id)).toEqual(["green-finder"]);
    expect(gamesForArea("putting").length).toBeGreaterThanOrEqual(4);
    const gate = gameById("gate-drill")!;
    expect(passed(gate, 7)).toBe(true);
    expect(passed(gate, 6)).toBe(false);
  });
});

describe("backing up the handicap settings", () => {
  beforeEach(async () => { await wipeAll(); await db.meta.clear(); });

  it("round-trips the index and course ratings, dropping bad ones", async () => {
    await setMeta("handicapIndex", -1.2);
    await setMeta("courseRatings", { [ratingKey("Uganda Golf Club", 18)]: { rating: 71.2, slope: 128, par: 72 } });
    const json = await exportBackup();
    await db.meta.clear();
    await importBackup(json);
    expect(await getMeta("handicapIndex")).toBe(-1.2);
    expect(await getMeta("courseRatings")).toEqual({ "uganda golf club|18": { rating: 71.2, slope: 128, par: 72 } });

    await db.meta.clear();
    await importBackup(JSON.stringify({
      sessions: [{ id: "x" }],
      settings: { handicapIndex: 99, courseRatings: { "a|18": { rating: 71, slope: 999, par: 72 }, "bad key": { rating: 71, slope: 120, par: 72 } } },
    }));
    expect(await getMeta("handicapIndex")).toBeUndefined();
    expect(await getMeta("courseRatings")).toBeUndefined();
  });
});
