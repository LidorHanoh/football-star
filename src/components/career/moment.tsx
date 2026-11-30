"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { MOVES, moveChance, movesFor, type MoveId, type PlannedMoment } from "@/lib/engine/moments";
import { hash } from "@/lib/engine/people";
import { keeperSkill } from "@/lib/engine/season";
import type { CareerSave, WorldClub } from "@/lib/engine/types";
import { cn } from "@/lib/utils";
import { Crest } from "./crest";
import { type CareerDict, fill, isEnglishName } from "./helpers";
import { Takeover } from "./situations";

const MOVE_ICON: Record<MoveId, string> = { dribble: "🪄", pace: "⚡", shoot: "🚀", pass: "🎯", tackle: "🦵", chase: "🏃", shoulder: "💪", header: "🗣️", rush: "🧤", stay: "🧱" };

/**
 * A big moment in a match: a few seconds to choose. Your attribute against
 * the opponent's level gives the odds (shown), then it's down to the dice.
 */
export function MomentTakeover({ save, planned, opp, oppLevel, oppName, t, onPick, onDone }: { save: CareerSave; planned: PlannedMoment; opp: WorldClub; oppLevel: number; oppName: string; t: CareerDict; onPick: (move: MoveId) => boolean; onDone: () => void }) {
  const mt = t.moments;
  const [picked, setPicked] = useState<MoveId | null>(null);
  const [ok, setOk] = useState<boolean | null>(null);
  const [rolling, setRolling] = useState(false);
  const pos = save.player.position;
  const moves = movesFor(pos, planned.side);
  const labels = pos === "GK" ? t.attrs.gk : t.attrs.outfield;
  const group = pos === "GK" ? "gk" : planned.side === "defend" ? "defend" : ["CB", "LB", "RB", "DM"].includes(pos) ? "push" : "attack";
  const scenes = mt.scenes[group];
  const scene = scenes[hash(`${planned.seed}`) % scenes.length];
  const value = (m: MoveId) => {
    const attr = MOVES[m].attr;
    return Math.round(attr === "keeper" ? keeperSkill(save.player.attrs) : save.player.attrs[attr]);
  };
  const attrLabel = (m: MoveId) => {
    const attr = MOVES[m].attr;
    return attr === "keeper" ? mt.keeper : labels[attr];
  };

  useEffect(() => {
    if (!rolling) return;
    const timer = setTimeout(() => setRolling(false), 1300);
    return () => clearTimeout(timer);
  }, [rolling]);

  const resultKey = picked ? `${MOVES[picked].reward}${ok ? "Ok" : "Fail"}` : "";
  return (
    <Takeover tone={ok === null || rolling ? (planned.side === "defend" ? "bad" : "blue") : ok ? "good" : "bad"} label={mt.title}>
      <div className="mb-4 flex items-center justify-center gap-2 text-sm font-bold text-white/80">
        <span className="rounded-full bg-rose-600 px-2.5 py-0.5 text-white tabular-nums">{planned.minute}&apos;</span>
        <span>{fill(mt.vs, { club: oppName })}</span>
        <Crest club={opp} className="size-6" />
      </div>
      <p className="mb-1 text-center text-xs font-bold tracking-[0.2em] text-white/60 uppercase">{planned.side === "defend" ? mt.defendTitle : mt.attackTitle}</p>
      <p className={cn("mb-5 text-center font-heading leading-snug font-bold transition-all", picked ? "text-lg text-white/70" : "text-2xl")}>{scene}</p>

      <div className="grid gap-2.5">
        {moves.map((m, i) => {
          const pct = Math.round(moveChance(save, m, oppLevel) * 100);
          const chosen = picked === m;
          if (picked && !chosen) return null;
          return (
            <button
              key={m}
              type="button"
              disabled={!!picked}
              onClick={() => {
                setPicked(m);
                setOk(onPick(m));
                setRolling(true);
              }}
              className={cn("animate-rise flex items-center gap-3 rounded-2xl border p-3 text-start backdrop-blur transition active:scale-[0.98]", chosen ? "border-white/70 bg-white/15" : "border-white/15 bg-white/5 hover:border-white/50 hover:bg-white/10")}
              style={chosen ? undefined : { animationDelay: `${120 + i * 100}ms` }}
            >
              <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-white/10 text-2xl" aria-hidden>
                {MOVE_ICON[m]}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-lg leading-tight font-bold">{mt.moves[m]}</span>
                <span className="block text-xs text-white/70 tabular-nums">
                  {attrLabel(m)} {value(m)} · {mt.rewards[MOVES[m].reward]}
                </span>
                <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-white/15">
                  <span className={cn("block h-full rounded-full", pct >= 60 ? "bg-emerald-400" : pct >= 40 ? "bg-amber-400" : "bg-rose-400")} style={{ width: `${pct}%` }} />
                </span>
              </span>
              <span className="shrink-0 font-heading text-2xl font-black tabular-nums">{pct}%</span>
            </button>
          );
        })}
      </div>

      {picked && rolling && (
        <div className="mt-6 flex flex-col items-center gap-2" aria-live="polite">
          <span className="animate-float text-5xl" aria-hidden>
            {MOVE_ICON[picked]}
          </span>
          <span className="h-2 w-48 overflow-hidden rounded-full bg-white/15">
            <span className="animate-meter block h-full rounded-full bg-white" />
          </span>
        </div>
      )}
      {picked && !rolling && ok !== null && (
        <div className="animate-pop mt-6 text-center" aria-live="polite">
          <p className={cn("font-heading text-4xl font-black", ok ? "text-emerald-300" : "text-rose-300")}>{mt.results[resultKey as keyof typeof mt.results]}</p>
          <p className="mt-1 text-sm text-white/70">{ok ? mt.okNote : mt.failNote}</p>
          <Button size="lg" className="mt-5 h-14 w-full bg-white text-base font-bold text-black hover:bg-white/90" onClick={onDone} autoFocus>
            {t.next}
          </Button>
        </div>
      )}
    </Takeover>
  );
}

