"use client";

import { FastForwardIcon } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import type { Locale } from "@/i18n/config";
import { pendingScheme, type Scheme } from "@/lib/engine/agent-plans";
import { captaincyOffer } from "@/lib/engine/captain";
import { winterOffer } from "@/lib/engine/hijack";
import { careerWorld } from "@/lib/engine/manager/leagues";
import { playerWorldWindow } from "@/lib/engine/manager/market";
import { clubManager } from "@/lib/engine/people";
import { canChallenge, claimPlace, findRival, type Mate, needRight, rivalKey } from "@/lib/engine/rival";
import type { HalfEvent } from "@/lib/engine/season";
import { chooseSituation, gambleWon, halfSituations, type Situation } from "@/lib/engine/situations";
import { skipHalf } from "@/lib/engine/skip";
import { makeQuestion, type TriviaQuestion } from "@/lib/engine/trivia";
import type { CareerSave, MatchResult, World } from "@/lib/engine/types";
import { cn } from "@/lib/utils";
import { useAllSquads } from "../manager/common";
import { Crest } from "./crest";
import { PlaceQuiz } from "./dashboard-cards";
import { AgentPlanCard, CaptainOffer, TransferNews } from "./dashboard-extras";
import { type CareerDict, clubName, fill, teamName } from "./helpers";
import { SituationTakeover, Takeover } from "./situations";
import { TriviaTakeover, useTriviaData } from "./trivia";
import { type SquadPlayer, useSquad } from "./use-squad";
import { WinterWindow } from "./winter-window";
import { celebrate } from "@/lib/engine/derby";
import { derbyAction } from "@/lib/engine/derby-play";
import { hash } from "@/lib/engine/people";
import { DerbyFocus, PositionStats } from "./v16";

type Ask =
  | { kind: "decision"; situation: Situation }
  | { kind: "trivia"; q: TriviaQuestion }
  | { kind: "captain" }
  | { kind: "winter" }
  | { kind: "agent"; scheme: Scheme }
  | { kind: "rival" };

/** What the rival step can offer right now: claim a place you've earned, or ask for a test. */
function rivalMove(save: CareerSave, squad: SquadPlayer[]): { kind: "claim"; mate: Mate } | { kind: "challenge"; rival: Mate } | null {
  if (save.contract?.level !== "first") return null;
  const me = save.player.rating;
  const beaten = new Set(save.rivalsBeaten ?? []);
  const passed = squad.filter((p) => p.position === save.player.position && p.rating < me && p.rating >= me - 3 && !beaten.has(rivalKey(save, p))).sort((a, b) => b.rating - a.rating)[0];
  if (passed) return { kind: "claim", mate: passed };
  const { rival } = findRival(save, squad);
  return rival && canChallenge(save, rival) === "ok" ? { kind: "challenge", rival } : null;
}

/**
 * Skipping the season still gives you everything a played season does —
 * only faster. Before each half: the armband, a winter offer, the half's
 * decisions, a trivia question, your agent's idea and the fight for your
 * place. The transfer window runs, the half plays back in fast forward, and
 * you see what happened before going on.
 */
