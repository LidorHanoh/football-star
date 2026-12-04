"use client";

import { FastForwardIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Crest } from "./crest";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Locale } from "@/i18n/config";
import { clubManager } from "@/lib/engine/people";
import type { HalfEvent } from "@/lib/engine/season";
import { chooseSituation, gambleWon, halfSituations, type Situation } from "@/lib/engine/situations";
import { skipHalf } from "@/lib/engine/skip";
import { makeQuestion, type TriviaQuestion } from "@/lib/engine/trivia";
import type { CareerSave, MatchResult, World } from "@/lib/engine/types";
import { type CareerDict, fill, teamName } from "./helpers";
import { SituationTakeover } from "./situations";
import { TriviaTakeover, useTriviaData } from "./trivia";
import { useSquad } from "./use-squad";

type Ask = { kind: "decision"; situation: Situation } | { kind: "trivia"; q: TriviaQuestion };

/**
 * Skipping the season still asks you the big questions: each half's
 * decisions (and one trivia question) come first, so your answers shape the
 * matches that get simulated after them.
 */
export function SkipSeason({ save: start, world, t, locale, onDone }: { save: CareerSave; world: World; t: CareerDict; locale: Locale; onDone: (save: CareerSave, events: HalfEvent[]) => void }) {
  const d = t.dashboard;
  const club = world.clubs.find((c) => c.id === start.contract!.clubId)!;
  const country = world.leagues.find((l) => l.key === club.leagueKey)?.country ?? "";
  const israeli = country === "Israel";
  const level = start.contract!.level;
  const { players: squad } = useSquad(level === "youth" ? { ...club, id: `${club.id}-youth`, teamRating: club.teamRating - 12 } : club, locale, israeli, level === "youth", { moves: start.world?.moves, year: start.season?.year });
  const coach = clubManager(club, israeli);
  const cast = { squad, coach: coach.name, agent: start.agent?.name, israeli, clubId: club.id };
  const trivia = useTriviaData(true);

  const [save, setSave] = useState(start);
  // The save as the half starts: its questions (and the 50/50 calls) come from it.
  const [before, setBefore] = useState(start);
  const [answered, setAnswered] = useState(0);
  const events = useRef<HalfEvent[]>([]);
  // The half just simulated, played back fast: results, your rating, goals and assists.
  const [reel, setReel] = useState<{ matches: MatchResult[]; next: CareerSave; shown: number } | null>(null);
  const half = ((before.season?.halvesPlayed ?? 0) + 1) as 1 | 2;
  const asks = useMemo(() => {
    if (!trivia) return null;
    const list: Ask[] = halfSituations(before, half, { clubCountry: country }).map((x) => ({ kind: "decision", situation: x.situation }));
    if (before.trivia) {
      const q = makeQuestion(trivia, before.trivia.topics, `${before.id}:${before.season!.year}:${half}:skip`, before.trivia.seen);
      if (q) list.splice(1, 0, { kind: "trivia", q });
    }
    return list;
  }, [before, trivia, half, country]);
  const queue = asks ? asks.slice(answered) : null;

  // Questions answered: play the half, then show it fast.
  useEffect(() => {
    if (!queue || queue.length || reel) return;
    const id = setTimeout(() => {
      const r = skipHalf(save, world);
      events.current.push(...r.events);
      const from = save.season?.matches.length ?? 0;
      setReel({ matches: (r.save.season?.matches ?? []).slice(from), next: r.save, shown: 0 });
    }, 400);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queue?.length, save, world, reel]);

  // The reel: one match every moment, then on to the next half (or the end).
  const finishReel = () => {
    if (!reel) return;
    const next = reel.next;
    setReel(null);
    if (next.phase === "season" && next.season && next.season.halvesPlayed < 2) {
      setSave(next);
      setBefore(next);
      setAnswered(0);
    } else onDone(next, events.current);
  };
  useEffect(() => {
    if (!reel) return;
    const done = reel.shown >= reel.matches.length;
    const id = setTimeout(() => (done ? finishReel() : setReel((r) => (r ? { ...r, shown: r.shown + 1 } : r))), done ? 1600 : 170);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reel]);

  const cur = queue?.[0];
  const pop = () => setAnswered((n) => n + 1);
  if (reel) return <Reel reel={reel} world={world} t={t} locale={locale} half={half} level={level} age={start.player.age} onSkip={() => setReel((r) => (r ? { ...r, shown: r.matches.length } : r))} />;
  return (
    <section className="mx-auto grid min-h-[60dvh] max-w-lg place-items-center px-4 text-center">
      <div>
        <FastForwardIcon className="mx-auto size-12 animate-pulse text-primary rtl:-scale-x-100" aria-hidden />
        <p className="mt-3 font-heading text-2xl font-black">{fill(d.skipHalf, { n: half })}</p>
        <p className="mt-1 text-sm text-muted-foreground">{cur ? d.skipAsk : d.simulating}</p>
      </div>
      {cur?.kind === "decision" && (
        <SituationTakeover
          key={`${half}:${cur.situation.id}`}
          save={save}
          world={world}
          locale={locale}
          situation={cur.situation}
          t={t}
          cast={cast}
          won={gambleWon(before, half, cur.situation.id)}
          half={half}
          onChoose={(opt) => {
            setSave((s) => chooseSituation(s, half, cur.situation.id, opt, world));
            pop();
          }}
        />
      )}
      {cur?.kind === "trivia" && trivia && (
        <TriviaTakeover
          key={cur.q.id}
          data={trivia}
          q={cur.q}
          t={t}
          locale={locale}
          onDone={(right) => {
            setSave((s) => {
              const tv = s.trivia ?? { topics: [], seen: [], right: 0, asked: 0 };
              return { ...s, trivia: { ...tv, seen: [...tv.seen, cur.q.id].slice(-400), asked: tv.asked + 1, right: tv.right + (right ? 1 : 0) }, player: right ? { ...s.player, trainingPoints: s.player.trainingPoints + 1 } : s.player };
            });
            pop();
          }}
        />
      )}
    </section>
  );
}

const result = (m: MatchResult) => (m.goalsFor > m.goalsAgainst || m.pens === "won" ? "w" : m.goalsFor === m.goalsAgainst ? "d" : "l");
const ratingTone = (r: number) => (r >= 8 ? "bg-emerald-500 text-white" : r >= 7 ? "bg-lime-500 text-black" : r >= 6 ? "bg-amber-400 text-black" : "bg-rose-500 text-white");

/** The half in fast forward: every result as it comes in, and your running numbers. */
function Reel({ reel, world, t, locale, half, level, age, onSkip }: { reel: { matches: MatchResult[]; shown: number }; world: World; t: CareerDict; locale: Locale; half: number; level: "first" | "youth"; age: number; onSkip: () => void }) {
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
      <ol className="grid gap-1.5" aria-live="polite">
        {seen
          .map((m, i) => ({ m, i }))
          .reverse()
          .map(({ m, i }) => {
            const opp = world.clubs.find((c) => c.id === m.opponentId);
            const res = result(m);
            return (
              <li key={i} className={cn("animate-rise flex items-center gap-2 rounded-xl border-s-4 bg-card px-2.5 py-1.5 shadow-sm", res === "w" ? "border-s-emerald-500" : res === "d" ? "border-s-slate-400" : "border-s-rose-500")}>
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
      {!done && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-background/95 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur">
          <Button size="lg" variant="outline" className="mx-auto flex h-12 w-full max-w-lg" onClick={onSkip}>
            <FastForwardIcon className="rtl:-scale-x-100" aria-hidden /> {d.reel.faster}
          </Button>
        </div>
      )}
    </section>
  );
}