/** First time abroad (Europe or the national team): pick the name for your shirt, in English. */
export function NameTakeover({ save, t, reason, onDone }: { save: CareerSave; t: CareerDict; reason: "europe" | "national"; onDone: (name: string) => void }) {
  const n = t.intlName;
  const [name, setName] = useState("");
  const valid = isEnglishName(name);
  return (
    <Takeover tone="blue" label={n.title}>
      <div className="text-center">
        <div className="animate-pop mx-auto mb-4 text-6xl" aria-hidden>
          {reason === "national" ? "🇮🇱" : "⭐"}
        </div>
        <p className="font-heading text-3xl font-black">{n.title}</p>
        <p className="mx-auto mt-2 max-w-sm text-white/80">{fill(reason === "national" ? n.national : n.europe, { name: save.player.name })}</p>
        <form
          className="mt-6 grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (valid) onDone(name.trim().replace(/\s+/g, " ").slice(0, 22));
          }}
        >
          <input
            dir="ltr"
            lang="en"
            autoFocus
            autoComplete="off"
            maxLength={22}
            value={name}
            onChange={(e) => setName(e.target.value)}
            aria-label={n.label}
            className="h-14 rounded-2xl border border-white/30 bg-white/10 px-4 text-center font-heading text-2xl font-black tracking-wide text-white uppercase outline-none placeholder:text-white/30 focus:border-white"
          />
          <p className={cn("text-xs", name && !valid ? "font-semibold text-rose-300" : "text-white/60")}>{name && !valid ? n.englishOnly : n.hint}</p>
          <Button type="submit" size="lg" disabled={!valid} className="h-14 w-full bg-white text-base font-bold text-black hover:bg-white/90">
            {n.confirm}
          </Button>
        </form>
      </div>
    </Takeover>
  );
}