export function SkipSeason({ save: start, world: baseWorld, t, locale, onDone }: { save: CareerSave; world: World; t: CareerDict; locale: Locale; onDone: (save: CareerSave, events: HalfEvent[]) => void }) {
  const d = t.dashboard;
  const [save, setSave] = useState(start);
  // The world as the transfer window left it (clubs stronger or weaker).
  const world = careerWorld(baseWorld, { world: save.world });
  const club = world.clubs.find((c) => c.id === save.contract!.clubId)!;
  const country = world.leagues.find((l) => l.key === club.leagueKey)?.country ?? "";
  const israeli = country === "Israel";
  const level = save.contract!.level;
  const { players: squad, failed } = useSquad(level === "youth" ? { ...club, id: `${club.id}-youth`, teamRating: club.teamRating - 12 } : club, locale, israeli, level === "youth", { moves: save.world?.moves, year: save.season?.year });
  const coach = clubManager(club, israeli);
  const cast = { squad, coach: coach.name, agent: save.agent?.name, israeli, clubId: club.id };
  const trivia = useTriviaData(true);
  const files = useAllSquads(baseWorld);
  // Don't wait for the transfer files forever (slow connection): go on without the window.
  const [waited, setWaited] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setWaited(true), 6000);
    return () => clearTimeout(id);
  }, []);

  // The save as the half starts: its questions (and the 50/50 calls) come from it.
  const [before, setBefore] = useState(start);
  const [done, setDone] = useState<Set<number>>(() => new Set());
  const events = useRef<HalfEvent[]>([]);
  // The half just simulated, played back fast.
  // A derby stops the reel: it gets its own focus (`focus`), then the reel goes on.
  const [reel, setReel] = useState<{ matches: MatchResult[]; next: CareerSave; shown: number; events: HalfEvent[]; from: number; focus?: number; focused: number[] } | null>(null);
  const half = ((before.season?.halvesPlayed ?? 0) + 1) as 1 | 2;

  const asks = useMemo(() => {
    if (!trivia) return null;
    const list: Ask[] = [];
    if (half === 1 && captaincyOffer(before, baseWorld)) list.push({ kind: "captain" });
    if (winterOffer(before)) list.push({ kind: "winter" });
    const decisions: Ask[] = halfSituations(before, half, { clubCountry: country }).map((x) => ({ kind: "decision", situation: x.situation }));
    if (before.trivia) {
      const q = makeQuestion(trivia, before.trivia.topics, `${before.id}:${before.season!.year}:${half}:skip`, before.trivia.seen);
      if (q) decisions.splice(1, 0, { kind: "trivia", q });
    }
    list.push(...decisions);
    const scheme = pendingScheme(before, baseWorld);
    if (scheme) list.push({ kind: "agent", scheme });
    if (before.contract?.level === "first") list.push({ kind: "rival" });
    return list;
  }, [before, trivia, half, country, baseWorld]);

  // What's still to come, given how things stand now (a step with nothing to offer is passed over).
  const queue = asks
    ? asks
        .map((a, i) => ({ a, i }))
        .filter(({ a, i }) => {
          if (done.has(i)) return false;
          if (a.kind === "captain") return captaincyOffer(save, baseWorld);
          if (a.kind === "winter") return !!winterOffer(save);
          if (a.kind === "rival") return squad ? !!rivalMove(save, squad) : !failed;
          return true;
        })
    : null;
  const cur = queue?.[0];
  const pop = (i: number) => setDone((s) => new Set(s).add(i));

  // Everything answered: the window does its deals, the half is played, then it plays back fast.
  const ready = !!files || waited;
  useEffect(() => {
    if (!queue || queue.length || reel || !ready) return;
    const id = setTimeout(() => {
      let s = save;
      const ss = s.season!;
      if (files && s.world?.window !== `${ss.year}:${ss.halvesPlayed}`) s = { ...s, world: playerWorldWindow({ id: s.id, year: ss.year, half: ss.halvesPlayed, world: s.world }, careerWorld(baseWorld, { world: s.world }), files) };
      const r = skipHalf(s, careerWorld(baseWorld, { world: s.world }), { keepWinter: true });
      events.current.push(...r.events);
      const from = s.season?.matches.length ?? 0;
      setReel({ matches: (r.save.season?.matches ?? []).slice(from), next: r.save, shown: 0, events: r.events, from, focused: [] });
    }, 400);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queue?.length, save, reel, ready]);

  useEffect(() => {
    if (!reel || reel.shown >= reel.matches.length || reel.focus !== undefined) return;
    const id = setTimeout(() => setReel((r) => (!r ? r : isFocus(r, r.shown) ? { ...r, focus: r.shown } : { ...r, shown: r.shown + 1 })), 170);
    return () => clearTimeout(id);
  }, [reel]);

  const goOn = () => {
    if (!reel) return;
    const next = reel.next;
    setReel(null);
    if (next.phase === "season" && next.season && next.season.halvesPlayed < 2) {
      setSave(next);
      setBefore(next);
      setDone(new Set());
      window.scrollTo({ top: 0 });
    } else onDone(next, events.current);
  };

  if (reel && reel.focus !== undefined) {
    const k = reel.focus;
    return (
      <DerbyFocus
        key={`df${k}`}
        save={reel.next}
        m={reel.matches[k]}
        world={careerWorld(baseWorld, { world: reel.next.world })}
        t={t}
        locale={locale}
        oppLevel={careerWorld(baseWorld, { world: reel.next.world }).clubs.find((c) => c.id === reel.matches[k].opponentId)?.teamRating ?? 70}
        onPlay={(round, a) => {
          const r = derbyAction(reel.next, reel.from + k, round, a, careerWorld(baseWorld, { world: reel.next.world }).clubs.find((c) => c.id === reel.matches[k].opponentId)?.teamRating ?? 70);
          setReel((x) => (x ? { ...x, next: r.save, matches: (r.save.season?.matches ?? []).slice(x.from) } : x));
          return { play: r.play };
        }}
        onPick={(c) => {
          const r = celebrate(reel.next, reel.from + k, c, hash);
          setReel((x) => (x ? { ...x, next: r.save, matches: (r.save.season?.matches ?? []).slice(x.from) } : x));
          return { booked: r.booked };
        }}
        onClose={() => setReel((x) => (x ? { ...x, focus: undefined, focused: [...x.focused, k], shown: k + 1 } : x))}
      />
    );
  }
  if (reel)
    return (
      <Reel
        reel={reel}
        world={careerWorld(baseWorld, { world: reel.next.world })}
        t={t}
        locale={locale}
        half={half}
        level={level}
        age={save.player.age}
        last={!(reel.next.phase === "season" && reel.next.season && reel.next.season.halvesPlayed < 2)}
        onSkip={() =>
          setReel((r) => {
            if (!r) return r;
            // Faster — but never past a derby.
            const stop = r.matches.findIndex((_, k) => k >= r.shown && isFocus(r, k));
            return { ...r, shown: stop < 0 ? r.matches.length : stop };
          })
        }
        onContinue={goOn}
      />
    );

  const a = cur?.a;
  const i = cur?.i ?? -1;
  const move = a?.kind === "rival" && squad ? rivalMove(save, squad) : null;
  return (
    <section className="mx-auto grid min-h-[60dvh] max-w-lg place-items-center px-4 text-center">
      <div>
        <FastForwardIcon className="mx-auto size-12 animate-pulse text-primary rtl:-scale-x-100" aria-hidden />
        <p className="mt-3 font-heading text-2xl font-black">{fill(d.skipHalf, { n: half })}</p>
        <p className="mt-1 text-sm text-muted-foreground">{a ? d.skipAsk : d.simulating}</p>
      </div>
      {a?.kind === "captain" && <CaptainOffer save={save} world={baseWorld} t={t} onChange={(s) => { setSave(s); pop(i); }} />}
      {a?.kind === "winter" && <WinterWindow save={save} world={world} t={t} locale={locale} onChange={(s) => { setSave(s); pop(i); }} />}
      {a?.kind === "decision" && (
        <SituationTakeover
          key={`${half}:${a.situation.id}`}
          save={save}
          world={world}
          locale={locale}
          situation={a.situation}
          t={t}
          cast={cast}
          won={gambleWon(before, half, a.situation.id)}
          half={half}
          onChoose={(opt) => {
            setSave((s) => chooseSituation(s, half, a.situation.id, opt, world));
            pop(i);
          }}
        />
      )}
      {a?.kind === "trivia" && trivia && (
        <TriviaTakeover
          key={a.q.id}
          data={trivia}
          q={a.q}
          t={t}
          locale={locale}
          onDone={(right) => {
            setSave((s) => {
              const tv = s.trivia ?? { topics: [], seen: [], right: 0, asked: 0 };
              return { ...s, trivia: { ...tv, seen: [...tv.seen, a.q.id].slice(-400), asked: tv.asked + 1, right: tv.right + (right ? 1 : 0) }, player: right ? { ...s.player, trainingPoints: s.player.trainingPoints + 1 } : s.player };
            });
            pop(i);
          }}
        />
      )}
      {a?.kind === "agent" && (
        <Takeover tone="gold" label={t.agentPlan.title}>
          <p className="mb-3 text-center text-xs font-black tracking-[0.25em] text-amber-200 uppercase">💼 {t.agentPlan.title}</p>
          <div className="rounded-3xl bg-card p-1 text-start text-foreground">
            <AgentPlanCard key={`${half}:agent`} save={save} world={world} t={t} locale={locale} shown={a.scheme} onChange={setSave} onDone={() => pop(i)} />
          </div>
        </Takeover>
      )}
      {a?.kind === "rival" && move && <RivalStep key={`${half}:rival:${move.kind}`} save={save} move={move} t={t} onChange={setSave} onDone={() => pop(i)} />}
    </section>
  );
}

