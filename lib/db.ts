import Dexie, { Table } from "dexie";
import { sanitizeMatrix } from "./wedges";
import { sanitizeTemplate, sanitizeGymLog } from "./week";
import { sanitizeQuiz } from "./shotQuiz";
import { localDate } from "./date";
import { METRICS, type Handedness, type MetricKey, type SeqPart, type SwingView } from "./swingBaseline";

// Per-ball outcome keys, in tap order, for the shot strip. Counts are derived from these.
export type Strips = {
  driving: string[];   // "fairway" | "left" | "right"
  irons: string[];     // "solid" | "fat" | "thin"
  chipping: string[];  // "on" | "off"
  pitching: string[];  // "close" | "short" | "long"
  putting: string[];   // "in" | "out"
};

export const emptyStrips = (): Strips => ({
  driving: [], irons: [], chipping: [], pitching: [], putting: [],
});

// A saved session record. Scores are stored as tallies so trends can compute rates.
export type SavedSession = {
  id: string;                 // uuid — also the Supabase row id once sync lands
  weekId: string;             // e.g. "week1"
  sessionLabel: string;       // e.g. "Session 1"
  date: string;               // ISO date (yyyy-mm-dd)
  notes: string;
  driving: { fairway: number; left: number; right: number };
  irons: { solid: number; fat: number; thin: number };
  chipping: { bestClub: string; on: number; off: number };
  pitching: { close: number; short: number; long: number };
  putting: { in: number; out: number };
  strips?: Strips;            // v3 — per-ball order for the shot strip
  // v4 — optional per-area setup captured while logging (target distance / club)
  setup?: Partial<Record<keyof Strips, { dist?: number; club?: string }>>;
  startedAt?: number;         // v3 — when logging began, for session duration
  // the two test blocks after the practice areas (lib/sessionShape.ts)
  pressure?: { area: AreaKey; made: number; of: number; pass: number };
  course?: { hit: number; of: number };
  createdAt: number;
  updatedAt: number;          // last local write — drives last-write-wins on sync
  deleted?: boolean;          // soft delete so removals propagate to the server
};

export const countIn = (arr: string[] | undefined, key: string) =>
  (arr ?? []).reduce((n, x) => (x === key ? n + 1 : n), 0);

// ---- on-course rounds (separate from range sessions) ----
/** How far the first putt was on a green hit in regulation. */
export type Proximity = "in10" | "10to30" | "out30";
export const PROXIMITIES: Proximity[] = ["in10", "10to30", "out30"];
export const PROXIMITY_LABEL: Record<Proximity, string> = { in10: "Inside 10 ft", "10to30": "10–30 ft", out30: "30 ft +" };

export type RoundHole = {
  par: 3 | 4 | 5;
  // every field below is undefined until the golfer taps an answer — a fresh
  // hole has no pre-selected score / fairway / GIR / putts / up-and-down.
  score?: number;                // total strokes for the hole (absolute)
  fairwayHit?: boolean | null;   // null on par 3s (no fairway to hit)
  fairwayMiss?: "left" | "right"; // only when fairwayHit === false
  gir?: boolean;                 // green in regulation
  putts?: number;
  upAndDown?: boolean | null;    // scrambling — only asked once gir === false
  proximity?: Proximity;         // first-putt distance — only asked once gir === true
  penalties?: number;            // penalty strokes taken on the hole (0 default)
  // optional per-shot detail (collapsed section) — for the leak diagnostic
  teeClub?: string;              // "Driver" | "3W" | … (par 4/5)
  approachClub?: string;         // grouped: "Short iron" | "Wedge" | …
  approachYds?: string;          // bucket label: "100–125" | "150+" | …
};

export type SavedRound = {
  id: string;
  date: string;                 // yyyy-mm-dd
  course?: string;
  holes: 9 | 18;                // hole count
  holeData: RoundHole[];        // one entry per hole (length === holes)
  note?: string;                // one free-text note for the round
  createdAt: number;
  updatedAt: number;
  deleted?: boolean;
};

export type RoundInput = Omit<SavedRound, "updatedAt" | "deleted"> & {
  updatedAt?: number;
  deleted?: boolean;
};

// ---- scored practice games (one recorded number per attempt) ----
export type GameAttempt = {
  id: string;
  gameId: string;               // matches a Game.id in lib/games.ts
  date: string;                 // yyyy-mm-dd
  score: number;                // the number the golfer recorded
  createdAt: number;
  updatedAt: number;
  deleted?: boolean;
};

