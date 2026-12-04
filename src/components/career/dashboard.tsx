"use client";

import { BarChart3Icon, ChevronDownIcon, DumbbellIcon, FastForwardIcon, HomeIcon, PlayIcon, ShoppingBagIcon, TrophyIcon, UsersIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { roleFor } from "@/lib/engine/attrs";
import { netWage, teamStrength } from "@/lib/engine/career";
import { runOf } from "@/lib/engine/competitions";
import { clubKit } from "@/lib/engine/people";
import { seasonFire } from "@/lib/engine/fire";
import { afterHalf } from "@/lib/engine/skip";
import { SkipSeason } from "./skip-season";
import { RecordAlert } from "./records";
import { playHalf, promotionRating, type HalfEvent, sortTable } from "@/lib/engine/season";
import type { CareerSave } from "@/lib/engine/types";
import { cn } from "@/lib/utils";
import type { ScreenProps } from "./career-app";
import { CareerHistory } from "./career-history";
import { HypeCard } from "./hype";
import { ShopTab, StaffTips } from "./shop";
import { WinterWindow } from "./winter-window";
import { Crest } from "./crest";
import { Face } from "./face";
import { clubName, fill, injuryTime, leagueRating, money, teamName } from "./helpers";
import { CountryFlag } from "./region-picker";
import { LeagueLeaders } from "./league-leaders";
import { PlayerStats, TrainingSheet } from "./player-stats";
import { SeasonPlay } from "./season-play";
import { Squad } from "./squad";
import { BestSkill, FireBanner, RivalCard, SeasonNumbers } from "./dashboard-cards";
import { AgentPlanCard, CaptainBanner, CaptainOffer, MatchSheet, TransferNews, usePlayerWorld } from "./dashboard-extras";
import { isCaptain } from "@/lib/engine/captain";
import { planKey } from "@/lib/engine/agent-plans";
import type { MatchResult } from "@/lib/engine/types";
import { StatusBars } from "./status-bars";
import { BetrayalTakeover, PositionCard, PositionStats, StyleCard, ValueCard } from "./v16";

type Stage = { kind: "idle" } | { kind: "simulating" } | { kind: "skipping" } | { kind: "playing"; events: HalfEvent[]; next: CareerSave } | { kind: "summary"; events: HalfEvent[]; pending?: CareerSave };
type Tab = "overview" | "squad" | "stats" | "shop" | "career";
/** These are shown between the matches (full screen), not in the summary. */
const BETWEEN_MATCHES = new Set(["injured", "recovered", "roleDown", "roleUp", "positionChanged", "positionKept"]);
const TABS = [
  ["overview", HomeIcon],
  ["squad", UsersIcon],
  ["stats", BarChart3Icon],
  ["shop", ShoppingBagIcon],
  ["career", TrophyIcon],
] as const;

/**
 * The career home. Phone first: a compact player card, the season, and the big
 * Play button in thumb reach above a bottom tab bar (tabs sit on top on a computer).
 */
export function Dashboard({ save, world, t, locale, onChange }: ScreenProps) {
  const [stage, setStage] = useState<Stage>({ kind: "idle" });
  const [tab, setTab] = useState<Tab>("overview");
  const [fullTable, setFullTable] = useState(false);
  const [training, setTraining] = useState(false);
  // Skipping the season takes two taps: the first one arms the button.
  const [skipArmed, setSkipArmed] = useState(false);
  const [openMatch, setOpenMatch] = useState<MatchResult | null>(null);
  // The transfer world moves on before every half.
  usePlayerWorld(save, world, onChange);
  // Training during the end-of-season summary changes the finished season (not the one before it).
  const train = (s: CareerSave) => (stage.kind === "summary" && stage.pending ? setStage({ ...stage, pending: s }) : onChange(s));
  // While the end-of-season summary is open, show the finished season's numbers.
  const view = stage.kind === "summary" && stage.pending ? stage.pending : save;
  const season = view.season!;
  const contract = view.contract!;
  const club = world.clubs.find((c) => c.id === contract.clubId)!;
  const league = world.leagues.find((l) => l.key === season.leagueKey);
  const d = t.dashboard;

  function play() {
    setStage({ kind: "simulating" });
    // Small delay so the "playing matches" state is visible.
    setTimeout(() => {
      const { save: next, events } = playHalf(save, world);
      setStage({ kind: "playing", events, next });
    }, 500);
  }

  function skip() {
    if (!skipArmed) {
      setSkipArmed(true);
      setTimeout(() => setSkipArmed(false), 4000);
      return;
    }
    setSkipArmed(false);
    setStage({ kind: "skipping" });
  }

  if (stage.kind === "skipping") {
    return (
      <SkipSeason
        save={save}
        world={world}
        t={t}
        locale={locale}
        onDone={(done, events) => {
          setStage({ kind: "summary", events, pending: done });
          setTab("overview");
          window.scrollTo({ top: 0, behavior: "smooth" });
        }}
      />
    );
  }

  if (stage.kind === "playing") {
    return (
      <SeasonPlay
        before={save}
        after={stage.next}
        events={stage.events}
        world={world}
        t={t}
        locale={locale}
        onFinish={(done) => {
          // A half on fire: a club may come for you now (winter) or in the summer. Records may have fallen.
          const final = afterHalf(done, world);
          // Save only after the half is watched, so a refresh mid-way replays it.
          // After the second half, keep the summary on screen until the player moves on.
          if (final.phase === "season-end") setStage({ kind: "summary", events: stage.events, pending: final });
          else {
            onChange(final);
            setStage({ kind: "summary", events: stage.events });
          }
          setTab("overview");
          window.scrollTo({ top: 0, behavior: "smooth" });
        }}
      />
    );
  }

  const matches = season.matches;
  const played = matches.filter((m) => m.minutes);
  const table = sortTable(season.table);
  const myPos = table.findIndex((r) => r.clubId === club.id);
  // Phone-sized: the leader, and you with the teams either side of you.
  const around = Math.min(Math.max(myPos, 2), table.length - 2);
  const visibleRows = fullTable ? table : table.filter((_, i) => i === 0 || Math.abs(i - around) <= 1);
  const role = roleFor(view.player.rating, teamStrength(club, contract.level), view.bars.trust);
  const canPlay = view.phase === "season" && season.halvesPlayed < 2;
  const country = league?.country ?? "";
  const cupName = (t.cupNames as Record<string, string>)[country] ?? t.comps.cup;
  const cup = runOf(matches, "cup");
  const euro = season.europe ? runOf(matches, season.europe.comp) : null;

  const summaryBtn = stage.kind === "summary" && stage.pending;
  const action = summaryBtn ? (
    <Button size="lg" className="shine h-14 w-full text-base font-bold" onClick={() => onChange(stage.pending!)}>
      {d.toSeasonEnd}
    </Button>
  ) : canPlay ? (
    <div className="flex gap-2">
      <Button size="lg" className="shine h-14 min-w-0 flex-1 text-base font-bold" disabled={stage.kind === "simulating"} onClick={play}>
        <PlayIcon aria-hidden />
        {stage.kind === "simulating" ? d.simulating : season.halvesPlayed === 0 ? d.playFirst : d.playSecond}
      </Button>
      <Button
        size="lg"
        variant={skipArmed ? "destructive" : "outline"}
        className={cn("h-14 shrink-0 flex-col gap-0 px-3 text-[11px] leading-tight font-bold", skipArmed ? "w-32 animate-pulse" : "w-20")}
        disabled={stage.kind === "simulating"}
        onClick={skip}
        aria-label={skipArmed ? d.skipConfirm : d.skipSeason}
      >
        <FastForwardIcon className="size-5 rtl:-scale-x-100" aria-hidden />
        <span className="whitespace-normal">{skipArmed ? d.skipConfirm : d.skipSeason}</span>
      </Button>
    </div>
  ) : null;

  return (
    <section className="mx-auto grid max-w-5xl gap-3 px-3 pt-3 pb-40 sm:px-4 md:pb-10 lg:grid-cols-[1.3fr_1fr]">
      <WinterWindow save={save} world={world} t={t} locale={locale} onChange={onChange} />
      {stage.kind === "idle" && <CaptainOffer save={save} world={world} t={t} onChange={onChange} />}
      {stage.kind !== "summary" && <RecordAlert save={save} t={t} onChange={onChange} />}
      {/* Player card */}
      <div className="relative overflow-hidden rounded-3xl border bg-card p-3 shadow-sm sm:p-5 lg:col-span-2">
        {/* Club colours behind the card, the crest as a watermark */}
        <span aria-hidden className="pointer-events-none absolute inset-0 opacity-25 dark:opacity-35" style={{ background: `radial-gradient(120% 90% at 0% 0%, ${clubKit(club).primary} 0%, transparent 55%), radial-gradient(90% 80% at 100% 0%, ${clubKit(club).secondary} 0%, transparent 50%)` }} />
        <Crest club={club} className="pointer-events-none absolute -end-8 -top-8 size-40 opacity-10" />
        <div className="relative flex items-center gap-3 sm:gap-4">
          <div className="relative shrink-0">
            <span aria-hidden className={cn("absolute -inset-1 rounded-[1.1rem] bg-gradient-to-br blur-[2px]", seasonFire(view) ? "animate-pulse from-orange-500 to-amber-300" : "from-primary/70 to-primary/10")} />
            <Face seed={view.player.face} kit={clubKit(club)} number={view.player.kit} className="animate-pop relative size-16 rounded-2xl shadow-lg sm:size-24" title={view.player.name} />
            <span key={view.player.rating} className="animate-pop absolute -end-2.5 -bottom-2.5 grid size-10 place-items-center rounded-xl bg-gradient-to-b from-amber-300 to-amber-500 font-heading text-lg font-black text-black tabular-nums shadow-lg ring-2 ring-background sm:size-12 sm:text-xl" title={d.world}>
              {view.player.rating}
            </span>
            {isCaptain(view) && (
              <span className="absolute -start-2 -bottom-2 grid size-7 place-items-center rounded-full bg-amber-400 font-heading text-sm font-black text-black shadow-lg ring-2 ring-background" title={t.captain.banner} aria-label={t.captain.banner}>
                C
              </span>
            )}
            {seasonFire(view) > 0 && (
              <span className="animate-heart absolute -start-2 -top-2 grid size-7 place-items-center rounded-full bg-orange-500 text-sm shadow-lg ring-2 ring-background" aria-label={t.fire.hot}>
                🔥
              </span>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="flex items-center gap-2 font-heading text-lg leading-tight font-extrabold sm:text-3xl">
              <CountryFlag country={view.player.nationality} className="size-4 shrink-0 rounded-full shadow sm:size-5" />
              <span className="truncate">{view.player.name}</span>
            </h1>
            <p className="flex items-center gap-1.5 truncate text-xs text-muted-foreground sm:text-sm">
              <span className="shrink-0 rounded-md bg-foreground px-1.5 py-px font-heading text-[11px] font-black text-background" title={t.positions[view.player.position]}>
                {view.player.position}
              </span>
              <span className="truncate">
                {t.positions[view.player.position]} · {fill(d.ageYears, { age: view.player.age })} · {d.leagueRating} <strong className="text-foreground tabular-nums">{leagueRating(world, view)}</strong>
              </span>
            </p>
            {view.player.intlName && <p className="truncate text-[11px] font-semibold text-muted-foreground" dir="ltr">🌍 {view.player.intlName}</p>}
            <p className="mt-0.5 flex items-center gap-1.5 text-sm">
              <Crest club={club} className="size-4 sm:size-5" />
              <strong className="truncate">{teamName(world, club.id, locale, contract.level, view.player.age)}</strong>
              <span className="shrink-0 rounded-full bg-primary/15 px-2 py-px text-[11px] font-bold text-primary">{t.roles[role]}</span>
            </p>
            <p className="mt-0.5 truncate text-[11px] text-muted-foreground tabular-nums sm:text-xs">
              {fill(d.wage, { wage: money(netWage(contract.wage, view.agent), locale) })} · {contract.parent ? fill(t.offers.onLoanFrom, { club: clubName(world, contract.parent.clubId, locale) }) : fill(d.contractUntil, { year: contract.until + 1 })}
              {view.agent ? ` · ${t.agent.yours} ${view.agent.name.split(" ")[0]}` : ""}
            </p>
          </div>
        </div>
        {/* Training points: impossible to miss while there are some to spend */}
        {view.player.trainingPoints > 0 ? (
          <button type="button" onClick={() => setTraining(true)} className="relative mt-3 flex w-full items-center gap-3 rounded-2xl bg-primary px-3 py-2 text-start text-primary-foreground shadow-lg active:scale-[0.98]">
            <span aria-hidden className="animate-halo pointer-events-none absolute inset-0 rounded-2xl ring-4 ring-primary" />
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-white/20 text-xl" aria-hidden>
              💪
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-heading text-base leading-tight font-black">{fill(t.training.points, { n: view.player.trainingPoints })}</span>
              <span className="block truncate text-xs opacity-90">{t.training.tapToTrain}</span>
            </span>
            <DumbbellIcon className="size-5 shrink-0" aria-hidden />
          </button>
        ) : null}
        <FireBanner save={view} t={t} />
        <CaptainBanner save={view} t={t} />
        <div className="relative mt-3">
          <StatusBars bars={view.bars} t={t} />
        </div>
        <HypeCard save={view} t={t} />
        <div className="mt-3">
          <StaffTips save={view} t={t} />
        </div>
        {/* Tabs on a computer */}
        <nav className="mt-5 hidden gap-1 rounded-xl bg-muted p-1 md:flex" aria-label={t.tabs.label}>
          {TABS.map(([k, Icon]) => (
            <button
              key={k}
              type="button"
              onClick={() => setTab(k)}
              aria-pressed={tab === k}
              className={cn("relative flex flex-1 items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-sm font-semibold transition", tab === k ? "bg-background shadow" : "text-muted-foreground hover:text-foreground")}
            >
              <Icon className="size-4 shrink-0" aria-hidden /> <span className="truncate">{t.tabs[k]}</span>
              {k === "stats" && view.player.trainingPoints > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1 text-[11px] font-black text-primary-foreground">{view.player.trainingPoints}</span>}
            </button>
          ))}
        </nav>
      </div>

      {tab === "squad" && (
        <div className="animate-rise lg:col-span-2">
          <Squad save={view} world={world} t={t} locale={locale} />
        </div>
      )}
      {tab === "stats" && (
        <div className="animate-rise lg:col-span-2">
          <PlayerStats save={view} t={t} onChange={train} />
          {view.season && view.season.halvesPlayed > 0 && (
            <div className="mt-4">
              <LeagueLeaders save={view} world={world} t={t} locale={locale} final={view.season.halvesPlayed === 2} />
            </div>
          )}
        </div>
      )}
      {tab === "shop" && (
        <div className="animate-rise lg:col-span-2">
          <ShopTab save={view} t={t} locale={locale} onChange={train} />
        </div>
      )}
      {tab === "career" && (
        <div className="animate-rise lg:col-span-2">
          <CareerHistory save={view} world={world} t={t} locale={locale} />
        </div>
      )}
      {tab === "overview" && (
        <>
          {/* Season */}
          <div className="animate-rise flex flex-col gap-3 rounded-3xl border bg-card p-3 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-heading text-lg font-bold sm:text-xl">{fill(d.season, { year: `${season.year}/${String((season.year + 1) % 100).padStart(2, "0")}` })}</h2>
              <span className="truncate text-sm text-muted-foreground">{league ? (league.name[locale] ?? league.name.en) : ""}</span>
            </div>
            <div className="flex gap-1.5" aria-hidden>
              {[0, 1].map((i) => (
                <div key={i} className={cn("h-2 flex-1 rounded-full", i < season.halvesPlayed ? "bg-primary" : "bg-muted")} />
              ))}
            </div>

            {/* Competitions this season */}
            {contract.level === "first" && (season.europe || cup.last) && (
              <div className="flex flex-wrap gap-2 text-xs font-semibold">
                {season.europe && (
                  <span className={cn("rounded-full px-2.5 py-1 text-white", season.europe.comp === "cl" ? "bg-blue-700" : "bg-orange-600")}>
                    {season.europe.comp === "cl" ? "⭐" : "🟠"} {t.comps[season.europe.comp]}
                    {euro?.last ? ` · ${euro.won ? "🏆" : t.stages[euro.last]}` : ""}
                  </span>
                )}
                {cup.last && (
                  <span className="rounded-full bg-amber-500 px-2.5 py-1 text-black">
                    🏆 {cupName} · {cup.won ? "🏆" : t.stages[cup.last]}
                  </span>
                )}
              </div>
            )}

            {stage.kind === "summary" && (
              <div className="animate-rise rounded-2xl border border-primary/30 bg-primary/5 p-3">
                <h3 className="mb-1 text-sm font-bold">{t.highlights.summary}</h3>
                <ul className="grid gap-0.5 text-xs sm:text-sm">
                  {stage.events
                    .filter((e) => !BETWEEN_MATCHES.has(e.key))
                    .map((e, i) => (
                      <li key={i}>• {fill(t.events[e.key as keyof typeof t.events], { ...e.params, ...(e.params?.pos ? { pos: t.positions[e.params.pos as keyof typeof t.positions] ?? String(e.params.pos) } : {}), club: e.params?.club ? clubName(world, String(e.params.club), locale) : "", kind: e.params?.kind ? t.injury.kinds[e.params.kind as keyof typeof t.injury.kinds] : "" })}</li>
                    ))}
                </ul>
              </div>
            )}

            {contract.level === "youth" && (
              <div className="grid gap-1.5 rounded-2xl bg-muted px-3 py-2 text-xs sm:text-sm">
                <p className="text-muted-foreground">{d.youthNote}</p>
                {(() => {
                  const need = promotionRating(save.player.age, club.teamRating);
                  const pct = Math.max(4, Math.min(100, Math.round((save.player.rating / need) * 100)));
                  return (
                    <div className="grid gap-1">
                      <div className="flex justify-between font-semibold">
                        <span>{fill(d.callUp, { n: need })}</span>
                        <span className="tabular-nums">
                          {save.player.rating}/{need}
                        </span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-background">
                        <div className={cn("h-full rounded-full", save.player.rating >= need ? "bg-emerald-500" : "bg-primary")} style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })()}
              </div>
            )}

            <SeasonNumbers matches={matches} t={t} />
            <ValueCard save={view} world={world} t={t} locale={locale} />
            {stage.kind === "summary" && <PositionStats matches={view.season!.matches.filter((m) => m.half === view.season!.halvesPlayed && m.minutes)} pos={view.player.position} t={t} />}
            <BestSkill save={view} t={t} />
            {canPlay && stage.kind !== "summary" && <StyleCard save={save} t={t} onChange={onChange} />}
            {canPlay && stage.kind !== "summary" && <PositionCard save={save} t={t} onChange={onChange} />}
            {canPlay && stage.kind !== "summary" && <AgentPlanCard key={planKey(save)} save={save} world={world} t={t} locale={locale} onChange={onChange} />}
            <RivalCard save={view} world={world} t={t} locale={locale} onChange={train} />

            {view.player.injury && (
              <p className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-sm font-medium">
                <span aria-hidden>🩹</span> {fill(t.injury.out, { kind: t.injury.kinds[view.player.injury.kind], n: view.player.injury.matches, time: injuryTime(view.player.injury.days, view.player.injury.matches, t) })}
              </p>
            )}
            {!!view.player.ban && (
              <p className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-sm font-medium">
                <span aria-hidden>🟥</span> {fill(t.cards.banned, { n: view.player.ban })}
              </p>
            )}

            {/* On a computer the action sits here; on a phone it's pinned at the bottom. */}
            {action && <div className="hidden md:block">{action}</div>}

            {played.length > 0 && (
              <div>
                <h3 className="mb-1.5 text-xs font-semibold text-muted-foreground">{d.lastMatches}</h3>
                <ul className="grid grid-cols-5 gap-1.5">
                  {matches.slice(-5).map((m, i) => {
                    const res = m.goalsFor > m.goalsAgainst || m.pens === "won" ? "w" : m.goalsFor === m.goalsAgainst ? "d" : "l";
                    const opp = world.clubs.find((c) => c.id === m.opponentId);
                    const mine = m.minutes ? `${m.goals ? `⚽${m.goals > 1 ? m.goals : ""}` : ""}${m.assists ? "🎯" : ""}` || String(m.rating) : m.out ? "🩹" : "–";
                    return (
                      <li key={i}>
                        <button type="button" onClick={() => setOpenMatch(m)} aria-label={`${teamName(world, m.opponentId, locale, contract.level, view.player.age)} ${m.goalsFor}-${m.goalsAgainst}`} className={cn("grid w-full justify-items-center gap-0.5 rounded-xl border-b-4 bg-muted/40 px-1 py-1.5 text-center transition hover:bg-muted active:scale-95", res === "w" ? "border-b-emerald-500" : res === "d" ? "border-b-slate-400" : "border-b-rose-500")}>
                        {opp ? <Crest club={opp} className="size-5" /> : <span className="size-5" />}
                        <span className="font-heading text-sm font-black tabular-nums" dir="ltr">
                          {m.goalsFor}-{m.goalsAgainst}
                        </span>
                        <span className="text-[10px] leading-none text-muted-foreground tabular-nums">{mine}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>

          {/* League table */}
          <div className="animate-rise rounded-3xl border bg-card p-3 sm:p-5" style={{ animationDelay: "80ms" }}>
            <div className="mb-1 flex items-center justify-between gap-2">
              <h2 className="font-heading text-lg font-bold sm:text-xl">{d.table}</h2>
              <Button variant="ghost" size="sm" className="h-8" onClick={() => setFullTable(!fullTable)}>
                <ChevronDownIcon className={cn(fullTable && "rotate-180")} aria-hidden /> {d.fullTable}
              </Button>
            </div>
            {table.length === 0 ? (
              <p className="text-sm text-muted-foreground">–</p>
            ) : (
              <>
                <table className="w-full text-sm tabular-nums">
                  <thead className="text-xs text-muted-foreground">
                    <tr>
                      <th className="w-7 text-start">#</th>
                      <th className="text-start" />
                      <th className="w-8">P</th>
                      <th className="w-10">+/-</th>
                      <th className="w-9">Pts</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleRows.map((r) => {
                      const pos = table.indexOf(r) + 1;
                      const mine = r.clubId === club.id;
                      return (
                        <tr key={r.clubId} className={cn("border-t", mine && "bg-primary/10 font-bold")}>
                          <td className="py-1.5">{pos}</td>
                          <td className="max-w-0 truncate py-1.5">
                            <span className="flex items-center gap-1.5">
                              <Crest club={world.clubs.find((c) => c.id === r.clubId)!} className="size-4" />
                              <span className="truncate">{clubName(world, r.clubId, locale)}</span>
                            </span>
                          </td>
                          <td className="text-center">{r.p}</td>
                          <td className="text-center">{r.gf - r.ga}</td>
                          <td className="text-center font-bold">{r.pts}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </>
            )}
          </div>
          <div className="lg:col-span-2">
            <TransferNews save={view} world={world} t={t} locale={locale} />
          </div>
        </>
      )}

      {save.betrayal && !save.betrayal.seen && save.betrayal.to === contract.clubId && stage.kind === "idle" && <BetrayalTakeover save={save} world={world} t={t} locale={locale} onClose={() => onChange({ ...save, betrayal: { ...save.betrayal!, seen: true } })} />}
      {training && <TrainingSheet save={view} t={t} onChange={train} onClose={() => setTraining(false)} />}
      {openMatch && <MatchSheet m={openMatch} world={world} t={t} locale={locale} level={contract.level} age={view.player.age} onClose={() => setOpenMatch(null)} />}

      {/* Phone: the action + bottom tabs, pinned */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-background/95 backdrop-blur md:hidden">
        {action && tab === "overview" && <div className="px-3 pt-2">{action}</div>}
        <nav className="grid grid-cols-5 pb-[env(safe-area-inset-bottom)]" aria-label={t.tabs.label}>
          {TABS.map(([k, Icon]) => (
            <button key={k} type="button" onClick={() => setTab(k)} aria-pressed={tab === k} className={cn("relative flex h-14 flex-col items-center justify-center gap-0.5 text-[10.5px] font-semibold transition", tab === k ? "text-primary" : "text-muted-foreground")}>
              <Icon className={cn("size-6", tab === k && "scale-110")} aria-hidden />
              {t.tabs[k]}
              {k === "stats" && view.player.trainingPoints > 0 && <span className="absolute top-1 start-[calc(50%+6px)] grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1 text-[11px] font-black text-primary-foreground ring-2 ring-background">{view.player.trainingPoints}</span>}
            </button>
          ))}
        </nav>
      </div>
    </section>
  );
}
