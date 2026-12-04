"use client";

import { isLeague } from "@/lib/engine/competitions";
import type { CareerSave, MatchResult, SeasonSummary } from "@/lib/engine/types";
import { cn } from "@/lib/utils";
import { type CareerDict, fill } from "./helpers";
import { CountryFlag } from "./region-picker";

type Line = { icon: React.ReactNode; title: string; main: string; sub?: string; tone?: "good" | "bad" | "plain" };

const sum = (ms: MatchResult[]) => ({
  apps: ms.filter((m) => m.minutes).length,
  goals: ms.reduce((a, m) => a + m.goals, 0),
  assists: ms.reduce((a, m) => a + m.assists, 0),
  starts: ms.filter((m) => m.started).length,
  of: ms.length,
});

/** The season in five seconds: league, cups and Europe, the national team. */
export function QuickRecap({ save, summary, t }: { save: CareerSave; summary: SeasonSummary; t: CareerDict }) {
  const q = t.quick;
  const ms = save.season?.matches ?? [];
  const league = sum(ms.filter((m) => isLeague(m)));
  const cups = sum(ms.filter((m) => !isLeague(m)));
  const breaks = save.season?.intl ?? [];
  const picked = breaks.filter((b) => b.picked);
  const caps = picked.flatMap((b) => b.matches).filter((m) => m.minutes !== null);
  const intlGoals = caps.reduce((a, m) => a + m.goals, 0);
  const lines: Line[] = [
    {
      icon: "⚽",
      title: q.league,
      main: fill(q.games, { apps: league.apps, of: league.of }),
      sub: fill(q.contrib, { goals: league.goals, assists: league.assists, starts: league.starts }),
      tone: league.goals + league.assists >= 10 ? "good" : "plain",
    },
  ];
  if (cups.of) lines.push({ icon: "🏆", title: q.cups, main: fill(q.games, { apps: cups.apps, of: cups.of }), sub: fill(q.contrib, { goals: cups.goals, assists: cups.assists, starts: cups.starts }) });
  if (breaks.length)
    lines.push({
      icon: <CountryFlag country={save.player.nationality} className="h-3.5 w-5 rounded-sm" />,
      title: q.national,
      main: picked.length ? fill(q.calledUp, { n: picked.length, of: breaks.length }) : q.notCalled,
      sub: picked.length ? fill(q.caps, { caps: caps.length, goals: intlGoals }) : breaks.some((b) => b.injured) ? q.injuredThen : breaks.some((b) => b.close) ? q.close : undefined,
      tone: picked.length ? "good" : "bad",
    });
  else lines.push({ icon: "🌍", title: q.national, main: q.noBreaks });
  const goals = summary.goals;
  return (
    <div className="overflow-hidden rounded-3xl border bg-card">
      <div className="flex items-center justify-between bg-gradient-to-r from-primary/15 to-transparent px-4 py-2.5">
        <p className="font-heading text-lg font-black">⚡ {q.title}</p>
        <p className="font-heading text-2xl font-black tabular-nums">
          {goals}
          <span className="ms-1 text-xs font-bold text-muted-foreground">{q.goalsAll}</span>
        </p>
      </div>
      <ul className="divide-y">
        {lines.map((l, i) => (
          <li key={i} className="animate-rise flex items-center gap-3 px-4 py-2.5" style={{ animationDelay: `${i * 90}ms` }}>
            <span className="grid w-6 place-items-center text-xl" aria-hidden>
              {l.icon}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-xs text-muted-foreground">{l.title}</span>
              <span className={cn("block font-bold", l.tone === "good" && "text-emerald-600 dark:text-emerald-400", l.tone === "bad" && "text-rose-600 dark:text-rose-400")}>{l.main}</span>
            </span>
            {l.sub && <span className="max-w-[45%] text-end text-xs font-semibold text-muted-foreground">{l.sub}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}
