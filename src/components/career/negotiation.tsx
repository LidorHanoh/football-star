"use client";

import { HandshakeIcon, XIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import type { Locale } from "@/i18n/config";
import { fairWage } from "@/lib/engine/advice";
import { agentAsk, type Ask, askRaise, ASKS, failRisk, MAX_ATTEMPTS, negotiationChance, type NegotiationResult } from "@/lib/engine/negotiation";
import { clubKit } from "@/lib/engine/people";
import type { CareerSave, Offer, World } from "@/lib/engine/types";
import { cn } from "@/lib/utils";
import { Crest } from "./crest";
import { Face } from "./face";
import { type CareerDict, fill, money, teamName } from "./helpers";

const ASK_ICON: Record<Ask, string> = { small: "🤏", medium: "✋", big: "💪" };
const pct = (x: number) => Math.round(x * 100);

/**
 * Asking a club for more: pick how much to ask and who does the talking,
 * see what a "no" would cost, then sit through the call. The answer comes
 * back as a stamp — deal, no, or (second time) offer withdrawn.
 */
export function NegotiationTable({ save, world, offer, t, locale, age, onAsk, onClose }: { save: CareerSave; world: World; offer: Offer; t: CareerDict; locale: Locale; age: number; onAsk: (ask: Ask, withAgent: boolean) => NegotiationResult | null; onClose: (withdrawn: boolean) => void }) {
  const n = t.nego;
  const agent = save.agent;
  const club = world.clubs.find((c) => c.id === offer.clubId)!;
  const kit = clubKit(club);
  const underpaid = offer.wage < fairWage(world, offer, save.player.rating) * 0.97;
  const suggested = agent ? agentAsk(agent, offer, underpaid) : null;
  const [ask, setAsk] = useState<Ask>(suggested ?? "medium");
  const [withAgent, setWithAgent] = useState(!!agent);
  const [result, setResult] = useState<NegotiationResult | null>(null);
  const [beat, setBeat] = useState(0);
  const attempt = offer.attempts ?? 0;
  const chance = negotiationChance(agent, offer, ask, withAgent);
  const risk = failRisk(agent, offer, withAgent);
  const raise = askRaise(ask, attempt);
  const talker = withAgent && agent ? agent.name : save.player.name;
  const lines = [fill(n.call.open, { who: talker }), fill(withAgent && agent ? n.call.pitchAgent : n.call.pitchYou, { pct: `${pct(raise[0])}–${pct(raise[1])}%` }), n.call.wait];

  // The call plays out line by line, then the stamp.
  useEffect(() => {
    if (!result || beat > lines.length) return;
    const timer = setTimeout(() => setBeat((b) => b + 1), beat === lines.length ? 900 : 850);
    return () => clearTimeout(timer);
  }, [result, beat, lines.length]);
  const done = !!result && beat > lines.length;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !result && onClose(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [result, onClose]);

  const outcome = result ? (result.won ? "won" : result.withdrawn ? "withdrawn" : "lost") : null;

  return (
    <div role="dialog" aria-modal="true" aria-label={n.title} className="fixed inset-0 z-[60] flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="animate-sheet-up relative max-h-[94dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-card pb-[max(1rem,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-3xl">
        {/* Header: who you're talking to */}
        <div className="relative overflow-hidden px-4 pt-4 pb-4 text-white" style={{ background: `linear-gradient(135deg, ${kit.primary} 0%, #0b1220 90%)` }}>
          <Crest club={club} className="pointer-events-none absolute -end-6 -top-6 size-32 opacity-15" />
          {!result && (
            <button type="button" onClick={() => onClose(false)} aria-label={t.close} className="absolute end-3 top-3 grid size-9 place-items-center rounded-full bg-black/30">
              <XIcon className="size-4" aria-hidden />
            </button>
          )}
          <p className="text-[11px] font-bold tracking-[0.2em] text-white/60 uppercase">{n.title}</p>
          <div className="mt-2 flex items-center gap-3">
            <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-white">
              <Crest club={club} className="size-9" />
            </span>
            <div className="min-w-0">
              <p className="truncate font-heading text-lg font-black">{teamName(world, offer.clubId, locale, offer.level, age)}</p>
              <p className="text-sm text-white/80 tabular-nums">
                {money(offer.wage, locale)}
                {t.offers.perWeek} · {t.roles[offer.role]}
              </p>
            </div>
          </div>
          {attempt > 0 && !result && <p className="mt-3 rounded-xl bg-rose-600/90 px-3 py-2 text-sm font-bold">⚠️ {n.secondTry}</p>}
        </div>

        {!result ? (
          <div className="grid gap-4 p-4">
            {/* How much */}
            <div>
              <p className="mb-2 text-sm font-bold">{n.howMuch}</p>
              <div className="grid grid-cols-3 gap-2">
                {ASKS.map((a) => {
                  const r = askRaise(a, attempt);
                  const c = negotiationChance(agent, offer, a, withAgent);
                  return (
                    <button key={a} type="button" aria-pressed={ask === a} onClick={() => setAsk(a)} className={cn("relative flex flex-col items-center gap-1 rounded-2xl border-2 p-2.5 transition active:scale-95", ask === a ? "border-primary bg-primary/10" : "border-border")}>
                      {suggested === a && withAgent && <span className="absolute -top-2.5 rounded-full bg-amber-400 px-1.5 text-[10px] font-black text-black">💼 {n.agentPick}</span>}
                      <span className="text-2xl" aria-hidden>
                        {ASK_ICON[a]}
                      </span>
                      <span className="text-sm font-bold">{n.asks[a]}</span>
                      <span className="text-xs text-muted-foreground tabular-nums" dir="ltr">
                        +{pct(r[0])}–{pct(r[1])}%
                      </span>
                      <span className="h-1.5 w-full overflow-hidden rounded-full bg-muted" aria-hidden>
                        <span className={cn("block h-full rounded-full", c >= 0.6 ? "bg-emerald-500" : c >= 0.4 ? "bg-amber-500" : "bg-rose-500")} style={{ width: `${pct(c)}%` }} />
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Who talks */}
            {agent && (
              <div>
                <p className="mb-2 text-sm font-bold">{n.whoTalks}</p>
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" aria-pressed={withAgent} onClick={() => setWithAgent(true)} className={cn("flex items-center gap-2 rounded-2xl border-2 p-2 text-start transition", withAgent ? "border-primary bg-primary/10" : "border-border")}>
                    <Face seed={agent.face} kind="agent" className="size-9 overflow-hidden rounded-full" />
                    <span className="min-w-0 text-sm leading-tight font-bold">
                      <span className="block truncate">{agent.name}</span>
                      <span className="text-xs font-normal text-amber-500">{"★".repeat(agent.quality)}</span>
                    </span>
                  </button>
                  <button type="button" aria-pressed={!withAgent} onClick={() => setWithAgent(false)} className={cn("flex items-center gap-2 rounded-2xl border-2 p-2 text-start transition", !withAgent ? "border-primary bg-primary/10" : "border-border")}>
                    <Face seed={save.player.face} kind="player" className="size-9 overflow-hidden rounded-full" />
                    <span className="text-sm font-bold">{n.myself}</span>
                  </button>
                </div>
                {suggested && withAgent && <p className="mt-2 text-xs text-muted-foreground">{fill(agent.quality >= 4 ? n.agentSaysSure : agent.quality >= 3 ? n.agentSays : n.agentSaysUnsure, { ask: n.asks[suggested] })}</p>}
              </div>
            )}

            {/* Odds and what a no would cost */}
            <div className="grid gap-2 rounded-2xl border bg-muted/40 p-3">
              <div className="flex items-baseline justify-between">
                <span className="text-sm font-bold">{n.odds}</span>
                <span className={cn("font-heading text-2xl font-black tabular-nums", chance >= 0.6 ? "text-emerald-600" : chance >= 0.4 ? "text-amber-600" : "text-rose-600")}>{pct(chance)}%</span>
              </div>
              <p className="text-xs font-bold text-rose-700 dark:text-rose-300">{n.ifNo}</p>
              <ul className="grid gap-1 text-xs">
                <li>💸 {fill(n.riskWage, { lo: pct(risk.wageCut[0]), hi: pct(risk.wageCut[1]) })}</li>
                <li>🧊 {n.riskTrust}</li>
                <li>📉 {fill(n.riskRole, { pct: pct(risk.roleChance) })}</li>
                {risk.withdrawChance > 0 && <li className="font-bold text-rose-700 dark:text-rose-300">🚪 {fill(n.riskWithdraw, { pct: pct(risk.withdrawChance) })}</li>}
              </ul>
            </div>

            <Button size="lg" className="h-14 text-base font-black" onClick={() => setResult(onAsk(ask, withAgent))}>
              <HandshakeIcon aria-hidden /> {fill(n.go, { n: attempt + 1, max: MAX_ATTEMPTS })}
            </Button>
          </div>
        ) : (
          <div className="grid gap-3 p-4">
            {/* The call */}
            <ul className="grid gap-2" aria-live="polite">
              {lines.slice(0, beat).map((l, i) => (
                <li key={i} className="animate-rise flex items-start gap-2 text-sm">
                  <span aria-hidden>{i === 0 ? "📞" : i === 1 ? "🗣️" : "⏳"}</span>
                  <span>{l}</span>
                </li>
              ))}
              {!done && (
                <li className="flex h-6 items-center gap-1 ps-6" aria-hidden>
                  {[0, 1, 2].map((d) => (
                    <span key={d} className="size-2 rounded-full bg-slate-400 motion-safe:animate-[dots_1s_ease-in-out_infinite]" style={{ animationDelay: `${d * 0.15}s` }} />
                  ))}
                </li>
              )}
            </ul>
            {!done && (
              <div className="h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
                <div className="h-full animate-pulse rounded-full bg-gradient-to-r from-rose-500 via-amber-400 to-emerald-500" style={{ width: `${Math.min(100, (beat / lines.length) * 100)}%`, transition: "width 0.8s ease" }} />
              </div>
            )}

            {done && outcome && (
              <>
                <div className={cn("animate-stamp-now mx-auto my-2 rounded-xl border-4 px-5 py-2 font-heading text-3xl font-black tracking-wider uppercase", outcome === "won" ? "border-emerald-600 text-emerald-600" : "border-rose-600 text-rose-600")}>{n.stamp[outcome]}</div>
                <p className="text-center font-semibold">{outcome === "won" ? fill(n.result.won, { club: teamName(world, offer.clubId, locale, offer.level, age) }) : outcome === "withdrawn" ? n.result.withdrawn : n.result.lost}</p>
                {result.after && (
                  <dl className="grid gap-1.5 rounded-2xl border p-3 text-sm">
                    <Row label={t.offers.wage} from={money(result.before.wage, locale)} to={money(result.after.wage, locale)} good={result.after.wage >= result.before.wage} />
                    {result.after.trust !== result.before.trust && <Row label={n.futureTrust} from={String(result.before.trust)} to={String(result.after.trust)} good={false} />}
                    {result.after.role !== result.before.role && <Row label={t.offers.role} from={t.roles[result.before.role]} to={t.roles[result.after.role]} good={false} />}
                  </dl>
                )}
                {outcome === "lost" && result.after && (result.after.attempts ?? 0) < MAX_ATTEMPTS && <p className="rounded-xl bg-rose-500/10 p-2.5 text-xs font-semibold text-rose-700 dark:text-rose-300">⚠️ {n.warnAgain}</p>}
                <Button size="lg" className="h-12" onClick={() => onClose(outcome === "withdrawn")} autoFocus>
                  {t.next}
                </Button>
              </>
            )}
            {!done && (
              <Button variant="ghost" size="sm" onClick={() => setBeat(lines.length + 1)}>
                {t.highlights.skip}
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function Row({ label, from, to, good }: { label: string; from: string; to: string; good: boolean }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="flex items-center gap-1.5 font-bold tabular-nums">
        <span className="text-muted-foreground line-through">{from}</span>
        <span aria-hidden className="rtl:rotate-180">→</span>
        <span className={good ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"}>{to}</span>
      </dd>
    </div>
  );
}