/** The fight for your place, while skipping: claim it, or ask the manager for a test. */
function RivalStep({ save, move, t, onChange, onDone }: { save: CareerSave; move: NonNullable<ReturnType<typeof rivalMove>>; t: CareerDict; onChange: (s: CareerSave) => void; onDone: () => void }) {
  const r = t.rival;
  const [quiz, setQuiz] = useState(false);
  if (move.kind === "claim")
    return (
      <Takeover tone="good" label={r.title}>
        <div className="text-center">
          <p className="text-6xl" aria-hidden>
            🚀
          </p>
          <h2 className="mt-3 font-heading text-3xl font-black">{fill(r.passedTitle, { name: move.mate.name })}</h2>
          <p className="mt-2 text-white/80">{fill(r.passedText, { me: save.player.rating, him: move.mate.rating })}</p>
          <Button size="lg" className="mt-6 h-14 w-full bg-white text-base font-black text-emerald-700 hover:bg-white/90" onClick={() => { onChange(claimPlace(save, move.mate)); onDone(); }}>
            {r.claim}
          </Button>
        </div>
      </Takeover>
    );
  if (quiz) return <PlaceQuiz save={save} rival={move.rival} t={t} onDone={(s) => { onChange(s); onDone(); }} />;
  const gap = move.rival.rating - save.player.rating;
  return (
    <Takeover tone="blue" label={r.title}>
      <div className="text-center">
        <p className="text-xs font-black tracking-[0.25em] text-sky-200/80 uppercase">⚔️ {r.title}</p>
        <h2 className="mt-2 font-heading text-3xl font-black">{move.rival.name}</h2>
        <div className="mt-3 flex items-center justify-center gap-2 font-heading text-2xl font-black tabular-nums">
          <span className="grid size-14 place-items-center rounded-2xl bg-white text-black">{save.player.rating}</span>
          <span className="text-sm text-white/60">vs</span>
          <span className="grid size-14 place-items-center rounded-2xl bg-rose-500">{move.rival.rating}</span>
        </div>
        <p className="mt-3 text-white/80">{gap > 0 ? fill(r.ahead, { n: gap }) : r.level}</p>
        <p className="mt-1 text-sm text-white/70">{fill(r.challengeHint, { n: needRight(save, move.rival) })}</p>
        <div className="mt-6 grid gap-2">
          <Button size="lg" className="h-14 bg-white text-base font-black text-black hover:bg-white/90" onClick={() => setQuiz(true)}>
            ⚔️ {r.challenge}
          </Button>
          <Button size="lg" variant="outline" className="h-12 border-white/30 bg-transparent text-white hover:bg-white/10" onClick={onDone}>
            {t.agentPlan.no}
          </Button>
        </div>
      </div>
    </Takeover>
  );
}

