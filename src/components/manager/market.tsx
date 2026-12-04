"use client";

import { LockIcon, SearchIcon, TelescopeIcon, WalletIcon, XIcon } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { ATTRS, POSITIONS, type Position } from "@/lib/engine/types";
import type { SquadFiles } from "@/lib/engine/manager/career";
import { acceptBid, acceptCounter, FOREIGN_LIMIT, foreigners, askingPrice, bid, expectedWage, interest, loanAnswer, offerContract, rejectBid, reportIds, scoutedRange, scoutPlayer, tripsLeft, scoutLevel, SCOUT_WIDTH, worldPlayers, type WPlayer } from "@/lib/engine/manager/market";
import { attrsOf } from "@/lib/engine/manager/staff";
import type { MPlayer } from "@/lib/engine/manager/types";
import { cn } from "@/lib/utils";
import { Crest } from "../career/crest";
import { fill, money, teamName } from "../career/helpers";
import { CountryFlag } from "../career/region-picker";
import { DebtWarning, WageMeter } from "./finance";
import { MIN_SQUAD } from "@/lib/engine/manager/career";
import { moraleFace, PlayerSheet } from "./player-sheet";
import { PlayerRow } from "./team";
import type { MScreenProps } from "./manager-app";

type Sub = "search" | "squad" | "news" | "offers" | "scouting";
const ratingTone = (r: number) => (r >= 80 ? "bg-fuchsia-600" : r >= 70 ? "bg-emerald-600" : r >= 60 ? "bg-lime-600" : r >= 50 ? "bg-amber-500" : "bg-rose-600");

/**
 * The transfer window: search every player in the world, bid, talk
 * contracts, take players on loan, sign free agents. Plus the world's
 * transfer news, bids for your players and your scouts' reports.
 */
export function TransfersTab(props: MScreenProps & { files: SquadFiles | null }) {
  const { save, t, locale, files } = props;
  const m = t.market;
  const [sub, setSub] = useState<Sub>("search");
  const pool = useMemo(() => (files ? worldPlayers(save, files) : null), [files, save]);
  const bids = save.bids ?? [];
  return (
    <div className="grid gap-3">
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-sky-600 to-sky-900 p-4 text-white shadow-lg">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="flex items-center gap-1.5 text-xs font-bold tracking-wider text-white/70 uppercase">
              <WalletIcon className="size-4" aria-hidden /> {t.transfers.budget}
            </p>
            <p key={save.budget} className="animate-pop font-heading text-4xl font-black tabular-nums">
              {money(save.budget, locale)}
            </p>
          </div>
          <span className={cn("rounded-full px-2.5 py-1 text-xs font-black", save.windowOpen ? "bg-emerald-400 text-emerald-950" : "bg-white/15")}>{save.windowOpen ? `🟢 ${m.open}` : `🔒 ${m.closedShort}`}</span>
        </div>
        {!save.windowOpen && (
          <p className="mt-2 flex items-center gap-1.5 text-sm text-white/85">
            <LockIcon className="size-4" aria-hidden /> {t.transfers.closed}
          </p>
        )}
        <p className="mt-2 text-xs text-white/75">
          🔭 {fill(m.trips, { n: tripsLeft(save), level: scoutLevel(save) })}
        </p>
        {(() => {
          const f = foreigners(save, props.world);
          return f.capped ? <p className={cn("mt-1 text-xs font-bold", f.n >= FOREIGN_LIMIT ? "text-amber-300" : "text-white/75")}>🌍 {fill(m.foreigners, { n: f.n, max: FOREIGN_LIMIT })}</p> : null;
        })()}
      </div>
      <DebtWarning save={save} t={t} />
      <WageMeter save={save} t={t} locale={locale} />

      <div className="grid grid-cols-5 gap-1 rounded-2xl bg-muted p-1 text-[11px] font-bold sm:text-sm" role="tablist">
        {(["search", "squad", "offers", "news", "scouting"] as Sub[]).map((k) => (
          <button key={k} type="button" role="tab" aria-selected={sub === k} onClick={() => setSub(k)} className={cn("relative rounded-xl px-1 py-2 transition", sub === k ? "bg-card shadow" : "text-muted-foreground")}>
            {m.subs[k]}
            {k === "offers" && bids.length > 0 && <span className="absolute -top-1 end-1 grid h-5 min-w-5 place-items-center rounded-full bg-emerald-500 px-1 text-[10px] text-white">{bids.length}</span>}
          </button>
        ))}
      </div>

      {!pool ? (
        <p className="animate-pulse text-sm text-muted-foreground">🔎 {t.transfers.loading}</p>
      ) : sub === "search" ? (
        <Search {...props} pool={pool} />
      ) : sub === "squad" ? (
        <MySquad {...props} />
      ) : sub === "news" ? (
        <News {...props} />
      ) : sub === "offers" ? (
        <Offers {...props} />
      ) : (
        <Scouting {...props} pool={pool} />
      )}
    </div>
  );
}

