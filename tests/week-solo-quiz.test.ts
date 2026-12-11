import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import {
  weekStart, weekDates, weekProgress, weekLine, addGym, removeGym, templateName,
  sanitizeTemplate, sanitizeGymLog, TEMPLATES,
} from "@/lib/week";
import { dealCourse, seedFor, pointsFor, tally, pressureLine, SOLO_HOLES } from "@/lib/soloRound";
import { gameById, passed } from "@/lib/games";
import { QUIZ, quizEstimate, quizReport, quizDone, quizLeads, sanitizeQuiz, type QuizAnswers } from "@/lib/shotQuiz";
import { practiceSplit } from "@/lib/practiceSplit";
import { exportBackup, importBackup, getMeta, setMeta, wipeAll, db } from "@/lib/db";

// Wednesday 10 Dec 2025, local time
const WED = new Date(2025, 11, 10, 15, 0);

describe("weekly template", () => {
  it("runs weeks Monday to Sunday", () => {
    expect(weekStart(WED)).toBe("2025-12-08");
    expect(weekStart(new Date(2025, 11, 14))).toBe("2025-12-08"); // Sunday
    expect(weekStart(new Date(2025, 11, 15))).toBe("2025-12-15"); // Monday
    expect(weekDates(WED)).toEqual(["2025-12-08", "2025-12-09", "2025-12-10", "2025-12-11", "2025-12-12", "2025-12-13", "2025-12-14"]);
  });

  it("counts only this week's rounds, sessions and gym visits", () => {
    const p = weekProgress({ rounds: 2, practice: 2, gym: 2 }, {
      rounds: [{ date: "2025-12-07" }, { date: "2025-12-09" }],
      sessions: [{ date: "2025-12-08" }, { date: "2025-12-10" }, { date: "2025-12-10" }],
      gym: ["2025-12-01", "2025-12-10"],
    }, WED);
    expect(p.rounds).toEqual({ done: 1, of: 2 });
    expect(p.practice).toEqual({ done: 3, of: 2 });
    expect(p.gym).toEqual({ done: 1, of: 2 });
    expect(p.daysLeft).toBe(4);
    expect(p.allDone).toBe(false);
    expect(weekLine(p)).toBe("1 round and 1 gym session to go, 5 days left.");
  });

  it("says when the rest of the week won't fit", () => {
    const sun = new Date(2025, 11, 14);
    const p = weekProgress({ rounds: 2, practice: 3, gym: 0 }, { rounds: [], sessions: [], gym: [] }, sun);
    expect(weekLine(p)).toBe("Last day: 2 rounds and 3 practice sessions still to go.");
    const sat = weekProgress({ rounds: 2, practice: 3, gym: 0 }, { rounds: [], sessions: [], gym: [] }, new Date(2025, 11, 13));
    expect(weekLine(sat)).toMatch(/Double up or drop one/);
  });

  it("counts a day of practice games as one session, unless a range session covers it", () => {
    const p = weekProgress({ rounds: 0, practice: 3, gym: 0 }, {
      rounds: [], gym: [],
      sessions: [{ date: "2025-12-08" }],
      games: [{ date: "2025-12-08" }, { date: "2025-12-09" }, { date: "2025-12-09" }, { date: "2025-12-01" }],
    }, WED);
    expect(p.practice).toEqual({ done: 2, of: 3 });
  });

  it("logs and undoes today's gym session", () => {
    const log = addGym(["2025-12-01"], "2025-12-10");
    expect(log).toEqual(["2025-12-01", "2025-12-10"]);
    expect(removeGym(log, "2025-12-10")).toEqual(["2025-12-01"]);
    expect(removeGym(log, "2025-12-11")).toBe(log);
  });

  it("names templates and rejects bad ones", () => {
    expect(templateName(TEMPLATES[0].t)).toBe("Balanced");
    expect(templateName({ rounds: 5, practice: 0, gym: 0 })).toBe("Your own");
    expect(sanitizeTemplate({ rounds: 0, practice: 0, gym: 0 })).toBeNull();
    expect(sanitizeTemplate({ rounds: 9, practice: 1, gym: 1 })).toBeNull();
    expect(sanitizeGymLog(["2025-12-10", "nope", 3])).toEqual(["2025-12-10"]);
  });
});

