"use client";

import { useState } from "react";
import { GameAttempt } from "@/lib/db";
import { GAMES, Game, gameById, GAME_AREA, gamePB, isPersonalBest, passed } from "@/lib/games";
import { Icon } from "./Icon";
import { SoloRound } from "./SoloRound";
import { GlareToggle } from "./GlareToggle";
import { Burst } from "./Burst";
import { AreaIcon } from "./AreaIcon";
import { tapFx, doneFx } from "@/lib/haptics";

const fmtDate = (iso: string) => {
  const d = new Date(iso + "T00:00:00");
  return isNaN(+d) ? iso : d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
};

export function Games({
  attempts, onBack, onSave, onDelete, initialId = null,
}: {
  attempts: GameAttempt[];
  onBack: () => void;
  onSave: (gameId: string, score: number) => void;
  onDelete: (id: string) => void;
  initialId?: string | null; // open straight on one game (from the drill library)
}) {
  const [openId, setOpenId] = useState<string | null>(initialId);
  const forGame = (id: string) => attempts.filter((a) => a.gameId === id);
  const rollRandom = () => {
    tapFx();
    setOpenId(GAMES[Math.floor(Math.random() * GAMES.length)].id);
  };

  const open = openId ? gameById(openId) : undefined;
  if (open) {
    return (
      <GameDetail
        game={open}
        attempts={forGame(open.id)}
        onBack={() => (initialId ? onBack() : setOpenId(null))}
        onSave={onSave}
        onDelete={onDelete}
      />
    );
  }

  return (
    <>
      <header className="hdr">
        <div className="hdr-row" style={{ alignItems: "center" }}>
          <button className="icon-btn" onClick={onBack} aria-label="Back">
            <Icon name="arrow_back" size={22} />
          </button>
          <div style={{ flex: 1 }}>
            <h1 className="hdr-title">Practice games</h1>
            <div className="hdr-sub">Practise with a number on the line</div>
          </div>
        </div>
      </header>

      <div className="screen">
        <div className="games-intro">
          <span className="icon-tile sm"><Icon name="target" size={15} /></span>
          <p>
            Each game gives you one score to write down and beat next time. You&apos;re
            competing against your own personal best, not a leaderboard.
          </p>
        </div>

        {GAMES.map((g) => {
          const pb = gamePB(forGame(g.id));
          const meta = GAME_AREA[g.area];
          return (
            <button key={g.id} className={`more-row game-row area-${g.area}`} onClick={() => setOpenId(g.id)}>
              <span className="more-ic"><AreaIcon area={g.area} size={22} color="var(--green)" /></span>
              <span className="more-txt">
                <b className="game-row-name">{g.name}<span className="game-tag">{meta.label}</span></b>
                <span>{g.scoring}{g.target != null ? ` · pass ${g.target}` : ""}</span>
              </span>
              <span className="game-row-side">
                <span className="game-row-best">
                  {pb.best === null
                    ? <span className="game-row-none">No score</span>
                    : <>Best <b className="num">{pb.best}</b></>}
                </span>
                <span className="game-row-play">Play <Icon name="chevron_right" size={16} /></span>
              </span>
            </button>
          );
        })}

        <button className="more-row game-random" onClick={rollRandom}>
          <span className="more-ic"><Icon name="shuffle" size={22} color="var(--green)" /></span>
          <span className="more-txt">
            <b>Quick random challenge</b>
            <span>A short pressure test, picked for you</span>
          </span>
          <span className="game-row-play">Roll <Icon name="arrow_forward" size={16} /></span>
        </button>
      </div>
    </>
  );
}

