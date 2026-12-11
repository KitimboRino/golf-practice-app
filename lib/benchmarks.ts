// Amateur benchmarks by handicap, for comparing a golfer's round stats with
// golfers at (or just above) their level.
//
// Source: Shot Scope tracking data, as published by Golf Monthly in
// "Scratch vs 10 vs 20 Handicap - How The Stats Compare" (last updated
// 6 April 2025):
// https://www.golfmonthly.com/features/scratch-vs-10-vs-20-handicap-how-the-stats-compare
//
// All six numbers per band come from that one table so the bands agree with
// each other. Other Shot Scope write-ups differ a little (one gives scratch
// GIR as 52% and 20-handicap as 19%), so treat these as typical, not exact.
// Shot Scope reports 3-putts per hole: 13% is about 2.3 a round.

export type BandKey = "scratch" | "ten" | "twenty";

export type Band = {
  key: BandKey;
  label: string;          // "Scratch" / "10 handicap"
  short: string;          // "0" / "10" / "20" for tight spaces
  fir: number;            // fairways hit, %
  gir: number;            // greens in regulation, %
  scramble: number;       // up and down, %
  puttsPerRound: number;  // per 18 holes
  puttsPerGir: number;    // average putts on greens hit in regulation
  threePuttPct: number;   // 3-putts, % of holes
};

export const BANDS: Record<BandKey, Band> = {
  scratch: { key: "scratch", label: "Scratch", short: "0", fir: 50, gir: 59, scramble: 54, puttsPerRound: 29.9, puttsPerGir: 1.85, threePuttPct: 3 },
  ten:     { key: "ten", label: "10 handicap", short: "10", fir: 48, gir: 32, scramble: 39, puttsPerRound: 31.2, puttsPerGir: 2.01, threePuttPct: 7 },
  twenty:  { key: "twenty", label: "20 handicap", short: "20", fir: 45, gir: 14, scramble: 31, puttsPerRound: 33.4, puttsPerGir: 2.16, threePuttPct: 13 },
};

export const BAND_ORDER: BandKey[] = ["scratch", "ten", "twenty"];

export const BENCHMARK_SOURCE = {
  short: "Shot Scope data via Golf Monthly, April 2025",
  url: "https://www.golfmonthly.com/features/scratch-vs-10-vs-20-handicap-how-the-stats-compare",
};

/**
 * The band nearest a golfer's scoring, from their average over par per 18.
 * Shot Scope puts a scratch golfer at about +2 and a 10 handicap at about +13
 * (Golf Monthly, Oct 2026). With no published 20-handicap average, it's taken
 * as +24 by carrying on that slope, so the cut-offs fall halfway: +7.5 and +18.5.
 * Returns null with nothing scored yet.
 */
export function bandForScoring(overPer18: number | null): BandKey | null {
  if (overPer18 == null || !Number.isFinite(overPer18)) return null;
  if (overPer18 < 7.5) return "scratch";
  if (overPer18 < 18.5) return "ten";
  return "twenty";
}

// The golfer's band choice, shared by the leak screen and the session's
// practice split. Absent = follow their scoring.
export const BAND_KEY = "leakBand";

export function savedBand(): BandKey | null {
  try {
    const v = localStorage.getItem(BAND_KEY);
    return v && v in BANDS ? (v as BandKey) : null;
  } catch { return null; }
}

export function saveBand(b: BandKey | null) {
  try { if (b) localStorage.setItem(BAND_KEY, b); else localStorage.removeItem(BAND_KEY); } catch { /* ignore */ }
}