describe("solo nine", () => {
  it("deals the same course from the same seed, and a mix of shots", () => {
    const a = dealCourse(seedFor("2025-12-10"));
    expect(a).toEqual(dealCourse(seedFor("2025-12-10")));
    expect(a).not.toEqual(dealCourse(seedFor("2025-12-10", 1)));
    expect(a).toHaveLength(SOLO_HOLES);
    expect(a.filter((s) => s.shot === "Bunker").length).toBeGreaterThanOrEqual(2);
    a.forEach((s) => expect(s.paces).toBeGreaterThanOrEqual(4));
  });

  it("scores Stableford points at par 2", () => {
    expect([1, 2, 3, 4, 6].map(pointsFor)).toEqual([3, 2, 1, 0, 0]);
    expect(tally([2, 3, 1, null, null, null, null, null, null])).toEqual({ played: 3, strokes: 6, points: 6, toPar: 0 });
    const g = gameById("solo-nine")!;
    expect(g.play).toBe("round");
    expect(passed(g, 18)).toBe(true);
  });

  it("puts the pressure on with what the rest of the round needs", () => {
    const t = tally([2, 2, 2, 2, 2, null, null, null, null]); // 10 points, 4 to play
    expect(pressureLine(t, 17)).toBe("8 points from 4 holes beats your 17: pars will do it.");
    expect(pressureLine(t, 13)).toBe("4 points from 4 holes beats your 13: bogeys will do it.");
    expect(pressureLine(t, 20)).toMatch(/hole-outs/);
    expect(pressureLine(t, 25)).toMatch(/out of reach/);
    expect(pressureLine(t, 9)).toMatch(/Past your best/);
    expect(pressureLine(tally(Array(9).fill(null)), null)).toMatch(/First time/);
  });
});

describe("where you lose shots, from the quiz", () => {
  // shoots ~+18: few fairways, few greens, decent short game, lots of putts
  const a: QuizAnswers = { overPar: 2, firPct: 1, girPct: 0, scrPct: 2, puttsPerHole: 3, threePutts: 2 };

  it("turns answers into the middle of each range", () => {
    const e = quizEstimate(a);
    expect(e.overPar).toBe(18);
    expect(e.girPct).toBe(6);
    expect(e.puttsPerHole).toBeCloseTo(38.5 / 18);
    expect(quizEstimate({ ...a, firPct: 4 }).firPct).toBeNull(); // "Not sure"
  });

  it("builds a ranked estimate report that feeds the practice split", () => {
    const r = quizReport(a, "twenty");
    expect(r.estimate).toBe(true);
    expect(r.scoringBand).toBe("ten");
    // 38+ putts against the band's 33.4 costs more than 6% greens against 14%
    expect(r.categories.map((c) => c.key).slice(0, 2)).toEqual(["putting", "approach"]);
    expect(r.categories.find((c) => c.key === "approach")!.status).toBe("below");
    const split = practiceSplit(r);
    const share = (a: string) => split.rows.find((x) => x.area === a)!.share;
    expect(split.shifted).toBe(true);
    expect(split.leaks.slice(0, 2)).toEqual(["Putting", "Approach"]);
    expect(share("putting")).toBeGreaterThan(30);
    expect(share("irons")).toBeGreaterThan(25);
  });

  it("leads only until real rounds are in, and only when complete", () => {
    expect(quizDone(a)).toBe(true);
    expect(quizDone({ overPar: 1 })).toBe(false);
    expect(quizLeads(0, a)).toBe(true);
    expect(quizLeads(1, a)).toBe(true);
    expect(quizLeads(2, a)).toBe(false);
    expect(quizLeads(0, null)).toBe(false);
  });

  it("rejects answers outside each question's options", () => {
    expect(sanitizeQuiz(a)).toEqual(a);
    expect(sanitizeQuiz({ ...a, overPar: QUIZ[0].options.length })).toBeNull();
    expect(sanitizeQuiz({ ...a, girPct: 1.5 })).toBeNull();
  });
});

describe("backing up the week, gym log and quiz", () => {
  beforeEach(async () => { await wipeAll(); await db.meta.clear(); });

  it("round-trips all three", async () => {
    const a = { overPar: 1, firPct: 2, girPct: 2, scrPct: 1, puttsPerHole: 2, threePutts: 1 };
    await setMeta("weekTemplate", { rounds: 2, practice: 3, gym: 1 });
    await setMeta("gymLog", ["2025-12-10"]);
    await setMeta("shotQuiz", a);
    const json = await exportBackup();
    await db.meta.clear();
    await importBackup(json);
    expect(await getMeta("weekTemplate")).toEqual({ rounds: 2, practice: 3, gym: 1 });
    expect(await getMeta("gymLog")).toEqual(["2025-12-10"]);
    expect(await getMeta("shotQuiz")).toEqual(a);
  });
});
