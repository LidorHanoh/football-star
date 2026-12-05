"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { Locale } from "@/i18n/config";
import { ROLE_START } from "@/lib/engine/attrs";
import { checkRecords } from "@/lib/engine/records";
import { acceptHijack, declineHijack, leverageChance, leverageHijack, winterOffer } from "@/lib/engine/hijack";
import type { CareerSave, World } from "@/lib/engine/types";
import { cn } from "@/lib/utils";
import { Crest } from "./crest";
import { Face } from "./face";
import { type CareerDict, clubName, fill, money } from "./helpers";
import { Takeover } from "./situations";

/**
 * The winter window: the club from the dinner wants you now. Sign and move
 * for the second half, wave the offer at your club for a raise, or stay loyal.
 */
export function WinterWindow({ save, world, t, locale, onChange }: { save: CareerSave; world: World; t: CareerDict; locale: Locale; onChange: (s: CareerSave) => void }) {
  const w = t.winter;
  const offer = winterOffer(save);
  const [result, setResult] = useState<{ next: CareerSave; text: string; good: boolean } | null>(null);
  if (!offer && !result) return null;
  if (result)
    return (
      <Takeover label={w.title} tone={result.good ? "good" : "bad"}>
        <p className="animate-pop text-center font-heading text-2xl font-black">{result.text}</p>
        <Button size="lg" className="mt-6 h-14 w-full bg-white text-base font-bold text-black hover:bg-white/90" onClick={() => {
          // Close this screen first: the offer is gone once the save updates.
          const next = result.next;
          setResult(null);
          onChange(next);
        }} autoFocus>
          {t.next}
        </Button>
      </Takeover>
    );
  const club = world.clubs.find((c) => c.id === offer!.clubId)!;
  const mine = world.clubs.find((c) => c.id === save.contract!.clubId)!;
  const league = world.leagues.find((l) => l.key === club.leagueKey);
  const agent = save.agent;
  const stepUp = club.teamRating >= mine.teamRating + 2;
  const pct = Math.round(leverageChance(save) * 100);
  return (
    <Takeover label={w.title} tone="gold">
      <p className="text-center text-xs font-black tracking-[0.25em] text-amber-200 uppercase">❄️ {w.kicker}</p>
      {save.hijack?.streak && <p className="animate-pop mx-auto mt-1 w-fit rounded-full bg-orange-500 px-3 py-0.5 text-xs font-black">🔥 {w.streak}</p>}
      <h2 className="mt-1 text-center font-heading text-3xl leading-tight font-black">{fill(w.title, { club: clubName(world, club.id, locale) })}</h2>
      <div className="mt-4 flex items-center justify-center gap-4">
        <div className="flex flex-col items-center gap-1 opacity-70">
          <span className="grid size-14 place-items-center rounded-2xl bg-white">
            <Crest club={mine} className="size-11" />
          </span>
          <span className="max-w-24 truncate text-xs">{clubName(world, mine.id, locale)}</span>
        </div>
        <span className="text-3xl rtl:rotate-180" aria-hidden>
          ➜
        </span>
        <div className="flex flex-col items-center gap-1">
          <span className="grid size-20 place-items-center rounded-2xl bg-white shadow-[0_0_40px_rgba(251,191,36,0.5)]">
            <Crest club={club} className="size-16" />
          </span>
          <span className="max-w-28 truncate text-xs font-bold">{league ? (league.name[locale] ?? league.name.en) : ""}</span>
        </div>
      </div>
      <p className="mt-4 text-center text-lg font-semibold italic">“{w.quote}”</p>

      <dl className="mt-4 grid grid-cols-3 gap-2 text-center text-sm">
        <div className="rounded-xl bg-white/10 p-2">
          <dt className="text-[11px] text-white/70">{t.offers.wage}</dt>
          <dd className="font-heading font-black tabular-nums">{money(offer!.wage, locale)}</dd>
          <dd className="text-[10px] text-white/60 tabular-nums">{fill(w.now, { wage: money(save.contract!.wage, locale) })}</dd>
        </div>
        <div className="rounded-xl bg-white/10 p-2">
          <dt className="text-[11px] text-white/70">{t.offers.role}</dt>
          <dd className="font-heading font-black">{t.roles[offer!.role]}</dd>
          <dd className="text-[10px] text-white/60">{fill(t.offers.startChance, { pct: Math.round(ROLE_START[offer!.role] * 100) })}</dd>
        </div>
        <div className="rounded-xl bg-white/10 p-2">
          <dt className="text-[11px] text-white/70">{t.offers.trust}</dt>
          <dd className="font-heading font-black tabular-nums">{offer!.trust}</dd>
          <dd className="text-[10px] text-white/60">{fill(t.offers.years, { n: offer!.years })}</dd>
        </div>
      </dl>
      <p className="mt-2 text-center text-xs text-amber-100/80">⚠️ {w.cupTied}</p>

      {agent && (
        <div className="mt-4 flex items-start gap-2.5 rounded-2xl bg-white/10 p-3 text-sm">
          <Face seed={agent.face} kind="agent" className="size-10 shrink-0 overflow-hidden rounded-full" />
          <p>
            <span className="block text-xs text-white/60">{agent.name}</span>
            {stepUp ? w.agentGo : w.agentStay}
          </p>
        </div>
      )}

      <div className="mt-5 grid gap-2">
        <Button size="lg" className="shine h-14 bg-amber-400 text-base font-black text-black hover:bg-amber-300" onClick={() => setResult({ next: checkRecords(acceptHijack(save, world), world), text: fill(w.moved, { club: clubName(world, club.id, locale) }), good: true })}>
          ✍️ {w.accept}
        </Button>
        <Button
          size="lg"
          variant="outline"
          className={cn("h-14 border-white/40 bg-transparent text-base font-bold text-white hover:bg-white/10")}
          onClick={() => {
            const r = leverageHijack(save);
            setResult({ next: r.save, text: r.won ? w.leverageWon : w.leverageLost, good: r.won });
          }}
        >
          💰 {fill(w.leverage, { pct })}
        </Button>
        <Button size="lg" variant="ghost" className="h-12 text-base text-white hover:bg-white/10" onClick={() => setResult({ next: declineHijack(save), text: w.stayed, good: true })}>
          🤝 {fill(w.stay, { club: clubName(world, mine.id, locale) })}
        </Button>
      </div>
    </Takeover>
  );
}