export type GameAttemptInput = Omit<GameAttempt, "updatedAt" | "deleted"> & {
  updatedAt?: number;
  deleted?: boolean;
};

// ---- swing check (on-device pose capture, components/SwingCheck.tsx) ----
// One measurement set per recorded swing — never the raw video, which is
// discarded right after processing. Stage 1 only: raw angles, no fault
// judgement (that needs a reference baseline this app doesn't have yet).
export type SwingPhase = "address" | "top" | "impact" | "finish";
export type SwingMeasurement = {
  spineTiltDeg: number;
  shoulderTurnDeg: number;
  hipTurnDeg: number;
  thumbnailDataUrl: string; // small frame snapshot, not the full clip
};
export type SavedSwing = {
  id: string;
  date: string; // yyyy-mm-dd
  measurements: Record<SwingPhase, SwingMeasurement>;
  // v2 (BlazePose, lib/swingMetrics.ts) adds these. Older swings have none of
  // them: their turn numbers were a 2D line's tilt, not a rotation, so they're
  // kept for the record but left out of comparisons with v2 swings.
  v?: 2;
  view?: SwingView;
  hand?: Handedness;
  metrics?: Partial<Record<MetricKey, number>>;
  backswingMs?: number;
  downswingMs?: number;
  sequence?: SeqPart[]; // downswing order the segments peaked in, first to last
  // turn at each P position (ms into the clip, signed degrees) — small, and
  // lets a saved swing's replay jump to its positions
  positions?: Partial<Record<string, { t: number; shoulders: number | null; hips: number | null }>>;
  createdAt: number;
  updatedAt: number;
  deleted?: boolean;
};

// The recorded clip for a swing, plus the tracked body points for drawing
// the skeleton over it. Kept in its own store so the swing list, Trends and
// backups never load megabytes of video, and only on this device: never in
// a backup, never sent anywhere. Pruned to the newest MAX_CLIPS.
export type SwingClip = {
  id: string; // the swing's id
  blob: Blob;
  // per analysed frame: ms into the clip, then x, y, score for each of
  // BlazePose's 33 points (pixels), flattened to keep it compact
  frames: { t: number; k: number[] }[];
  createdAt: number;
};
export const MAX_CLIPS = 20;

export type SwingInput = Omit<SavedSwing, "updatedAt" | "deleted"> & {
  updatedAt?: number;
  deleted?: boolean;
};

// A fresh hole carries only its par (4 unless changed) — nothing else is
// pre-answered. Par 3s never ask about the fairway, so that stays null.
export const emptyHole = (par: 3 | 4 | 5 = 4): RoundHole => ({
  par,
  fairwayHit: par === 3 ? null : undefined,
});

// weekId sentinel for an ad-hoc "quick session" — not part of the 4-week plan
export const ADHOC = "adhoc";
export const isAdhoc = (s: { weekId: string }) => s.weekId === ADHOC;

// A drill swapped in from the Library for a given area — held in meta ("drillOverrides"),
// applied to the current/next session's focus drill. Not synced (a local preference).
export type AreaKey = "driving" | "irons" | "chipping" | "pitching" | "putting";
export const AREA_KEYS: AreaKey[] = ["driving", "irons", "chipping", "pitching", "putting"];
export type DrillOverride = { name: string; how: string; video?: string };
export type DrillOverrides = Partial<Record<AreaKey, DrillOverride>>;

// Convenience input type for writers — updatedAt/deleted are stamped by saveSession.
export type SessionInput = Omit<SavedSession, "updatedAt" | "deleted"> & {
  updatedAt?: number;
  deleted?: boolean;
};

class RangeCardDB extends Dexie {
  sessions!: Table<SavedSession, string>;
  rounds!: Table<SavedRound, string>;
  games!: Table<GameAttempt, string>;
  swings!: Table<SavedSwing, string>;
  swingClips!: Table<SwingClip, string>;
  // meta uses out-of-line keys (Dexie spec ""), matching the original idb store
  meta!: Table<unknown, string>;

