"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { Locale } from "@/i18n/config";
import { overall } from "@/lib/engine/attrs";
import { aerial, bodyAttrs, bodyOf, HEIGHT, STYLE_FX, STYLES, styleOf, WEIGHT, type GoalHow, type PlayStyle } from "@/lib/engine/body";
import { CELEBRATE_FX, type Celebration, rivalryOf } from "@/lib/engine/derby";
import { canPlayRound, DERBY_ROUNDS, derbyChance, derbyMinute, derbyOptions, type DerbyAction, type DerbyPlay } from "@/lib/engine/derby-play";
import { clubKit, hash, type Kit } from "@/lib/engine/people";
import { Rng } from "@/lib/engine/rng";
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
        <Tifo kit={fromKit} text={fill(deal(t.derby.traitorBanners, save.id, "traitor", 0), { name: surnameOf(save) })} look="smoke" fire className="mt-4" />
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
// Derbies: the tifo, the pyro, the insults, your calls in the match,
// celebrating in front of their fans
// ---------------------------------------------------------------------------

const rnd = (i: number, k: number) => (((Math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1) + 1) % 1;
const FILL_BOX = { transformBox: "fill-box", transformOrigin: "center" } as const;

/** How a stand shows itself: a banner, a full mosaic, a giant flag, coloured smoke, scarves, paper rain, a card display. */
export type TifoLook = "banner" | "stripes" | "cards" | "smoke" | "flag" | "scarves" | "streamers";
export const TIFO_LOOKS: TifoLook[] = ["banner", "stripes", "cards", "smoke", "flag", "scarves", "streamers"];

/** A stand of fans in their colours with a giant display — flares, smoke and sparks when it's hot. */
export function Tifo({ kit, text, fire, label, className, look = "banner" }: { kit: Kit; text: string; fire?: boolean; label?: string; className?: string; look?: TifoLook }) {
  const fs = text.length > 26 ? 5.8 : text.length > 18 ? 7 : 8.8;
  const mosaic = look === "stripes" || look === "cards";
  return (
    <figure className={cn("relative overflow-hidden rounded-2xl border border-white/10 bg-[#0b1220] shadow-2xl", className)}>
      <svg viewBox="0 0 160 76" preserveAspectRatio="xMidYMid slice" className="block aspect-[16/7.6] w-full" aria-hidden>
        <rect width="160" height="76" fill="#0b1220" />
        {Array.from({ length: 8 }, (_, row) =>
          Array.from({ length: 34 }, (_, i) => {
            const x = i * 4.8 + (row % 2) * 2.4;
            const y = 6 + row * 8.6;
            // A mosaic: the whole end holds up coloured cards (stripes, or a checkerboard).
            const c = look === "stripes" ? (Math.floor(i / 4) % 2 ? kit.secondary : kit.primary) : look === "cards" ? ((Math.floor(i / 3) + Math.floor(row / 2)) % 2 ? kit.secondary : kit.primary) : (i + row) % 3 === 0 ? kit.secondary : kit.primary;
            return <rect key={`${row}-${i}`} x={x - 2} y={y} width={mosaic ? 4.8 : 4.2} height={mosaic ? 8.6 : 7.6} fill={c} opacity={mosaic ? 1 : 0.92} className={mosaic ? undefined : "motion-safe:animate-[crowd_0.5s_ease-in-out_infinite]"} style={mosaic ? undefined : { animationDelay: `${((i * 7 + row) % 10) / 20}s` }} />;
          }),
        )}
        {/* scarves held up along the front (every row of them for a scarf display) */}
        {(look === "scarves" ? [8, 18, 44, 54, 66] : [66]).map((y, r) =>
          Array.from({ length: 16 }, (_, i) => (
            <rect key={`s${r}-${i}`} x={4 + i * 9.8 + (r % 2) * 4} y={y} width={7} height={2.2} fill={(i + r) % 2 ? kit.primary : kit.secondary} stroke={look === "scarves" ? "#0b1220" : undefined} strokeWidth={0.3} className="motion-safe:animate-[crowd_0.4s_ease-in-out_infinite]" style={{ animationDelay: `${((i + r) % 4) / 10}s` }} />
          )),
        )}
        {/* the giant flag rolled over the stand */}
        {look === "flag" && (
          <g className="motion-safe:animate-[sway_3s_ease-in-out_infinite]" style={{ transformOrigin: "80px 38px" }}>
            <path d="M0 8 Q40 2 80 8 T160 8 V68 Q120 74 80 68 T0 68 Z" fill={kit.primary} />
            <path d="M0 38 Q40 32 80 38 T160 38 V68 Q120 74 80 68 T0 68 Z" fill={kit.secondary} />
            <path d="M0 38 Q40 32 80 38 T160 38" stroke={kit.text} strokeWidth={0.6} fill="none" opacity={0.6} />
          </g>
        )}
        {/* the words: a hung banner, a strip across a mosaic, or painted on the flag */}
        <g className={look === "flag" || mosaic ? undefined : "motion-safe:animate-[sway_2.4s_ease-in-out_infinite]"} style={{ transformOrigin: "80px 34px" }}>
          {look === "flag" ? null : mosaic ? (
            <rect x={0} y={look === "cards" ? 32 : 24} width={160} height={16} fill="#0b1220" opacity={0.9} />
          ) : look === "scarves" ? (
            <rect x={6} y={26} width={148} height={14} fill={kit.primary} stroke={kit.secondary} strokeWidth={1} />
          ) : (
            <rect x={8} y={20} width={144} height={27} rx={1} fill={kit.primary} stroke={kit.secondary} strokeWidth={1.6} />
          )}
          <text
            x={80}
            y={look === "flag" ? 25 : look === "cards" ? 43 : look === "stripes" ? 35 : look === "scarves" ? 36 : 37.5}
            textAnchor="middle"
            fontSize={look === "scarves" ? Math.min(fs, 7) : look === "flag" ? fs * 1.2 : fs}
            fontWeight={900}
            fill={look === "flag" ? kit.text : mosaic ? "#fff" : kit.text}
            stroke={look === "flag" ? "#000" : undefined}
            strokeOpacity={0.35}
            strokeWidth={look === "flag" ? 0.25 : undefined}
          >
            {text}
          </text>
        </g>
        {/* coloured smoke in the club's colours over the whole end */}
        {look === "smoke" &&
          Array.from({ length: 9 }, (_, i) => (
            <circle key={`cs${i}`} cx={8 + i * 18} cy={50 + rnd(i, 3) * 14} r={10 + rnd(i, 4) * 6} fill={i % 2 ? kit.primary : kit.secondary} opacity={0.5} className="motion-safe:animate-[smoke_3.2s_ease-out_infinite]" style={{ ...FILL_BOX, animationDelay: `${rnd(i, 5) * 2}s` }} />
          ))}
        {/* paper rolls raining down from the top tier */}
        {look === "streamers" &&
          Array.from({ length: 22 }, (_, i) => (
            <path key={`p${i}`} d={`M${4 + i * 7.2} ${-4 + rnd(i, 1) * 10} q ${3 - rnd(i, 2) * 6} 10 0 ${18 + rnd(i, 3) * 20}`} stroke={i % 3 ? "#ffffff" : kit.secondary} strokeWidth={0.8} fill="none" opacity={0.85} className="motion-safe:animate-pulse" style={{ animationDelay: `${rnd(i, 6)}s` }} />
          ))}
        {fire &&
          [9, 28, 52, 108, 131, 151].map((x, i) => (
            <g key={i}>
              {/* smoke drifting up */}
              {[0, 1, 2].map((k) => (
                <circle key={k} cx={x + (k - 1) * 3} cy={58} r={4 + k} fill={i % 2 ? "#fca5a5" : "#cbd5e1"} opacity={0.35} className="motion-safe:animate-[smoke_2.6s_ease-out_infinite]" style={{ ...FILL_BOX, animationDelay: `${k * 0.8 + rnd(i, k)}s` }} />
              ))}
              {/* the flare */}
              <circle cx={x} cy={62} r={5.5 + rnd(i, 1) * 2.5} fill="#ef4444" opacity={0.55} className="motion-safe:animate-[flare_0.35s_ease-in-out_infinite]" style={{ ...FILL_BOX, animationDelay: `${rnd(i, 2) * 0.3}s` }} />
              <circle cx={x} cy={62} r={2.6} fill="#fde68a" className="motion-safe:animate-[flare_0.25s_ease-in-out_infinite]" style={FILL_BOX} />
              <circle cx={x} cy={62} r={1.1} fill="#ffffff" />
              {/* sparks */}
              {[0, 1, 2, 3].map((k) => (
                <circle key={`p${k}`} cx={x + (rnd(i, k + 5) - 0.5) * 10} cy={56 - rnd(i, k + 9) * 8} r={0.5} fill="#fbbf24" className="motion-safe:animate-pulse" style={{ animationDelay: `${k * 0.15}s` }} />
              ))}
            </g>
          ))}
        {fire && <rect width="160" height="76" fill="url(#fs-red-glow)" opacity={0.35} />}
        <defs>
          <radialGradient id="fs-red-glow" cx="50%" cy="100%" r="80%">
            <stop offset="0%" stopColor="#ef4444" />
            <stop offset="100%" stopColor="#ef4444" stopOpacity={0} />
          </radialGradient>
        </defs>
      </svg>
      {label && <figcaption className="absolute start-2 top-2 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-bold text-white">{label}</figcaption>}
    </figure>
  );
}

/** Flares burning along the bottom of the match card. */
export function PyroStrip() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-16 overflow-hidden">
      <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-rose-600/45 to-transparent" />
      {[6, 22, 41, 60, 79, 94].map((x, i) => (
        <span key={i} className="absolute bottom-1" style={{ left: `${x}%` }}>
          <span className="absolute -top-8 -left-4 size-8 rounded-full bg-slate-300/30 blur-md motion-safe:animate-[smoke_2.4s_ease-out_infinite]" style={{ animationDelay: `${i * 0.35}s` }} />
          <span className="block size-3 rounded-full bg-amber-200 shadow-[0_0_14px_6px_rgba(239,68,68,0.85)] motion-safe:animate-[flare_0.3s_ease-in-out_infinite]" style={{ animationDelay: `${i * 0.07}s` }} />
        </span>
      ))}
    </div>
  );
}

