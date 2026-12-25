"use client";

import { useEffect, useState } from "react";
import { getMeta, setMeta, delMeta } from "@/lib/db";
import { localDate } from "@/lib/date";
import { tapFx, doneFx, bumpFx } from "@/lib/haptics";
import {
  WEEK_KEY, GYM_KEY, WEEK_PARTS, TEMPLATES, PART_MAX,
  weekProgress, weekLine, templateName, addGym, removeGym, sanitizeTemplate, sanitizeGymLog,
  type WeekTemplate, type WeekPart,
} from "@/lib/week";
import { Icon } from "./Icon";

// "This week" on the home screen: the golfer's weekly template (rounds,
// practice, gym) against what's been logged since Monday.
export function WeekCard({ sessions, rounds, games = [] }: {
  sessions: { date: string }[]; rounds: { date: string }[]; games?: { date: string }[];
}) {
  const [tpl, setTpl] = useState<WeekTemplate | null>(null);
  const [gym, setGym] = useState<string[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [editing, setEditing] = useState<WeekTemplate | null>(null);

  useEffect(() => {
    Promise.all([getMeta(WEEK_KEY), getMeta(GYM_KEY)]).then(([t, g]) => {
      setTpl(sanitizeTemplate(t));
      setGym(sanitizeGymLog(g) ?? []);
      setLoaded(true);
    });
  }, []);

  if (!loaded) return null;

  const today = localDate();
  const gymToday = gym.includes(today);

  const logGym = () => {
    const next = addGym(gym, today);
    setGym(next);
    setMeta(GYM_KEY, next);
    doneFx();
  };
  const undoGym = () => {
    const next = removeGym(gym, today);
    setGym(next);
    setMeta(GYM_KEY, next);
    tapFx();
  };
  const save = () => {
    if (!editing) return;
    const t = sanitizeTemplate(editing);
    if (!t) { bumpFx(); return; }
    doneFx();
    setTpl(t);
    setMeta(WEEK_KEY, t);
    setEditing(null);
  };
  const remove = () => {
    tapFx();
    setTpl(null);
    delMeta(WEEK_KEY);
    setEditing(null);
  };
  const stepPart = (k: WeekPart, d: number) => {
    if (!editing) return;
    const v = Math.max(0, Math.min(PART_MAX, editing[k] + d));
    if (v === editing[k]) { bumpFx(); return; }
    tapFx();
    setEditing({ ...editing, [k]: v });
  };

  if (editing) {
    const total = editing.rounds + editing.practice + editing.gym;
    return (
      <section className="wk" aria-label="Set your week">
        <div className="wk-h">
          <b>Your week</b>
          <button className="wk-link" onClick={() => { tapFx(); setEditing(null); }}>Cancel</button>
        </div>
        <div className="wk-tpls" role="group" aria-label="Templates">
          {TEMPLATES.map((x) => {
            const on = x.t.rounds === editing.rounds && x.t.practice === editing.practice && x.t.gym === editing.gym;
            return (
              <button key={x.key} className={"wk-tpl" + (on ? " on" : "")} aria-pressed={on}
                      onClick={() => { tapFx(); setEditing({ ...x.t }); }}>
                <b>{x.name}</b>
                <small>{x.note}</small>
              </button>
            );
          })}
        </div>
        <div className="wk-steps">
          {WEEK_PARTS.map((w) => (
            <div className="wk-step" key={w.key}>
              <span>{w.label}</span>
              <div>
                <button aria-label={`One fewer ${w.one}`} onClick={() => stepPart(w.key, -1)}><Icon name="remove" size={18} /></button>
                <b className="num" aria-live="polite">{editing[w.key]}</b>
                <button aria-label={`One more ${w.one}`} onClick={() => stepPart(w.key, 1)}><Icon name="add" size={18} /></button>
              </div>
            </div>
          ))}
        </div>
        <div className="wk-edit-go">
          <button className="cta" onClick={save} disabled={total === 0}>
            <Icon name="check" size={20} />Set this week
          </button>
          {tpl && <button className="wk-link" onClick={remove}>Stop tracking my week</button>}
        </div>
      </section>
    );
  }

  if (!tpl) {
    return (
      <button className="wk-set" onClick={() => { tapFx(); setEditing({ ...TEMPLATES[0].t }); }}>
        <Icon name="event" size={18} />
        <span className="wk-set-txt"><b>Plan your week</b><small>Rounds, practice and gym, counted as you go</small></span>
        <Icon name="chevron_right" size={18} />
      </button>
    );
  }

  const p = weekProgress(tpl, { sessions, rounds, gym, games });

  return (
    <section className={"wk" + (p.allDone ? " all" : "")} aria-label="This week">
      <div className="wk-h">
        <b>This week</b>
        <span className="wk-name">{templateName(tpl)}</span>
        <button className="wk-link" onClick={() => { tapFx(); setEditing({ ...tpl }); }}>Edit</button>
      </div>
      <div className="wk-parts">
        {WEEK_PARTS.filter((w) => tpl[w.key] > 0 || p[w.key].done > 0).map((w) => {
          const { done, of } = p[w.key];
          const slots = Math.max(of, done);
          return (
            <div className={"wk-part" + (done >= of ? " met" : "")} key={w.key}>
              <div className="wk-part-h">
                <Icon name={w.icon} size={15} />
                <span>{w.label}</span>
              </div>
              <b className="wk-part-n num">{done}<small>/{of}</small></b>
              <div className="wk-pips" aria-hidden>
                {Array.from({ length: slots }, (_, i) => <i key={i} className={i < done ? (i < of ? "in" : "extra") : ""} />)}
              </div>
              {w.key === "gym" && (
                <div className="wk-gym">
                  <button onClick={logGym} aria-label="Log a gym session today"><Icon name="add" size={14} />Today</button>
                  {gymToday && <button onClick={undoGym} aria-label="Undo today's gym session"><Icon name="undo" size={14} /></button>}
                </div>
              )}
            </div>
          );
        })}
      </div>
      <p className="wk-line">{weekLine(p)}</p>
    </section>
  );
}
