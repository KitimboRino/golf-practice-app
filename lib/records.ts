import type { GameAttempt, RoundHole, SavedRound, SavedSession } from "./db";
import { GAMES } from "./games";
import { roundLabel, roundStats } from "./round";
import { sessionBalls } from "./verdict";

// ---------------------------------------------------------------------------
// Milestones and records: the golfer's own markers, all derived from what's
// already logged (nothing new is stored, so a deleted round takes its
// milestone with it and a restored backup brings it back).
//
// In keeping with the rest of the app there are no streaks and nothing that
// can be lost: a milestone, once reached, stays reached; a record only ever
// moves forward. Locked milestones show one step ahead of where the golfer
// is (the next score to break, the next round count), never the whole list,
// so a 105 golfer isn't shown "Break 80" as a thing they haven't done.
// ---------------------------------------------------------------------------

export type Ref = { kind: "round" | "session"; id: string };

export type Milestone = {
  id: string;
  group: "scoring" | "round" | "volume";
  title: string;
  detail: string;                 // what it takes, or what it was
  done: { date: string; ref?: Ref } | null;
  progress?: { have: number; need: number; text: string }; // for locked ones
};

export type RecordRow = {
  id: string;
  group: "round" | "practice" | "game";
  label: string;
  value: string;
  sub: string;                    // where and when
  date: string;
  ref?: Ref;
};

// ---- round helpers ----

const chrono = <T extends { date: string; createdAt: number }>(xs: T[]) =>
  [...xs].sort((a, b) => (a.date === b.date ? a.createdAt - b.createdAt : a.date < b.date ? -1 : 1));

const scoredAll = (hs: RoundHole[]) => hs.length > 0 && hs.every((h) => h.score != null);

/** Full nines in a round: a 9-hole round, or each nine of a full 18. */
function nines(r: SavedRound): { holes: RoundHole[]; which: string }[] {
  if (r.holes === 9) return scoredAll(r.holeData) ? [{ holes: r.holeData, which: "nine holes" }] : [];
  const out: { holes: RoundHole[]; which: string }[] = [];
  const front = r.holeData.slice(0, 9);
  const back = r.holeData.slice(9, 18);
  if (scoredAll(front)) out.push({ holes: front, which: "front nine" });
  if (scoredAll(back)) out.push({ holes: back, which: "back nine" });
  return out;
}

const gross = (hs: RoundHole[]) => hs.reduce((n, h) => n + (h.score ?? 0), 0);
const full18 = (r: SavedRound) => r.holes === 18 && scoredAll(r.holeData);

/** Longest run of holes at par or better. */
export function parRun(hs: RoundHole[]): number {
  let best = 0, run = 0;
  for (const h of hs) {
    if (h.score != null && h.score <= h.par) { run++; best = Math.max(best, run); } else run = 0;
  }
  return best;
}

const fmtShort = (iso: string) => {
  const d = new Date(iso + "T12:00:00");
  return isNaN(+d) ? iso : d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
};
const where = (r: SavedRound) => `${roundLabel(r)} · ${fmtShort(r.date)}`;
const toPar = (n: number) => (n === 0 ? "E" : n > 0 ? `+${n}` : `−${Math.abs(n)}`);
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

// ---- milestones ----

type Step = { id: string; title: string; detail: string; test: (r: SavedRound) => boolean };

// ladders: everything reached shows, then the next step only
const SCORE_18: Step[] = [100, 90, 80].map((n): Step => ({
  id: `break-${n}`, title: `Break ${n}`, detail: `18 holes in ${n - 1} or fewer`,
  test: (r) => full18(r) && gross(r.holeData) < n,
})).concat([{
  id: "par-or-better", title: "Level par or better", detail: "18 holes at or under par",
  test: (r: SavedRound) => full18(r) && roundStats(r.holeData).toPar <= 0,
}]);