/**
 * Lines that shouldn't repeat: each list is shuffled once per career and dealt
 * in order, one derby after another (dozens of derbies before a line comes back).
 */
export function deal<T>(list: T[], careerId: string, key: string, n: number): T {
  const order = new Rng(hash(`${careerId}:deck:${key}`)).shuffle(list.map((_, i) => i));
  return list[order[((n % list.length) + list.length) % list.length]];
}

/** Which derby of the career this is (counts every derby so far, this season's in order). */
export function derbyNumber(save: CareerSave, m: Pick<MatchResult, "half" | "round" | "opponentId">) {
  const ms = save.season?.matches ?? [];
  const i = ms.findIndex((x) => x.half === m.half && x.round === m.round && x.opponentId === m.opponentId);
  const before = ms.slice(0, i < 0 ? ms.length : i).filter((x) => x.derby).length;
  // A busy season has ~6 derbies: give every season its own stretch of the deck.
  return ((save.season?.year ?? 0) % 100) * 7 + before;
}

/** A line for a call in the derby (a few ways to tell each). */
export function derbyLine(t: CareerDict, p: DerbyPlay, seed: string, name: string) {
  const list = t.derby.play.results[`${p.a}${p.ok ? "Ok" : "No"}` as keyof typeof t.derby.play.results] as string[] | string;
  const arr = Array.isArray(list) ? list : [list];
  return fill(arr[hash(seed) % arr.length] ?? "", { name });
}

