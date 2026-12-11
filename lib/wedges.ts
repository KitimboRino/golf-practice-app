// Wedge distance matrix: carry for each wedge at ¼, ½, ¾ and full swing,
// filled in at the range one ball at a time. Each cell keeps the last few
// carries and shows their median, so one thin or fat strike doesn't skew it.

export const WEDGE_KEY = "wedgeMatrix";

export const WEDGES = [
  { key: "pw", label: "PW", name: "Pitching wedge", loft: "44–48°" },
  { key: "gw", label: "GW", name: "Gap wedge", loft: "50–52°" },
  { key: "sw", label: "SW", name: "Sand wedge", loft: "54–56°" },
  { key: "lw", label: "LW", name: "Lob wedge", loft: "58–60°" },
] as const;
export type WedgeKey = (typeof WEDGES)[number]["key"];

// Swing length by where the lead hand stops on the backswing.
export const SWINGS = [
  { key: "q", label: "¼", name: "Quarter", hint: "hands to hip height" },
  { key: "h", label: "½", name: "Half", hint: "lead arm level with the ground" },
  { key: "t", label: "¾", name: "Three-quarter", hint: "hands at shoulder height" },
  { key: "f", label: "Full", name: "Full", hint: "your normal full swing" },
] as const;
export type SwingKey = (typeof SWINGS)[number]["key"];

export type CellKey = `${WedgeKey}.${SwingKey}`;
export type WedgeMatrix = { bag: WedgeKey[]; carries: Partial<Record<CellKey, number[]>> };

export const MAX_SAMPLES = 5;
export const CARRY_MIN = 5;
export const CARRY_MAX = 200;
/** A hole between two swings wider than this is worth flagging. */
export const GAP_YD = 12;
/** Gaps shorter than this are touch shots around the green, not wedge swings. */
export const GAP_FLOOR = 30;

export const emptyMatrix = (): WedgeMatrix => ({ bag: WEDGES.map((w) => w.key), carries: {} });
export const cellKey = (w: WedgeKey, s: SwingKey): CellKey => `${w}.${s}`;

export function carryOf(samples: number[] | undefined): number | null {
  if (!samples?.length) return null;
  const s = [...samples].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return Math.round(s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2);
}

export function addCarry(m: WedgeMatrix, cell: CellKey, yards: number): WedgeMatrix {
  const yd = Math.round(Math.min(CARRY_MAX, Math.max(CARRY_MIN, yards)));
  const prev = m.carries[cell] ?? [];
  return { ...m, carries: { ...m.carries, [cell]: [...prev, yd].slice(-MAX_SAMPLES) } };
}

export function undoCarry(m: WedgeMatrix, cell: CellKey): WedgeMatrix {
  const prev = m.carries[cell] ?? [];
  const carries = { ...m.carries };
  if (prev.length > 1) carries[cell] = prev.slice(0, -1);
  else delete carries[cell];
  return { ...m, carries };
}

export function toggleWedge(m: WedgeMatrix, w: WedgeKey): WedgeMatrix {
  const on = m.bag.includes(w);
  if (on && m.bag.length === 1) return m; // keep at least one wedge
  const bag = WEDGES.map((x) => x.key).filter((k) => (k === w ? !on : m.bag.includes(k)));
  return { ...m, bag };
}

const FULL_DEFAULT: Record<WedgeKey, number> = { pw: 110, gw: 95, sw: 80, lw: 65 };
const SWING_FRACTION: Record<SwingKey, number> = { q: 0.45, h: 0.62, t: 0.8, f: 1 };

/** Where the carry stepper starts for an empty cell: from your own full carry if logged. */
export function startCarry(m: WedgeMatrix, w: WedgeKey, s: SwingKey): number {
  const own = carryOf(m.carries[cellKey(w, s)]);
  if (own != null) return own;
  const full = carryOf(m.carries[cellKey(w, "f")]) ?? FULL_DEFAULT[w];
  return Math.max(CARRY_MIN, Math.round((full * SWING_FRACTION[s]) / 5) * 5);
}

export type Shot = { wedge: WedgeKey; swing: SwingKey; carry: number };

export function shots(m: WedgeMatrix): Shot[] {
  const out: Shot[] = [];
  for (const w of m.bag) for (const s of SWINGS) {
    const c = carryOf(m.carries[cellKey(w, s.key)]);
    if (c != null) out.push({ wedge: w, swing: s.key, carry: c });
  }
  return out.sort((a, b) => a.carry - b.carry);
}

/** Distance ranges, from GAP_FLOOR up to your longest wedge, that no swing covers. */
export function gaps(m: WedgeMatrix): { from: number; to: number }[] {
  const c = [...new Set(shots(m).map((s) => s.carry))];
  if (c.length < 2) return [];
  const out: { from: number; to: number }[] = [];
  for (let i = 1; i < c.length; i++) {
    const lo = Math.max(c[i - 1], GAP_FLOOR);
    if (c[i] - lo > GAP_YD) out.push({ from: lo, to: c[i] });
  }
  return out;
}

/** The logged swing closest to a distance, if one is close enough to trust. */
export function nearestSwing(m: WedgeMatrix, yards: number, within = 8): Shot | null {
  let best: Shot | null = null;
  for (const s of shots(m)) if (!best || Math.abs(s.carry - yards) < Math.abs(best.carry - yards)) best = s;
  return best && Math.abs(best.carry - yards) <= within ? best : null;
}

export const wedgeLabel = (w: WedgeKey) => WEDGES.find((x) => x.key === w)!.label;
export const swingLabel = (s: SwingKey) => SWINGS.find((x) => x.key === s)!.label;
export const shotLabel = (s: Shot) => `${wedgeLabel(s.wedge)} ${swingLabel(s.swing)}`;

/** Accepts stored or imported data and returns a clean matrix, or null if nothing usable. */
export function sanitizeMatrix(v: unknown): WedgeMatrix | null {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const raw = v as { bag?: unknown; carries?: unknown };
  const keys = WEDGES.map((w) => w.key) as string[];
  const bag = Array.isArray(raw.bag) ? keys.filter((k) => (raw.bag as unknown[]).includes(k)) as WedgeKey[] : [];
  const carries: WedgeMatrix["carries"] = {};
  if (raw.carries && typeof raw.carries === "object" && !Array.isArray(raw.carries)) {
    for (const [k, arr] of Object.entries(raw.carries as Record<string, unknown>)) {
      const [w, s] = k.split(".");
      if (!keys.includes(w) || !SWINGS.some((x) => x.key === s) || !Array.isArray(arr)) continue;
      const nums = arr.filter((n): n is number => typeof n === "number" && isFinite(n) && n >= CARRY_MIN && n <= CARRY_MAX)
        .map(Math.round).slice(-MAX_SAMPLES);
      if (nums.length) carries[k as CellKey] = nums;
    }
  }
  if (!bag.length && !Object.keys(carries).length) return null;
  return { bag: bag.length ? bag : emptyMatrix().bag, carries };
}
