"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { endSeason, summarize } from "@/lib/engine/manager/career";
import { cn } from "@/lib/utils";
import { Celebration } from "../career/celebration";
import { Crest } from "../career/crest";
import { fill, money } from "../career/helpers";
import { seasonLabel } from "./common";
import { cupName } from "./cups";
import { TrophyArt } from "../career/trophy";
import type { MScreenProps } from "./manager-app";
import { LeagueTable } from "./table";

/** End of the season: where you finished, the target, what the board thinks. */
export function SeasonReview({ save, world, t, c, locale, onChange }: MScreenProps) {
  const e = t.end;
  const sum = summarize(save, world);
  const trophies = sum.trophies ?? [];
  const ladder = ["isr", "isr2", "isr3", "isr4", "eng1", "eng2"];
  const li = ladder.indexOf(save.season!.leagueKey);
  const nextLeague = sum.moved && li >= 0 ? world.leagues.find((l) => l.key === ladder[li + (sum.moved === "up" ? -1 : 1)]) : undefined;
  const cup = cupName(world, save, c);
  const comp = sum.euroRun ? c.comps[sum.euroRun.comp] : "";
  const runs = [
    sum.cupRun?.won ? fill(e.won, { name: cup }) : sum.cupRun?.last ? fill(e.cupOut, { cup, stage: c.stages[sum.cupRun.last] }) : fill(e.noCup, { cup }),
    ...(sum.euroRun ? [sum.euroRun.won ? fill(e.won, { name: comp }) : sum.euroRun.last === "league" ? fill(e.euroLeague, { comp }) : fill(e.euroOut, { comp, stage: c.stages[sum.euroRun.last] })] : []),
  ];
  const club = world.clubs.find((x) => x.id === save.clubId)!;
  const [party, setParty] = useState(trophies.length > 0);
  return (
    <section className="mx-auto grid max-w-lg gap-4 px-3 py-5 sm:px-4">
      {party && <Celebration trophies={trophies} subtitle={sum.champion ? e.champion : fill(e.won, { name: trophies[0] === "cup" ? cup : c.comps[trophies[0] as "cl" | "el"] })} t={c} onClose={() => setParty(false)} />}
      <div className={cn("relative overflow-hidden rounded-3xl p-5 text-center text-white shadow-xl", sum.met ? "bg-[radial-gradient(circle_at_50%_0%,#15803d_0%,#052e16_80%)]" : "bg-[radial-gradient(circle_at_50%_0%,#9f1239_0%,#1c0a0f_80%)]")}>
        <Crest club={club} className="animate-pop mx-auto size-20" />
        <p className="mt-2 text-xs font-bold tracking-[0.2em] text-white/70 uppercase">
          {e.title} · {seasonLabel(sum.year)}
        </p>
        <p className="font-heading text-6xl font-black tabular-nums">#{sum.pos}</p>
        <p className="text-white/80">{fill(e.finished, { pos: sum.pos, of: sum.of })}</p>
        <p className="mt-3 font-heading text-2xl font-black">{sum.champion ? e.champion : sum.met ? e.met : e.missed}</p>
        {sum.moved && (
          <p className={cn("animate-pop mx-auto mt-2 w-fit rounded-full px-4 py-1 font-heading text-lg font-black", sum.moved === "up" ? "bg-emerald-400 text-emerald-950" : "bg-white text-rose-700")}>
            {sum.moved === "up" ? e.promoted : e.relegated}
          </p>
        )}
        <p className="text-sm text-white/75">
          {t.objectives[sum.objective]} · {fill(t.club.record, { w: sum.w, d: sum.d, l: sum.l })} · {sum.gf}:{sum.ga}
        </p>
      </div>
      {trophies.length > 0 && (
        <div className="flex flex-wrap items-end justify-center gap-4 rounded-2xl border bg-card p-3">
          {trophies.map((k) => (
            <TrophyArt key={k} kind={k} className="animate-pop h-20" />
          ))}
        </div>
      )}
      <div className="grid gap-1 rounded-2xl border bg-card p-3 text-sm font-semibold">
        {runs.map((x) => (
          <p key={x}>🏆 {x}</p>
        ))}
        {sum.qualified && <p className="text-sky-600 dark:text-sky-400">{fill(e.qualified, { comp: c.comps[sum.qualified] })}</p>}
      </div>
      {sum.profit !== undefined && (
        <p className={cn("rounded-2xl border bg-card p-3 text-sm font-bold", sum.profit >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400")}>
          💰 {fill(sum.profit >= 0 ? t.finance.profit : t.finance.loss, { n: money(Math.abs(sum.profit), locale) })}
        </p>
      )}
      {sum.topScorer && (
        <div className="flex items-center justify-between rounded-2xl border bg-card p-3">
          <span className="text-sm text-muted-foreground">⚽ {e.topScorer}</span>
          <span className="font-bold">
            {sum.topScorer.name} · {sum.topScorer.goals}
          </span>
        </div>
      )}
      {sum.moved && nextLeague && (
        <p className="rounded-2xl border bg-card p-3 text-sm font-semibold">{fill(sum.moved === "up" ? e.promotedText : e.relegatedText, { league: nextLeague.name[locale] ?? nextLeague.name.en })}</p>
      )}
      <div className="rounded-2xl border bg-card p-3 text-sm">
        <p className="font-bold">🏢 {t.home.board}</p>
        <p className="text-muted-foreground">{sum.met ? e.boardMet : e.boardMissed}</p>
      </div>
      <LeagueTable save={save} world={world} locale={locale} t={t} />
      <Button size="lg" className="shine sticky bottom-3 h-14 bg-sky-600 text-lg font-black text-white hover:bg-sky-700" onClick={() => onChange(endSeason(save, world))}>
        {e.next}
      </Button>
    </section>
  );
}
