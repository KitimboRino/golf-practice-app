import { LIBRARY, type LibDrill } from "./library";
import type { MetricKey, RangeStatus, SeqPart } from "./swingBaseline";

// Which library drill to try when a swing-check measurement is outside its
// typical range. Matched by drill name to the existing library (lib/library.ts)
// so the how-to, the why and the video come from one place. A measurement
// with no drill that genuinely addresses it gets none: no link is better
// than a wrong one, the same rule the drill videos follow.
type Key = `${MetricKey}:${Exclude<RangeStatus, "in">}`;

const BY_METRIC: Partial<Record<Key, string[]>> = {
  "tempo:low": ["Split the difference for tempo", "Rope swing for rhythm"],
  "tempo:high": ["Split the difference for tempo", "Rope swing for rhythm"],
  "shoulderTurnTop:low": ["Turn your back on the target"],
  "hipTurnTop:low": ["Turn your back on the target"],
  "hipTurnTop:high": ["Flex the right knee"],
  "xFactorTop:low": ["Flex the right knee"],
  "hipSwayTop:high": ["Flex the right knee"],
  "hipSwayTop:low": ["Learn from your shadow", "Weight 60% back at the top"],
  "hipSlideImpact:high": ["Feet together"],
};

// shoulders or arms reaching top speed before the hips
const SEQUENCE_DRILLS = ["Sync arm-swing with body-turn", "Elbow squeeze"];

const ALL: LibDrill[] = LIBRARY.flatMap((g) => g.drills);
const byName = (names: string[] | undefined) =>
  (names ?? []).map((n) => ALL.find((d) => d.name === n)).filter((d): d is LibDrill => !!d);

export function drillsForMetric(key: MetricKey, status: RangeStatus): LibDrill[] {
  return status === "in" ? [] : byName(BY_METRIC[`${key}:${status}`]);
}

export function drillsForSequence(seq: SeqPart[]): LibDrill[] {
  return seq[0] === "hips" && seq[1] === "shoulders" ? [] : byName(SEQUENCE_DRILLS);
}

// every name above, for the test that keeps them in step with the library
export const MAPPED_DRILL_NAMES = [...new Set([...Object.values(BY_METRIC).flat(), ...SEQUENCE_DRILLS])] as string[];
