"use client";

import { ArrowRightLeftIcon, ChevronLeftIcon, ChevronRightIcon, HandshakeIcon, PenLineIcon, StarHalfIcon, StarIcon, XIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import type { Locale } from "@/i18n/config";
import { type Advice, agentAdvice } from "@/lib/engine/advice";
import { ROLE_START } from "@/lib/engine/attrs";
import { clubStars, lastSeasonPlace, netWage, SEASON_START_YEAR, signOffer } from "@/lib/engine/career";
import { type Ask, canNegotiate, negotiate, type NegotiationResult } from "@/lib/engine/negotiation";
import { clubKit } from "@/lib/engine/people";
import type { Agent, CareerSave, Offer, Role, World, WorldClub } from "@/lib/engine/types";
import { cn } from "@/lib/utils";
import type { ScreenProps } from "./career-app";
import { Crest } from "./crest";
import { Face } from "./face";
import { type CareerDict, fill, money, teamName } from "./helpers";
import { NegotiationTable } from "./negotiation";
import { CountryFlag } from "./region-picker";

/** "3 years" (and "1 year", not "1 years"). */
export const yearsLabel = (t: CareerDict, n: number) => (n === 1 ? t.offers.oneYear : fill(t.offers.yearsShort, { n }));

/** How good a club is, in half stars. */
export function ClubStars({ club, className }: { club: WorldClub; className?: string }) {
  const n = clubStars(club);
  return (
    <span className={cn("inline-flex shrink-0 items-center text-amber-400", className)} title={`${n}/5`} aria-label={`${n}/5`}>
      {[1, 2, 3, 4, 5].map((i) =>
        n >= i ? <StarIcon key={i} className="size-3 fill-current" aria-hidden /> : n >= i - 0.5 ? <StarHalfIcon key={i} className="size-3 fill-current rtl:-scale-x-100" aria-hidden /> : <StarIcon key={i} className="size-3 text-current opacity-30" aria-hidden />,
      )}
    </span>
  );
}

/** The season a new contract starts in. */
const startYear = (save: CareerSave) => (save.season ? save.season.year + (save.season.halvesPlayed === 2 ? 1 : 0) : SEASON_START_YEAR);
const ROLE_COLOR = { star: "bg-amber-500", starter: "bg-emerald-600", rotation: "bg-sky-600", bench: "bg-slate-500" } as const;

export function OffersScreen({ save, world, t, locale, onChange }: ScreenProps) {
  return (
    <section className="mx-auto max-w-3xl px-3 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-4 sm:pt-6">
      <p className="text-xs font-bold tracking-[0.2em] text-primary uppercase">{t.offers.kicker}</p>
      <h1 className="font-heading text-3xl leading-tight font-black">{t.offers.title}</h1>
      <p className="mb-4 text-sm text-muted-foreground">{fill(t.offers.subtitle, { n: save.offers.length })}</p>
      <OfferBoard
        save={save}
        offers={save.offers}
        world={world}
        t={t}
        locale={locale}
        age={save.player.age}
        onSign={(id) => onChange(signOffer(save, id, world))}
        onAskMore={(id, ask, withAgent) => {
          const r = negotiate(save, id, ask, withAgent);
          onChange(r.save);
          return r.result;
        }}
      />
    </section>
  );
}

/**
 * The offers on the table (three at most) as big club cards. Tap one to read
 * the contract; sign it with your finger.
 */
export function OfferBoard({
  save,
  offers,
  world,
  t,
  locale,
  age,
  best,
  stay,
  onSign,
  onAskMore,
}: {
  save: CareerSave;
  offers: Offer[];
  world: World;
  t: CareerDict;
  locale: Locale;
  /** Player age when the contract starts (names the youth side: U17 / U19…) */
  age: number;
  /** The offer your agent would take (gets a star). */
  best?: string | null;
  /** "Stay at your club" as the first row. */
  stay?: { title: string; text: string; button: string; onStay: () => void; club?: WorldClub; wage?: number; until?: number; role?: Role; recommended?: boolean; agentName?: string; onNegotiate?: () => string | null };
  onSign: (offerId: string) => void;
  onAskMore: (offerId: string, ask: Ask, withAgent: boolean) => NegotiationResult | null;
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [talk, setTalk] = useState<Offer | null>(null);
  const [signing, setSigning] = useState<Offer | null>(null);
  const open = offers.find((o) => o.id === openId) ?? null;
  const maxWage = Math.max(...offers.map((o) => o.wage), 1);

  return (
    <>
      <ul className="grid grid-cols-1 gap-3">
        {stay && (
          <li className={cn("animate-rise relative overflow-hidden rounded-3xl border-2 bg-card p-3.5 shadow-sm", stay.recommended ? "border-amber-400" : "border-dashed border-primary/60")}>
            {stay.recommended && (
              <span className="absolute -top-px end-4 rounded-b-lg bg-amber-400 px-2 py-0.5 text-[11px] font-black text-black">💼 {fill(t.offers.agentPicks, { name: stay.agentName ?? "" })}</span>
            )}
            <div className="flex items-center gap-3">
              {stay.club && (
                <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-white shadow">
                  <Crest club={stay.club} className="size-11" />
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate font-heading text-lg font-black">{stay.title}</p>
                <p className="truncate text-xs text-muted-foreground">{stay.text}</p>
              </div>
            </div>
            {stay.wage !== undefined && (
              <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl bg-muted/60 p-2">
                  <dt className="text-[11px] text-muted-foreground">{t.offers.currentWage}</dt>
                  <dd className="font-heading font-black tabular-nums">{money(stay.wage, locale)}</dd>
                </div>
                <div className="rounded-xl bg-muted/60 p-2">
                  <dt className="text-[11px] text-muted-foreground">{t.offers.until}</dt>
                  <dd className="font-heading font-black tabular-nums">{stay.until}</dd>
                </div>
                <div className="rounded-xl bg-muted/60 p-2">
                  <dt className="text-[11px] text-muted-foreground">{t.offers.role}</dt>
                  <dd className="font-heading font-black">{stay.role ? t.roles[stay.role] : "–"}</dd>
                </div>
              </dl>
            )}
            <div className="mt-3 grid grid-cols-2 gap-2">
              {stay.onNegotiate ? (
                <Button
                  variant="outline"
                  className="h-12"
                  onClick={() => {
                    const id = stay.onNegotiate!();
                    if (id) setOpenId(id);
                  }}
                >
                  <HandshakeIcon aria-hidden /> {t.offers.negotiateStay}
                </Button>
              ) : (
                <span />
              )}
              <Button className="h-12" onClick={stay.onStay}>
                {stay.button}
              </Button>
            </div>
          </li>
        )}
        {offers.map((o, i) => {
          const owner = world.clubs.find((c) => c.id === o.clubId)!;
          const loanClub = o.loan ? world.clubs.find((c) => c.id === o.loan!.clubId) : undefined;
          // A loan from your own club: the card is about the club you'd go to.
          const ownLoan = !!loanClub && o.clubId === save.contract?.clubId;
          const club = ownLoan ? loanClub! : owner;
          const league = world.leagues.find((l) => l.key === club.leagueKey);
          const kit = clubKit(club);
          const starred = best === o.id;
          const place = lastSeasonPlace(world, club, startYear(save));
          return (
            <li key={o.id} className="animate-rise" style={{ animationDelay: `${i * 110}ms` }}>
              <button
                type="button"
                onClick={() => setOpenId(o.id)}
                className={cn("group relative block w-full overflow-hidden rounded-3xl text-start text-white shadow-lg transition duration-300 active:scale-[0.98] md:hover:-translate-y-0.5 md:hover:shadow-2xl", starred && "ring-4 ring-amber-400")}
                style={{ background: `linear-gradient(120deg, ${kit.primary} 0%, color-mix(in oklab, ${kit.primary} 45%, #0b1220) 55%, #0b1220 100%)` }}
              >
                {/* light sweep + big faded crest */}
                <span aria-hidden className="animate-sweep pointer-events-none absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/15 to-transparent" />
                <Crest club={club} className="pointer-events-none absolute -end-6 -bottom-8 size-36 opacity-15 blur-[1px]" />
                <span className="relative flex items-center gap-3 p-3.5">
                  <span className="grid size-16 shrink-0 place-items-center rounded-2xl bg-white shadow-lg transition group-hover:scale-105">
                    <Crest club={club} className="size-12" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span className="truncate font-heading text-xl leading-tight font-black">{teamName(world, club.id, locale, ownLoan ? "first" : o.level, age)}</span>
                      {starred && <StarIcon className="size-4 shrink-0 fill-amber-400 text-amber-400" aria-label={t.advice.best} />}
                    </span>
                    <span className="flex items-center gap-1.5 text-xs text-white/80">
                      {league && <CountryFlag country={league.country} className="size-3.5 shrink-0 rounded-full" />}
                      <span className="truncate">{league ? (league.name[locale] ?? league.name.en) : ""}</span>
                      <ClubStars club={club} />
                    </span>
                    <span className="mt-1.5 flex flex-wrap items-center gap-1 text-[11px] font-bold">
                      {o.tag === "renew" && <span className="rounded-full bg-violet-500 px-2 py-px">{t.offers.tags.renew}</span>}
                      {o.tag === "rival" && <span className="animate-pulse rounded-full bg-rose-600 px-2 py-px" title={t.offers.tagHints.rival}>{t.offers.tags.rival}</span>}
                      {ownLoan && <span className="rounded-full bg-cyan-500 px-2 py-px text-black">{t.offers.tags.loan}</span>}
                      <span className={cn("rounded-full px-2 py-px", ROLE_COLOR[o.role])}>{t.roles[o.role]}</span>
                      {!loanClub && <span className="rounded-full bg-white/15 px-2 py-px">{t.offers.level[o.level]}</span>}
                      <span className="rounded-full bg-white/15 px-2 py-px tabular-nums">{fill(t.offers.lastSeason, { pos: place.pos })}</span>
                    </span>
                    {loanClub && (
                      <span className="mt-1 flex items-center gap-1 text-xs font-semibold text-cyan-200">
                        <ArrowRightLeftIcon className="size-3 shrink-0" aria-hidden />
                        <span className="truncate">{ownLoan ? fill(t.offers.loanFrom, { club: teamName(world, owner.id, locale, "first", age), n: o.loan!.years }) : fill(t.offers.loanTo, { club: teamName(world, loanClub.id, locale, "first", age) })}</span>
                      </span>
                    )}
                  </span>
                </span>
                <span className="relative flex items-center justify-between gap-3 border-t border-white/10 bg-black/25 px-3.5 py-2">
                  <span className="flex items-baseline gap-1">
                    <span className="font-heading text-2xl font-black tabular-nums">{money(o.wage, locale)}</span>
                    <span className="text-xs text-white/70">
                      {t.offers.perWeek} · {yearsLabel(t, o.years)}
                    </span>
                  </span>
                  <span className="flex items-center gap-1 text-xs font-bold text-white/80">
                    <span className="hidden h-1.5 w-16 overflow-hidden rounded-full bg-white/15 sm:block" aria-hidden>
                      <span className="block h-full rounded-full bg-emerald-400" style={{ width: `${Math.round((o.wage / maxWage) * 100)}%` }} />
                    </span>
                    {t.offers.open}
                    <ChevronRightIcon className="size-4 rtl:hidden" aria-hidden />
                    <ChevronLeftIcon className="hidden size-4 rtl:block" aria-hidden />
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      {open && (
        <OfferSheet
          key={open.id}
          offer={open}
          save={save}
          world={world}
          t={t}
          locale={locale}
          age={age}
          agent={save.agent}
          onClose={() => setOpenId(null)}
          onAskMore={() => {
            setTalk(open);
            setOpenId(null);
          }}
          onSign={() => {
            setSigning(open);
            setOpenId(null);
          }}
        />
      )}
      {talk && (
        <NegotiationTable
          save={save}
          world={world}
          offer={talk}
          t={t}
          locale={locale}
          age={age}
          onAsk={(ask, withAgent) => onAskMore(talk.id, ask, withAgent)}
          onClose={(withdrawn) => {
            if (!withdrawn) setOpenId(talk.id);
            setTalk(null);
          }}
        />
      )}
      {signing && <SigningScene offer={signing} save={save} world={world} t={t} locale={locale} age={age} onCancel={() => setSigning(null)} onDone={() => onSign(signing.id)} />}
    </>
  );
}

/** One offer's full contract, in a sheet from the bottom. */
function OfferSheet({ offer, save, world, t, locale, age, agent, onClose, onAskMore, onSign }: { offer: Offer; save: CareerSave; world: World; t: CareerDict; locale: Locale; age: number; agent: Agent | null; onClose: () => void; onAskMore: () => void; onSign: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const club = world.clubs.find((c) => c.id === offer.clubId)!;
  const league = world.leagues.find((l) => l.key === club.leagueKey);
  const kit = clubKit(club);
  const advice = agentAdvice(save, world, offer);
  const place = lastSeasonPlace(world, club, startYear(save));
  const loanClub = offer.loan ? world.clubs.find((c) => c.id === offer.loan!.clubId) : undefined;
  const loanLeague = loanClub ? world.leagues.find((l) => l.key === loanClub.leagueKey) : undefined;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label={teamName(world, offer.clubId, locale, offer.level, age)}>
      <button type="button" aria-label={t.close} className="absolute inset-0 bg-black/60 backdrop-blur-[2px]" onClick={onClose} />
      <div className="animate-sheet-up relative max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-card pb-[max(1rem,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-3xl">
        {/* Header in club colours */}
        <div className="relative overflow-hidden px-4 pt-4 pb-5 text-white" style={{ background: `linear-gradient(135deg, ${kit.primary} 0%, #0b1220 90%)` }}>
          <Crest club={club} className="pointer-events-none absolute -end-8 -top-6 size-40 opacity-15" />
          <span aria-hidden className="mx-auto mb-3 block h-1 w-10 rounded-full bg-white/40 sm:hidden" />
          <button type="button" onClick={onClose} aria-label={t.close} className="absolute end-3 top-3 grid size-9 place-items-center rounded-full bg-black/30">
            <XIcon className="size-4" aria-hidden />
          </button>
          <div className="relative flex items-center gap-3">
            <span className="grid size-16 shrink-0 place-items-center rounded-2xl bg-white shadow-lg">
              <Crest club={club} className="size-12" />
            </span>
            <div className="min-w-0">
              <p className="truncate font-heading text-xl font-black">{teamName(world, offer.clubId, locale, offer.level, age)}</p>
              <p className="flex items-center gap-1.5 text-sm text-white/80">
                {league && <CountryFlag country={league.country} className="size-4 rounded-full" />}
                <span className="truncate">{league ? (league.name[locale] ?? league.name.en) : ""}</span>
                <ClubStars club={club} />
              </p>
              <p className="text-xs text-white/75 tabular-nums">{fill(t.offers.lastSeasonLong, { pos: place.pos, of: place.of })}</p>
            </div>
          </div>
        </div>

        <div className="grid gap-3 p-4">
          {loanClub && (
            <div className="flex items-center gap-3 rounded-xl border border-cyan-500/40 bg-cyan-500/10 p-2.5 text-sm">
              <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-white">
                <Crest club={loanClub} className="size-9" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1.5 font-bold">
                  <ArrowRightLeftIcon className="size-4 shrink-0 text-cyan-600" aria-hidden />
                  <span className="truncate">{fill(t.offers.loanTo, { club: teamName(world, loanClub.id, locale, "first", age) })}</span>
                </p>
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <span className="truncate">{loanLeague ? (loanLeague.name[locale] ?? loanLeague.name.en) : ""}</span>
                  <ClubStars club={loanClub} />
                </p>
                <p className="mt-0.5 text-xs">{fill(t.offers.loanText, { n: offer.loan!.years, club: teamName(world, offer.clubId, locale, "first", age) })}</p>
              </div>
            </div>
          )}
          <dl className="grid grid-cols-2 gap-2 text-sm">
            <div className="rounded-xl bg-muted/60 p-2.5">
              <dt className="text-xs text-muted-foreground">{t.offers.wage}</dt>
              <dd className="font-heading text-xl font-black tabular-nums">
                {money(offer.wage, locale)}
                <span className="text-xs font-medium text-muted-foreground">{t.offers.perWeek}</span>
              </dd>
              {agent && <dd className="text-[11px] text-muted-foreground">{fill(t.offers.afterAgent, { pct: agent.commission, wage: money(netWage(offer.wage, agent), locale) })}</dd>}
            </div>
            <div className="rounded-xl bg-muted/60 p-2.5">
              <dt className="text-xs text-muted-foreground">{t.offers.level[offer.level]}</dt>
              <dd className="font-heading text-xl font-black">{yearsLabel(t, offer.years)}</dd>
              <dd className="text-[11px] text-muted-foreground">{fill(t.offers.years, { n: offer.years })}</dd>
            </div>
            <div className="rounded-xl bg-muted/60 p-2.5">
              <dt className="text-xs text-muted-foreground">{t.offers.role}</dt>
              <dd className="mt-0.5">
                <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-bold text-white", ROLE_COLOR[offer.role])}>{t.roles[offer.role]}</span>
              </dd>
              <dd className="mt-1 text-[11px] text-muted-foreground">{fill(t.offers.startChance, { pct: Math.round(ROLE_START[offer.role] * 100) })}</dd>
            </div>
            <div className="rounded-xl bg-muted/60 p-2.5">
              <dt className="flex justify-between text-xs text-muted-foreground">
                <span>{t.offers.trust}</span>
                <span className="font-bold text-foreground tabular-nums">{offer.trust}</span>
              </dt>
              <dd className="mt-2 h-2 overflow-hidden rounded-full bg-background">
                <div className="h-full rounded-full bg-primary transition-all duration-700" style={{ width: `${offer.trust}%` }} />
              </dd>
            </div>
          </dl>

          {advice && agent && <AgentTip advice={advice} agent={agent} t={t} />}

          <div className="grid grid-cols-[auto_1fr] gap-2">
            <Button size="lg" variant={advice?.verdict === "askMore" && canNegotiate(offer) ? "secondary" : "outline"} className={cn("h-14", advice?.verdict === "askMore" && canNegotiate(offer) && "ring-2 ring-amber-400", offer.negotiated === "lost" && canNegotiate(offer) && "border-rose-500 text-rose-600")} disabled={!canNegotiate(offer)} onClick={onAskMore} title={t.offers.askMoreHint}>
              <HandshakeIcon aria-hidden /> {offer.negotiated === "won" || !canNegotiate(offer) ? t.offers.alreadyAsked : offer.negotiated === "lost" ? t.nego.again : t.offers.askMore}
            </Button>
            <Button size="lg" className="shine h-14 text-base font-black" onClick={onSign}>
              <PenLineIcon aria-hidden /> {t.offers.toContract}
            </Button>
          </div>
          {offer.negotiated === "lost" && <p className="rounded-xl bg-rose-500/10 p-2.5 text-center text-xs font-semibold text-rose-700 dark:text-rose-300">{t.nego.afterLoss}</p>}
          {!offer.negotiated && <p className="text-center text-xs text-muted-foreground">{t.offers.askMoreHint}</p>}
        </div>
      </div>
    </div>
  );
}

/**
 * The contract on the desk: you sign it yourself — drag your finger (or the
 * mouse) along the line. The club stamps it, the flashes go off, welcome.
 */
function SigningScene({ offer, save, world, t, locale, age, onDone, onCancel }: { offer: Offer; save: CareerSave; world: World; t: CareerDict; locale: Locale; age: number; onDone: () => void; onCancel: () => void }) {
  const club = world.clubs.find((c) => c.id === offer.clubId)!;
  const kit = clubKit(club);
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawing = useRef<{ x: number; y: number } | null>(null);
  const ink = useRef(0);
  const [progress, setProgress] = useState(0);
  const [signed, setSigned] = useState(false);
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  }, [onDone]);
  useEffect(() => {
    if (!signed) return;
    const timer = setTimeout(() => done.current(), 2600);
    return () => clearTimeout(timer);
  }, [signed]);

  const point = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * e.currentTarget.width, y: ((e.clientY - r.top) / r.height) * e.currentTarget.height };
  };
  const NEED = 520; // ink (canvas px) for a signature

  function move(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawing.current || signed) return;
    const p = point(e);
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    ctx.strokeStyle = "#1e3a8a";
    ctx.lineWidth = 5;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(drawing.current.x, drawing.current.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    ink.current += Math.hypot(p.x - drawing.current.x, p.y - drawing.current.y);
    drawing.current = p;
    const pr = Math.min(1, ink.current / NEED);
    setProgress(pr);
    if (pr >= 1) {
      setSigned(true);
      if (navigator.vibrate) navigator.vibrate([30, 40, 60]);
    }
  }

  return (
    <div role="dialog" aria-modal="true" aria-label={t.offers.signing} className="fixed inset-0 z-[60] grid place-items-center overflow-hidden bg-[radial-gradient(circle_at_50%_40%,#3b2f25_0%,#120d09_80%)] p-4">
      {/* camera flashes once it's signed */}
      {signed &&
        [0, 1, 2, 3, 4, 5].map((i) => (
          <span key={i} aria-hidden className="pointer-events-none absolute size-40 rounded-full bg-white/70 blur-2xl motion-safe:animate-[goal-flash_0.7s_ease-out_both]" style={{ left: `${(i * 37) % 90}%`, top: `${(i * 23) % 70}%`, animationDelay: `${i * 0.18}s` }} />
        ))}
      <button type="button" onClick={onCancel} aria-label={t.close} className="absolute end-3 top-[max(0.75rem,env(safe-area-inset-top))] z-10 grid size-10 place-items-center rounded-full bg-white/10 text-white">
        <XIcon className="size-5" aria-hidden />
      </button>
      <div className="w-full max-w-sm">
        <p className="mb-3 text-center text-xs font-bold tracking-[0.25em] text-white/60 uppercase">{signed ? t.offers.welcome : t.offers.signing}</p>
        <div className="animate-paper-in relative rounded-md bg-[#fbf7ee] p-5 text-slate-900 shadow-[0_30px_80px_rgba(0,0,0,0.6)]">
          <span aria-hidden className="absolute inset-x-0 top-0 h-2 rounded-t-md" style={{ background: `linear-gradient(90deg, ${kit.primary} 0 50%, ${kit.secondary} 50% 100%)` }} />
          <div className="flex items-center gap-3 border-b border-slate-300 pb-3">
            <Crest club={club} className="size-12" />
            <div className="min-w-0">
              <p className="text-[10px] font-bold tracking-[0.2em] text-slate-500 uppercase">{t.contractScreen.title}</p>
              <p className="truncate font-heading text-lg font-black">{teamName(world, club.id, locale, offer.level, age)}</p>
            </div>
          </div>
          <dl className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
            {[
              [t.offers.wage, `${money(offer.wage, locale)}${t.offers.perWeek}`],
              [t.contractScreen.length, yearsLabel(t, offer.years)],
              [t.offers.role, t.roles[offer.role]],
            ].map(([k, v]) => (
              <div key={k} className="rounded bg-slate-200/70 px-1 py-1.5">
                <dt className="text-slate-500">{k}</dt>
                <dd className="truncate font-bold tabular-nums">{v}</dd>
              </div>
            ))}
          </dl>
          {offer.loan && <p className="mt-2 rounded bg-cyan-100 px-2 py-1 text-center text-xs font-bold text-cyan-800">{fill(t.offers.loanTo, { club: teamName(world, offer.loan.clubId, locale, "first", age) })}</p>}
          <div aria-hidden className="mt-3 grid gap-1.5">
            {[92, 100, 84, 60].map((w, i) => (
              <span key={i} className="h-1.5 rounded bg-slate-300/80" style={{ width: `${w}%` }} />
            ))}
          </div>
          {/* Signature pad */}
          <div className="relative mt-4">
            <canvas
              ref={canvas}
              width={600}
              height={150}
              aria-label={t.offers.signHere}
              className={cn("h-24 w-full touch-none rounded-lg border-2 border-dashed bg-white/60", signed ? "border-emerald-500" : "border-slate-400")}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                drawing.current = point(e);
              }}
              onPointerMove={move}
              onPointerUp={() => (drawing.current = null)}
              onPointerCancel={() => (drawing.current = null)}
            />
            {progress === 0 && <span className="pointer-events-none absolute inset-0 grid place-items-center text-sm font-bold text-slate-400">✍️ {t.offers.signHere}</span>}
            <span aria-hidden className="absolute inset-x-3 bottom-2 h-1 overflow-hidden rounded-full bg-slate-200">
              <span className={cn("block h-full rounded-full transition-[width]", signed ? "bg-emerald-500" : "bg-blue-700")} style={{ width: `${Math.round(progress * 100)}%` }} />
            </span>
          </div>
          <p className="mt-1 flex justify-between text-[10px] text-slate-500">
            <span>{save.player.name}</span>
            <span className="tabular-nums">{startYear(save)}</span>
          </p>
          {signed && <span className="animate-stamp-now absolute end-4 bottom-12 rounded-lg border-4 border-emerald-600 px-3 py-1 font-heading text-2xl font-black text-emerald-600 uppercase mix-blend-multiply">{t.contractScreen.signed}</span>}
        </div>
        {signed ? (
          <div className="animate-rise mt-4 flex items-center justify-center gap-3 text-white">
            <Face seed={save.player.face} kit={kit} number={save.player.kit} className="size-14 rounded-2xl ring-2 ring-white/40" />
            <p className="font-heading text-xl font-black">{fill(t.offers.welcomeTo, { club: teamName(world, club.id, locale, offer.level, age) })}</p>
          </div>
        ) : (
          <button type="button" className="mx-auto mt-3 block text-xs text-white/50 underline" onClick={() => {
            ink.current = NEED;
            setProgress(1);
            setSigned(true);
          }}>
            {t.offers.quickSign}
          </button>
        )}
      </div>
    </div>
  );
}

/** Your agent's take on the offer: verdict, reasons, and their favourite. */
function AgentTip({ advice, agent, t }: { advice: Advice; agent: Agent; t: CareerDict }) {
  const a = t.advice;
  const tone = { sign: "border-emerald-500/50 bg-emerald-500/10", askMore: "border-amber-400/60 bg-amber-400/10", maybe: "border-sky-500/40 bg-sky-500/10", avoid: "border-rose-500/50 bg-rose-500/10" }[advice.verdict];
  return (
    <div className={cn("relative flex items-start gap-2.5 rounded-xl border p-2.5 text-sm", tone)}>
      <Face seed={agent.face} kind="agent" className="size-9 rounded-full" />
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-2">
          <strong>{a.verdicts[advice.verdict]}</strong>
          {advice.best && (
            <span className="flex items-center gap-1 rounded-full bg-amber-400 px-2 py-px text-[0.7rem] font-bold text-black">
              <StarIcon className="size-3 fill-current" aria-hidden /> {a.best}
            </span>
          )}
        </p>
        <p className="text-xs text-muted-foreground">{advice.reasons.map((r) => a.reasons[r]).join(" · ")}</p>
      </div>
    </div>
  );
}