/** The two banners of a derby: their end insults you; yours answers (a traitor gets his own). */
export function derbyBanners(save: CareerSave, m: MatchResult, world: World, t: CareerDict, locale: Locale) {
  const d = t.derby;
  const myId = save.contract!.clubId;
  const opp = world.clubs.find((c) => c.id === m.opponentId);
  const me = world.clubs.find((c) => c.id === myId);
  const traitor = m.derby === "traitor" || (save.betrayal?.from === m.opponentId && save.betrayal.to === myId);
  const n = derbyNumber(save, m);
  const params = { name: surnameOf(save), club: clubName(world, myId, locale), them: clubName(world, m.opponentId, locale) };
  const red = { primary: "#dc2626", secondary: "#fff", text: "#fff" };
  return {
    theirs: { kit: opp ? clubKit(opp) : red, text: fill(traitor ? deal(d.traitorBanners, save.id, "traitor", n) : deal(d.insults, save.id, "insult", n), params), look: deal(TIFO_LOOKS, save.id, "lookA", n) },
    ours: { kit: me ? clubKit(me) : red, text: fill(deal(d.replies, save.id, "reply", n), params), look: deal(TIFO_LOOKS, save.id, "lookB", n + 3) },
    chant: fill(deal(d.chants, save.id, "chant", n), params),
    atmosphere: deal(d.atmosphere, save.id, "atmo", n),
    traitor,
  };
}

