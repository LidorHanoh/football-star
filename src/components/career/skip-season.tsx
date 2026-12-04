"use client";

import { FastForwardIcon } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Locale } from "@/i18n/config";
import { clubManager } from "@/lib/engine/people";
import type { HalfEvent } from "@/lib/engine/season";
import { chooseSituation, gambleWon, halfSituations, type Situation } from "@/lib/engine/situations";
import { skipHalf } from "@/lib/engine/skip";
import { makeQuestion, type TriviaQuestion } from "@/lib/engine/trivia";
import type { CareerSave, World } from "@/lib/engine/types";
import { type CareerDict, fill } from "./helpers";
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
  const { players: squad } = useSquad(level === "youth" ? { ...club, id: `${club.id}-youth`, teamRating: club.teamRating - 12 } : club, locale, israeli, level === "youth");
  const coach = clubManager(club, israeli);
  const cast = { squad, coach: coach.name, agent: start.agent?.name, israeli, clubId: club.id };
  const trivia = useTriviaData(true);

  const [save, setSave] = useState(start);
  // The save as the half starts: its questions (and the 50/50 calls) come from it.
  const [before, setBefore] = useState(start);
  const [answered, setAnswered] = useState(0);
  const events = useRef<HalfEvent[]>([]);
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

  // Questions answered: play the half, then the next one (or finish).
  useEffect(() => {
    if (!queue || queue.length) return;
    const id = setTimeout(() => {
      const r = skipHalf(save, world);
      events.current.push(...r.events);
      if (r.save.phase === "season" && r.save.season && r.save.season.halvesPlayed < 2) {
        setSave(r.save);
        setBefore(r.save);
        setAnswered(0);
      } else onDone(r.save, events.current);
    }, 700);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queue?.length, save, world]);

  const cur = queue?.[0];
  const pop = () => setAnswered((n) => n + 1);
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
