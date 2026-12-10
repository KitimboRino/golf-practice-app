// Reference ranges for the swing-check measurements (lib/swingMetrics.ts).
//
// NOT derived from footage filmed with this app. They are wide bands drawn
// from published figures for good amateur and tour swings: GOLFTEC's and
// Sportsbox AI's published turn, sway and bend benchmarks, TPI's work on
// early extension and posture, and the ~3:1 backswing-to-downswing timing
// from Novosel's Tour Tempo. The sources disagree with each other, and they
// mostly come from 3D motion capture, while this app estimates 3D from one
// phone camera. So these are a compass heading, not a target: a value
// outside the band is worth a look, not a verdict.

export type SwingView = "face" | "dtl";
export type Handedness = "right" | "left";

export type MetricKey =
  | "tempo"
  | "shoulderTurnTop"
  | "hipTurnTop"
  | "xFactorTop"
  | "shoulderTiltTop"
  | "hipTurnImpact"
  | "leadArmTop"
  | "sideBendImpact"
  | "hipSwayTop"
  | "hipSlideImpact"
  | "headSwayImpact"
  | "spineBendAddress"
  | "spineBendChange"
  | "earlyExtension"
  | "headDropImpact";

export type Range = { min: number; max: number };

export type MetricDef = {
  key: MetricKey;
  label: string;
  unit: "°" | "cm" | ":1";
  views: SwingView[]; // the camera angles this can be measured from
  range: Range;
  // what a value above / below the band usually means, in plain words
  high: string;
  low: string;
  about: string;
};

