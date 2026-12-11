import { formatMetric, statusFor, type MetricDef, type RangeStatus } from "@/lib/swingBaseline";

// The instrument scale every Swing check reading is drawn on: the typical
// range as an aqua band on a track, the reading as a needle. A reading past
// the ends of the track pins to the edge with a chevron, so a wild value
// still reads as "a long way out" without squashing the band.
// `other` adds a second needle (compare screen).

const PAD = 0.7; // track extends this fraction of the band's width each side

export function gaugeDomain(def: MetricDef) {
  const span = def.range.max - def.range.min || 1;
  return { lo: def.range.min - span * PAD, hi: def.range.max + span * PAD };
}

export function gaugePos(def: MetricDef, v: number): { pct: number; clipped: -1 | 0 | 1 } {
  const { lo, hi } = gaugeDomain(def);
  const raw = ((v - lo) / (hi - lo)) * 100;
  if (raw < 0) return { pct: 0, clipped: -1 };
  if (raw > 100) return { pct: 100, clipped: 1 };
  return { pct: raw, clipped: 0 };
}

export const STATUS_WORD: Record<RangeStatus, string> = { in: "In range", low: "Below range", high: "Above range" };

export function Gauge({
  def, value, other, size = "sm", labels = false,
}: {
  def: MetricDef;
  value: number | null | undefined;
  other?: number | null;
  size?: "sm" | "lg";
  labels?: boolean; // print the band's ends under the track
}) {
  const { lo, hi } = gaugeDomain(def);
  const bandL = ((def.range.min - lo) / (hi - lo)) * 100;
  const bandW = ((def.range.max - def.range.min) / (hi - lo)) * 100;
  const seen = value != null;
  const needle = (v: number, which: "a" | "b") => {
    const p = gaugePos(def, v);
    const st = statusFor(v, def.range);
    return (
      <span
        className={`sw-needle ${which} ${st}${p.clipped ? " clipped" : ""}`}
        style={{ left: `${p.pct}%` }}
        data-dir={p.clipped}
        aria-hidden
      />
    );
  };
  return (
    <div className={`sw-gauge ${size}${seen ? "" : " unseen"}`}
         role="img"
         aria-label={seen
           ? `${def.label}: ${formatMetric(def, value!)}, typical ${formatMetric(def, def.range.min)} to ${formatMetric(def, def.range.max)}`
           : `${def.label}: not seen`}>
      <div className="sw-track">
        <span className="sw-band" style={{ left: `${bandL}%`, width: `${bandW}%` }} />
        {other != null && needle(other, "b")}
        {seen && needle(value!, "a")}
      </div>
      {labels && (
        <div className="sw-gauge-ends num" aria-hidden>
          <span style={{ left: `${bandL}%` }}>{formatMetric(def, def.range.min)}</span>
          <span style={{ left: `${bandL + bandW}%` }}>{formatMetric(def, def.range.max)}</span>
        </div>
      )}
    </div>
  );
}
