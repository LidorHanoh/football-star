"use client";

import { ArrowLeftRightIcon, HomeIcon, LandmarkIcon, PlayIcon, ShirtIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { confidenceMood, nextFixture, positionNow } from "@/lib/engine/manager/career";
import { teamLevel } from "@/lib/engine/manager/squad";
import { clubKit } from "@/lib/engine/people";
import { cn } from "@/lib/utils";
import { Crest } from "../career/crest";
import { Face } from "../career/face";
import { fill, money, teamName } from "../career/helpers";
import { TrophyArt } from "../career/trophy";
import { seasonLabel } from "./common";
import { CupsCard, matchTag } from "./cups";
import { DebtWarning, FinanceCard } from "./finance";
import { OfferCard, useSignJob } from "./job-offers";
import type { MScreenProps } from "./manager-app";
import { PlayHalf } from "./play";
import { LeagueTable } from "./table";
import { TeamTab } from "./team";
import { TransfersTab } from "./market";
import { BoardMeeting, ClubGrowth } from "./club";
import { useWorldWindow } from "./common";

type Tab = "home" | "team" | "transfers" | "club";
const TABS: [Tab, typeof HomeIcon][] = [
  ["home", HomeIcon],
  ["team", ShirtIcon],
  ["transfers", ArrowLeftRightIcon],
  ["club", LandmarkIcon],
];
const MOOD_COLOR = { great: "bg-emerald-500", ok: "bg-sky-500", worried: "bg-amber-500", danger: "bg-rose-600" } as const;

export function ManagerDashboard(props: MScreenProps) {
  const { save, world, t, locale } = props;
  const [tab, setTab] = useState<Tab>("home");
  const [playing, setPlaying] = useState(false);
  // The rest of the world does its deals when a window opens.
  const files = useWorldWindow(save, world, props.onChange);
  const club = world.clubs.find((c) => c.id === save.clubId)!;
  const s = save.season!;
  const kit = clubKit(club);
  const mood = confidenceMood(save.confidence);
  const lvl = teamLevel(save.squad, save.tactics);
  const level = Math.round((lvl.avg + (save.calib ?? 0)) * 10) / 10;

  return (
    <div className="mx-auto max-w-5xl px-3 pt-3 pb-36 sm:px-4">
      {/* Club header */}
      <div className="relative overflow-hidden rounded-3xl p-4 text-white shadow-lg" style={{ background: `linear-gradient(120deg, ${kit.primary} 0%, color-mix(in oklab, ${kit.primary} 40%, #0b1220) 60%, #0b1220 100%)` }}>
        <Crest club={club} className="pointer-events-none absolute -end-6 -top-6 size-36 opacity-15" />
        <div className="relative flex items-center gap-3">
          <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-white shadow">
            <Crest club={club} className="size-11" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate font-heading text-xl font-black">{teamName(world, club.id, locale, "first", 30)}</p>
            <p className="text-xs text-white/80">
              {fill(t.home.season, { year: seasonLabel(s.year) })} · {t.objectives[s.objective]}
            </p>
          </div>
          <div className="text-center">
            <p className="font-heading text-3xl font-black tabular-nums">#{positionNow(save)}</p>
            <p className="text-[10px] text-white/70">{fill(t.home.target, { pos: s.target })}</p>
          </div>
        </div>
        <div className="relative mt-3">
          <p className="flex justify-between text-xs font-bold">
            <span>🏢 {t.home.board}</span>
            <span>{t.home.moods[mood]}</span>
          </p>
          <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-white/20">
            <div className={cn("h-full rounded-full transition-all duration-700", MOOD_COLOR[mood], mood === "danger" && "animate-pulse")} style={{ width: `${save.confidence}%` }} />
          </div>
        </div>
      </div>

      <div className="mt-3">
        {tab === "home" && <HomeTab {...props} lvl={level} />}
        {tab === "team" && <TeamTab {...props} />}
        {tab === "transfers" && <TransfersTab {...props} files={files} />}
        {tab === "club" && <ClubTab {...props} />}
      </div>

      {/* Pinned play button + tab bar */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 backdrop-blur">
        <div className="mx-auto max-w-5xl px-3 pt-2">
          <Button size="lg" className="shine h-12 w-full bg-sky-600 text-base font-black text-white hover:bg-sky-700" onClick={() => setPlaying(true)}>
            <PlayIcon className="fill-current rtl:-scale-x-100" aria-hidden /> {s.halvesPlayed === 0 ? t.home.play1 : t.home.play2}
          </Button>
        </div>
        <nav className="mx-auto grid max-w-5xl grid-cols-4 pb-[env(safe-area-inset-bottom)]" aria-label={t.title}>
          {TABS.map(([k, Icon]) => (
            <button key={k} type="button" onClick={() => setTab(k)} aria-current={tab === k} className={cn("relative flex h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold", tab === k ? "text-sky-600" : "text-muted-foreground")}>
              <Icon className="size-5" aria-hidden />
              {t.tabs[k]}
              {k === "transfers" && save.windowOpen && <span className="absolute top-2 end-[30%] size-2 rounded-full bg-emerald-500" />}
              {k === "club" && (save.skills?.points ?? 0) > 0 && <span className="absolute top-2 end-[30%] size-2 rounded-full bg-amber-500" />}
            </button>
          ))}
        </nav>
      </div>
      {playing && <PlayHalf {...props} onClose={() => setPlaying(false)} />}
    </div>
  );
}

function HomeTab({ save, world, t, c, locale, onChange, lvl }: MScreenProps & { lvl: number }) {
  const fx = nextFixture(save, world);
  const { busy, failed, sign } = useSignJob(save, world, onChange, "move");
  const last = (save.season?.matches ?? []).slice(-5);
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <BoardMeeting save={save} world={world} t={t} c={c} locale={locale} onChange={onChange} />
      {(save.bids?.length ?? 0) > 0 && save.windowOpen && <p className="rounded-2xl bg-amber-500/15 p-3 text-sm font-bold text-amber-800 lg:col-span-2 dark:text-amber-200">📨 {fill(t.market.bidsWaiting, { n: save.bids!.length })}</p>}
      {save.offers.length > 0 && (
        <div className="animate-pop grid gap-2 rounded-3xl border-2 border-dashed border-sky-500/60 p-3 lg:col-span-2">
          <p className="font-heading text-lg font-bold">📞 {t.home.interested}</p>
          <p className="text-sm text-muted-foreground">{t.home.interestedText}</p>
          {failed && <p className="text-sm font-semibold text-destructive">{t.offers.failed}</p>}
          {save.offers.map((o) => (
            <OfferCard key={o.id} offer={o} world={world} t={t} locale={locale} busy={busy === o.id} onAccept={() => sign(o)} label={t.home.move} />
          ))}
          <Button variant="outline" className="h-11" onClick={() => onChange({ ...save, offers: [] })}>
            {t.home.stay}
          </Button>
        </div>
      )}
      <div className="lg:col-span-2 empty:hidden">
        <DebtWarning save={save} t={t} />
      </div>
      {save.windowOpen && <p className="rounded-2xl bg-emerald-500/15 p-3 text-sm font-bold text-emerald-700 lg:col-span-2 dark:text-emerald-300">🔁 {t.home.windowOpen}</p>}
      {fx && (
        <div className="flex items-center gap-3 rounded-3xl border bg-card p-3">
          <Crest club={fx.opp} className="size-12" />
          <div className="min-w-0 flex-1">
            <p className="text-xs text-muted-foreground">
              {t.home.next} · {fx.home ? t.home.home : t.home.away}
            </p>
            {matchTag(fx, world, save, c) && <p className="truncate text-xs font-bold text-amber-600 dark:text-amber-300">🏆 {matchTag(fx, world, save, c)}</p>}
            <p className="truncate font-heading text-lg font-bold">{teamName(world, fx.opp.id, locale, "first", 30)}</p>
          </div>
          <div className="text-center">
            <p className="font-heading text-2xl font-black tabular-nums">{lvl}</p>
            <p className="text-[10px] text-muted-foreground">{t.home.teamRating}</p>
          </div>
        </div>
      )}
      <div className="flex items-center gap-3 rounded-3xl border bg-card p-3">
        <div className="flex-1">
          <p className="text-xs text-muted-foreground">{t.home.budget}</p>
          <p className="font-heading text-xl font-black tabular-nums">{money(save.budget, locale)}</p>
        </div>
        {last.length > 0 && (
          <div>
            <p className="text-xs text-muted-foreground">{t.home.lastResults}</p>
            <p className="flex gap-1">
              {last.map((m) => (
                <span key={m.round} dir="ltr" className={cn("grid h-6 min-w-6 px-0.5 place-items-center rounded-md text-[11px] font-black text-white", m.gf > m.ga ? "bg-emerald-500" : m.gf === m.ga ? "bg-slate-500" : "bg-rose-600")}>
                  {m.gf}-{m.ga}
                </span>
              ))}
            </p>
          </div>
        )}
      </div>
      <CupsCard save={save} world={world} t={t} c={c} />
      <div className="lg:col-span-2">
        <LeagueTable save={save} world={world} locale={locale} t={t} compact />
      </div>
    </div>
  );
}

function ClubTab(props: MScreenProps) {
  const { save, world, t, locale } = props;
  const c = t.club;
  return (
    <div className="grid gap-3">
      <FinanceCard save={save} t={t} locale={locale} />
      <ClubGrowth {...props} />
      <div className="flex items-center gap-3 rounded-3xl border bg-card p-3">
        <Face seed={save.manager.face} kind={save.manager.playerFace ? "player" : "manager"} className="size-16 rounded-2xl" />
        <div className="flex-1">
          <p className="font-heading text-xl font-black">{save.manager.name}</p>
          <p className="text-sm text-muted-foreground">
            {c.reputation}: <strong className="text-foreground tabular-nums">{save.manager.reputation}</strong> · {c.seasons}: {save.history.length}
          </p>
        </div>
      </div>
      <div className="rounded-3xl border bg-card p-3">
        <h3 className="mb-2 font-heading text-lg font-bold">🏆 {c.titles}</h3>
        {save.titles.length ? (
          <ul className="flex flex-wrap gap-3">
            {save.titles.map((x) => (
              <li key={`${x.year}${x.clubId}${x.kind ?? "league"}`} className="flex flex-col items-center" title={x.kind === "cup" ? props.c.comps.cup : props.c.trophies[x.kind ?? "league"]}>
                <TrophyArt kind={x.kind ?? "league"} className="h-16" />
                <span className="text-[11px] font-bold">{seasonLabel(x.year)}</span>
                <span className="max-w-20 truncate text-[10px] text-muted-foreground">{teamName(world, x.clubId, locale, "first", 30)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">—</p>
        )}
      </div>
      <div className="rounded-3xl border bg-card p-3">
        <h3 className="mb-2 font-heading text-lg font-bold">{c.history}</h3>
        {save.history.length === 0 ? (
          <p className="text-sm text-muted-foreground">{c.noHistory}</p>
        ) : (
          <ol className="grid gap-2">
            {[...save.history].reverse().map((h) => (
              <li key={`${h.year}${h.clubId}`} className="flex items-center gap-2 rounded-2xl border p-2">
                <Crest club={world.clubs.find((x) => x.id === h.clubId)!} className="size-8" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold">
                    {seasonLabel(h.year)} · {teamName(world, h.clubId, locale, "first", 30)}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {fill(c.record, { w: h.w, d: h.d, l: h.l })}
                    {h.topScorer ? ` · ${fill(c.topScorer, { name: h.topScorer.name, n: h.topScorer.goals })}` : ""}
                  </p>
                </div>
                {(h.trophies ?? []).filter((k) => k !== "league").map((k) => (
                  <TrophyArt key={k} kind={k} className="h-7" />
                ))}
                <span className="font-heading text-xl font-black tabular-nums">#{h.pos}</span>
                {h.moved && <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-bold text-white", h.moved === "up" ? "bg-emerald-500" : "bg-rose-500")}>{h.moved === "up" ? `▲ ${c.promoted}` : `▼ ${c.relegated}`}</span>}
                <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-bold text-white", h.sacked ? "bg-rose-600" : h.champion ? "bg-amber-500" : h.met ? "bg-emerald-600" : "bg-slate-500")}>{h.sacked ? c.sacked : h.champion ? c.champion : h.met ? c.met : c.missed}</span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}