  constructor() {
    super("scorecard"); // keep the original IndexedDB name so existing data carries over
    this.version(1)
      .stores({
        sessions: "id, date, weekId, updatedAt",
        meta: "",
      })
      .upgrade(async (tx) => {
        const now = Date.now();
        await tx.table("sessions").toCollection().modify((s: Record<string, unknown>) => {
          if (s.updatedAt == null) s.updatedAt = s.createdAt ?? now;
          if (s.deleted == null) s.deleted = false;
        });
      });

    // v2 — Pitching added as a fifth scored area. Store keys unchanged;
    // backfill the new field so old records stay readable.
    this.version(2)
      .stores({
        sessions: "id, date, weekId, updatedAt",
        meta: "",
      })
      .upgrade(async (tx) => {
        await tx.table("sessions").toCollection().modify((s: Record<string, unknown>) => {
          if (!s.pitching) s.pitching = { close: 0, short: 0, long: 0 };
        });
      });

    // v3 — per-ball shot strips + session start time. Both optional; store keys
    // unchanged, so this is a no-op migration that just registers the version.
    this.version(3).stores({
      sessions: "id, date, weekId, updatedAt",
      meta: "",
    });

    // v4 — adds the `rounds` store for on-course round tracking. Existing stores
    // are unchanged, so sessions/meta data opens as-is (no upgrade function needed).
    this.version(4).stores({
      sessions: "id, date, weekId, updatedAt",
      meta: "",
      rounds: "id, date, updatedAt",
    });

    // v5 — adds the `games` store for scored practice games. Existing stores
    // unchanged; no upgrade function needed.
    this.version(5).stores({
      sessions: "id, date, weekId, updatedAt",
      meta: "",
      rounds: "id, date, updatedAt",
      games: "id, gameId, date, updatedAt",
    });

    // v6 — adds the `swings` store for on-device swing-check captures.
    // Existing stores unchanged; no upgrade function needed.
    this.version(6).stores({
      sessions: "id, date, weekId, updatedAt",
      meta: "",
      rounds: "id, date, updatedAt",
      games: "id, gameId, date, updatedAt",
      swings: "id, date, updatedAt",
    });

    // v7 — adds `swingClips`: the videos behind swing-check replays.
    // Existing stores unchanged; no upgrade function needed.
    this.version(7).stores({
      sessions: "id, date, weekId, updatedAt",
      meta: "",
      rounds: "id, date, updatedAt",
      games: "id, gameId, date, updatedAt",
      swings: "id, date, updatedAt",
      swingClips: "id, createdAt",
    });
  }
}

export const db = new RangeCardDB();

export async function saveSession(rec: SessionInput) {
  await db.sessions.put({
    ...rec,
    updatedAt: Date.now(),
    deleted: rec.deleted ?? false,
  } as SavedSession);
}

export async function allSessions(): Promise<SavedSession[]> {
  const all = await db.sessions.toArray();
  return all.filter((s) => !s.deleted).sort((a, b) => a.createdAt - b.createdAt);
}

// Soft delete — keeps a tombstone so the deletion can be pushed to the server later.
export async function deleteSession(id: string) {
  await db.sessions.update(id, { deleted: true, updatedAt: Date.now() });
}

export async function restoreSession(id: string) {
  await db.sessions.update(id, { deleted: false, updatedAt: Date.now() });
}

// For after a successful sync: drop tombstones for good.
export async function purgeDeleted() {
  await db.sessions.filter((s) => !!s.deleted).delete();
}

// ---- rounds (mirror of the session helpers) ----
export async function saveRound(rec: RoundInput) {
  await db.rounds.put({
    ...rec,
    updatedAt: Date.now(),
    deleted: rec.deleted ?? false,
  } as SavedRound);
}

export async function allRounds(): Promise<SavedRound[]> {
  const all = await db.rounds.toArray();
  return all.filter((r) => !r.deleted).sort((a, b) => a.createdAt - b.createdAt);
}

export async function deleteRound(id: string) {
  await db.rounds.update(id, { deleted: true, updatedAt: Date.now() });
}

export async function restoreRound(id: string) {
  await db.rounds.update(id, { deleted: false, updatedAt: Date.now() });
}

// ---- practice games (mirror of the session/round helpers) ----
export async function saveGameAttempt(rec: GameAttemptInput) {
  await db.games.put({
    ...rec,
    updatedAt: Date.now(),
    deleted: rec.deleted ?? false,
  } as GameAttempt);
}

export async function allGameAttempts(): Promise<GameAttempt[]> {
  const all = await db.games.toArray();
  return all.filter((g) => !g.deleted).sort((a, b) => a.createdAt - b.createdAt);
}

export async function deleteGameAttempt(id: string) {
  await db.games.update(id, { deleted: true, updatedAt: Date.now() });
}

export async function restoreGameAttempt(id: string) {
  await db.games.update(id, { deleted: false, updatedAt: Date.now() });
}

