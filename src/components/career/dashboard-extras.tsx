"use client";

import { XIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import type { Locale } from "@/i18n/config";
import { agentStyle, answerScheme, pendingScheme, planKey, schemeChance, schemeMoney, type Scheme, type SchemeOutcome } from "@/lib/engine/agent-plans";
import { answerCaptaincy, CAPTAIN_RAISE, captaincyOffer, captainYears, isCaptain } from "@/lib/engine/captain";
import { notableDeals, playerWorldWindow } from "@/lib/engine/manager/market";
import { clubManager, clubKit } from "@/lib/engine/people";
import type { Bars, CareerSave, MatchResult, World } from "@/lib/engine/types";
import { cn } from "@/lib/utils";
import { useAllSquads } from "../manager/common";
import { Crest } from "./crest";
import { type Effect, EffectChip } from "./effect-chip";
import { Face } from "./face";
import { type CareerDict, clubName, fill, money, teamName } from "./helpers";
import { Takeover } from "./situations";

// ---------------------------------------------------------------------------
// The transfer world
// ---------------------------------------------------------------------------

/** Before each half, the world's clubs do their deals (once per window, seeded). */
export function usePlayerWorld(save: CareerSave, world: World, onChange: (s: CareerSave) => void) {
  const files = useAllSquads(world);
  const s = save.season;
  const key = s ? `${s.year}:${s.halvesPlayed}` : "";
  const due = !!files && save.phase === "season" && !!s && s.halvesPlayed < 2 && save.world?.window !== key;
  useEffect(() => {
    if (!due || !files || !s) return;
    onChange({ ...save, world: playerWorldWindow({ id: save.id, year: s.year, half: s.halvesPlayed, world: save.world }, world, files) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [due]);
}

/** The window's big deals, and anything touching your club. */
export function TransferNews({ save, world, t, locale }: { save: CareerSave; world: World; t: CareerDict; locale: Locale }) {
  const n = t.worldNews;
  const [all, setAll] = useState(false);
  const mine = save.contract?.clubId;
  const deals = notableDeals(save.world, mine ? [mine] : [], all ? 12 : 4);
  if (!deals.length) return null;
  const winter = save.world?.window.endsWith(":1");
  return (
    <section className="rounded-3xl border bg-card p-3 sm:p-5">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="font-heading text-lg font-bold">🔁 {winter ? n.winter : n.summer}</h2>
        <button type="button" onClick={() => setAll(!all)} className="rounded-full px-2.5 py-1 text-xs font-bold text-primary hover:bg-primary/10" aria-expanded={all}>
          {all ? n.less : n.more}
        </button>
      </div>
      <ul className="grid gap-1.5">
        {deals.map((m) => {
          const from = world.clubs.find((c) => c.id === m.from);
          const to = world.clubs.find((c) => c.id === m.to);
          const ours = m.from === mine || m.to === mine;
          return (
            <li key={m.id} className={cn("flex items-center gap-2 rounded-2xl border p-2 text-sm", ours && "border-primary/50 bg-primary/5")}>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-bold">
                  {m.row[0]} <span className="text-xs font-semibold text-muted-foreground">· {m.row[1]} · {Math.round(m.row[3])}</span>
                </span>
                <span className="flex items-center gap-1 truncate text-xs text-muted-foreground">
                  {from && <Crest club={from} className="size-4 shrink-0" />}
                  <span className="truncate">{from ? clubName(world, from.id, locale) : n.free}</span>
                  <span aria-hidden className="rtl:-scale-x-100">→</span>
                  {to && <Crest club={to} className="size-4 shrink-0" />}
                  <span className="truncate font-semibold text-foreground">{to ? clubName(world, to.id, locale) : n.free}</span>
                </span>
              </span>
              <span className="shrink-0 rounded-lg bg-muted px-2 py-1 text-xs font-black tabular-nums">{m.loanUntil !== undefined ? n.loan : m.fee ? money(m.fee, locale) : n.freeFee}</span>
            </li>
          );
        })}
      </ul>
      {deals.some((m) => m.from === mine) && <p className="mt-2 text-xs font-semibold text-muted-foreground">{n.teammateLeft}</p>}
    </section>
  );
}

// ---------------------------------------------------------------------------
// The armband
// ---------------------------------------------------------------------------

/** The manager names you captain (start of a season, if you've earned it). */
export function CaptainOffer({ save, world, t, onChange }: { save: CareerSave; world: World; t: CareerDict; onChange: (s: CareerSave) => void }) {
  const c = t.captain;
  const [answer, setAnswer] = useState<boolean | null>(null);
  const [after, setAfter] = useState<CareerSave | null>(null);
  const club = world.clubs.find((x) => x.id === save.contract?.clubId);
  if (!club || (!captaincyOffer(save, world) && answer === null)) return null;
  const country = world.leagues.find((l) => l.key === club.leagueKey)?.country;
  const coach = clubManager(club, country === "Israel");
  return (
    <Takeover tone={answer === null ? "gold" : answer ? "good" : "dark"} label={c.title}>
      <div className="grid justify-items-center gap-3 text-center">
        <div className="relative mb-3">
          <Face seed={coach.face} kind="manager" kit={clubKit(club)} className="size-24 rounded-3xl shadow-xl ring-2 ring-white/40" title={coach.name} />
          <span className="animate-pop absolute -end-3 -bottom-3 grid size-12 place-items-center rounded-full bg-amber-400 font-heading text-2xl font-black text-black shadow-lg ring-4 ring-black/40">C</span>
        </div>
        <p className="text-xs font-bold tracking-[0.2em] text-amber-300 uppercase">{c.kicker}</p>
        <h2 className="font-heading text-3xl font-black">{answer === null ? c.title : answer ? c.acceptedTitle : c.declinedTitle}</h2>
        <p className="max-w-sm text-lg text-white/85">“{answer === null ? fill(c.text, { coach: coach.name }) : answer ? c.acceptedText : c.declinedText}”</p>
        {answer === null ? (
          <>
            <div className="flex flex-wrap justify-center gap-1.5">
              <EffectChip dark e={{ label: fill(c.raise, { pct: Math.round(CAPTAIN_RAISE * 100) }), good: true }} />
              <EffectChip dark e={{ label: t.bars.fans, value: 4, good: true }} />
              <EffectChip dark e={{ label: c.calls, good: true }} />
            </div>
            <div className="mt-2 grid w-full gap-2">
              <Button size="lg" className="h-14 bg-amber-400 text-base font-black text-black hover:bg-amber-300" onClick={() => {
                setAfter(answerCaptaincy(save, true));
                setAnswer(true);
              }}>
                © {c.accept}
              </Button>
              <Button size="lg" variant="outline" className="h-12 border-white/30 bg-transparent text-white hover:bg-white/10" onClick={() => {
                setAfter(answerCaptaincy(save, false));
                setAnswer(false);
              }}>
                {c.decline}
              </Button>
            </div>
          </>
        ) : (
          <Button size="lg" className="mt-2 h-14 w-full bg-white text-base font-bold text-black hover:bg-white/90" autoFocus onClick={() => {
            if (after) onChange(after);
            // Answered: the offer is gone (captaincyAsked is set), so this closes.
            setAnswer(null);
          }}>
            {t.next}
          </Button>
        )}
      </div>
    </Takeover>
  );
}

/** On the player card: the armband, and how long you've worn it. */
export function CaptainBanner({ save, t }: { save: CareerSave; t: CareerDict }) {
  const c = t.captain;
  if (isCaptain(save)) {
    const years = captainYears(save);
    return (
      <div className="relative mt-3 flex items-center gap-3 overflow-hidden rounded-2xl bg-gradient-to-r from-amber-400 to-yellow-300 p-2.5 text-black shadow-md">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-black font-heading text-xl font-black text-amber-300 ring-2 ring-white/60" aria-hidden>
          C
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-heading text-base leading-tight font-black">{c.banner}</span>
          <span className="block truncate text-xs font-semibold opacity-80">{years > 1 ? fill(c.years, { n: years }) : c.firstYear}</span>
        </span>
      </div>
    );
  }
  if (save.captainLost && save.captainLost.endsWith(`:${save.season?.year}`)) {
    return <p className="mt-3 rounded-2xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-sm font-semibold">💔 {c.lost}</p>;
  }
  return null;
}

// ---------------------------------------------------------------------------
// The agent's schemes
// ---------------------------------------------------------------------------

function outcomeChips(o: SchemeOutcome, t: CareerDict, good: boolean): Effect[] {
  const a = t.agentPlan;
  const list: Effect[] = [
    ...(o.raise ? [{ label: fill(a.fx.raise, { pct: Math.round((o.raise - 1) * 100) }), good: true }] : []),
    ...(o.years ? [{ label: fill(a.fx.years, { n: o.years }), good: true }] : []),
    ...(o.move ? [{ label: a.fx.move, good: true }] : []),
    ...(o.cashWeeks ? [{ label: a.fx.cash, good: true }] : []),
    ...(o.costWeeks ? [{ label: a.fx.cost, good: false }] : []),
    ...Object.entries(o.bars ?? {}).map(([k, v]) => ({ label: t.bars[k as keyof Bars], value: v, good: v > 0 })),
  ];
  return good ? list : list.map((e) => ({ ...e, good: !!e.value && e.value > 0 }));
}

/** Once a half your agent comes with an idea: do it or not. */
export function AgentPlanCard({ save, world, t, locale, onChange, shown, onDone }: { save: CareerSave; world: World; t: CareerDict; locale: Locale; onChange: (s: CareerSave) => void; shown?: Scheme | null; onDone?: () => void }) {
  const a = t.agentPlan;
  const [result, setResult] = useState<{ id: string; won: boolean } | null>(null);
  const agent = save.agent;
  // The idea he walked in with stays the same while you think about it.
  const [pitched] = useState(() => shown ?? pendingScheme(save, world));
  const scheme: Scheme | null = save.agentPlan?.key === planKey(save) ? null : pitched;
  if (!agent) return null;
  if (result) {
    const text = (a.schemes as Record<string, { won: string; lost: string }>)[result.id];
    return (
      <section className={cn("animate-pop flex items-start gap-3 rounded-3xl border-2 p-3", result.won ? "border-emerald-500/60 bg-emerald-500/10" : "border-rose-500/60 bg-rose-500/10")}>
        <Face seed={agent.face} kind="agent" className="size-11 shrink-0 overflow-hidden rounded-full ring-2 ring-amber-400/70" title={agent.name} />
        <div className="min-w-0 flex-1">
          <p className="font-heading font-black">{result.won ? a.worked : a.failed}</p>
          <p className="text-sm">“{result.won ? text.won : text.lost}”</p>
          <button type="button" className="mt-1 text-xs font-bold text-primary underline-offset-2 hover:underline" onClick={() => {
            setResult(null);
            onDone?.();
          }}>
            {a.ok}
          </button>
        </div>
      </section>
    );
  }
  if (!scheme) return null;
  const text = (a.schemes as Record<string, { pitch: string; title: string; won: string; lost: string }>)[scheme.id];
  const odds = Math.round(schemeChance(save, scheme, world) * 100);
  const cash = schemeMoney(save, scheme);
  const style = agentStyle(agent);
  return (
    <section className="animate-rise relative overflow-hidden rounded-3xl border-2 border-amber-400/60 bg-gradient-to-br from-amber-400/15 to-transparent p-3">
      <div className="flex items-start gap-3">
        <Face seed={agent.face} kind="agent" className="size-12 shrink-0 overflow-hidden rounded-2xl ring-2 ring-amber-400/70" title={agent.name} />
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-bold tracking-wider text-amber-700 uppercase dark:text-amber-300">
            💼 {agent.name} · {a.styles[style]}
          </p>
          <p className="font-heading text-base leading-tight font-black">{text.title}</p>
          <p className="mt-1 text-sm">“{fill(text.pitch, { cash: money(cash.cash, locale), cost: money(cash.cost, locale) })}”</p>
        </div>
      </div>
      <div className="mt-2 grid gap-1.5 text-xs">
        <p className="flex flex-wrap items-center gap-1">
          <span className="font-bold text-emerald-700 dark:text-emerald-300">{a.ifWorks}</span>
          {outcomeChips(scheme.win, t, true).map((e) => (
            <EffectChip key={e.label} e={e} size="xs" />
          ))}
        </p>
        <p className="flex flex-wrap items-center gap-1">
          <span className="font-bold text-rose-700 dark:text-rose-300">{a.ifFails}</span>
          {outcomeChips(scheme.lose, t, false).map((e) => (
            <EffectChip key={e.label} e={e} size="xs" />
          ))}
        </p>
      </div>
      <div className="mt-2 flex items-center gap-2">
        <span className="text-xs font-bold tabular-nums">🎲 {fill(a.odds, { pct: odds })}</span>
        <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
          <span className="block h-full rounded-full bg-amber-500" style={{ width: `${odds}%` }} />
        </span>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button className="h-12 font-bold" onClick={() => {
          const r = answerScheme(save, world, true, scheme);
          onChange(r.save);
          if (r.won !== null) setResult({ id: scheme.id, won: r.won });
        }}>
          {a.go}
        </Button>
        <Button variant="outline" className="h-12" onClick={() => {
          onChange(answerScheme(save, world, false, scheme).save);
          onDone?.();
        }}>
          {a.no}
        </Button>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// A match, tapped
// ---------------------------------------------------------------------------

export function MatchSheet({ m, world, t, locale, level, age, onClose }: { m: MatchResult; world: World; t: CareerDict; locale: Locale; level: "first" | "youth"; age: number; onClose: () => void }) {
  const d = t.dashboard.match;
  const opp = world.clubs.find((c) => c.id === m.opponentId);
  const st = m.stats;
  const rows: [string, string | number][] = [
    [d.minutes, m.minutes ? `${m.minutes}′` : m.out ? d.injured : m.banned ? d.banned : d.bench],
    [d.rating, m.rating ? m.rating.toFixed(1) : "–"],
    ["⚽", m.goals],
    ["🎯", m.assists],
    ...(st ? (Object.entries(st).filter(([k, v]) => typeof v === "number" && v > 0 && k in t.perMatch).slice(0, 6) as [string, number][]).map(([k, v]): [string, number] => [(t.perMatch as unknown as Record<string, string>)[k], v]) : []),
  ];
  return (
    <div role="dialog" aria-modal="true" aria-label={d.title} className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center" onClick={onClose}>
      <div className="animate-rise w-full max-w-md rounded-t-3xl bg-card p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-3xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-3">
          {opp && <Crest club={opp} className="size-10" />}
          <div className="min-w-0 flex-1">
            <p className="truncate font-heading text-lg font-black">
              {m.home ? d.home : d.away} · {teamName(world, m.opponentId, locale, level, age)}
            </p>
            <p className="font-heading text-2xl font-black tabular-nums" dir="ltr">
              {m.goalsFor}-{m.goalsAgainst}
              {m.pens ? <span className="ms-2 text-sm">({m.pens === "won" ? "✓" : "✗"} pens)</span> : null}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label={t.close} className="grid size-10 place-items-center rounded-full hover:bg-muted">
            <XIcon className="size-5" aria-hidden />
          </button>
        </div>
        <dl className="mt-3 grid grid-cols-2 gap-2">
          {rows.map(([k, v]) => (
            <div key={k} className="flex items-center justify-between rounded-xl bg-muted px-3 py-2 text-sm">
              <dt className="truncate text-muted-foreground">{k}</dt>
              <dd className="font-heading font-black tabular-nums">{v}</dd>
            </div>
          ))}
        </dl>
        {(m.yellow || m.red || m.injured) && (
          <p className="mt-2 text-sm font-semibold">
            {m.yellow && "🟨 "}
            {m.red && "🟥 "}
            {m.injured && `🩹 ${t.injury.kinds[m.injured]}`}
          </p>
        )}
      </div>
    </div>
  );
}