function GameDetail({
  game, attempts, onBack, onSave, onDelete,
}: {
  game: Game;
  attempts: GameAttempt[];
  onBack: () => void;
  onSave: (gameId: string, score: number) => void;
  onDelete: (id: string) => void;
}) {
  const [score, setScore] = useState<number | null>(null);
  const [flash, setFlash] = useState<{ kind: "pb" | "saved"; score: number } | null>(null);
  // long drills (Make 100) are counted with a stepper, not a button per score
  const big = game.attempts > 12;

  const pb = gamePB(attempts);
  const meta = GAME_AREA[game.area];
  const recent = [...attempts].sort((a, b) => b.createdAt - a.createdAt).slice(0, 8);

  const pick = (n: number) => {
    tapFx();
    setScore(n);
    setFlash(null);
  };

  const commit = (n: number) => {
    const newPB = isPersonalBest(n, attempts);
    onSave(game.id, n);
    if (newPB) doneFx(); else tapFx();
    setFlash({ kind: newPB ? "pb" : "saved", score: n });
    setScore(null);
  };
  const save = () => { if (score !== null) commit(score); };

  const flashEl = flash && (
    <div className={"game-flash" + (flash.kind === "pb" ? " pb" : "")}>
      {flash.kind === "pb" && <Burst />}
      <Icon name={flash.kind === "pb" ? "emoji_events" : "check_circle"} size={18} fill={flash.kind === "pb"} />
      {flash.kind === "pb"
        ? `New personal best: ${flash.score}`
        : `Saved: ${flash.score}${pb.best != null ? ` · best ${pb.best}` : ""}`}
      {game.target != null && (
        <span className={"game-verdict " + (passed(game, flash.score) ? "pass" : "fail")}>
          {passed(game, flash.score) ? "Passed" : `${game.target} to pass`}
        </span>
      )}
    </div>
  );

  return (
    <>
      <header className="hdr">
        <div className="hdr-row" style={{ alignItems: "center" }}>
          <button className="icon-btn" onClick={onBack} aria-label="Back">
            <Icon name="arrow_back" size={22} />
          </button>
          <div style={{ flex: 1 }}>
            <div className="hdr-eyebrow">{meta.label} game</div>
            <h1 className="hdr-title sm">{game.name}</h1>
          </div>
          <div className="hdr-actions">
            <GlareToggle />
          </div>
        </div>
      </header>

      <div className="screen">
        <div className={`game-rules area-${game.area}`}>
          <div className="game-rules-h"><Icon name="flag" size={17} color="var(--green)" />How it works</div>
          <p>{game.rules}</p>
          {game.target != null && (
            <div className="game-target">
              <Icon name="target" size={15} color="var(--blue-icon)" />
              Pass mark <b>{game.target}</b> of {game.attempts}
            </div>
          )}
        </div>

        {game.play === "round" ? (
          <>
            {flashEl && <div className={"game-entry" + (flash?.kind === "pb" ? " pb" : "")}>{flashEl}</div>}
            <SoloRound best={pb.best} onFinish={commit} />
          </>
        ) : (
        <div className={"game-entry" + (flash?.kind === "pb" ? " pb" : "")}>
          <div className="game-entry-lbl">{game.scoring}</div>
          {big ? (
            <div className="game-stepper">
              {[-10, -1].map((d) => (
                <button key={d} className="num" aria-label={`minus ${-d}`} onClick={() => pick(Math.max(0, (score ?? game.target ?? 0) + d))}>−{-d}</button>
              ))}
              <span className="num" aria-live="polite">{score ?? "–"}</span>
              {[1, 10].map((d) => (
                <button key={d} className="num" aria-label={`plus ${d}`} onClick={() => pick(Math.min(game.attempts, (score ?? game.target ?? 0) + d))}>+{d}</button>
              ))}
            </div>
          ) : (
          <div className="game-scores">
            {Array.from({ length: game.attempts + 1 }, (_, n) => (
              <button
                key={n}
                className={"game-score num" + (score === n ? " on" : "")}
                aria-pressed={score === n}
                onClick={() => pick(n)}
              >
                {n}
              </button>
            ))}
          </div>
          )}

          {flashEl}

          <button className="cta" onClick={save} disabled={score === null}>
            <Icon name="save" size={20} />Save this run
          </button>
        </div>
        )}

        <div className="game-pbline">
          {pb.best === null ? (
            "No runs logged yet — your first score sets the mark to beat."
          ) : (
            <>
              Personal best <b className="num">{pb.best}</b> · {pb.attempts} run{pb.attempts === 1 ? "" : "s"}
              {pb.lastScore != null && pb.lastDate && (
                <> · last {pb.lastScore} on {fmtDate(pb.lastDate)}</>
              )}
            </>
          )}
        </div>

        {recent.length > 0 && (
          <div className="grp" style={{ paddingTop: 6 }}>
            <div className="sec-head">
              <span className="icon-tile sm"><Icon name="history" size={15} /></span>
              <h2>Recent runs</h2>
              <span className="count-pill">{attempts.length}</span>
            </div>
            <div className="hist">
              {recent.map((a) => (
                <div className="hist-item" key={a.id}>
                  <div className="hist-row">
                    <div className="hist-l" style={{ paddingLeft: 16 }}>
                      <div className="hist-wk">
                        {fmtDate(a.date)}
                        {pb.best != null && a.score === pb.best && <span className="game-pb-tag">PB</span>}
                      </div>
                    </div>
                    <div className="hist-r">
                      <div className="hist-solid num">{a.score}</div>
                      <button
                        className="hist-del"
                        aria-label={`Delete run from ${fmtDate(a.date)}`}
                        onClick={() => onDelete(a.id)}
                      >
                        <Icon name="delete" size={19} />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </>
  );
}