// ---- swing check (mirror of the session/round/game helpers) ----
export async function saveSwing(rec: SwingInput) {
  await db.swings.put({
    ...rec,
    updatedAt: Date.now(),
    deleted: rec.deleted ?? false,
  } as SavedSwing);
}

export async function allSwings(): Promise<SavedSwing[]> {
  const all = await db.swings.toArray();
  return all.filter((s) => !s.deleted).sort((a, b) => a.createdAt - b.createdAt);
}

export async function deleteSwing(id: string) {
  await db.swings.update(id, { deleted: true, updatedAt: Date.now() });
  await db.swingClips.delete(id); // the video goes for good, not soft-deleted
}

export async function saveSwingClip(clip: SwingClip) {
  await db.swingClips.put(clip);
  // keep the newest MAX_CLIPS; older swings keep their numbers, lose the video
  const n = await db.swingClips.count();
  if (n > MAX_CLIPS) {
    const old = await db.swingClips.orderBy("createdAt").limit(n - MAX_CLIPS).primaryKeys();
    await db.swingClips.bulkDelete(old);
  }
}

export async function getSwingClip(id: string): Promise<SwingClip | undefined> {
  return db.swingClips.get(id);
}

export async function swingClipIds(): Promise<Set<string>> {
  return new Set(await db.swingClips.toCollection().primaryKeys());
}

// Wipe everything — sessions, rounds, games, swings and settings. Used by "Reset app".
export async function wipeAll() {
  await db.transaction("rw", [db.sessions, db.rounds, db.games, db.swings, db.swingClips, db.meta], async () => {
    await db.sessions.clear();
    await db.rounds.clear();
    await db.games.clear();
    await db.swings.clear();
    await db.swingClips.clear();
    await db.meta.clear();
  });
}

export async function getMeta<T = unknown>(key: string): Promise<T | undefined> {
  return db.meta.get(key) as Promise<T | undefined>;
}

export async function setMeta(key: string, value: unknown) {
  await db.meta.put(value, key);
}

export async function delMeta(key: string) {
  await db.meta.delete(key);
}

export function uuid() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : "id-" + Math.random().toString(36).slice(2) + Date.now().toString(36);
}

// ---- backup / restore ----

// Settings that make a restore feel like the same app — the plan level and
// position, goal, name, etc. Transient state (in-progress drafts, onboarding
// steps, once-a-day flags) is deliberately left out.
const BACKUP_META_KEYS = [
  "name", "plannedMiss", "planLevel", "cursor", "goal", "drillOverrides", "onboardedAt",
  "handicapIndex", "courseRatings", "wedgeMatrix", "weekTemplate", "gymLog", "shotQuiz",
] as const;
type BackupMetaKey = (typeof BACKUP_META_KEYS)[number];

export async function exportBackup(): Promise<string> {
  // includes tombstones for a complete restore
  const [sessions, rounds, games, swings, metaVals] = await Promise.all([
    db.sessions.toArray(), db.rounds.toArray(), db.games.toArray(), db.swings.toArray(),
    Promise.all(BACKUP_META_KEYS.map((k) => db.meta.get(k))),
  ]);
  const settings: Partial<Record<BackupMetaKey, unknown>> = {};
  BACKUP_META_KEYS.forEach((k, i) => { if (metaVals[i] !== undefined) settings[k] = metaVals[i]; });
  return JSON.stringify(
    { app: "rangecard", version: 4, exportedAt: new Date().toISOString(), sessions, rounds, games, swings, settings },
    null,
    2,
  );
}

export type ImportResult = {
  added: number;      // records written (new, or newer than the local copy)
  older: number;      // records left alone because this device's copy is newer
  skipped: number;    // unusable rows
  settings: boolean;  // whether any settings were restored
};

// Accepts a full backup object or a bare array of sessions. Malformed fields are
// coerced; unusable rows are skipped. Returns how many were written vs skipped.
// A row parsed from a backup file someone handed us. Nothing about its shape is
// trusted: every field is read through a type check or a clamp below.
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- see above
type Untrusted = Record<string, any>;

