// How far a shot plays in the wind: a caddie's rule of thumb, not a ball
// flight model. Into the wind, add about 1% of the distance per mph;
// downwind, take off about half that. Launch monitor data (TrackMan, via
// Golf.com and GolfWRX) agrees a headwind costs roughly twice what a tailwind
// gives, and that both grow faster in strong wind and with high-spinning
// shots, so above 20 mph this under-reads. A crosswind changes the aim more
// than the distance, so it adds nothing here.

export type WindDir = "into" | "halfInto" | "across" | "halfHelp" | "helping";

export const WIND_DIRS: { key: WindDir; label: string; along: number }[] = [
  { key: "into", label: "Into", along: 1 },
  { key: "halfInto", label: "Half into", along: 0.7 },
  { key: "across", label: "Across", along: 0 },
  { key: "halfHelp", label: "Half helping", along: -0.7 },
  { key: "helping", label: "Helping", along: -1 },
];

export const WIND_SPEEDS = [5, 10, 15, 20, 25];

export const HEAD_PCT_PER_MPH = 1;
export const TAIL_PCT_PER_MPH = 0.5;

/** Yards the shot plays as, rounded to the yard. */
export function playsAs(yards: number, mph: number, dir: WindDir): number {
  const along = WIND_DIRS.find((d) => d.key === dir)!.along * mph; // + into, − helping
  const pct = along >= 0 ? along * HEAD_PCT_PER_MPH : along * TAIL_PCT_PER_MPH;
  return Math.round(yards * (1 + pct / 100));
}

/** Aim note for a wind with a crosswind part. */
export function aimNote(mph: number, dir: WindDir): string | null {
  if (dir === "into" || dir === "helping" || mph < 8) return null;
  return mph >= 15 ? "Strong crosswind: aim well upwind of the target." : "Some crosswind: aim a little upwind.";
}
