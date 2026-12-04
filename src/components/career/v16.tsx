"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { Locale } from "@/i18n/config";
import { overall } from "@/lib/engine/attrs";
import { aerial, bodyAttrs, bodyOf, HEIGHT, STYLE_FX, STYLES, styleOf, WEIGHT, type GoalHow, type PlayStyle } from "@/lib/engine/body";
import { CELEBRATE_FX, type Celebration, rivalryOf } from "@/lib/engine/derby";
import { clubKit, hash, type Kit } from "@/lib/engine/people";
import { complain, complainChance, deployedAt, learnedOf, playingRating, switchChance, switchTargets, askToSwitch } from "@/lib/engine/position";
import { positionStats } from "@/lib/engine/pstats";
import { XI_BODIES, XI_SHAPE, type TeamsOfYear } from "@/lib/engine/teams";
import type { CareerSave, MatchResult, Position, World } from "@/lib/engine/types";
import { marketValue, valueChange } from "@/lib/engine/value";
import { cn } from "@/lib/utils";
import { Crest } from "./crest";
import { type Effect, EffectChip } from "./effect-chip";
import { type CareerDict, clubName, fill, money } from "./helpers";
import { Takeover } from "./situations";

// ---------------------------------------------------------------------------
// Your numbers for your position
// ---------------------------------------------------------------------------

const TONE = { good: "text-emerald-600 dark:text-emerald-400", ok: "text-foreground", bad: "text-rose-600 dark:text-rose-400" } as const;