export async function importBackup(text: string): Promise<ImportResult> {
  if (text.length > 12_000_000) throw new Error("That file is too large to import.");
  let data: unknown;
  try {
    // reviver strips prototype-polluting keys — defence in depth (every field
    // below is also read explicitly, never spread)
    data = JSON.parse(text, (k, v) =>
      k === "__proto__" || k === "constructor" || k === "prototype" ? undefined : v,
    );
  } catch {
    throw new Error("That file isn't valid JSON.");
  }
  const rows: unknown[] = Array.isArray(data)
    ? data
    : (data as { sessions?: unknown[] })?.sessions ?? [];
  if (!Array.isArray(rows)) throw new Error("No sessions found in that file.");
  if (rows.length > 5000) throw new Error("That file is too large to import.");

  const today = localDate();
  const now = Date.now();
  const cnt = (v: unknown) =>
    typeof v === "number" && isFinite(v) ? Math.max(0, Math.min(999, Math.round(v))) : 0;
  const str = (v: unknown, max: number, fallback = "") =>
    typeof v === "string" ? v.slice(0, max) : fallback;
  const strip = (v: unknown) =>
    Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(0, 999) : [];
  const isDate = (s: unknown) =>
    typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s));
  const ts = (v: unknown) =>
    typeof v === "number" && isFinite(v) && v > 0 && v < 4e12 ? v : now;
  // updatedAt decides newest-wins on import, so a row with no usable
  // timestamp must not claim "now" — that would beat every local edit.
  // Fall back to its createdAt, else 0 (loses to any copy already here).
  const upd = (v: unknown, created: unknown) =>
    typeof v === "number" && isFinite(v) && v > 0 && v < 4e12 ? v
      : typeof created === "number" && isFinite(created) && created > 0 && created < 4e12 ? created
      : 0;

  const recs: SavedSession[] = [];
  let skipped = 0;
  for (const raw of rows) {
    const r = raw as Untrusted;
    if (!r || typeof r !== "object" || typeof r.id !== "string" || !r.id) { skipped++; continue; }
    recs.push({
      id: r.id,
      weekId: str(r.weekId, 40),
      sessionLabel: str(r.sessionLabel, 60),
      date: isDate(r.date) ? r.date : today,
      notes: str(r.notes, 2000),
      driving: { fairway: cnt(r.driving?.fairway), left: cnt(r.driving?.left), right: cnt(r.driving?.right) },
      irons: { solid: cnt(r.irons?.solid), fat: cnt(r.irons?.fat), thin: cnt(r.irons?.thin) },
      chipping: { bestClub: str(r.chipping?.bestClub, 40), on: cnt(r.chipping?.on), off: cnt(r.chipping?.off) },
      pitching: { close: cnt(r.pitching?.close), short: cnt(r.pitching?.short), long: cnt(r.pitching?.long) },
      putting: { in: cnt(r.putting?.in), out: cnt(r.putting?.out) },
      strips: r.strips && typeof r.strips === "object" ? {
        driving: strip(r.strips.driving), irons: strip(r.strips.irons),
        chipping: strip(r.strips.chipping), pitching: strip(r.strips.pitching),
        putting: strip(r.strips.putting),
      } : undefined,
      setup: r.setup && typeof r.setup === "object" ? (() => {
        const out: Record<string, { dist?: number; club?: string }> = {};
        for (const a of ["driving", "irons", "chipping", "pitching", "putting"] as const) {
          const s = r.setup[a];
          if (!s || typeof s !== "object") continue;
          const e: { dist?: number; club?: string } = {};
          if (typeof s.dist === "number" && isFinite(s.dist)) e.dist = Math.max(0, Math.min(400, Math.round(s.dist)));
          if (typeof s.club === "string" && s.club.trim()) e.club = s.club.slice(0, 24);
          if (e.dist != null || e.club) out[a] = e;
        }
        return Object.keys(out).length ? out : undefined;
      })() : undefined,
      startedAt: typeof r.startedAt === "number" && isFinite(r.startedAt) ? r.startedAt : undefined,
      pressure: r.pressure && typeof r.pressure === "object" && AREA_KEYS.includes(r.pressure.area) ? {
        area: r.pressure.area as AreaKey,
        made: Math.min(10, cnt(r.pressure.made)),
        of: Math.min(10, Math.max(cnt(r.pressure.of), cnt(r.pressure.made))),
        pass: Math.max(1, Math.min(10, cnt(r.pressure.pass) || 6)),
      } : undefined,
      course: r.course && typeof r.course === "object" && cnt(r.course.of) > 0 ? {
        hit: Math.min(cnt(r.course.hit), cnt(r.course.of), 18),
        of: Math.min(cnt(r.course.of), 18),
      } : undefined,
      createdAt: ts(r.createdAt),
      updatedAt: upd(r.updatedAt, r.createdAt),
      deleted: !!r.deleted,
    });
  }
  // rounds (v2 backups) — coerced the same way, unusable rows skipped
  const roundRows: unknown[] = Array.isArray((data as { rounds?: unknown[] })?.rounds)
    ? (data as { rounds: unknown[] }).rounds
    : [];
  const par = (v: unknown): 3 | 4 | 5 => (v === 3 || v === 5 ? v : 4);
  const roundRecs: SavedRound[] = [];
  for (const raw of roundRows.slice(0, 2000)) {
    const r = raw as Untrusted;
    if (!r || typeof r !== "object" || typeof r.id !== "string" || !r.id) { skipped++; continue; }
    const holes = r.holes === 9 ? 9 : 18;
    const src = Array.isArray(r.holeData) ? r.holeData : [];
    // absent fields stay undefined ("not answered"); only coerce what's present
    const optBool = (v: unknown): boolean | undefined =>
      v === true || v === false ? v : undefined;
    const holeData: RoundHole[] = Array.from({ length: holes }).map((_, i) => {
      const h = (src[i] ?? {}) as Untrusted;
      const p = par(h.par);
      const fh = p === 3 ? null : optBool(h.fairwayHit);
      return {
        par: p,
        score: h.score == null ? undefined : Math.max(1, Math.min(20, Math.round(Number(h.score) || 0))),
        fairwayHit: fh,
        fairwayMiss: fh === false && (h.fairwayMiss === "left" || h.fairwayMiss === "right") ? h.fairwayMiss : undefined,
        gir: optBool(h.gir),
        putts: h.putts == null ? undefined : Math.max(0, Math.min(20, Math.round(Number(h.putts) || 0))),
        upAndDown: h.gir === true ? null : optBool(h.upAndDown),
        proximity: h.gir === true && PROXIMITIES.includes(h.proximity as Proximity) ? (h.proximity as Proximity) : undefined,
        penalties: h.penalties == null ? undefined : Math.max(0, Math.min(10, Math.round(Number(h.penalties) || 0))),
        teeClub: typeof h.teeClub === "string" && h.teeClub.trim() ? h.teeClub.slice(0, 20) : undefined,
        approachClub: typeof h.approachClub === "string" && h.approachClub.trim() ? h.approachClub.slice(0, 20) : undefined,
        approachYds: typeof h.approachYds === "string" && h.approachYds.trim() ? h.approachYds.slice(0, 12) : undefined,
      };
    });
    roundRecs.push({
      id: r.id,
      date: isDate(r.date) ? r.date : today,
      course: typeof r.course === "string" ? r.course.slice(0, 80) : undefined,
      note: typeof r.note === "string" ? r.note.slice(0, 500) : undefined,
      holes,
      holeData,
      createdAt: ts(r.createdAt),
      updatedAt: upd(r.updatedAt, r.createdAt),
      deleted: !!r.deleted,
    });
  }
  // practice-game attempts (v3 backups)
  const gameRows: unknown[] = Array.isArray((data as { games?: unknown[] })?.games)
    ? (data as { games: unknown[] }).games
    : [];
  const gameRecs: GameAttempt[] = [];
  for (const raw of gameRows.slice(0, 5000)) {
    const r = raw as Untrusted;
    if (!r || typeof r !== "object" || typeof r.id !== "string" || !r.id) { skipped++; continue; }
    if (typeof r.gameId !== "string" || !r.gameId) { skipped++; continue; }
    gameRecs.push({
      id: r.id,
      gameId: r.gameId.slice(0, 60),
      date: isDate(r.date) ? r.date : today,
      score: Math.max(0, Math.min(999, Math.round(Number(r.score) || 0))),
      createdAt: ts(r.createdAt),
      updatedAt: upd(r.updatedAt, r.createdAt),
      deleted: !!r.deleted,
    });
  }

  // swing-check measurements (v4 backups) — numbers and a small image only
  const swingRows: unknown[] = Array.isArray((data as { swings?: unknown[] })?.swings)
    ? (data as { swings: unknown[] }).swings
    : [];
  const deg = (v: unknown) =>
    typeof v === "number" && isFinite(v) ? Math.max(-360, Math.min(360, v)) : null;
  const swingRecs: SavedSwing[] = [];
  for (const raw of swingRows.slice(0, 2000)) {
    const r = raw as Untrusted;
    if (!r || typeof r !== "object" || typeof r.id !== "string" || !r.id) { skipped++; continue; }
    const m = r.measurements;
    if (!m || typeof m !== "object") { skipped++; continue; }
    const out = {} as Record<SwingPhase, SwingMeasurement>;
    let ok = true;
    for (const phase of ["address", "top", "impact", "finish"] as const) {
      const pm = m[phase];
      const spine = deg(pm?.spineTiltDeg), shoulder = deg(pm?.shoulderTurnDeg), hip = deg(pm?.hipTurnDeg);
      if (spine == null || shoulder == null || hip == null) { ok = false; break; }
      const thumb = typeof pm.thumbnailDataUrl === "string" &&
        /^data:image\/(jpeg|png|webp);base64,/.test(pm.thumbnailDataUrl) &&
        pm.thumbnailDataUrl.length < 200_000
        ? pm.thumbnailDataUrl : "";
      out[phase] = { spineTiltDeg: spine, shoulderTurnDeg: shoulder, hipTurnDeg: hip, thumbnailDataUrl: thumb };
    }
    if (!ok) { skipped++; continue; }
    const v2: Partial<SavedSwing> = {};
    if (r.v === 2) {
      v2.v = 2;
      if (r.view === "face" || r.view === "dtl") v2.view = r.view;
      if (r.hand === "right" || r.hand === "left") v2.hand = r.hand;
      if (r.metrics && typeof r.metrics === "object") {
        const metrics: Partial<Record<MetricKey, number>> = {};
        for (const def of METRICS) {
          const val = deg(r.metrics[def.key]);
          if (val != null) metrics[def.key] = val;
        }
        v2.metrics = metrics;
      }
      const ms = (x: unknown) => (typeof x === "number" && x > 0 && x < 10_000 ? Math.round(x) : undefined);
      if (ms(r.backswingMs)) v2.backswingMs = ms(r.backswingMs);
      if (ms(r.downswingMs)) v2.downswingMs = ms(r.downswingMs);
      const seq = r.sequence;
      if (Array.isArray(seq) && seq.length === 3 &&
          new Set(seq).size === 3 && seq.every((x: unknown) => x === "hips" || x === "shoulders" || x === "arms")) {
        v2.sequence = seq as SeqPart[];
      }
      if (r.positions && typeof r.positions === "object") {
        const positions: NonNullable<SavedSwing["positions"]> = {};
        for (let n = 1; n <= 10; n++) {
          const q = r.positions[`P${n}`];
          if (!q || typeof q !== "object" || !(typeof q.t === "number" && q.t >= 0 && q.t < 60_000)) continue;
          positions[`P${n}`] = { t: Math.round(q.t), shoulders: deg(q.shoulders), hips: deg(q.hips) };
        }
        v2.positions = positions;
      }
    }
    swingRecs.push({
      ...v2,
      id: r.id,
      date: isDate(r.date) ? r.date : today,
      measurements: out,
      createdAt: ts(r.createdAt),
      updatedAt: upd(r.updatedAt, r.createdAt),
      deleted: !!r.deleted,
    });
  }

  // settings (v4 backups) — each read and checked explicitly, never spread
  const rawSettings = (data as { settings?: unknown })?.settings;
  const settings: [BackupMetaKey, unknown][] = [];
  if (rawSettings && typeof rawSettings === "object" && !Array.isArray(rawSettings)) {
    const st = rawSettings as Untrusted;
    if (typeof st.name === "string") settings.push(["name", st.name.slice(0, 24)]);
    if (typeof st.plannedMiss === "string") settings.push(["plannedMiss", st.plannedMiss.slice(0, 40)]);
    if (st.planLevel === "beginner" || st.planLevel === "intermediate" || st.planLevel === "professional") {
      settings.push(["planLevel", st.planLevel]);
    }
    const c = st.cursor;
    if (c && Number.isInteger(c.week) && Number.isInteger(c.session) && c.week >= 0 && c.session >= 0) {
      // range-checked against the plan when it's loaded (see clampCursor in app/page.tsx)
      settings.push(["cursor", { week: Math.min(c.week, 50), session: Math.min(c.session, 50) }]);
    }
    const g = st.goal;
    if (g && typeof g === "object" && AREA_KEYS.includes(g.area) &&
        typeof g.targetPct === "number" && isFinite(g.targetPct)) {
      settings.push(["goal", {
        area: g.area,
        targetPct: Math.max(0, Math.min(100, Math.round(g.targetPct))),
        byDate: isDate(g.byDate) ? g.byDate : undefined,
        createdAt: ts(g.createdAt),
      }]);
    }
    const d = st.drillOverrides;
    if (d && typeof d === "object" && !Array.isArray(d)) {
      const ov: DrillOverrides = {};
      for (const a of AREA_KEYS) {
        const e = d[a];
        if (!e || typeof e !== "object" || typeof e.name !== "string" || typeof e.how !== "string") continue;
        ov[a] = {
          name: e.name.slice(0, 120),
          how: e.how.slice(0, 2000),
          // only https links — this ends up in an <a href>
          video: typeof e.video === "string" && /^https:\/\//.test(e.video) ? e.video.slice(0, 300) : undefined,
        };
      }
      settings.push(["drillOverrides", ov]);
    }
    if (typeof st.onboardedAt === "string" && !isNaN(Date.parse(st.onboardedAt))) {
      settings.push(["onboardedAt", st.onboardedAt.slice(0, 40)]);
    }
    if (typeof st.handicapIndex === "number" && isFinite(st.handicapIndex) &&
        st.handicapIndex >= -10 && st.handicapIndex <= 54) {
      settings.push(["handicapIndex", Math.round(st.handicapIndex * 10) / 10]);
    }
    const cr = st.courseRatings;
    if (cr && typeof cr === "object" && !Array.isArray(cr)) {
      const out: Record<string, { rating: number; slope: number; par: number }> = {};
      for (const [k, v] of Object.entries(cr as Record<string, Untrusted>).slice(0, 100)) {
        if (!/^[^|]{1,80}\|(9|18)$/.test(k) || !v || typeof v !== "object") continue;
        const num = (x: unknown) => (typeof x === "number" && isFinite(x) ? x : NaN);
        const rating = num(v.rating), slope = num(v.slope), par = num(v.par);
        if (rating >= 20 && rating <= 90 && slope >= 55 && slope <= 155 && par >= 27 && par <= 80) {
          out[k] = { rating: Math.round(rating * 10) / 10, slope: Math.round(slope), par: Math.round(par) };
        }
      }
      if (Object.keys(out).length) settings.push(["courseRatings", out]);
    }
    const wm = sanitizeMatrix(st.wedgeMatrix);
    if (wm) settings.push(["wedgeMatrix", wm]);
    const wt = sanitizeTemplate(st.weekTemplate);
    if (wt) settings.push(["weekTemplate", wt]);
    const gl = sanitizeGymLog(st.gymLog);
    if (gl) settings.push(["gymLog", gl]);
    const sq = sanitizeQuiz(st.shotQuiz);
    if (sq) settings.push(["shotQuiz", sq]);
  }

  if (!recs.length && !roundRecs.length && !gameRecs.length && !swingRecs.length && !settings.length) {
    throw new Error("No valid data found in that file.");
  }

  // de-dupe within the file (last one wins)
  const dedupe = <T extends { id: string }>(rows: T[]) => new Map(rows.map((r) => [r.id, r]));
  const byId = dedupe(recs);
  const roundsById = dedupe(roundRecs);
  const gamesById = dedupe(gameRecs);
  const swingsById = dedupe(swingRecs);

  // Newest wins: a record only replaces this device's copy when the file's
  // copy was changed more recently — so restoring an old backup can't undo
  // newer edits, or resurrect / re-delete something changed since.
  let added = 0, older = 0;
  async function mergeNewer<T extends { id: string; updatedAt: number }>(
    table: Table<T, string>, incoming: Map<string, T>,
  ) {
    if (!incoming.size) return;
    const ids = [...incoming.keys()];
    const existing = await table.bulkGet(ids);
    const write: T[] = [];
    ids.forEach((id, i) => {
      const cur = existing[i];
      const next = incoming.get(id)!;
      if (!cur || next.updatedAt > cur.updatedAt) write.push(next);
      else older++;
    });
    if (write.length) await table.bulkPut(write);
    added += write.length;
  }

  // one transaction — a malformed file can't leave a half-applied import
  await db.transaction("rw", [db.sessions, db.rounds, db.games, db.swings, db.meta], async () => {
    await mergeNewer(db.sessions, byId);
    await mergeNewer(db.rounds, roundsById);
    await mergeNewer(db.games, gamesById);
    await mergeNewer(db.swings, swingsById);
    for (const [k, v] of settings) await db.meta.put(v, k);
  });
  return {
    added,
    older,
    settings: settings.length > 0,
    skipped:
      skipped +
      (recs.length - byId.size) +
      (roundRecs.length - roundsById.size) +
      (gameRecs.length - gamesById.size) +
      (swingRecs.length - swingsById.size),
  };
}

