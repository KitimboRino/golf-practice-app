// A weekly template: how many rounds, practice sessions and gym sessions the
// golfer means to fit into a week. Rounds and practice count themselves from
// what's logged; gym is a tap, since the app can't see it. Weeks run Monday
// to Sunday in local time.
import { localDate } from "./date";

export const WEEK_KEY = "weekTemplate";
export const GYM_KEY = "gymLog";

export type WeekTemplate = { rounds: number; practice: number; gym: number };
export type WeekPart = keyof WeekTemplate;
export const WEEK_PARTS: { key: WeekPart; label: string; one: string; icon: string }[] = [
  { key: "rounds", label: "Rounds", one: "round", icon: "golf_course" },
  { key: "practice", label: "Practice", one: "practice session", icon: "sports_golf" },
  { key: "gym", label: "Gym", one: "gym session", icon: "fitness_center" },
];
export const PART_MAX = 7;

export const TEMPLATES: { key: string; name: string; note: string; t: WeekTemplate }[] = [
  { key: "balanced", name: "Balanced", note: "Play, practise and train in equal parts", t: { rounds: 2, practice: 2, gym: 2 } },
  { key: "range", name: "Range focus", note: "Rebuilding something: more reps, fewer rounds", t: { rounds: 1, practice: 4, gym: 1 } },
  { key: "play", name: "Play more", note: "Sharpening for a competition", t: { rounds: 3, practice: 2, gym: 1 } },
  { key: "busy", name: "Busy week", note: "The minimum that keeps it ticking over", t: { rounds: 1, practice: 2, gym: 0 } },
];

export const templateName = (t: WeekTemplate) =>
  TEMPLATES.find((x) => x.t.rounds === t.rounds && x.t.practice === t.practice && x.t.gym === t.gym)?.name ?? "Your own";

/** The Monday that starts the week holding `d`, as yyyy-mm-dd. */
export function weekStart(d: Date = new Date()): string {
  const m = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  m.setDate(m.getDate() - ((m.getDay() + 6) % 7));
  return localDate(m);
}

/** The seven yyyy-mm-dd dates of the week holding `d`. */
export function weekDates(d: Date = new Date()): string[] {
  const [y, mo, da] = weekStart(d).split("-").map(Number);
  return Array.from({ length: 7 }, (_, i) => localDate(new Date(y, mo - 1, da + i)));
}

export type WeekProgress = Record<WeekPart, { done: number; of: number }> & { daysLeft: number; allDone: boolean };

export function weekProgress(
  t: WeekTemplate,
  logged: { sessions: { date: string }[]; rounds: { date: string }[]; gym: string[]; games?: { date: string }[] },
  now: Date = new Date(),
): WeekProgress {
  const days = new Set(weekDates(now));
  const count = (xs: { date: string }[]) => xs.filter((x) => days.has(x.date)).length;
  // a day of practice games with no range session logged counts as one session
  const sessionDays = new Set(logged.sessions.map((x) => x.date));
  const gameOnlyDays = new Set((logged.games ?? []).map((g) => g.date).filter((d) => days.has(d) && !sessionDays.has(d)));
  const p = {
    rounds: { done: count(logged.rounds), of: t.rounds },
    practice: { done: count(logged.sessions) + gameOnlyDays.size, of: t.practice },
    gym: { done: logged.gym.filter((d) => days.has(d)).length, of: t.gym },
  };
  const daysLeft = 6 - ((now.getDay() + 6) % 7); // after today: 0 on Sunday
  return { ...p, daysLeft, allDone: WEEK_PARTS.every((w) => p[w.key].done >= p[w.key].of) };
}

/** Log a gym session today; keeps the log short (the last ~3 months). */
export const addGym = (log: string[], today = localDate()): string[] => [...log, today].slice(-90);

/** Undo today's most recent gym tap, if there is one. */
export function removeGym(log: string[], today = localDate()): string[] {
  const i = log.lastIndexOf(today);
  return i < 0 ? log : [...log.slice(0, i), ...log.slice(i + 1)];
}

/** What to say about the rest of the week, in one short line. */
export function weekLine(p: WeekProgress): string {
  if (p.allDone) return "Week done. Anything else is a bonus.";
  const left = WEEK_PARTS.map((w) => ({ w, n: p[w.key].of - p[w.key].done })).filter((x) => x.n > 0);
  const need = left.reduce((n, x) => n + x.n, 0);
  const list = left.map((x) => `${x.n} ${x.n === 1 ? x.w.one : x.w.one + "s"}`).join(", ").replace(/, ([^,]*)$/, " and $1");
  if (p.daysLeft === 0) return `Last day: ${list} still to go.`;
  if (need > p.daysLeft + 1) return `${list} left and ${p.daysLeft + 1} days to fit them in. Double up or drop one.`;
  return `${list} to go, ${p.daysLeft + 1} days left.`;
}

export function sanitizeTemplate(v: unknown): WeekTemplate | null {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const out = {} as WeekTemplate;
  for (const w of WEEK_PARTS) {
    const n = (v as Record<string, unknown>)[w.key];
    if (typeof n !== "number" || !Number.isInteger(n) || n < 0 || n > PART_MAX) return null;
    out[w.key] = n;
  }
  return out.rounds + out.practice + out.gym > 0 ? out : null;
}

export function sanitizeGymLog(v: unknown): string[] | null {
  if (!Array.isArray(v)) return null;
  const out = v.filter((d): d is string => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) && !isNaN(Date.parse(d)))
    .slice(-90);
  return out.length ? out : null;
}