/** The stats that judge your position (clean sheets and tackles for a defender, passing for a midfielder…). */
export function PositionStats({ matches, pos, t, title, dark }: { matches: MatchResult[]; pos: Position; t: CareerDict; title?: string; dark?: boolean }) {
  const lines = positionStats(matches, pos);
  if (!lines.length) return null;
  return (
    <div className={cn("rounded-2xl p-3", dark ? "bg-white/10 text-white" : "border bg-card")}>
      <p className={cn("mb-2 text-[11px] font-bold tracking-wider uppercase", dark ? "text-white/60" : "text-muted-foreground")}>📊 {title ?? t.pstats.title}</p>
      <dl className="grid grid-cols-3 gap-2 text-center">
        {lines.slice(0, 6).map((l) => (
          <div key={l.id} className={cn("rounded-xl px-1 py-1.5", dark ? "bg-white/10" : "bg-muted/60")}>
            <dt className={cn("text-[10.5px] leading-tight", dark ? "text-white/70" : "text-muted-foreground")}>{t.pstats.labels[l.id]}</dt>
            <dd className={cn("font-heading text-lg font-black tabular-nums", dark ? (l.tone === "good" ? "text-emerald-300" : l.tone === "bad" ? "text-rose-300" : "") : TONE[l.tone])}>
              {l.value}
              {l.pct ? "%" : ""}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Market value
// ---------------------------------------------------------------------------

export function ValueCard({ save, world, t, locale }: { save: CareerSave; world: World; t: CareerDict; locale: Locale }) {
  const now = marketValue(save, world);
  const before = save.history.at(-1)?.value;
  const pct = valueChange(now, before);
  return (
    <div className="flex items-center gap-3 rounded-2xl border bg-gradient-to-r from-emerald-500/10 to-transparent p-3">
      <span className="text-2xl" aria-hidden>
        💶
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-bold tracking-wider text-muted-foreground uppercase">{t.value.title}</p>
        <p className="font-heading text-xl leading-tight font-black tabular-nums">{money(now, locale)}</p>
      </div>
      {pct !== null && (
        <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-sm font-black tabular-nums", pct >= 0 ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" : "bg-rose-500/15 text-rose-700 dark:text-rose-300")} dir="ltr">
          {pct >= 0 ? "▲" : "▼"} {Math.abs(pct)}%
        </span>
      )}
    </div>
  );
}

/** End of season: what you're worth now and how much it moved. */
export function ValueVerdict({ save, world, t, locale }: { save: CareerSave; world: World; t: CareerDict; locale: Locale }) {
  const now = marketValue(save, world);
  const before = save.history.at(-1)?.value;
  const pct = valueChange(now, before);
  return (
    <div className="animate-rise flex items-center gap-3 rounded-3xl border bg-card p-4">
      <span className="text-4xl" aria-hidden>
        {pct === null ? "💶" : pct >= 0 ? "📈" : "📉"}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-bold tracking-wider text-muted-foreground uppercase">{t.value.title}</p>
        <p className="font-heading text-2xl font-black tabular-nums">{money(now, locale)}</p>
        {pct !== null && before && (
          <p className={cn("text-sm font-bold", pct >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400")}>
            {fill(pct >= 0 ? t.value.up : t.value.down, { pct: Math.abs(pct), before: money(before, locale) })}
          </p>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Your playing style (picked each summer)
// ---------------------------------------------------------------------------

const STYLE_ICON: Record<PlayStyle, string> = {
  poacher: "🦊",
  targetMan: "🗼",
  dribbler: "🌪️",
  longShot: "🚀",
  speedster: "⚡",
  playmaker: "🧠",
  technical: "🎩",
  physical: "💪",
  ballWinner: "🛡️",
  overlapper: "🏃",
  crosser: "🎯",
  insideForward: "↩️",
  boxToBox: "🔋",
  stopper: "🧱",
  ballPlayer: "🎼",
  shotStopper: "🧤",
  sweeperKeeper: "🧹",
};

function styleChips(s: PlayStyle, t: CareerDict, labels: Record<string, string>): Effect[] {
  const fx = STYLE_FX[s];
  return Object.entries(fx.attrs).map(([k, v]) => ({ label: labels[k], value: v > 0 ? Math.min(3, Math.ceil(v / 2)) : -1, kind: "attr" as const, good: v > 0 }));
}

/** At the start of a season: how will you play? It shapes your game and how your goals go in. */
export function StyleCard({ save, t, onChange }: { save: CareerSave; t: CareerDict; onChange: (s: CareerSave) => void }) {
  const s = t.style;
  const season = save.season;
  const [open, setOpen] = useState(false);
  if (!season) return null;
  const mine = styleOf(save.player);
  const due = season.halvesPlayed === 0 && save.player.styleYear !== season.year;
  const labels = save.player.position === "GK" ? t.attrs.gk : t.attrs.outfield;
  const pick = (p: PlayStyle) => {
    onChange({ ...save, player: { ...save.player, style: p, styleYear: season.year } });
    setOpen(false);
  };
  if (!due && !open)
    return (
      <button type="button" onClick={() => setOpen(true)} disabled={season.halvesPlayed !== 0} className="flex w-full items-center gap-3 rounded-2xl border bg-card p-3 text-start transition enabled:hover:border-primary enabled:active:scale-[0.99]">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-muted text-xl" aria-hidden>
          {mine ? STYLE_ICON[mine] : "❔"}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[11px] font-bold tracking-wider text-muted-foreground uppercase">{s.title}</span>
          <span className="block truncate font-bold">{mine ? s.names[mine] : s.none}</span>
        </span>
        {season.halvesPlayed === 0 && <span className="text-xs font-bold text-primary">{s.change}</span>}
      </button>
    );
  return (
    <section className="animate-rise rounded-3xl border-2 border-primary/40 bg-primary/5 p-3">
      <p className="font-heading text-lg font-black">🎨 {s.title}</p>
      <p className="mb-2 text-sm text-muted-foreground">{s.hint}</p>
      <div className="grid gap-2">
        {STYLES[save.player.position].map((p) => (
          <button key={p} type="button" onClick={() => pick(p)} aria-pressed={mine === p} className={cn("flex items-start gap-3 rounded-2xl border-2 bg-card p-3 text-start transition hover:border-primary active:scale-[0.99]", mine === p && "border-primary")}>
            <span className="text-2xl" aria-hidden>
              {STYLE_ICON[p]}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-bold">{s.names[p]}</span>
              <span className="block text-xs text-muted-foreground">{s.desc[p]}</span>
              <span className="mt-1 flex flex-wrap gap-1">
                {styleChips(p, t, labels).map((e) => (
                  <EffectChip key={e.label} e={e} size="xs" />
                ))}
              </span>
            </span>
          </button>
        ))}
      </div>
      {mine && (
        <Button variant="ghost" className="mt-2 h-11 w-full" onClick={() => pick(mine)}>
          {fill(s.keep, { style: s.names[mine] })}
        </Button>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------
// Positions: played out of position, complaining, asking to switch
// ---------------------------------------------------------------------------

export function PositionCard({ save, t, onChange }: { save: CareerSave; t: CareerDict; onChange: (s: CareerSave) => void }) {
  const p = t.pos;
  const [sheet, setSheet] = useState(false);
  const [said, setSaid] = useState<boolean | null>(null);
  const at = deployedAt(save);
  const season = save.season;
  if (!season || save.contract?.level !== "first") return null;
  const canAsk = season.halvesPlayed < 2 && !save.trial && save.player.position !== "GK";
  return (
    <>
      {at && (
        <div className="rounded-2xl border border-amber-500/50 bg-amber-500/10 p-3">
          <p className="font-heading font-black">🔄 {fill(p.deployedTitle, { pos: t.positions[at] })}</p>
          <p className="mt-0.5 text-sm">{fill(p.deployedText, { r: playingRating(save, at), me: save.player.rating, learned: learnedOf(save, at) })}</p>
          {said !== null && <p className={cn("mt-1 text-sm font-bold", said ? "text-emerald-700 dark:text-emerald-300" : "text-rose-700 dark:text-rose-300")}>{said ? p.complainOk : p.complainNo}</p>}
          {!save.deployed?.complained && season.halvesPlayed < 2 && (
            <Button size="sm" variant="outline" className="mt-2 h-10 w-full font-bold" onClick={() => {
              const r = complain(save);
              setSaid(r.ok);
              onChange(r.save);
            }}>
              😤 {p.complain} · {fill(p.chance, { pct: Math.round(complainChance(save) * 100) })}
            </Button>
          )}
          {save.deployed?.complained && said === null && <p className="mt-1 text-xs text-muted-foreground">{p.complained}</p>}
        </div>
      )}
      {save.trial?.asked && <p className="rounded-xl bg-muted px-3 py-2 text-sm font-semibold">🔁 {fill(p.asked, { pos: t.positions[save.trial.to] })}</p>}
      {canAsk && (
        <button type="button" onClick={() => setSheet(true)} className="flex w-full items-center gap-3 rounded-2xl border bg-card p-3 text-start transition hover:border-primary active:scale-[0.99]">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-muted text-xl" aria-hidden>
            🔁
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-bold">{p.switchTitle}</span>
            <span className="block truncate text-xs text-muted-foreground">{fill(p.now, { pos: t.positions[save.player.position] })}</span>
          </span>
        </button>
      )}
      {sheet && (
        <Takeover tone="blue" label={p.switchTitle}>
          <p className="text-center text-xs font-black tracking-[0.25em] text-sky-200/80 uppercase">🔁 {p.switchTitle}</p>
          <p className="mt-2 text-center text-sm text-white/80">{p.switchHint}</p>
          <ul className="mt-4 grid gap-2">
            {switchTargets(save)
              .map((pos) => ({ pos, there: Math.round(overall(save.player.attrs, pos)), pct: Math.round(switchChance(save, pos) * 100) }))
              .sort((a, b) => b.pct - a.pct)
              .map(({ pos, there, pct }) => (
                <li key={pos}>
                  <button type="button" onClick={() => {
                    onChange(askToSwitch(save, pos));
                    setSheet(false);
                  }} className="flex w-full items-center gap-3 rounded-2xl bg-white/10 p-3 text-start ring-1 ring-white/15 transition hover:bg-white/15 active:scale-[0.98]">
                    <span className="grid h-9 w-12 shrink-0 place-items-center rounded-lg bg-white font-heading text-sm font-black text-black">{pos}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-bold">{t.positions[pos]}</span>
                      <span className={cn("block text-xs", there >= save.player.rating ? "text-emerald-300" : "text-white/70")}>{fill(p.ratingThere, { r: there })}</span>
                    </span>
                    <span className="shrink-0 text-end">
                      <span className="block font-heading text-lg font-black tabular-nums">{pct}%</span>
                      <span className="block h-1.5 w-14 overflow-hidden rounded-full bg-white/15">
                        <span className="block h-full rounded-full bg-amber-400" style={{ width: `${pct}%` }} />
                      </span>
                    </span>
                  </button>
                </li>
              ))}
          </ul>
          <Button size="lg" variant="outline" className="mt-4 h-12 w-full border-white/30 bg-transparent text-white hover:bg-white/10" onClick={() => setSheet(false)}>
            {t.close}
          </Button>
        </Takeover>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Crossing over to the arch-rival
// ---------------------------------------------------------------------------

export function BetrayalTakeover({ save, world, t, locale, onClose }: { save: CareerSave; world: World; t: CareerDict; locale: Locale; onClose: () => void }) {
  const b = save.betrayal!;
  const from = world.clubs.find((c) => c.id === b.from);
  const to = world.clubs.find((c) => c.id === b.to);
  const fromKit = from ? clubKit(from) : { primary: "#dc2626", secondary: "#fff", text: "#fff" };
  return (
    <Takeover tone="bad" label={t.betrayal.title}>
      <div className="text-center">
        <p className="text-xs font-black tracking-[0.3em] text-rose-200 uppercase">📰 {t.betrayal.kicker}</p>
        <h2 className="mt-2 font-heading text-4xl leading-tight font-black">{t.betrayal.title}</h2>
        <div className="mt-4 flex items-center justify-center gap-3">
          {from && <span className="grid size-16 place-items-center rounded-2xl bg-white"><Crest club={from} className="size-12" /></span>}
          <span className="text-3xl" aria-hidden>➡️</span>
          {to && <span className="grid size-16 place-items-center rounded-2xl bg-white ring-4 ring-amber-400"><Crest club={to} className="size-12" /></span>}
        </div>
        <Tifo kit={fromKit} text={fill(t.derby.traitorBanners[hash(save.id) % t.derby.traitorBanners.length], { name: surnameOf(save) })} fire className="mt-4" />
        <p className="mt-4 text-white/85">{fill(t.betrayal.text, { name: save.player.name, from: from ? clubName(world, from.id, locale) : "", to: to ? clubName(world, to.id, locale) : "" })}</p>
        <Button size="lg" className="mt-6 h-14 w-full bg-white text-base font-black text-black hover:bg-white/90" onClick={onClose}>
          {t.betrayal.ok}
        </Button>
      </div>
    </Takeover>
  );
}

const surnameOf = (save: CareerSave) => save.player.name.split(" ").at(-1) ?? save.player.name;

// ---------------------------------------------------------------------------
// Derbies: the tifo, the atmosphere, celebrating in front of their fans
// ---------------------------------------------------------------------------

const rnd = (i: number, k: number) => (((Math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1) + 1) % 1;

/** A stand of fans in their colours holding up a giant banner (flares when it's hot). */
export function Tifo({ kit, text, fire, className }: { kit: Kit; text: string; fire?: boolean; className?: string }) {
  return (
    <div className={cn("relative overflow-hidden rounded-2xl border border-white/10 bg-[#0b1220] shadow-2xl", className)}>
      <svg viewBox="0 0 160 70" preserveAspectRatio="xMidYMid slice" className="block aspect-[16/7] w-full" aria-hidden>
        <rect width="160" height="70" fill="#0b1220" />
        {Array.from({ length: 7 }, (_, row) =>
          Array.from({ length: 34 }, (_, i) => {
            const x = i * 4.8 + (row % 2) * 2.4;
            const y = 8 + row * 9;
            const c = (i + row) % 3 === 0 ? kit.secondary : kit.primary;
            return <rect key={`${row}-${i}`} x={x - 2} y={y} width={4.2} height={8} fill={c} opacity={0.92} className="motion-safe:animate-[crowd_0.5s_ease-in-out_infinite]" style={{ animationDelay: `${((i * 7 + row) % 10) / 20}s` }} />;
          }),
        )}
        {/* the banner */}
        <g className="motion-safe:animate-[sway_2.4s_ease-in-out_infinite]" style={{ transformOrigin: "80px 35px" }}>
          <rect x={10} y={22} width={140} height={26} rx={1} fill={kit.primary} stroke={kit.secondary} strokeWidth={1.5} />
          <text x={80} y={39.5} textAnchor="middle" fontSize={text.length > 22 ? 6.5 : 8.5} fontWeight={900} fill={kit.text}>
            {text}
          </text>
        </g>
        {fire &&
          [12, 40, 118, 148].map((x, i) => (
            <g key={i}>
              <circle cx={x} cy={60} r={6 + rnd(i, 1) * 3} fill="#f97316" opacity={0.55} className="motion-safe:animate-pulse" />
              <circle cx={x} cy={60} r={2.2} fill="#fff7ed" />
              <ellipse cx={x + 4} cy={44} rx={10} ry={6} fill="#94a3b8" opacity={0.18} />
            </g>
          ))}
      </svg>
    </div>
  );
}

/** Before a derby: what it means, the stands, the hate. */
export function DerbyTakeover({ save, m, world, t, locale, onClose }: { save: CareerSave; m: MatchResult; world: World; t: CareerDict; locale: Locale; onClose: () => void }) {
  const d = t.derby;
  const myId = save.contract!.clubId;
  const opp = world.clubs.find((c) => c.id === m.opponentId);
  const me = world.clubs.find((c) => c.id === myId);
  const rv = rivalryOf(myId, m.opponentId);
  const traitor = m.derby === "traitor" || (save.betrayal?.from === m.opponentId && save.betrayal.to === myId);
  // The banner in their end (at their place) or ours (at home): aimed at the other side.
  const theirs = !m.home || traitor;
  const kit = theirs && opp ? clubKit(opp) : me ? clubKit(me) : { primary: "#dc2626", secondary: "#fff", text: "#fff" };
  const banners = traitor ? d.traitorBanners : theirs ? d.awayBanners : d.homeBanners;
  const text = fill(banners[hash(`${save.id}:${m.round}:${m.half}`) % banners.length], { name: surnameOf(save), club: clubName(world, theirs ? myId : m.opponentId, locale) });
  return (
    <Takeover tone="bad" label={d.day}>
      <div className="text-center">
        <p className="text-xs font-black tracking-[0.3em] text-rose-200 uppercase">🔥 {traitor ? d.traitor : rv?.kind === "derby" ? d.day : d.rivalry}</p>
        <h2 className="mt-1 font-heading text-3xl leading-tight font-black">{rv ? (rv.name[locale as "he"] ?? rv.name.en) : clubName(world, m.opponentId, locale)}</h2>
        <div className="mt-3 flex items-center justify-center gap-3">
          {me && <span className="grid size-14 place-items-center rounded-2xl bg-white"><Crest club={me} className="size-11" /></span>}
          <span className="font-heading text-xl font-black text-white/70">VS</span>
          {opp && <span className="grid size-14 place-items-center rounded-2xl bg-white"><Crest club={opp} className="size-11" /></span>}
        </div>
        <Tifo kit={kit} text={text} fire className="mt-4" />
        <p className="mt-2 text-xs text-white/60">{theirs ? d.theirEnd : d.ourEnd}</p>
        <div className="mt-3 flex flex-wrap justify-center gap-1.5">
          <span className="rounded-full bg-amber-400/20 px-2.5 py-1 text-xs font-bold text-amber-100">🟨 {d.fouls}</span>
          {(rv?.goals ?? 1) >= 1.1 && <span className="rounded-full bg-emerald-400/20 px-2.5 py-1 text-xs font-bold text-emerald-100">⚽ {d.goals}</span>}
          {traitor && <span className="rounded-full bg-rose-400/25 px-2.5 py-1 text-xs font-bold text-rose-100">😡 {d.booed}</span>}
        </div>
        <Button size="lg" className="mt-6 h-14 w-full bg-white text-base font-black text-black hover:bg-white/90" onClick={onClose} autoFocus>
          {d.kickOff}
        </Button>
      </div>
    </Takeover>
  );
}

/** You scored in the derby: how do you celebrate? */
export function CelebrateTakeover({ m, t, onPick, onClose }: { save?: CareerSave; m: MatchResult; t: CareerDict; onPick: (c: Celebration) => { booked: boolean }; onClose: () => void }) {
  const d = t.derby;
  const [res, setRes] = useState<{ c: Celebration; booked: boolean } | null>(null);
  const chips = (c: Celebration): Effect[] => Object.entries(CELEBRATE_FX[c]).map(([k, v]) => ({ label: t.bars[k as keyof typeof t.bars], value: v, good: v > 0 }));
  return (
    <Takeover tone={res ? (res.c === "provoke" ? "gold" : "good") : "bad"} label={d.celebrateTitle}>
      <div className="text-center">
        <p className="text-6xl" aria-hidden>
          {res ? (res.c === "provoke" ? "🤫" : "🙌") : "⚽"}
        </p>
        <h2 className="mt-2 font-heading text-3xl font-black">{fill(d.celebrateTitle, { n: m.goals })}</h2>
        {!res ? (
          <div className="mt-5 grid gap-2">
            {(["provoke", "calm"] as const).map((c) => (
              <button key={c} type="button" onClick={() => setRes({ c, booked: onPick(c).booked })} className="rounded-2xl border border-white/15 bg-white/5 p-4 text-start transition hover:bg-white/10 active:scale-[0.98]">
                <span className="block text-lg font-bold">{d[c]}</span>
                <span className="mt-1 flex flex-wrap gap-1">
                  {chips(c).map((e) => (
                    <EffectChip key={e.label} e={e} dark size="xs" />
                  ))}
                  {c === "provoke" && <span className="rounded-full bg-amber-400/25 px-2 py-0.5 text-[11px] font-bold text-amber-100">🟨 {d.risk}</span>}
                </span>
              </button>
            ))}
          </div>
        ) : (
          <>
            <p className="mt-3 text-lg text-white/90">{res.c === "provoke" ? (res.booked ? d.provokeBooked : d.provokeOk) : d.calmText}</p>
            <div className="mt-3 flex flex-wrap justify-center gap-1.5">
              {chips(res.c).map((e) => (
                <EffectChip key={e.label} e={e} dark size="md" />
              ))}
            </div>
            <Button size="lg" className="mt-6 h-14 w-full bg-white text-base font-black text-black hover:bg-white/90" onClick={onClose} autoFocus>
              {t.next}
            </Button>
          </>
        )}
      </div>
    </Takeover>
  );
}

/** One line for a goal of yours: how it went in. */
export const goalLine = (t: CareerDict, how: GoalHow | undefined, name: string) => fill(how ? t.play.how[how] : t.play.ticker.goalMe, { name });

/** While skipping: the derby gets its own stop — the stands, the score, your goals. */
export function DerbyFocus({ save, m, world, t, locale, onPick, onClose }: { save: CareerSave; m: MatchResult; world: World; t: CareerDict; locale: Locale; onPick: (c: Celebration) => { booked: boolean }; onClose: () => void }) {
  const [step, setStep] = useState<"stands" | "result" | "celebrate">("stands");
  const d = t.derby;
  if (step === "stands") return <DerbyTakeover save={save} m={m} world={world} t={t} locale={locale} onClose={() => setStep("result")} />;
  if (step === "celebrate") return <CelebrateTakeover save={save} m={m} t={t} onPick={onPick} onClose={onClose} />;
  const res = m.goalsFor > m.goalsAgainst ? "w" : m.goalsFor === m.goalsAgainst ? "d" : "l";
  const surname = surnameOf(save);
  return (
    <Takeover tone={res === "w" ? "good" : res === "l" ? "bad" : "dark"} label={d.day}>
      <div className="text-center">
        <p className="text-xs font-black tracking-[0.3em] text-white/60 uppercase">{d.fullTime}</p>
        <p className="mt-2 font-heading text-6xl font-black tabular-nums" dir="ltr">
          {m.goalsFor}–{m.goalsAgainst}
        </p>
        <p className="mt-1 font-bold">{clubName(world, m.opponentId, locale)}</p>
        <ul className="mt-4 grid gap-1.5 text-start">
          {(m.hows ?? []).map((h, i) => (
            <li key={i} className="animate-rise rounded-xl bg-amber-400 px-3 py-2 font-bold text-black" style={{ animationDelay: `${i * 120}ms` }}>
              ⚽ {goalLine(t, h, surname)}
            </li>
          ))}
          {m.assists > 0 && <li className="rounded-xl bg-sky-400 px-3 py-2 font-bold text-black">🅰 {fill(t.play.ticker.assist, { name: surname })}{m.assists > 1 ? ` ×${m.assists}` : ""}</li>}
          {m.yellow && <li className="rounded-xl bg-white/10 px-3 py-2 font-bold">🟨 {t.cards.yellow}</li>}
          {m.red && <li className="rounded-xl bg-rose-600 px-3 py-2 font-bold">🟥 {t.cards.sentOff}</li>}
          {!m.minutes && <li className="rounded-xl bg-white/10 px-3 py-2">{t.dashboard.didNotPlay}</li>}
        </ul>
        {m.rating && <p className="mt-3 text-sm text-white/80">{fill(d.yourRating, { r: m.rating })}</p>}
        <Button size="lg" className="mt-6 h-14 w-full bg-white text-base font-black text-black hover:bg-white/90" onClick={() => (m.goals > 0 && !m.celebrated ? setStep("celebrate") : onClose())} autoFocus>
          {m.goals > 0 && !m.celebrated ? d.toCelebrate : d.continue}
        </Button>
      </div>
    </Takeover>
  );
}

// ---------------------------------------------------------------------------
// Teams of the year
// ---------------------------------------------------------------------------

export function TeamsOfYearView({ teams, world, t, you }: { teams: TeamsOfYear; world: World; t: CareerDict; you: string }) {
  const [body, setBody] = useState(XI_BODIES.find((b) => teams[b].some((p) => p.you)) ?? "uefa");
  const xi = teams[body];
  return (
    <div className="grid gap-3">
      <div className="grid grid-cols-3 gap-1 rounded-2xl bg-white/10 p-1" role="tablist">
        {XI_BODIES.map((b) => (
          <button key={b} type="button" role="tab" aria-selected={b === body} onClick={() => setBody(b)} className={cn("rounded-xl px-1 py-2 text-[11px] leading-tight font-bold transition", b === body ? "bg-white text-black" : "text-white/80")}>
            {teams[b].some((p) => p.you) && "⭐ "}
            {t.teams.short[b]}
          </button>
        ))}
      </div>
      <p className="text-center font-heading text-lg font-black">{t.teams.bodies[body]}</p>
      <div dir="ltr" className="relative mx-auto aspect-[3/4] w-full max-w-sm overflow-hidden rounded-3xl border-2 border-white/20 bg-[repeating-linear-gradient(0deg,#15803d_0_10%,#166534_10%_20%)]">
        {XI_SHAPE.map((s, i) => {
          const p = xi[i];
          if (!p) return null;
          const club = world.clubs.find((c) => c.id === p.clubId);
          return (
            <div key={i} style={{ left: `${s.x}%`, top: `${s.y}%` }} className="absolute flex w-[4.8rem] -translate-1/2 flex-col items-center">
              <span className={cn("grid size-9 place-items-center rounded-full bg-white shadow", p.you && "ring-4 ring-amber-400")}>{club ? <Crest club={club} className="size-7" /> : null}</span>
              <span className={cn("mt-0.5 max-w-full truncate rounded px-1 text-[10px] leading-tight font-bold", p.you ? "bg-amber-400 text-black" : "bg-black/60 text-white")}>{p.you ? you : p.name.split(" ").at(-1)}</span>
            </div>
          );
        })}
      </div>
      <p className={cn("text-center font-bold", xi.some((p) => p.you) ? "text-amber-300" : "text-white/70")}>{xi.some((p) => p.you) ? t.teams.youIn : t.teams.notIn}</p>
    </div>
  );
}

/** The body build line for the create screen and the profile. */
export function bodyLine(p: CareerSave["player"], t: CareerDict) {
  const { h, w } = bodyOf(p);
  return fill(t.create.bodyLine, { h, w });
}

// ---------------------------------------------------------------------------
// Height and weight (create screen)
// ---------------------------------------------------------------------------

/** Two sliders and what your build does to you: more headers, stronger, quicker, a keeper who reaches more. */
export function BodyPicker({ pos, h, w, t, onChange }: { pos: Position; h: number; w: number; t: CareerDict; onChange: (h: number, w: number) => void }) {
  const c = t.create;
  const labels = pos === "GK" ? t.attrs.gk : t.attrs.outfield;
  const fx = Object.entries(bodyAttrs(pos, h, w)).filter(([, v]) => Math.abs(v) >= 0.5) as [keyof typeof labels, number][];
  const air = aerial(h);
  return (
    <fieldset className="grid gap-3 rounded-2xl border bg-card p-3">
      <legend className="px-1 text-sm font-medium">
        {c.height} · {c.weight}: <strong>{fill(c.bodyLine, { h, w })}</strong>
      </legend>
      {(
        [
          [c.height, h, HEIGHT, (v: number) => onChange(v, w), "h"],
          [c.weight, w, WEIGHT, (v: number) => onChange(h, v), "w"],
        ] as const
      ).map(([label, v, range, set, unit]) => (
        <label key={unit} className="grid gap-1">
          <span className="flex justify-between text-xs font-semibold text-muted-foreground">
            <span>{label}</span>
            <span className="tabular-nums">{v}</span>
          </span>
          <input type="range" dir="ltr" min={range.min} max={range.max} value={v} onChange={(e) => set(Number(e.target.value))} aria-label={label} className="h-8 w-full accent-primary" />
        </label>
      ))}
      <div className="flex flex-wrap gap-1">
        {fx.map(([k, v]) => (
          <EffectChip key={k} e={{ label: labels[k], value: v > 0 ? Math.min(3, Math.ceil(v / 2)) : Math.max(-3, Math.floor(v / 2)), kind: "attr", good: v > 0 }} size="xs" />
        ))}
        {Math.abs(air - 1) >= 0.1 && <EffectChip e={{ label: t.create.headers, value: air > 1 ? Math.min(3, Math.ceil((air - 1) * 4)) : -1, good: air > 1 }} size="xs" />}
      </div>
      <p className="text-xs text-muted-foreground">{c.bodyHint}</p>
    </fieldset>
  );
}
