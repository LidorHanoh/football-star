"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { endSeason, summarize } from "@/lib/engine/manager/career";
import { cn } from "@/lib/utils";
import { Celebration } from "../career/celebration";
import { Crest } from "../career/crest";
import { fill } from "../career/helpers";
import { seasonLabel } from "./common";
import type { MScreenProps } from "./manager-app";
import { LeagueTable } from "./table";

/** End of the season: where you finished, the target, what the board thinks. */
export function SeasonReview({ save, world, t, c, locale, onChange }: MScreenProps) {
  const sum = summarize(save);
  const club = world.clubs.find((x) => x.id === save.clubId)!;
  const e = t.end;
  const [party, setParty] = useState(sum.champion);
  return (
    <section className="mx-auto grid max-w-lg gap-4 px-3 py-5 sm:px-4">
      {party && <Celebration trophies={["league"]} subtitle={e.champion} t={c} onClose={() => setParty(false)} />}
      <div className={cn("relative overflow-hidden rounded-3xl p-5 text-center text-white shadow-xl", sum.met ? "bg-[radial-gradient(circle_at_50%_0%,#15803d_0%,#052e16_80%)]" : "bg-[radial-gradient(circle_at_50%_0%,#9f1239_0%,#1c0a0f_80%)]")}>
        <Crest club={club} className="animate-pop mx-auto size-20" />
        <p className="mt-2 text-xs font-bold tracking-[0.2em] text-white/70 uppercase">
          {e.title} · {seasonLabel(sum.year)}
        </p>
        <p className="font-heading text-6xl font-black tabular-nums">#{sum.pos}</p>
        <p className="text-white/80">{fill(e.finished, { pos: sum.pos, of: sum.of })}</p>
        <p className="mt-3 font-heading text-2xl font-black">{sum.champion ? e.champion : sum.met ? e.met : e.missed}</p>
        <p className="text-sm text-white/75">
          {t.objectives[sum.objective]} · {fill(t.club.record, { w: sum.w, d: sum.d, l: sum.l })} · {sum.gf}:{sum.ga}
        </p>
      </div>
      {sum.topScorer && (
        <div className="flex items-center justify-between rounded-2xl border bg-card p-3">
          <span className="text-sm text-muted-foreground">⚽ {e.topScorer}</span>
          <span className="font-bold">
            {sum.topScorer.name} · {sum.topScorer.goals}
          </span>
        </div>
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