function Search(props: MScreenProps & { pool: WPlayer[] }) {
  const { save, world, t, locale, pool } = props;
  const m = t.market;
  const [q, setQ] = useState("");
  const [pos, setPos] = useState<Position | "">("");
  const [maxAge, setMaxAge] = useState(0);
  const [minRating, setMinRating] = useState(0);
  const [league, setLeague] = useState("");
  const [kind, setKind] = useState<"all" | "free" | "loan" | "affordable">("all");
  const [shown, setShown] = useState(30);
  const [open, setOpen] = useState<WPlayer | null>(null);
  const leagueOf = useMemo(() => new Map(world.clubs.map((c) => [c.id, c.leagueKey])), [world]);
  const results = useMemo(() => {
    const text = q.trim().toLowerCase();
    return pool
      .filter((p) => (!text || p.name.toLowerCase().includes(text)) && (!pos || p.pos === pos) && (!maxAge || p.age <= maxAge) && p.rating >= minRating && (!league || leagueOf.get(p.clubId) === league))
      .filter((p) => (kind === "free" ? p.clubId === "free" : kind === "loan" ? loanAnswer(save, world, p) === "yes" : kind === "affordable" ? p.value <= save.budget : true))
      .sort((a, b) => b.rating - a.rating || a.age - b.age);
  }, [pool, q, pos, maxAge, minRating, league, kind, leagueOf, save, world]);
  const leagues = world.leagues.filter((l) => world.clubs.some((c) => c.leagueKey === l.key)).sort((a, b) => b.strength - a.strength);
  const sel = "h-10 rounded-xl border bg-card px-2 text-sm";
  return (
    <div className="grid gap-3">
      <div className="grid gap-2 rounded-3xl border bg-card p-3">
        <label className="flex items-center gap-2 rounded-xl border bg-background px-3">
          <SearchIcon className="size-4 text-muted-foreground" aria-hidden />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={m.searchName} className="h-10 min-w-0 flex-1 bg-transparent text-sm outline-none" />
        </label>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <select aria-label={m.position} className={sel} value={pos} onChange={(e) => setPos(e.target.value as Position | "")}>
            <option value="">{m.anyPosition}</option>
            {POSITIONS.map((p) => (
              <option key={p} value={p}>
                {p} · {props.c.positions[p]}
              </option>
            ))}
          </select>
          <select aria-label={m.age} className={sel} value={maxAge} onChange={(e) => setMaxAge(Number(e.target.value))}>
            <option value={0}>{m.anyAge}</option>
            {[19, 21, 23, 25, 28, 31].map((a) => (
              <option key={a} value={a}>
                {fill(m.upToAge, { n: a })}
              </option>
            ))}
          </select>
          <select aria-label={m.rating} className={sel} value={minRating} onChange={(e) => setMinRating(Number(e.target.value))}>
            <option value={0}>{m.anyRating}</option>
            {[50, 55, 60, 65, 70, 75, 80, 85].map((r) => (
              <option key={r} value={r}>
                {fill(m.fromRating, { n: r })}
              </option>
            ))}
          </select>
          <select aria-label={m.league} className={sel} value={league} onChange={(e) => setLeague(e.target.value)}>
            <option value="">{m.anyLeague}</option>
            {leagues.map((l) => (
              <option key={l.key} value={l.key}>
                {l.name[locale] ?? l.name.en}
              </option>
            ))}
          </select>
        </div>
        <div className="flex gap-1.5 overflow-x-auto pb-0.5">
          {(["all", "affordable", "free", "loan"] as const).map((k) => (
            <button key={k} type="button" onClick={() => setKind(k)} aria-pressed={kind === k} className={cn("shrink-0 rounded-full border px-3 py-1.5 text-xs font-bold", kind === k ? "border-sky-600 bg-sky-600 text-white" : "bg-background")}>
              {m.kinds[k]}
            </button>
          ))}
        </div>
      </div>
      <p className="text-xs text-muted-foreground">{fill(m.results, { n: results.length })}</p>
      <ul className="grid gap-2 sm:grid-cols-2">
        {results.slice(0, shown).map((p) => (
          <li key={p.id}>
            <WorldRow {...props} p={p} onOpen={() => setOpen(p)} />
          </li>
        ))}
      </ul>
      {results.length > shown && (
        <Button variant="outline" className="h-11" onClick={() => setShown(shown + 30)}>
          {m.more}
        </Button>
      )}
      {open && <DealSheet {...props} p={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

function WorldRow({ save, world, t, locale, onChange, p, onOpen }: MScreenProps & { p: WPlayer; onOpen: () => void }) {
  const m = t.market;
  const club = world.clubs.find((c) => c.id === p.clubId);
  const range = scoutedRange(save, p);
  return (
    <div className="flex items-center gap-2 rounded-2xl border bg-card p-2">
      <button type="button" onClick={onOpen} className="flex min-w-0 flex-1 items-center gap-2.5 text-start">
        <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl font-heading font-black text-white", ratingTone(p.rating))}>{p.rating}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-bold">{p.name}</span>
          <span className="flex items-center gap-1 truncate text-xs text-muted-foreground">
            <strong className="text-foreground">{p.pos}</strong> · {p.age} ·{" "}
            {club ? (
              <>
                <Crest club={club} className="size-3.5 shrink-0" /> <span className="truncate">{teamName(world, club.id, locale, "first", 30)}</span>
              </>
            ) : (
              <span className="font-bold text-emerald-600">{m.freeAgent}</span>
            )}
          </span>
          <span className="block text-[11px] font-semibold text-muted-foreground tabular-nums">💶 {money(p.value, locale)}{p.loanFrom ? ` · ${m.onLoan}` : ""}</span>
        </span>
      </button>
      {range ? (
        <span className="shrink-0 rounded-lg bg-violet-500/15 px-2 py-1 text-center text-[11px] leading-tight font-bold text-violet-700 dark:text-violet-300">
          {m.pot}
          <span className="block font-heading text-sm font-black tabular-nums">{range.lo === range.hi ? range.lo : `${range.lo}–${range.hi}`}</span>
        </span>
      ) : (
        <Button size="sm" variant="outline" className="h-10 shrink-0 px-2" disabled={tripsLeft(save) <= 0} onClick={() => onChange(scoutPlayer(save, p.id))} title={m.scout}>
          <TelescopeIcon className="size-4" aria-hidden /> <span className="text-xs">{m.scout}</span>
        </Button>
      )}
    </div>
  );
}

/** One player: who he is, what his club wants, and the talks. */
export function DealSheet({ save, world, t, c, locale, onChange, p, onClose }: MScreenProps & { p: WPlayer; onClose: () => void }) {
  const m = t.market;
  const club = world.clubs.find((x) => x.id === p.clubId);
  const deal = save.deals?.[p.id];
  const [loan, setLoan] = useState(false);
  const [msg, setMsg] = useState<{ text: string; good: boolean } | null>(null);
  const [counter, setCounter] = useState<number | null>(null);
  const range = scoutedRange(save, p);
  const ask = askingPrice(save, world, p);
  const free = p.clubId === "free";
  const exp = expectedWage(p);
  const mood = interest(save, world, p, exp);
  const loanOk = loanAnswer(save, world, p);
  const feeAgreed = free || loan || (deal?.fee ?? 0) > 0;
  const walked = (deal?.noes ?? 0) >= 2;
  const attrs = attrsOf({ id: p.id, pos: p.pos, rating: p.rating } as MPlayer);
  useEffect(() => {
    if (!msg) return;
    const id = setTimeout(() => setMsg(null), 3500);
    return () => clearTimeout(id);
  }, [msg]);

  const doBid = (mult: number) => {
    const fee = Math.round((p.value * mult) / 10_000) * 10_000;
    const r = bid(save, world, p, fee);
    onChange(r.save);
    if (r.answer === "accept") setMsg({ text: fill(m.feeAgreed, { fee: money(fee, locale) }), good: true });
    else if (r.answer === "counter") {
      setCounter(r.counter!);
      setMsg({ text: fill(m.counter, { fee: money(r.counter!, locale) }), good: false });
    } else setMsg({ text: r.save.deals?.[p.id]?.refused ? m.refusedForGood : m.rejected, good: false });
  };
  const doContract = (mult: number) => {
    const wage = Math.round((exp * mult) / 1000) * 1000;
    const r = offerContract(save, world, p, wage, loan);
    onChange(r.save);
    if (r.ok) {
      setMsg({ text: fill(loan ? m.loanSigned : m.signed, { name: p.name }), good: true });
      setTimeout(onClose, 1400);
    } else setMsg({ text: m.no[r.reason as keyof typeof m.no] ?? m.rejected, good: false });
  };

  return (
    <div role="dialog" aria-modal="true" aria-label={p.name} className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center" onClick={onClose}>
      <div className="animate-rise max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-card p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-3xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start gap-3">
          <span className={cn("grid size-14 shrink-0 place-items-center rounded-2xl font-heading text-2xl font-black text-white", ratingTone(p.rating))}>{p.rating}</span>
          <div className="min-w-0 flex-1">
            <p className="truncate font-heading text-xl font-black">{p.name}</p>
            <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
              {p.nat && <CountryFlag country={p.nat} className="h-3 w-4 rounded-sm" />} {p.pos} · {c.positions[p.pos]} · {fill(t.transfers.age, { age: p.age })}
            </p>
            <p className="flex items-center gap-1.5 truncate text-sm">
              {club ? (
                <>
                  <Crest club={club} className="size-4" /> {teamName(world, club.id, locale, "first", 30)}
                </>
              ) : (
                <span className="font-bold text-emerald-600">{m.freeAgent}</span>
              )}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label={c.close} className="grid size-9 place-items-center rounded-full hover:bg-muted">
            <XIcon className="size-5" aria-hidden />
          </button>
        </div>

        <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-2xl bg-muted p-2">
            <dt className="text-[11px] text-muted-foreground">{m.value}</dt>
            <dd className="font-heading font-black tabular-nums">{money(p.value, locale)}</dd>
          </div>
          <div className="rounded-2xl bg-violet-500/10 p-2">
            <dt className="text-[11px] text-muted-foreground">{m.pot}</dt>
            <dd className="font-heading font-black tabular-nums">{range ? (range.lo === range.hi ? range.lo : `${range.lo}–${range.hi}`) : "?"}</dd>
          </div>
          <div className="rounded-2xl bg-muted p-2">
            <dt className="text-[11px] text-muted-foreground">{m.wants}</dt>
            <dd className="font-heading font-black tabular-nums">{money(exp, locale)}</dd>
          </div>
        </dl>
        {!range && (
          <Button variant="outline" className="mt-2 h-10 w-full" disabled={tripsLeft(save) <= 0} onClick={() => onChange(scoutPlayer(save, p.id))}>
            <TelescopeIcon aria-hidden /> {fill(m.sendScout, { n: tripsLeft(save) })}
          </Button>
        )}
        {range && <p className="mt-1 text-center text-[11px] text-muted-foreground">{fill(m.scoutSure, { n: SCOUT_WIDTH[save.scouted?.[p.id] ?? 1] })}</p>}

        {/* attributes */}
        <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
          {ATTRS.map((k) => (
            <li key={k} className="flex items-center gap-2">
              <span className="w-16 shrink-0 truncate text-muted-foreground">{(p.pos === "GK" ? c.attrs.gk : c.attrs.outfield)[k]}</span>
              <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                <span className="block h-full rounded-full bg-sky-500" style={{ width: `${attrs[k]}%` }} />
              </span>
              <span className="w-6 text-end font-bold tabular-nums">{Math.round(attrs[k])}</span>
            </li>
          ))}
        </ul>

        <p className={cn("mt-3 rounded-2xl px-3 py-2 text-sm font-semibold", mood.score >= 58 ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" : mood.score >= 45 ? "bg-amber-500/15 text-amber-700 dark:text-amber-300" : "bg-rose-500/15 text-rose-700 dark:text-rose-300")}>
          {mood.score >= 58 ? `😀 ${m.mood.keen}` : mood.score >= 45 ? `🤔 ${m.mood.unsure}` : `🙅 ${fill(m.mood.cold, { why: m.no[mood.worst] })}`}
        </p>

        {msg && <p className={cn("animate-pop mt-3 rounded-2xl p-3 text-center text-sm font-bold text-white", msg.good ? "bg-emerald-600" : "bg-rose-600")}>{msg.text}</p>}

        {!save.windowOpen ? (
          <p className="mt-4 rounded-2xl bg-muted p-3 text-sm text-muted-foreground">🔒 {t.transfers.closed}</p>
        ) : walked ? (
          <p className="mt-4 rounded-2xl bg-rose-500/10 p-3 text-sm font-semibold text-rose-700 dark:text-rose-300">🚪 {m.walked}</p>
        ) : deal?.refused && !free ? (
          <p className="mt-4 rounded-2xl bg-rose-500/10 p-3 text-sm font-semibold text-rose-700 dark:text-rose-300">⛔ {m.refusedForGood}</p>
        ) : !feeAgreed ? (
          <div className="mt-4 grid gap-2">
            <p className="text-sm font-bold">
              {fill(m.bidTitle, { club: club ? teamName(world, club.id, locale, "first", 30) : "" })}
              {ask !== null && <span className="block text-xs font-normal text-muted-foreground">{ask > p.value * 1.8 ? m.notForSale : fill(m.theyWant, { fee: money(Math.round(ask / 100_000) * 100_000 || ask, locale) })}</span>}
            </p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[0.8, 1, 1.25, 1.6].map((x) => (
                <Button key={x} variant={x === 1 ? "default" : "outline"} className="h-12 flex-col gap-0 tabular-nums" disabled={p.value * x > save.budget} onClick={() => doBid(x)}>
                  <span className="text-sm font-black">{money(Math.round((p.value * x) / 10_000) * 10_000, locale)}</span>
                  <span className="text-[10px] opacity-80">{x === 1 ? m.atValue : x < 1 ? m.lowball : `+${Math.round((x - 1) * 100)}%`}</span>
                </Button>
              ))}
            </div>
            {(counter ?? deal?.counter ?? 0) > 0 && (
              <Button className="h-12 bg-amber-500 font-black text-black hover:bg-amber-400" disabled={(counter ?? deal!.counter!) > save.budget} onClick={() => {
                onChange(acceptCounter(save, p));
                setCounter(null);
                setMsg({ text: fill(m.feeAgreed, { fee: money(counter ?? deal!.counter!, locale) }), good: true });
              }}>
                🤝 {fill(m.acceptCounter, { fee: money(counter ?? deal!.counter!, locale) })}
              </Button>
            )}
            {loanOk === "yes" && (
              <Button variant="outline" className="h-12" onClick={() => setLoan(true)}>
                🔁 {fill(m.askLoan, { fee: money(Math.round(p.value * 0.08), locale) })}
              </Button>
            )}
            {loanOk === "noPlay" && <p className="text-xs text-muted-foreground">🔁 {m.loanNoPlay}</p>}
          </div>
        ) : (
          <div className="mt-4 grid gap-2">
            <p className="text-sm font-bold">
              {loan ? m.loanTerms : free ? m.freeTerms : m.contractTitle}
              <span className="block text-xs font-normal text-muted-foreground">{fill(m.wageHint, { wage: money(exp, locale) })}</span>
            </p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[0.9, 1, 1.25, 1.6].map((x) => (
                <Button key={x} variant={x === 1.25 ? "default" : "outline"} className="h-12 flex-col gap-0 tabular-nums" onClick={() => doContract(x)}>
                  <span className="text-sm font-black">{money(Math.round((exp * x) / 1000) * 1000, locale)}</span>
                  <span className="text-[10px] opacity-80">{m.perSeason}</span>
                </Button>
              ))}
            </div>
            {deal?.noes === 1 && <p className="text-xs font-semibold text-amber-600">⚠️ {m.lastChance}</p>}
          </div>
        )}
      </div>
    </div>
  );
}

function News({ save, world, t, locale }: MScreenProps) {
  const m = t.market;
  const [filter, setFilter] = useState<"all" | "league" | "big" | "loans">("all");
  const news = save.world?.news ?? [];
  const myLeague = save.season?.leagueKey;
  const leagueOf = (id: string) => world.clubs.find((c) => c.id === id)?.leagueKey;
  const list = news.filter((n) => (filter === "league" ? leagueOf(n.to) === myLeague || leagueOf(n.from) === myLeague : filter === "big" ? n.fee >= 10_000_000 : filter === "loans" ? n.loanUntil !== undefined : true));
  return (
    <div className="grid gap-2">
      <div className="flex gap-1.5 overflow-x-auto pb-0.5">
        {(["all", "league", "big", "loans"] as const).map((k) => (
          <button key={k} type="button" onClick={() => setFilter(k)} aria-pressed={filter === k} className={cn("shrink-0 rounded-full border px-3 py-1.5 text-xs font-bold", filter === k ? "border-sky-600 bg-sky-600 text-white" : "bg-card")}>
            {m.newsFilter[k]}
          </button>
        ))}
      </div>
      {list.length === 0 ? (
        <p className="rounded-2xl border bg-card p-4 text-sm text-muted-foreground">{m.noNews}</p>
      ) : (
        <ul className="grid gap-1.5">
          {list.slice(0, 80).map((n) => {
            const from = world.clubs.find((c) => c.id === n.from);
            const to = world.clubs.find((c) => c.id === n.to);
            const mine = n.to === save.clubId || n.from === save.clubId;
            return (
              <li key={`${n.id}${n.year}${n.half}`} className={cn("flex items-center gap-2 rounded-2xl border bg-card p-2 text-sm", mine && "border-sky-500 bg-sky-500/10")}>
                <span className="w-8 shrink-0 text-center font-heading font-black tabular-nums">{n.row[3]}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-bold">
                    {n.row[0]} <span className="text-xs font-normal text-muted-foreground">{n.row[1]}</span>
                  </span>
                  <span className="flex items-center gap-1 truncate text-xs text-muted-foreground">
                    {from ? <Crest club={from} className="size-4 shrink-0" /> : <span>🆓</span>}
                    <span className="truncate">{from ? teamName(world, from.id, locale, "first", 30) : m.freeAgent}</span>
                    <span aria-hidden className="rtl:-scale-x-100">→</span>
                    {to ? <Crest club={to} className="size-4 shrink-0" /> : null}
                    <span className="truncate">{to ? teamName(world, to.id, locale, "first", 30) : n.to === "free" ? m.released : ""}</span>
                  </span>
                </span>
                <span className={cn("shrink-0 rounded-lg px-2 py-1 text-xs font-black tabular-nums", n.loanUntil !== undefined ? "bg-sky-500/15 text-sky-700 dark:text-sky-300" : n.fee ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" : "bg-muted")}>
                  {n.loanUntil !== undefined ? m.loan : n.fee ? money(n.fee, locale) : m.free}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function Offers({ save, world, t, locale, onChange }: MScreenProps) {
  const m = t.market;
  const [msg, setMsg] = useState<string | null>(null);
  const bids = save.bids ?? [];
  const listed = save.squad.filter((p) => p.listed);
  return (
    <div className="grid gap-2">
      {msg && <p className="animate-pop rounded-2xl bg-slate-800 p-3 text-center text-sm font-bold text-white">{msg}</p>}
      {listed.length > 0 && <p className="text-xs text-muted-foreground">📋 {fill(m.listedNow, { names: listed.map((p) => p.name).join(", ") })}</p>}
      {bids.length === 0 ? (
        <p className="rounded-2xl border bg-card p-4 text-sm text-muted-foreground">{m.noBids}</p>
      ) : (
        <ul className="grid gap-2">
          {bids.map((b) => {
            const p = save.squad.find((x) => x.id === b.playerId);
            const club = world.clubs.find((c) => c.id === b.clubId);
            if (!p || !club) return null;
            return (
              <li key={b.id} className="grid gap-2 rounded-2xl border bg-card p-3">
                <div className="flex items-center gap-2">
                  <Crest club={club} className="size-9" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold">{fill(m.bidFor, { club: teamName(world, club.id, locale, "first", 30), name: p.name })}</p>
                    <p className="text-xs text-muted-foreground">
                      {p.pos} · {p.rating} · {fill(t.transfers.age, { age: p.age })}
                    </p>
                  </div>
                  <span className="font-heading text-lg font-black tabular-nums">{money(b.fee, locale)}</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Button className="h-11 bg-emerald-600 text-white hover:bg-emerald-700" disabled={!save.windowOpen || save.squad.length <= 16} onClick={() => {
                    onChange(acceptBid(save, b.id));
                    setMsg(fill(t.transfers.sold, { name: p.name, fee: money(b.fee, locale) }));
                  }}>
                    ✅ {m.accept}
                  </Button>
                  <Button variant="outline" className="h-11" onClick={() => {
                    const r = rejectBid(save, world, b.id);
                    onChange(r.save);
                    setMsg(r.upset ? fill(m.upset, { name: p.name }) : fill(m.rejectedBid, { name: p.name }));
                  }}>
                    ✋ {m.reject}
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function Scouting(props: MScreenProps & { pool: WPlayer[] }) {
  const { save, t, pool } = props;
  const m = t.market;
  const [open, setOpen] = useState<WPlayer | null>(null);
  const talents = reportIds(save, pool).slice(0, 20);
  const lvl = scoutLevel(save);
  return (
    <div className="grid gap-3">
      <div className="rounded-3xl border bg-card p-3">
        <p className="font-heading text-lg font-bold">🔭 {m.report}</p>
        <p className="text-sm text-muted-foreground">{fill(m.reportText, { level: lvl, n: SCOUT_WIDTH[lvl] })}</p>
      </div>
      {talents.length === 0 ? (
        <p className="rounded-2xl border bg-card p-4 text-sm text-muted-foreground">{m.noReport}</p>
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2">
          {talents.map((p) => (
            <li key={p.id}>
              <WorldRow {...props} p={p} onOpen={() => setOpen(p)} />
            </li>
          ))}
        </ul>
      )}
      {open && <DealSheet {...props} p={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

/** Your squad: tap anyone to train, talk, list or loan him. Players you loaned out are listed below. */
function MySquad(props: MScreenProps) {
  const { save, world, t, c, locale } = props;
  const m = t.market;
  const [open, setOpen] = useState<MPlayer | null>(null);
  return (
    <div className="grid gap-3">
      <p className="flex items-baseline justify-between text-sm font-bold">
        {t.transfers.yourSquad} <span className="text-xs font-normal text-muted-foreground">{fill(t.transfers.min, { n: MIN_SQUAD })}</span>
      </p>
      <ul className="grid gap-2 sm:grid-cols-2">
        {[...save.squad].sort((a, b) => b.rating - a.rating).map((p) => (
          <li key={p.id}>
            <PlayerRow p={p} c={c} t={t} onClick={() => setOpen(p)} right={
              <span className="flex shrink-0 flex-col items-end text-xs">
                <span title={m.moraleLabel}>{moraleFace(p.morale ?? 60)}</span>
                {p.listed && <span className="rounded bg-amber-500/20 px-1 font-bold text-amber-700 dark:text-amber-300">{m.listedTag}</span>}
                {p.loan && <span className="rounded bg-sky-500/20 px-1 font-bold text-sky-700 dark:text-sky-300">{m.loan}</span>}
                {p.focus && <span>🎯</span>}
              </span>
            } />
          </li>
        ))}
      </ul>
      {(save.loanedOut ?? []).length > 0 && (
        <section>
          <p className="mb-2 text-sm font-bold">🛫 {m.loanedOut}</p>
          <ul className="grid gap-1.5">
            {save.loanedOut!.map((l) => {
              const club = world.clubs.find((x) => x.id === l.clubId);
              return (
                <li key={l.player.id} className="flex items-center gap-2 rounded-2xl border bg-card p-2 text-sm">
                  <span className="w-8 text-center font-heading font-black">{Math.round(l.player.rating)}</span>
                  <span className="min-w-0 flex-1 truncate font-bold">{l.player.name}</span>
                  {club && <Crest club={club} className="size-5" />}
                  <span className="truncate text-xs text-muted-foreground">{club ? teamName(world, club.id, locale, "first", 30) : ""}</span>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {open && <PlayerSheet {...props} p={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
