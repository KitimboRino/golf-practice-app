"use client";

// Milestones and records (lib/records.ts). Up next sits on top: one step
// ahead on each ladder, with how close the golfer is. Then everything
// reached, newest first, then the record book. Nothing here can be lost.
import type { GameAttempt, SavedRound, SavedSession } from "@/lib/db";
import { milestones, records, recordDate, type Milestone, type RecordRow } from "@/lib/records";
import { Icon } from "./Icon";

const GROUP_ICON: Record<Milestone["group"], string> = { scoring: "flag", round: "sports_golf", volume: "history" };
const REC_GROUPS: { key: RecordRow["group"]; label: string }[] = [
  { key: "round", label: "On the course" },
  { key: "practice", label: "On the range" },
  { key: "game", label: "Practice games" },
];

export function Records({ rounds, sessions, games, onBack }: {
  rounds: SavedRound[]; sessions: SavedSession[]; games: GameAttempt[]; onBack: () => void;
}) {
  const ms = milestones(rounds, sessions, games);
  const next = ms.filter((m) => !m.done);
  const reached = ms.filter((m) => m.done).sort((a, b) => (a.done!.date < b.done!.date ? 1 : a.done!.date > b.done!.date ? -1 : 0));
  const recs = records(rounds, sessions, games);
  const empty = !ms.length && !recs.length;

  return (
    <>
      <header className="hdr">
        <div className="hdr-row" style={{ alignItems: "center" }}>
          <button className="icon-btn" onClick={onBack} aria-label="Back">
            <Icon name="arrow_back" size={22} />
          </button>
          <div style={{ flex: 1 }}>
            <h1 className="hdr-title">Milestones &amp; records</h1>
            <div className="hdr-sub">What you&apos;ve done, and the next one up</div>
          </div>
        </div>
      </header>

      <div className="screen">
        {empty && (
          <div className="ms-empty">
            <span className="ms-badge next" aria-hidden="true"><Icon name="emoji_events" size={20} /></span>
            <p>Log a round or a range session and your first marks land here. Nothing to keep up, nothing to lose.</p>
          </div>
        )}

        {next.length > 0 && (
          <section className="ms-sec" aria-labelledby="ms-next">
            <div className="rgrp-lbl" id="ms-next">Up next</div>
            <ul className="ms-list">
              {next.map((m) => (
                <li key={m.id} className="ms-item next">
                  <span className="ms-badge next" aria-hidden="true"><Icon name={GROUP_ICON[m.group]} size={18} /></span>
                  <span className="ms-txt">
                    <b>{m.title}</b>
                    <span>{m.detail}</span>
                    {m.progress && (
                      <span className="ms-bar" role="progressbar" aria-label={`${m.title} progress`}
                            aria-valuemin={0} aria-valuemax={m.progress.need} aria-valuenow={m.progress.have}>
                        <span style={{ width: `${Math.min(100, (m.progress.have / m.progress.need) * 100)}%` }} />
                      </span>
                    )}
                  </span>
                  {m.progress && <span className="ms-side num">{m.progress.text}</span>}
                </li>
              ))}
            </ul>
          </section>
        )}

        {reached.length > 0 && (
          <section className="ms-sec" aria-labelledby="ms-reached">
            <div className="rgrp-lbl-row">
              <div className="rgrp-lbl" id="ms-reached">Reached</div>
              <span className="ms-count num">{reached.length}</span>
            </div>
            <ul className="ms-list">
              {reached.map((m) => (
                <li key={m.id} className="ms-item">
                  <span className="ms-badge" aria-hidden="true"><Icon name={GROUP_ICON[m.group]} size={18} /></span>
                  <span className="ms-txt"><b>{m.title}</b>{m.detail && <span>{m.detail}</span>}</span>
                  <span className="ms-side">{recordDate(m.done!.date)}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {REC_GROUPS.map(({ key, label }) => {
          const rows = recs.filter((r) => r.group === key);
          if (!rows.length) return null;
          return (
            <section className="ms-sec" key={key} aria-label={`Records ${label.toLowerCase()}`}>
              <div className="rgrp-lbl">{label}</div>
              <dl className="rec-list">
                {rows.map((r) => (
                  <div className="rec-row" key={r.id}>
                    <dt><b>{r.label}</b><span>{r.sub}</span></dt>
                    <dd className="num">{r.value}</dd>
                  </div>
                ))}
              </dl>
            </section>
          );
        })}
      </div>
    </>
  );
}