/** Before a derby: what it means, both ends, the hate, the pyro. */
export function DerbyTakeover({ save, m, world, t, locale, onClose }: { save: CareerSave; m: MatchResult; world: World; t: CareerDict; locale: Locale; onClose: () => void }) {
  const d = t.derby;
  const myId = save.contract!.clubId;
  const opp = world.clubs.find((c) => c.id === m.opponentId);
  const me = world.clubs.find((c) => c.id === myId);
  const rv = rivalryOf(myId, m.opponentId);
  const { theirs, ours, traitor, chant, atmosphere } = derbyBanners(save, m, world, t, locale);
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
        <p className="mt-2 text-sm text-white/80">{atmosphere}</p>
        <Tifo kit={theirs.kit} text={theirs.text} look={theirs.look} fire label={`😡 ${d.theirEnd}`} className="mt-3" />
        <Tifo kit={ours.kit} text={ours.text} look={ours.look} fire label={`💪 ${d.ourEnd}`} className="mt-2" />
        <p className="mt-2 rounded-xl bg-white/10 px-3 py-2 text-sm font-bold italic">🎶 “{chant}”</p>
        <div className="mt-3 flex flex-wrap justify-center gap-1.5">
          <span className="rounded-full bg-amber-400/20 px-2.5 py-1 text-xs font-bold text-amber-100">🟨 {d.fouls}</span>
          <span className="rounded-full bg-rose-400/20 px-2.5 py-1 text-xs font-bold text-rose-100">🧨 {d.pyro}</span>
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

const ACTION_ICON: Record<DerbyAction, string> = { foul: "🦵", longShot: "🚀", solo: "🌪️", crowd: "📣", header: "🗼", keyPass: "🎯", dive: "🎭", provoke: "😈", slowDown: "🐢", volley: "💥", freeKick: "🌀", chip: "🪶", counter: "⚡", cross: "📐", slide: "🧹", nutmeg: "🥜", rally: "🫡", press: "🐺", rushOut: "🧤", quickThrow: "🏹" };

/** A moment inside the derby: what do you do? (odds shown; the dice decide) */
export function DerbyPlayTakeover({ save, m, round, oppLevel, t, onPick, onClose }: { save: CareerSave; m: MatchResult; round: number; oppLevel: number; t: CareerDict; onPick: (a: DerbyAction) => { play: DerbyPlay }; onClose: () => void }) {
  const d = t.derby.play;
  const [res, setRes] = useState<DerbyPlay | null>(null);
  // The score as it stood at that minute (roughly), frozen when the moment opens.
  const minute = derbyMinute(m, round);
  const [score] = useState(() => [Math.round((m.goalsFor * minute) / 90), Math.round((m.goalsAgainst * minute) / 90)]);
  const [options] = useState(() => derbyOptions(save, m, round));
  const odds = (a: DerbyAction) => Math.round(derbyChance(save, m, a, oppLevel) * 100);
  return (
    <Takeover tone={res ? (res.ok ? "good" : "bad") : "bad"} label={d.title}>
      <div className="text-center">
        <p className="text-xs font-black tracking-[0.3em] text-rose-200 uppercase">
          🔥 {fill(d.kicker, { min: minute })}
        </p>
        <p className="mt-1 font-heading text-4xl font-black tabular-nums" dir="ltr">
          {score[0]}–{score[1]}
        </p>
        <h2 className="mt-2 font-heading text-xl leading-tight font-black">{deal(d.scenes, save.id, "scene", derbyNumber(save, m) * 2 + round)}</h2>
        {!res ? (
          <ul className="mt-5 grid gap-2 text-start">
            {options.map((a) => (
              <li key={a}>
                <button type="button" onClick={() => setRes(onPick(a).play)} className="flex w-full items-center gap-3 rounded-2xl bg-white/10 p-3 ring-1 ring-white/15 transition hover:bg-white/15 active:scale-[0.98]">
                  <span className="text-3xl" aria-hidden>
                    {ACTION_ICON[a]}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-bold">{d.actions[a]}</span>
                    <span className="block text-xs text-white/70">{d.hints[a]}</span>
                  </span>
                  <span className="shrink-0 text-end">
                    <span className="block font-heading text-xl font-black tabular-nums">{odds(a)}%</span>
                    <span className="block h-1.5 w-12 overflow-hidden rounded-full bg-white/15">
                      <span className="block h-full rounded-full bg-amber-400" style={{ width: `${odds(a)}%` }} />
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <>
            <p className="animate-pop mt-5 text-6xl" aria-hidden>
              {res.ok ? ({ foul: "🛑", slide: "🛑", rushOut: "🧤", crowd: "🔊", rally: "🔊", provoke: "🟥", slowDown: "⏳", keyPass: "🅰️", cross: "🅰️", nutmeg: "🥜", quickThrow: "🅰️" } as Partial<Record<DerbyAction, string>>)[res.a] ?? "⚽" : res.a === "foul" || res.a === "slide" || res.a === "rushOut" ? "😱" : "😤"}
            </p>
            <p className="mt-3 text-lg font-bold">{derbyLine(t, res, `${save.id}:${m.half}:${m.round}:${round}`, surnameOf(save))}</p>
            {res.card && <p className="mt-2 inline-block rounded-lg bg-amber-400 px-3 py-1 text-sm font-black text-black">🟨 {t.cards.yellow}</p>}
            <Button size="lg" className="mt-6 h-14 w-full bg-white text-base font-black text-black hover:bg-white/90" onClick={onClose} autoFocus>
              {t.next}
            </Button>
          </>
        )}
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

/**
 * While skipping: the derby gets its own stop — both ends of the stadium, your
 * calls in the match (one each half), the final score, then the celebration.
 */
export function DerbyFocus({ save, m, world, t, locale, oppLevel, onPlay, onPick, onClose }: { save: CareerSave; m: MatchResult; world: World; t: CareerDict; locale: Locale; oppLevel: number; onPlay: (round: number, a: DerbyAction) => { play: DerbyPlay }; onPick: (c: Celebration) => { booked: boolean }; onClose: () => void }) {
  const rounds = Array.from({ length: DERBY_ROUNDS }, (_, r) => r);
  // The calls you get are fixed when the derby opens (an early booking doesn't take the second away).
  const [mine] = useState(() => rounds.filter((r) => canPlayRound(m, r)));
  const [step, setStep] = useState<"stands" | number | "result" | "celebrate">("stands");
  const d = t.derby;
  const after = (k: number) => (k + 1 < mine.length ? mine[k + 1] : "result");
  if (step === "stands") return <DerbyTakeover save={save} m={m} world={world} t={t} locale={locale} onClose={() => setStep(mine.length ? mine[0] : "result")} />;
  if (typeof step === "number") return <DerbyPlayTakeover key={`r${step}`} save={save} m={m} round={step} oppLevel={oppLevel} t={t} onPick={(a) => onPlay(step, a)} onClose={() => setStep(after(mine.indexOf(step)))} />;
  if (step === "celebrate") return <CelebrateTakeover m={m} t={t} onPick={onPick} onClose={onClose} />;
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
          {(m.derbyPlays ?? []).filter(Boolean).map((p, i) => (
            <li key={`p${i}`} className="rounded-xl bg-white/10 px-3 py-2 font-semibold">
              {ACTION_ICON[p.a]} {derbyLine(t, p, `${save.id}:${m.half}:${m.round}:${i}`, surname)}
            </li>
          ))}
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