const SCORE_9: Step[] = [50, 45, 40].map((n): Step => ({
  id: `nine-${n}`, title: `Nine under ${n}`, detail: `Nine holes in ${n - 1} or fewer`,
  test: (r) => nines(r).some((x) => gross(x.holes) < n),
}));

// one-offs from a single round
const FEATS: Step[] = [
  { id: "first-birdie", title: "First birdie", detail: "One under on a hole",
    test: (r) => r.holeData.some((h) => h.score != null && h.score <= h.par - 1) },
  { id: "first-eagle", title: "First eagle", detail: "Two under on a hole",
    test: (r) => r.holeData.some((h) => h.score != null && h.score <= h.par - 2) },
  { id: "par-run-3", title: "Three pars in a row", detail: "Three holes running at par or better",
    test: (r) => parRun(r.holeData) >= 3 },
  { id: "no-three-putts", title: "No three-putts", detail: "A full round with putts on every hole, none over two",
    test: (r) => r.holes >= 9 && r.holeData.every((h) => h.putts != null) && r.holeData.every((h) => (h.putts as number) <= 2) },
  { id: "clean-card", title: "Clean card", detail: "18 holes with no penalty strokes",
    test: (r) => full18(r) && r.holeData.every((h) => !h.penalties) },
  { id: "half-greens", title: "Half the greens", detail: "Greens in regulation on at least half the holes",
    test: (r) => { const s = roundStats(r.holeData); return s.girOf >= 9 && s.girOf === r.holes && s.girMade * 2 >= s.girOf; } },
];

const COUNT_LADDERS: { id: string; noun: string; title: (n: number) => string; steps: number[] }[] = [
  { id: "rounds", noun: "round", title: (n) => (n === 1 ? "First round logged" : `${n} rounds logged`), steps: [1, 10, 25, 50] },
  { id: "sessions", noun: "range session", title: (n) => (n === 1 ? "First range session" : `${n} range sessions`), steps: [1, 10, 25, 50, 100] },
  { id: "balls", noun: "ball", title: (n) => `${n.toLocaleString()} balls logged`, steps: [1000, 2500, 5000, 10000] },
];

function ladder(steps: Step[], rounds: SavedRound[], group: Milestone["group"], best?: () => string | null): Milestone[] {
  const out: Milestone[] = [];
  for (const st of steps) {
    const hit = rounds.find(st.test);
    if (hit) {
      out.push({ id: st.id, group, title: st.title, detail: st.detail, done: { date: hit.date, ref: { kind: "round", id: hit.id } } });
    } else {
      const b = best?.();
      out.push({ id: st.id, group, title: st.title, detail: b ? `${st.detail}. Best so far: ${b}` : st.detail, done: null });
      break;
    }
  }
  return out;
}

