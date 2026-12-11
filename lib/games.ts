import { GameAttempt } from "./db";

// ---------------------------------------------------------------------------
// Scored practice games — the "practise with consequence" principle turned into
// actual challenges. Each game boils down to a single number the golfer records;
// the app keeps their personal best so they compete against themselves over
// time. Everything here is meant to be edited — add games, reword the rules,
// move the targets.
// ---------------------------------------------------------------------------

export type GameArea = "putting" | "chipping" | "pitching" | "irons" | "driving";

export type Game = {
  id: string;
  name: string;
  area: GameArea;
  attempts: number;   // shots/putts in one run — also the highest possible score
  rules: string;      // how to play, kept short
  scoring: string;    // the number the golfer writes down
  target?: number;    // the pass mark: a score at or over it is a pass
  play?: "round";     // played hole by hole in the app instead of one number
};

export const GAMES: Game[] = [
  {
    id: "par-18",
    name: "Par 18",
    area: "putting",
    attempts: 9,
    rules:
      "Pick nine putts of mixed length — a few inside 4ft, a few from 10-15ft, a " +
      "couple of long ones. One roll at each, no do-overs. Count the ones you hole.",
    scoring: "Putts holed out of 9",
    target: 6,
  },
  {
    id: "up-and-down",
    name: "Up & Down challenge",
    area: "chipping",
    attempts: 10,
    rules:
      "Drop ten balls in different spots around the green — rough, fringe, bunker, " +
      "bare lies. One chip and one putt each. Count the up-and-downs.",
    scoring: "Up-and-downs out of 10",
    target: 5,
  },
  {
    id: "distance-ladder",
    name: "Distance ladder",
    area: "pitching",
    attempts: 5,
    rules:
      "Set five markers at stepped distances (e.g. 20, 30, 40, 50, 60 yards). One " +
      "pitch to each. Count how many finish within a club-length of their marker.",
    scoring: "Pitches inside a club-length, out of 5",
    target: 3,
  },
  {
    id: "fairway-finder",
    name: "Fairway finder",
    area: "driving",
    attempts: 10,
    rules:
      "Ten drives at one fairway — commit to a target line and a realistic width " +
      "before you start. Play each ball as it lies in your head. Count the fairways.",
    scoring: "Fairways hit out of 10",
    target: 6,
  },
  // pass/fail drills: each one a library-style drill with a number on it
  {
    id: "gate-drill",
    name: "Gate drill",
    area: "putting",
    attempts: 10,
    rules:
      "A straight 6ft putt. Push two tees in a putter-head in front of the ball, just " +
      "wider than it. Ten balls; a putt only counts if it goes through the gate and drops.",
    scoring: "Through the gate and holed, out of 10",
    target: 7,
  },
  {
    id: "circle-drill",
    name: "Circle drill",
    area: "putting",
    attempts: 24,
    rules:
      "Eight balls in a ring round the hole at 3ft, then 4ft, then 5ft, so every putt " +
      "breaks a different way. Hole the ring before moving out. Count every make.",
    scoring: "Putts holed out of 24",
    target: 20,
  },
  {
    id: "lag-ladder",
    name: "Lag ladder",
    area: "putting",
    attempts: 9,
    rules:
      "Three putts each from 20, 30 and 40ft. A putt counts if it stops inside a " +
      "putter's length of the hole, or drops. Speed first, line second.",
    scoring: "Inside a putter length, out of 9",
    target: 6,
  },
  {
    id: "make-100",
    name: "Make 100",
    area: "putting",
    attempts: 100,
    rules:
      "100 putts from 4ft, moving a quarter of the way round the hole every 10 so the " +
      "break keeps changing. Full routine on every one. Count the makes.",
    scoring: "Putts holed out of 100",
    target: 80,
  },
  {
    id: "green-finder",
    name: "Green finder",
    area: "irons",
    attempts: 10,
    rules:
      "Pick a flag at a mid-iron distance and a green round it, about 25 yards across. " +
      "Ten balls, full routine, new target line each time. Count the ones that finish on it.",
    scoring: "Greens found out of 10",
    target: 4,
  },
  {
    id: "solo-nine",
    name: "Solo nine",
    area: "chipping",
    attempts: 27,
    rules:
      "A pressure round on the practice ground. Nine holes, each a chip, pitch or bunker shot " +
      "from a set lie and distance, played out to the hole. Par is 2. Points per hole: 3 for " +
      "holing out, 2 for par, 1 for a bogey. One ball, no do-overs.",
    scoring: "Points out of 27",
    target: 18,
    play: "round",
  },
];

/** The scored drills for one area, for linking from the drill library. */
export const gamesForArea = (area: GameArea): Game[] => GAMES.filter((g) => g.area === area);

export const passed = (g: Game, score: number) => g.target != null && score >= g.target;

export const gameById = (id: string): Game | undefined => GAMES.find((g) => g.id === id);

// icon now comes from AreaIcon (components/AreaIcon.tsx), keyed by area directly
export const GAME_AREA: Record<GameArea, { label: string }> = {
  putting:  { label: "Putting" },
  chipping: { label: "Chipping" },
  pitching: { label: "Pitching" },
  irons:    { label: "Irons" },
  driving:  { label: "Driving" },
};

// ---------------------------------------------------------------------------

export type GamePB = {
  best: number | null;
  attempts: number;
  lastScore: number | null;
  lastDate: string | null;
};

export function gamePB(attempts: GameAttempt[]): GamePB {
  if (!attempts.length) return { best: null, attempts: 0, lastScore: null, lastDate: null };
  const byTime = [...attempts].sort((a, b) => a.createdAt - b.createdAt);
  const last = byTime[byTime.length - 1];
  return {
    best: Math.max(...attempts.map((a) => a.score)),
    attempts: attempts.length,
    lastScore: last.score,
    lastDate: last.date,
  };
}

// higher is always better here (every game is a count of successes)
export const isPersonalBest = (score: number, priorAttempts: GameAttempt[]): boolean =>
  !priorAttempts.length || score > Math.max(...priorAttempts.map((a) => a.score));