/** A derby (you weren't injured or banned for it) that hasn't had its focus yet. */
const isFocus = (r: { matches: MatchResult[]; focused: number[] }, k: number) => {
  const m = r.matches[k];
  return !!m?.derby && !m.out && !m.banned && !r.focused.includes(k);
};

const result = (m: MatchResult) => (m.goalsFor > m.goalsAgainst || m.pens === "won" ? "w" : m.goalsFor === m.goalsAgainst ? "d" : "l");
const ratingTone = (r: number) => (r >= 8 ? "bg-emerald-500 text-white" : r >= 7 ? "bg-lime-500 text-black" : r >= 6 ? "bg-amber-400 text-black" : "bg-rose-500 text-white");

/** The half in fast forward: every result as it comes in, your running numbers, then the news. */
function Reel({ reel, world, t, locale, half, level, age, last, onSkip, onContinue }: { reel: { matches: MatchResult[]; shown: number; next: CareerSave; events: HalfEvent[] }; world: World; t: CareerDict; locale: Locale; half: number; level: "first" | "youth"; age: number; last: boolean; onSkip: () => void; onContinue: () => void }) {
  const d = t.dashboard;
  const seen = reel.matches.slice(0, reel.shown);
  const played = seen.filter((m) => m.minutes);
  const goals = seen.reduce((s, m) => s + m.goals, 0);
  const assists = seen.reduce((s, m) => s + m.assists, 0);
  const rated = played.filter((m) => m.rating);
  const avg = rated.length ? rated.reduce((s, m) => s + m.rating!, 0) / rated.length : null;
  const w = seen.filter((m) => result(m) === "w").length;
  const dr = seen.filter((m) => result(m) === "d").length;
  const done = reel.shown >= reel.matches.length;
  const news = reel.events.filter((e) => e.key in t.events);
  return (
    <section className="mx-auto grid max-w-lg gap-3 px-3 pt-3 pb-28">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-heading text-xl font-black">
          <FastForwardIcon className={cn("size-5 text-primary rtl:-scale-x-100", !done && "animate-pulse")} aria-hidden /> {fill(d.skipHalf, { n: half })}
        </h2>
        <span className="text-sm font-bold text-muted-foreground tabular-nums">
          {reel.shown}/{reel.matches.length}
        </span>
      </div>
      {/* Running totals */}
      <dl className="grid grid-cols-4 gap-2 text-center">
        {[
          [d.reel.apps, played.length],
          ["⚽", goals],
          ["🎯", assists],
          [d.reel.avg, avg ? avg.toFixed(1) : "–"],
        ].map(([k, v]) => (
          <div key={String(k)} className="rounded-2xl border bg-card p-2">
            <dt className="text-[11px] font-semibold text-muted-foreground">{k}</dt>
            <dd key={String(v)} className="animate-pop font-heading text-2xl font-black tabular-nums">
              {v}
            </dd>
          </div>
        ))}
      </dl>
      <p className="text-center text-xs font-semibold text-muted-foreground tabular-nums">{fill(d.reel.record, { w, d: dr, l: seen.length - w - dr })}</p>

      {/* Your position's numbers for the half */}
      {done && played.length > 0 && <PositionStats matches={played} pos={reel.next.player.position} t={t} />}
      {/* The half's news, once it's all in */}
      {done && news.length > 0 && (
        <section className="animate-rise rounded-2xl border border-primary/30 bg-primary/5 p-3">
          <h3 className="mb-1 text-sm font-bold">{d.reel.news}</h3>
          <ul className="grid gap-0.5 text-sm">
            {news.map((e, k) => (
              <li key={k} className={cn(e.key === "breakthrough" && "font-black text-primary")}>
                • {fill(t.events[e.key as keyof typeof t.events], { ...e.params, ...(e.params?.pos ? { pos: t.positions[e.params.pos as keyof typeof t.positions] ?? String(e.params.pos) } : {}), club: e.params?.club ? clubName(world, String(e.params.club), locale) : "", kind: e.params?.kind ? t.injury.kinds[e.params.kind as keyof typeof t.injury.kinds] : "" })}
              </li>
            ))}
          </ul>
        </section>
      )}

      <ol className="grid gap-1.5" aria-live="polite">
        {seen
          .map((m, k) => ({ m, k }))
          .reverse()
          .map(({ m, k }) => {
            const opp = world.clubs.find((c) => c.id === m.opponentId);
            const res = result(m);
            return (
              <li key={k} className={cn("animate-rise flex items-center gap-2 rounded-xl border-s-4 bg-card px-2.5 py-1.5 shadow-sm", res === "w" ? "border-s-emerald-500" : res === "d" ? "border-s-slate-400" : "border-s-rose-500")}>
                {opp ? <Crest club={opp} className="size-6 shrink-0" /> : <span className="size-6" />}
                <span className="min-w-0 flex-1 truncate text-sm font-semibold">
                  {m.home ? "" : "@ "}
                  {teamName(world, m.opponentId, locale, level, age)}
                  {m.comp && m.comp !== "league" && <span className="ms-1 text-[10px] font-bold text-amber-600 uppercase">{m.comp === "cup" ? "🏆" : "⭐"}</span>}
                </span>
                <span className="font-heading text-base font-black tabular-nums" dir="ltr">
                  {m.goalsFor}-{m.goalsAgainst}
                </span>
                <span className="w-16 shrink-0 text-end text-xs font-bold tabular-nums">
                  {m.out ? "🩹" : m.banned ? "🟥" : !m.minutes ? "🪑" : `${"⚽".repeat(Math.min(m.goals, 3))}${"🎯".repeat(Math.min(m.assists, 2))}`}
                </span>
                {m.minutes && m.rating ? <span className={cn("grid h-6 w-9 shrink-0 place-items-center rounded-md text-xs font-black tabular-nums", ratingTone(m.rating))}>{m.rating.toFixed(1)}</span> : <span className="w-9 shrink-0" />}
              </li>
            );
          })}
      </ol>

      {/* The window's big deals (the summer window before half 1, the winter one before half 2) */}
      {done && <TransferNews save={reel.next} world={world} t={t} locale={locale} />}

      <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-background/95 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur">
        {done ? (
          <Button size="lg" className="shine mx-auto flex h-14 w-full max-w-lg text-base font-bold" onClick={onContinue} autoFocus>
            {last ? d.reel.toEnd : d.reel.toNext}
          </Button>
        ) : (
          <Button size="lg" variant="outline" className="mx-auto flex h-12 w-full max-w-lg" onClick={onSkip}>
            <FastForwardIcon className="rtl:-scale-x-100" aria-hidden /> {d.reel.faster}
          </Button>
        )}
      </div>
    </section>
  );
}
