"use client";

import { useEffect, useState } from "react";
import { WIND_DIRS, WIND_SPEEDS, playsAs, aimNote, type WindDir } from "@/lib/wind";
import { tapFx, bumpFx } from "@/lib/haptics";
import { getMeta } from "@/lib/db";
import { WEDGE_KEY, sanitizeMatrix, nearestSwing, shotLabel, type WedgeMatrix } from "@/lib/wedges";
import { Icon } from "./Icon";

const SPEED_KEY = "windMph";

// "Plays as" for the shot in hand: a distance, the wind's strength and which
// way it blows relative to the shot. Folded by default; the summary carries
// the answer so it can be read without opening it.
export function WindAdjust({ gpsYards }: { gpsYards?: number | null }) {
  const [yards, setYards] = useState<number>(150);
  const [touched, setTouched] = useState(false);
  const [mph, setMph] = useState(0);
  const [dir, setDir] = useState<WindDir>("into");
  const [wedges, setWedges] = useState<WedgeMatrix | null>(null);

  // wind strength rarely changes hole to hole, so it's remembered
  useEffect(() => {
    try { const v = Number(localStorage.getItem(SPEED_KEY)); if (WIND_SPEEDS.includes(v)) setMph(v); } catch { /* ignore */ }
  }, []);
  useEffect(() => { getMeta(WEDGE_KEY).then((m) => setWedges(sanitizeMatrix(m))); }, []);
  // follow the GPS centre until the golfer sets a distance themselves
  useEffect(() => { if (!touched && gpsYards) setYards(gpsYards); }, [gpsYards, touched]);

  const pickMph = (v: number) => {
    tapFx();
    setMph(v);
    try { if (v) localStorage.setItem(SPEED_KEY, String(v)); else localStorage.removeItem(SPEED_KEY); } catch { /* ignore */ }
  };
  const step = (d: number) => {
    const v = Math.max(30, Math.min(300, yards + d));
    if (v === yards) { bumpFx(); return; }
    tapFx();
    setTouched(true);
    setYards(v);
  };

  const plays = mph ? playsAs(yards, mph, dir) : yards;
  const diff = plays - yards;
  const aim = mph ? aimNote(mph, dir) : null;
  const wedge = wedges ? nearestSwing(wedges, plays) : null;

  return (
    <details className="wind">
      <summary>
        <Icon name="air" size={18} color="var(--green)" />
        <span className="wind-sum">
          <b>Wind</b>
          <span>{mph ? `${yards} yd plays as ${plays}` : "Calm. Tap to adjust a distance"}</span>
        </span>
        <Icon name="expand_more" size={20} className="hcp-chev" />
      </summary>

      <div className="wind-body">
        <div className="wind-dist">
          <span className="rgrp-lbl">Distance{gpsYards && !touched ? " · from GPS" : ""}</span>
          <div className="putt-step">
            <button aria-label="5 yards less" onClick={() => step(-5)}><Icon name="remove" size={22} /></button>
            <span className="num">{yards}<small> yd</small></span>
            <button aria-label="5 yards more" onClick={() => step(5)}><Icon name="add" size={22} /></button>
          </div>
        </div>

        <div className="rgrp-lbl">Wind, mph</div>
        <div className="chips" role="group" aria-label="Wind speed">
          {[0, ...WIND_SPEEDS].map((v) => (
            <button key={v} className={"chip-btn num" + (mph === v ? " on" : "")} aria-pressed={mph === v} onClick={() => pickMph(v)}>
              {v === 0 ? "Calm" : v}
            </button>
          ))}
        </div>

        {mph > 0 && (
          <>
            <div className="rgrp-lbl">It&apos;s blowing</div>
            <div className="chips" role="group" aria-label="Wind direction">
              {WIND_DIRS.map((w) => (
                <button key={w.key} className={"chip-btn" + (dir === w.key ? " on" : "")} aria-pressed={dir === w.key}
                        onClick={() => { tapFx(); setDir(w.key); }}>
                  {w.label}
                </button>
              ))}
            </div>
          </>
        )}

        <div className="wind-out" aria-live="polite">
          <span>Plays as</span>
          <b className="num">{plays}<small> yd</small></b>
          {diff !== 0 && <span className="wind-diff num">{diff > 0 ? `+${diff}` : diff} yd</span>}
        </div>
        {aim && <p className="wind-aim"><Icon name="near_me" size={14} />{aim}</p>}
        {wedge && (
          <p className="wind-aim">
            <Icon name="sports_golf" size={14} />
            <span>Your {shotLabel(wedge)} carries <span className="num">{wedge.carry}</span> yd</span>
          </p>
        )}

        <p className="hcp-fine">
          A rough guide: add about 1% per mph into the wind, take off half that downwind. Strong wind
          and high-spinning shots move more than this says.
        </p>
      </div>
    </details>
  );
}
