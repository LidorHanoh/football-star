"use client";

import { FastForwardIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { halfTime, outcomeOdds, playRound, positionNow, TALK } from "@/lib/engine/manager/career";
import type { ManagerSave, MMatch, TeamTalk } from "@/lib/engine/manager/types";
import { cn } from "@/lib/utils";
import { Crest } from "../career/crest";
import { money, teamName } from "../career/helpers";
import { Takeover } from "../career/situations";
import { storeManager } from "./common";
import { matchTag } from "./cups";
import type { MScreenProps } from "./manager-app";

const TALKS: TeamTalk[] = ["attack", "steady", "defend"];
const TALK_ICON: Record<TeamTalk, string> = { attack: "🔥", steady: "🧠", defend: "🧱" };

/**
 * Half a season, match by match: results tick in; in the big matches it stops
 * at half-time and you choose what to tell the players (odds shown). At the
 * end: league position and the board's mood.
 */
export function PlayHalf({ save: initial, world, t, c, locale, onChange: commit, onClose }: MScreenProps & { onClose: () => void }) {
  const p = t.play;
  // Plays on its own copy (saved to the device every round) and hands it back on close,
  // so the season-end or sacked screen doesn't replace this one mid-summary.
  const [save, setSave] = useState(initial);
  const onChange = (n: ManagerSave) => {
    setSave(n);
    storeManager(n);
  };
  const [fast, setFast] = useState(false);
  const [talked, setTalked] = useState<MMatch | null>(null);
  const [start] = useState(() => ({ matches: initial.season?.matches.length ?? 0, confidence: initial.confidence, budget: initial.budget, half: initial.season?.halvesPlayed ?? 0 }));

  const s = save.season;
  const done = !s || save.phase !== "season" || s.halvesPlayed !== start.half;
  const live = s?.live;

  useEffect(() => {
    if (done || live || talked) return;
    const id = setTimeout(() => onChange(playRound(save, world)), fast ? 90 : 650);
    return () => clearTimeout(id);
     
  }, [save, done, live, talked, fast, world]);

  const mine = (s?.matches ?? []).slice(start.matches);
  const name = (id: string) => teamName(world, id, locale, "first", 30);
  const scorerName = (id: string) => save.squad.find((x) => x.id === id)?.name.split(" ").at(-1) ?? "";

  return (
    <div role="dialog" aria-modal="true" aria-label={t.home.play1} className="fixed inset-0 z-50 overflow-y-auto bg-[radial-gradient(circle_at_50%_0%,#0c4a6e_0%,#020617_70%)] text-white">
      <div className="mx-auto flex min-h-full max-w-lg flex-col px-3 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="mb-3 flex items-center justify-between">
          <p className="font-heading text-lg font-black">{done ? p.halfDone : `${p.round.replace("{n}", String((s?.round ?? 0) + 1))}`}</p>
          {!done && (
            <Button size="sm" variant="ghost" className={cn("text-white hover:bg-white/10", fast && "bg-white/15")} onClick={() => setFast((f) => !f)}>
              <FastForwardIcon aria-hidden /> {p.skip}
            </Button>
          )}
        </div>
        <ol className="grid gap-1.5">
          {[...mine].reverse().map((m, i) => {
            const opp = world.clubs.find((c) => c.id === m.opponentId)!;
            const res = m.pens ? (m.pens === "won" ? "w" : "l") : m.gf > m.ga ? "w" : m.gf === m.ga ? "d" : "l";
            return (
              <li key={m.round} className={cn("flex items-center gap-2 rounded-2xl border p-2", m.comp && m.comp !== "league" ? "border-amber-300/40 bg-amber-300/10" : "border-white/10 bg-white/5", i === 0 && "animate-rise")}>
                <span className={cn("grid size-8 shrink-0 place-items-center rounded-lg text-xs font-black", res === "w" ? "bg-emerald-500" : res === "d" ? "bg-slate-500" : "bg-rose-600")}>{res === "w" ? p.win[0] : res === "d" ? p.draw[0] : p.loss[0]}</span>
                <Crest club={opp} className="size-7 shrink-0" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold">
                    {name(opp.id)} <span className="text-xs font-normal text-white/60">({m.home ? t.home.home : t.home.away})</span>
                  </span>
                  {matchTag(m, world, save, c) && <span className="block truncate text-[11px] font-bold text-amber-300">🏆 {matchTag(m, world, save, c)}{m.pens ? ` · ${m.pens === "won" ? p.pensWon : p.pensLost}` : ""}</span>}
                  {m.scorers.length > 0 && <span className="block truncate text-[11px] text-white/60">⚽ {m.scorers.map(scorerName).join(", ")}</span>}
                </span>
                {m.talk && <span aria-hidden>{TALK_ICON[m.talk.pick]}</span>}
                <span dir="ltr" className="font-heading text-xl font-black tabular-nums">
                  {m.gf}–{m.ga}
                </span>
              </li>
            );
          })}
        </ol>

        {done && (
          <div className="animate-pop mt-auto grid gap-3 pt-6">
            <div className="grid grid-cols-2 gap-2 text-center">
              <div className="rounded-2xl bg-white/10 p-3">
                <p className="font-heading text-4xl font-black tabular-nums">#{positionNow(save)}</p>
                <p className="text-xs text-white/70">{t.home.position}</p>
              </div>
              <div className="rounded-2xl bg-white/10 p-3">
                <p className="font-heading text-4xl font-black tabular-nums">
                  {save.confidence}
                  <span className={cn("ms-1 text-base", save.confidence >= start.confidence ? "text-emerald-300" : "text-rose-300")}>
                    {save.confidence >= start.confidence ? "▲" : "▼"}
                    {Math.abs(save.confidence - start.confidence)}
                  </span>
                </p>
                <p className="text-xs text-white/70">{p.boardNow}</p>
              </div>
            </div>
            <p className="flex items-center justify-between rounded-2xl bg-white/10 px-3 py-2 text-sm">
              <span className="text-white/70">💰 {t.finance.halfMoney}</span>
              <span dir="ltr" className={cn("font-heading text-lg font-black tabular-nums", save.budget >= start.budget ? "text-emerald-300" : "text-rose-300")}>
                {save.budget >= start.budget ? "+" : "−"}
                {money(Math.abs(save.budget - start.budget), locale)}
              </span>
            </p>
            <Button size="lg" className="h-14 bg-white text-lg font-black text-black hover:bg-white/90" onClick={() => {
              commit(save);
              onClose();
            }} autoFocus>
              {p.continue}
            </Button>
          </div>
        )}
      </div>

      {live && <HalfTimeCall save={save} t={t} c={c} locale={locale} world={world} onPick={(talk) => {
        const next = halfTime(save, world, talk);
        const m = next.season?.matches.at(-1);
        onChange(next);
        if (m) setTalked(m);
      }} />}
      {talked && (
        <Takeover tone={talked.gf > talked.ga ? "good" : talked.gf === talked.ga ? "dark" : "bad"} label={p.ft}>
          <div className="text-center">
            <p className="text-xs font-bold tracking-[0.2em] text-white/60 uppercase">{p.ft}</p>
            <p dir="ltr" className="animate-pop my-3 font-heading text-7xl font-black tabular-nums">
              {talked.gf}–{talked.ga}
            </p>
            <p className="text-white/80">{name(talked.opponentId)}</p>
            {matchTag(talked, world, save, c) && <p className="mt-1 text-sm font-bold text-amber-300">🏆 {matchTag(talked, world, save, c)}</p>}
            {talked.pens && <p className="mt-1 font-bold">{talked.pens === "won" ? p.pensWon : p.pensLost}</p>}
            <p className="mt-2 text-sm text-white/60">
              {p.ht}: <span dir="ltr">{talked.talk?.htFor}–{talked.talk?.htAgainst}</span> · {TALK_ICON[talked.talk!.pick]} {p.talks[talked.talk!.pick]}
            </p>
            <p className="mt-3 font-heading text-2xl font-black">{talked.stage ? (talked.gf > talked.ga || talked.pens === "won" ? p.through : p.out) : talkVerdict(talked) > 0 ? p.talkWorked : talkVerdict(talked) < 0 ? p.talkFailed : p.draw}</p>
            <Button size="lg" className="mt-6 h-14 w-full bg-white text-base font-bold text-black hover:bg-white/90" onClick={() => setTalked(null)} autoFocus>
              {p.continue}
            </Button>
          </div>
        </Takeover>
      )}
    </div>
  );
}

/** +1 the call paid off (gained ground or kept a lead), −1 it went wrong, 0 nothing changed. */
function talkVerdict(m: MMatch) {
  const d0 = m.talk!.htFor - m.talk!.htAgainst;
  const d1 = m.gf - m.ga;
  return d1 > d0 ? 1 : d1 < d0 ? -1 : Math.sign(d1);
}

/** Half-time in a big match: three calls, each with its odds. */
function HalfTimeCall({ save, t, c, world, locale, onPick }: { save: ManagerSave; t: MScreenProps["t"]; c: MScreenProps["c"]; world: MScreenProps["world"]; locale: MScreenProps["locale"]; onPick: (talk: TeamTalk) => void }) {
  const live = save.season!.live!;
  const p = t.play;
  const opp = world.clubs.find((c) => c.id === live.opponentId)!;
  const club = world.clubs.find((c) => c.id === save.clubId)!;
  const [home, away] = live.home ? [club, opp] : [opp, club];
  const [hg, ag] = live.home ? [live.htFor, live.htAgainst] : [live.htAgainst, live.htFor];
  return (
    <Takeover tone="blue" label={p.ht}>
      <p className="text-center text-xs font-bold tracking-[0.2em] text-white/60 uppercase">⏸ {p.ht}</p>
      {/* Home on the start side, its goals next to it (follows the page direction). */}
      <div className="my-4 flex items-center justify-center gap-3 font-heading text-6xl font-black tabular-nums">
        <Crest club={home} className="size-14" />
        <span>{hg}</span>
        <span className="text-white/50">–</span>
        <span>{ag}</span>
        <Crest club={away} className="size-14" />
      </div>
      {matchTag(live, world, save, c) && <p className="mb-1 text-center text-sm font-black text-amber-300">🏆 {matchTag(live, world, save, c)}</p>}
      <p className="mb-1 text-center text-sm text-white/70">
        {teamName(world, home.id, locale, "first", 30)} – {teamName(world, away.id, locale, "first", 30)}
      </p>
      <p className="mb-5 text-center font-heading text-2xl font-bold">{p.talkTitle}</p>
      <div className="grid gap-2.5">
        {TALKS.map((k, i) => {
          const o = outcomeOdds(live.htFor, live.htAgainst, live.xgFor * TALK[k].for, live.xgAgainst * TALK[k].against);
          const pct = (x: number) => Math.round(x * 100);
          return (
            <button key={k} type="button" onClick={() => onPick(k)} className="animate-rise flex items-center gap-3 rounded-2xl border border-white/15 bg-white/5 p-3 text-start transition hover:border-white/50 hover:bg-white/10 active:scale-[0.98]" style={{ animationDelay: `${120 + i * 100}ms` }}>
              <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-white/10 text-2xl" aria-hidden>
                {TALK_ICON[k]}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-lg leading-tight font-bold">{p.talks[k]}</span>
                <span className="block text-xs text-white/60">{p.talkHints[k]}</span>
                <span className="mt-1.5 flex h-2 overflow-hidden rounded-full" aria-hidden>
                  <span className="bg-emerald-400" style={{ width: `${pct(o.win)}%` }} />
                  <span className="bg-slate-400" style={{ width: `${pct(o.draw)}%` }} />
                  <span className="bg-rose-400" style={{ width: `${pct(o.loss)}%` }} />
                </span>
                <span className="mt-1 flex justify-between text-[11px] font-bold tabular-nums text-white/80">
                  <span>
                    {p.win} {pct(o.win)}%
                  </span>
                  <span>
                    {p.draw} {pct(o.draw)}%
                  </span>
                  <span>
                    {p.loss} {pct(o.loss)}%
                  </span>
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </Takeover>
  );
}
