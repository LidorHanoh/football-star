"use client";

import { euroLeaguePoints, wonKo } from "@/lib/engine/manager/career";
import type { ManagerSave, MMatch } from "@/lib/engine/manager/types";
import type { World } from "@/lib/engine/types";
import { fill } from "../career/helpers";
import type { CareerDict, ManagerDict } from "./common";

/** The domestic cup's name in the club's country ("State Cup", "FA Cup"…). */
export function cupName(world: World, save: ManagerSave, c: CareerDict) {
  const league = world.leagues.find((l) => l.key === save.season?.leagueKey);
  const names = c.cupNames as Record<string, string>;
  return (league && names[league.country]) || c.comps.cup;
}

/** "State Cup · QF" style tag for a match (null for league games). */
export function matchTag(m: Pick<MMatch, "comp" | "stage">, world: World, save: ManagerSave, c: CareerDict) {
  if (!m.comp || m.comp === "league") return null;
  const name = m.comp === "cup" ? cupName(world, save, c) : c.comps[m.comp];
  return m.stage ? `${name} · ${c.stages[m.stage]}` : `${name} · ${c.stages.league}`;
}

/** Where you stand in the cup and in Europe this season. */
export function CupsCard({ save, world, t, c }: { save: ManagerSave; world: World; t: ManagerDict; c: CareerDict }) {
  const s = save.season;
  if (!s) return null;
  const h = t.home;
  const cup = cupName(world, save, c);
  const cupMs = s.matches.filter((m) => m.comp === "cup");
  const lastCup = cupMs.at(-1);
  const cupLine = !lastCup
    ? s.halvesPlayed === 0
      ? fill(h.cupWaiting, { cup })
      : fill(h.cupNext, { cup, stage: c.stages.r16 })
    : !wonKo(lastCup)
      ? fill(h.cupOut, { cup })
      : lastCup.stage === "final"
        ? fill(h.cupWon, { cup })
        : fill(h.cupNext, { cup, stage: c.stages[nextStage(lastCup.stage!)] });
  let euroLine: string | null = null;
  if (s.europe) {
    const comp = c.comps[s.europe.comp];
    const ms = s.matches.filter((m) => m.comp === s.europe!.comp);
    const ko = ms.filter((m) => m.stage);
    const lp = ms.filter((m) => !m.stage);
    const last = ko.at(-1);
    if (last) euroLine = !wonKo(last) ? fill(h.euroOut, { comp }) : last.stage === "final" ? fill(h.euroWon, { comp }) : fill(h.euroKo, { comp, stage: c.stages[nextStage(last.stage!)] });
    else if (lp.length === 6 && euroLeaguePoints(lp) < 7) euroLine = fill(h.euroOut, { comp });
    else euroLine = fill(h.euroPts, { comp, pts: euroLeaguePoints(lp), n: lp.length });
  }
  return (
    <div className="rounded-3xl border bg-card p-3">
      <p className="mb-1.5 text-xs font-bold text-muted-foreground">🏆 {h.cups}</p>
      <p className="text-sm font-bold">{cupLine}</p>
      {euroLine && <p className="mt-1 text-sm font-bold text-sky-600 dark:text-sky-400">🌍 {euroLine}</p>}
    </div>
  );
}

const ORDER = ["po", "r16", "qf", "sf", "final"] as const;
const nextStage = (st: (typeof ORDER)[number]) => ORDER[Math.min(ORDER.length - 1, ORDER.indexOf(st) + 1)];