export function milestones(rounds: SavedRound[], sessions: SavedSession[], games: GameAttempt[] = []): Milestone[] {
  const rs = chrono(rounds);
  const ss = chrono(sessions);
  const out: Milestone[] = [];

  // scoring ladders, but only once there's a full round of that kind to go on
  const f18 = rs.filter(full18);
  if (f18.length) out.push(...ladder(SCORE_18, rs, "scoring", () => `${Math.min(...f18.map((r) => gross(r.holeData)))}`));
  const all9 = rs.flatMap((r) => nines(r).map((x) => gross(x.holes)));
  if (all9.length) out.push(...ladder(SCORE_9, rs, "scoring", () => `${Math.min(...all9)}`));

  // feats: reached ones only, plus none locked (they're surprises, not chores)
  if (rs.length) {
    for (const st of FEATS) {
      const hit = rs.find(st.test);
      if (hit) out.push({ id: st.id, group: "round", title: st.title, detail: st.detail, done: { date: hit.date, ref: { kind: "round", id: hit.id } } });
    }
  }

  // counts: each step reached, then the next with progress
  const counted: Record<string, { date: string; n: number; ref: Ref }[]> = {
    rounds: rs.map((r, i) => ({ date: r.date, n: i + 1, ref: { kind: "round", id: r.id } })),
    sessions: ss.map((s, i) => ({ date: s.date, n: i + 1, ref: { kind: "session", id: s.id } })),
    balls: (() => {
      let n = 0;
      return ss.map((s) => ({ date: s.date, n: (n += sessionBalls(s)), ref: { kind: "session" as const, id: s.id } }));
    })(),
  };
  for (const L of COUNT_LADDERS) {
    const seq = counted[L.id];
    const total = seq.length ? seq[seq.length - 1].n : 0;
    if (!total) continue;
    for (const need of L.steps) {
      const at = seq.find((x) => x.n >= need);
      if (at) {
        out.push({ id: `${L.id}-${need}`, group: "volume", title: L.title(need), detail: L.id === "balls" ? `Across ${seq.indexOf(at) + 1} sessions` : "", done: { date: at.date, ref: at.ref } });
      } else {
        const left = need - total;
        out.push({ id: `${L.id}-${need}`, group: "volume", title: L.title(need), detail: `${left.toLocaleString()} to go`, done: null,
          progress: { have: total, need, text: `${total.toLocaleString()} of ${need.toLocaleString()}` } });
        break;
      }
    }
  }

  // games: the first pass mark, then passes across different games
  const withTarget = new Map(GAMES.filter((g) => g.target != null).map((g) => [g.id, g.target as number]));
  const passes = chrono(games).filter((a) => withTarget.has(a.gameId) && a.score >= (withTarget.get(a.gameId) as number));
  if (passes.length) {
    out.push({ id: "game-pass", group: "volume", title: "First pass mark", detail: "Passed a scored drill", done: { date: passes[0].date } });
    const seen = new Set<string>();
    let fifth: string | null = null;
    for (const p of passes) { seen.add(p.gameId); if (seen.size === 5 && !fifth) fifth = p.date; }
    out.push(fifth
      ? { id: "game-pass-5", group: "volume", title: "Five drills passed", detail: "The pass mark in five different drills", done: { date: fifth } }
      : { id: "game-pass-5", group: "volume", title: "Five drills passed", detail: "The pass mark in five different drills", done: null,
          progress: { have: seen.size, need: 5, text: `${seen.size} of 5` } });
  }
  return out;
}

// ---- records ----

/** Best value over rounds; ties go to the earliest, so a record is the first time it was set. */
function bestOf<T>(xs: T[], val: (x: T) => number | null, better: (a: number, b: number) => boolean) {
  let best: { x: T; v: number } | null = null;
  for (const x of xs) {
    const v = val(x);
    if (v == null) continue;
    if (!best || better(v, best.v)) best = { x, v };
  }
  return best;
}
const lower = (a: number, b: number) => a < b;
const higher = (a: number, b: number) => a > b;