export const METRICS: MetricDef[] = [
  {
    key: "tempo", label: "Tempo", unit: ":1", views: ["face", "dtl"],
    range: { min: 2.5, max: 3.5 },
    about: "Backswing time against downswing time. Good players sit near 3 to 1.",
    high: "A long, slow backswing for the speed of the downswing.",
    low: "A quick backswing for the speed of the downswing, often a rushed transition.",
  },
  {
    key: "shoulderTurnTop", label: "Shoulder turn at the top", unit: "°", views: ["face", "dtl"],
    range: { min: 75, max: 105 },
    about: "How far your shoulders have rotated from address.",
    high: "More turn than most. Fine if you can control it.",
    low: "A short shoulder turn, which usually costs distance.",
  },
  {
    key: "hipTurnTop", label: "Hip turn at the top", unit: "°", views: ["face", "dtl"],
    range: { min: 30, max: 55 },
    about: "How far your hips have rotated from address.",
    high: "The hips are turning a lot, which can loosen the coil.",
    low: "Very little hip turn, which makes a full shoulder turn hard.",
  },
  {
    key: "xFactorTop", label: "X-factor at the top", unit: "°", views: ["face", "dtl"],
    range: { min: 20, max: 50 },
    about: "How much further your shoulders turn than your hips: the coil.",
    high: "A big coil. Powerful if your body can hold it without strain.",
    low: "Shoulders and hips turning together, which stores little power.",
  },
  {
    key: "shoulderTiltTop", label: "Shoulder tilt at the top", unit: "°", views: ["face", "dtl"],
    range: { min: 25, max: 45 },
    about: "How steeply your shoulders turn: lead shoulder below the trail one at the top.",
    high: "A steep shoulder turn, which can tip into a reverse pivot.",
    low: "A flat shoulder turn, which tends to swing the club around you.",
  },
  {
    key: "hipTurnImpact", label: "Hips open at impact", unit: "°", views: ["face", "dtl"],
    range: { min: 25, max: 50 },
    about: "How open your hips are to the target when you strike the ball.",
    high: "Hips very open, which can leave the arms behind.",
    low: "Hips square or closed at impact, often a sign of the arms leading the downswing.",
  },
  {
    key: "leadArmTop", label: "Lead arm at the top", unit: "°", views: ["face", "dtl"],
    range: { min: 155, max: 180 },
    about: "The bend at your lead elbow. 180° is dead straight.",
    high: "",
    low: "A bent lead arm at the top, which shortens the swing arc.",
  },
  {
    key: "sideBendImpact", label: "Side bend at impact", unit: "°", views: ["face"],
    range: { min: 15, max: 35 },
    about: "Your spine leaning away from the target at impact.",
    high: "A lot of lean away from the target, which can cause fat and thin shots.",
    low: "Upright or leaning toward the target at impact, often with a steep strike.",
  },
  {
    key: "hipSwayTop", label: "Hip sway at the top", unit: "cm", views: ["face"],
    range: { min: -4, max: 6 },
    about: "How far your hips slide away from the target in the backswing.",
    high: "The hips slide away from the target instead of turning.",
    low: "The hips drift toward the target in the backswing, a reverse pivot.",
  },
  {
    key: "hipSlideImpact", label: "Hip slide at impact", unit: "cm", views: ["face"],
    range: { min: 4, max: 15 },
    about: "How far your hips have shifted toward the target by impact.",
    high: "The hips slide past the ball instead of turning.",
    low: "Little shift toward the target, often hanging back on the trail foot.",
  },
  {
    key: "headSwayImpact", label: "Head movement at impact", unit: "cm", views: ["face"],
    range: { min: -12, max: 3 },
    about: "Where your head is at impact compared to address. Negative is away from the target.",
    high: "The head has moved toward the target, getting ahead of the ball.",
    low: "The head has moved well back, hanging on the trail side.",
  },
  {
    key: "spineBendAddress", label: "Posture at address", unit: "°", views: ["dtl"],
    range: { min: 30, max: 48 },
    about: "How far you bend forward from the hips at address.",
    high: "Bent over a lot at address.",
    low: "Standing tall at address, which makes it hard to turn on plane.",
  },
  {
    key: "spineBendChange", label: "Posture kept at impact", unit: "°", views: ["dtl"],
    range: { min: -10, max: 3 },
    about: "Change in your forward bend from address to impact. Negative means standing up.",
    high: "Bending further over through impact.",
    low: "Standing up through impact, a loss of posture.",
  },
  {
    key: "earlyExtension", label: "Hips toward the ball", unit: "cm", views: ["dtl"],
    range: { min: -10, max: 3 },
    about: "How far your hips move toward the ball by impact. Negative is away.",
    high: "Early extension: the hips thrust toward the ball and crowd the arms.",
    low: "",
  },
  {
    key: "headDropImpact", label: "Head height at impact", unit: "cm", views: ["face", "dtl"],
    range: { min: -3, max: 8 },
    about: "How far your head has dropped by impact. Negative means it rose.",
    high: "The head dips a lot in the downswing.",
    low: "The head rises through impact, often with a thin strike.",
  },
];

// The order the body's segments reach top speed in the downswing. Good
// swings run hips, then shoulders, then arms (Cheetham et al., the
// "kinematic sequence"); arms or shoulders first is the classic cast or
// over-the-top move.
export type SeqPart = "hips" | "shoulders" | "arms";
export const SEQ_GOOD: SeqPart[] = ["hips", "shoulders", "arms"];
export const SEQ_LABEL: Record<SeqPart, string> = { hips: "Hips", shoulders: "Shoulders", arms: "Arms" };

export const METRIC_BY_KEY = Object.fromEntries(METRICS.map((m) => [m.key, m])) as Record<MetricKey, MetricDef>;

export type RangeStatus = "low" | "in" | "high";

export function statusFor(value: number, range: Range): RangeStatus {
  if (value < range.min) return "low";
  if (value > range.max) return "high";
  return "in";
}

export function formatMetric(def: MetricDef, v: number): string {
  if (def.unit === ":1") return `${v.toFixed(1)} : 1`;
  const sign = def.unit === "cm" && v > 0 ? "+" : "";
  return `${sign}${Math.round(v)}${def.unit === "°" ? "°" : " cm"}`;
}
