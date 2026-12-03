"use client";

import { Loader2Icon, TargetIcon, WalletIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { Locale } from "@/i18n/config";
import { clubStars } from "@/lib/engine/career";
import { moveClub, takeJob } from "@/lib/engine/manager/career";
import type { JobOffer, ManagerSave } from "@/lib/engine/manager/types";
import { clubKit } from "@/lib/engine/people";
import type { World } from "@/lib/engine/types";
import { cn } from "@/lib/utils";
import { Crest } from "../career/crest";
import { Face } from "../career/face";
import { fill, money, teamName } from "../career/helpers";
import { ClubStars } from "../career/offers";
import { CountryFlag } from "../career/region-picker";
import { homeLeague } from "@/lib/engine/manager/leagues";
import { squadRowsFor } from "@/lib/engine/manager/market";
import { leagueFile, type ManagerDict } from "./common";
import type { MScreenProps } from "./manager-app";

/** One job as a big card in the club's colours. */
export function OfferCard({ offer, world, t, locale, busy, onAccept, label }: { offer: JobOffer; world: World; t: ManagerDict; locale: Locale; busy: boolean; onAccept: () => void; label?: string }) {
  const club = world.clubs.find((c) => c.id === offer.clubId)!;
  const league = world.leagues.find((l) => l.key === club.leagueKey);
  const kit = clubKit(club);
  return (
    <div className="relative overflow-hidden rounded-3xl text-white shadow-lg" style={{ background: `linear-gradient(120deg, ${kit.primary} 0%, color-mix(in oklab, ${kit.primary} 45%, #0b1220) 55%, #0b1220 100%)` }}>
      <span aria-hidden className="animate-sweep pointer-events-none absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/15 to-transparent" />
      <Crest club={club} className="pointer-events-none absolute -end-6 -bottom-8 size-36 opacity-15" />
      {offer.why && <p className="relative mx-4 mt-3 w-fit rounded-full bg-white/90 px-3 py-0.5 text-xs font-black text-black">{t.offers.why[offer.why]}</p>}
      <div className="relative flex items-center gap-3 p-4">
        <span className="grid size-16 shrink-0 place-items-center rounded-2xl bg-white shadow-lg">
          <Crest club={club} className="size-12" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-heading text-xl font-black">{teamName(world, club.id, locale, "first", 30)}</p>
          <p className="flex items-center gap-1.5 text-xs text-white/80">
            {league && <CountryFlag country={league.country} className="size-3.5 rounded-full" />}
            <span className="truncate">{league ? (league.name[locale] ?? league.name.en) : ""}</span>
            <ClubStars club={club} />
          </p>
        </div>
      </div>
      <dl className="relative grid grid-cols-2 gap-2 px-4 pb-3 text-sm">
        <div className="rounded-xl bg-black/25 p-2">
          <dt className="flex items-center gap-1 text-[11px] text-white/70">
            <TargetIcon className="size-3" aria-hidden /> {t.offers.target}
          </dt>
          <dd className="font-bold">{t.objectives[offer.objective]}</dd>
        </div>
        <div className="rounded-xl bg-black/25 p-2">
          <dt className="flex items-center gap-1 text-[11px] text-white/70">
            <WalletIcon className="size-3" aria-hidden /> {t.offers.budget}
          </dt>
          <dd className="font-bold tabular-nums">{money(offer.budget, locale)}</dd>
        </div>
      </dl>
      <div className="relative border-t border-white/10 bg-black/25 p-3">
        <Button size="lg" className="h-12 w-full bg-white font-black text-black hover:bg-white/90" disabled={busy} onClick={onAccept}>
          {busy ? <Loader2Icon className="animate-spin" aria-hidden /> : null} {label ?? t.offers.accept}
        </Button>
      </div>
      <span className="sr-only">{clubStars(club)}</span>
    </div>
  );
}

/** Load the club's squad, then sign (new job) or move (from a good season). */
export function useSignJob(save: ManagerSave, world: World, onChange: (s: ManagerSave) => void, mode: "take" | "move") {
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const sign = async (offer: JobOffer) => {
    setBusy(offer.id);
    setFailed(false);
    try {
      const club = world.clubs.find((c) => c.id === offer.clubId)!;
      const file = await leagueFile(homeLeague(club));
      const fileRows = file[club.id];
      if (!fileRows?.length) throw new Error("no squad");
      // The squad as it is now: who left and who arrived since, everyone older.
      const year = mode === "take" ? (save.season ? save.season.year + 1 : (save.startYear ?? 2026)) : save.season!.year;
      const { rows, ids } = squadRowsFor(save, club.id, fileRows, year);
      onChange(mode === "take" ? takeJob(save, offer.id, world, rows, ids) : moveClub(save, offer.id, world, rows, ids));
    } catch {
      setFailed(true);
    } finally {
      setBusy(null);
    }
  };
  return { busy, failed, sign };
}

export function JobOffers({ save, world, t, locale, onChange }: MScreenProps) {
  const sacked = save.phase === "sacked";
  const { busy, failed, sign } = useSignJob(save, world, onChange, "take");
  const ex = save.history.length === 0 ? save.exPlayer : undefined;
  return (
    <section className="mx-auto grid max-w-lg gap-4 px-3 py-5 sm:px-4">
      {sacked ? (
        <div className="animate-pop rounded-3xl border border-rose-500/40 bg-rose-500/10 p-4">
          <p className="font-heading text-2xl font-black">🚪 {t.offers.sackedTitle}</p>
          <p className="text-sm text-muted-foreground">{t.offers.sackedText}</p>
        </div>
      ) : (
        <div className="flex items-center gap-3">
          <Face seed={save.manager.face} kind={save.manager.playerFace ? "player" : "manager"} className="size-14 rounded-2xl" />
          <div>
            <p className="text-xs font-bold tracking-[0.2em] text-sky-600 uppercase">📞 {t.offers.kicker}</p>
            <h1 className="font-heading text-3xl leading-tight font-black">{ex ? t.offers.exTitle : t.offers.title}</h1>
            <p className="text-sm text-muted-foreground">{ex ? fill(t.offers.exText, { seasons: ex.seasons, peak: ex.peak, trophies: ex.trophies }) : fill(t.offers.subtitle, { n: save.offers.length })}</p>
          </div>
        </div>
      )}
      {ex && <p className="rounded-2xl bg-amber-500/15 p-3 text-sm font-semibold text-amber-800 dark:text-amber-200">🤝 {t.offers.respect}</p>}
      {failed && <p className="rounded-xl bg-destructive/10 p-2 text-sm font-semibold text-destructive">{t.offers.failed}</p>}
      <ul className="grid gap-3">
        {save.offers.map((o, i) => (
          <li key={o.id} className="animate-rise" style={{ animationDelay: `${i * 110}ms` }}>
            <OfferCard offer={o} world={world} t={t} locale={locale} busy={busy === o.id} onAccept={() => sign(o)} />
          </li>
        ))}
      </ul>
    </section>
  );
}

/** No more calls: the end, with the numbers. */
export function CareerOver({ save, world, t, locale, onNew }: MScreenProps & { onNew: () => void }) {
  return (
    <section className="mx-auto grid max-w-lg gap-4 px-4 py-8 text-center">
      <Face seed={save.manager.face} kind={save.manager.playerFace ? "player" : "manager"} className="mx-auto size-28 rounded-3xl" />
      <h1 className="font-heading text-3xl font-black">{t.over.title}</h1>
      <p className="text-muted-foreground">{fill(t.over.text, { n: save.history.length, t: save.titles.length })}</p>
      <ul className="grid gap-2 text-start">
        {save.history.map((h) => (
          <li key={`${h.year}${h.clubId}`} className={cn("flex items-center gap-2 rounded-xl border bg-card p-2 text-sm", h.champion && "border-amber-400")}>
            <Crest club={world.clubs.find((c) => c.id === h.clubId)!} className="size-7" />
            <span className="flex-1 truncate font-semibold">{teamName(world, h.clubId, locale, "first", 30)}</span>
            <span className="tabular-nums">#{h.pos}</span>
          </li>
        ))}
      </ul>
      <Button size="lg" className="h-14 bg-sky-600 text-lg font-black text-white hover:bg-sky-700" onClick={onNew}>
        {t.over.newCareer}
      </Button>
    </section>
  );
}