export function records(rounds: SavedRound[], sessions: SavedSession[], games: GameAttempt[] = []): RecordRow[] {
  const rs = chrono(rounds);
  const ss = chrono(sessions);
  const out: Omit<RecordRow, "group">[] = [];
  const rr = (id: string, label: string, b: { x: SavedRound; v: number } | null, value: (v: number, r: SavedRound) => string) => {
    if (b) out.push({ id, label, value: value(b.v, b.x), sub: where(b.x), date: b.x.date, ref: { kind: "round", id: b.x.id } });
  };

  const f18 = rs.filter(full18);
  rr("best-18", "Best 18", bestOf(f18, (r) => gross(r.holeData), lower), (v, r) => `${v} (${toPar(roundStats(r.holeData).toPar)})`);

  // best nine: across 9-hole rounds and the nines of full 18s
  let nine: { r: SavedRound; v: number; which: string } | null = null;
  for (const r of rs) for (const x of nines(r)) {
    const v = gross(x.holes);
    if (!nine || v < nine.v) nine = { r, v, which: x.which };
  }
  if (nine) out.push({ id: "best-9", label: "Best nine", value: `${nine.v}`, sub: `${nine.which === "nine holes" ? "" : `${nine.which[0].toUpperCase()}${nine.which.slice(1)}, `}${where(nine.r)}`, date: nine.r.date, ref: { kind: "round", id: nine.r.id } });

  const puttsAll = (r: SavedRound) => r.holes === 18 && r.holeData.every((h) => h.putts != null);
  rr("fewest-putts", "Fewest putts", bestOf(rs.filter(puttsAll), (r) => roundStats(r.holeData).putts, lower), (v) => `${v}`);
  rr("most-gir", "Most greens", bestOf(rs, (r) => { const s = roundStats(r.holeData); return s.girOf ? s.girMade : null; }, higher),
    (v, r) => `${v} of ${roundStats(r.holeData).girOf}`);
  rr("most-fir", "Most fairways", bestOf(rs, (r) => { const s = roundStats(r.holeData); return s.firOf ? s.firMade : null; }, higher),
    (v, r) => `${v} of ${roundStats(r.holeData).firOf}`);
  rr("most-birdies", "Most birdies", bestOf(rs, (r) => roundStats(r.holeData).birdies || null, higher), (v) => `${v}`);
  rr("par-run", "Pars in a row", bestOf(rs, (r) => parRun(r.holeData) || null, higher), (v) => `${plural(v, "hole")}`);

  // practice: rates need a real sample behind them
  const sr = (id: string, label: string, b: { x: SavedSession; v: number } | null, value: (v: number, s: SavedSession) => string) => {
    if (b) out.push({ id, label, value: value(b.v, b.x), sub: fmtShort(b.x.date), date: b.x.date, ref: { kind: "session", id: b.x.id } });
  };
  const strikes = (s: SavedSession) => s.driving.fairway + s.driving.left + s.driving.right + s.irons.solid + s.irons.fat + s.irons.thin;
  sr("solid-strike", "Solid strike", bestOf(ss, (s) => strikes(s) >= 20 ? (s.driving.fairway + s.irons.solid) / strikes(s) : null, higher),
    (v, s) => `${Math.round(v * 100)}% of ${strikes(s)}`);
  const putts = (s: SavedSession) => s.putting.in + s.putting.out;
  sr("putts-holed", "Putts holed", bestOf(ss, (s) => putts(s) >= 20 ? s.putting.in / putts(s) : null, higher),
    (v, s) => `${Math.round(v * 100)}% of ${putts(s)}`);
  sr("most-balls", "Biggest session", bestOf(ss, (s) => sessionBalls(s) || null, higher), (v) => `${v} balls`);

  // game personal bests, in the order the games are listed
  for (const g of GAMES) {
    const b = bestOf(chrono(games.filter((a) => a.gameId === g.id)), (a) => a.score, higher);
    if (b) out.push({ id: `game-${g.id}`, label: g.name, value: `${b.v} of ${g.attempts}`, sub: fmtShort(b.x.date), date: b.x.date });
  }
  return out.map((r): RecordRow => ({ ...r, group: r.id.startsWith("game-") ? "game" : r.ref?.kind === "session" ? "practice" : "round" }));
}

// ---- what a round just did ----

/**
 * Milestones reached and records set by this round, for its summary. A
 * record only counts when there was an earlier round it beat, so the first
 * round logged doesn't light up every row.
 */
export function newForRound(roundId: string, rounds: SavedRound[]): { milestones: Milestone[]; records: RecordRow[] } {
  const ms = milestones(rounds, []).filter((m) => m.done?.ref?.id === roundId);
  const before = rounds.filter((r) => r.id !== roundId);
  const prior = new Map(records(before, []).map((r) => [r.id, r]));
  const recs = records(rounds, []).filter((r) => r.ref?.id === roundId && prior.has(r.id));
  return { milestones: ms, records: recs };
}

/** For a short line elsewhere: how many milestones are reached. */
export const reachedCount = (ms: Milestone[]) => ms.filter((m) => m.done).length;
export { fmtShort as recordDate };
