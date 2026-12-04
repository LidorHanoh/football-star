import { hash } from "./people";
import { Rng } from "./rng";
import { defensiveScore, positionStats, type StatId } from "./pstats";
import type { CareerSave, MatchResult, Position, SeasonSummary, Trophy } from "./types";

/** Positions judged mostly on defending: clean sheets, tackles, saves, cards. */
const DEFENSIVE = new Set<Position>(["GK", "CB", "LB", "RB", "DM"]);

/**
 * The end-of-season report: a grade, the things you did that people will
 * remember, and what the papers, the fans and a TV pundit say about it.
 * The words come from the dictionary (recap.*); this picks which ones.
 */
export type RecapTone = "legend" | "great" | "good" | "ok" | "poor" | "bench";
export const GRADE: Record<RecapTone, string> = { legend: "S", great: "A", good: "B", ok: "C", poor: "D", bench: "D" };

export type RecapFact =
  | { k: "goals"; n: number }
  | { k: "assists"; n: number }
  | { k: "trophy"; trophy: Trophy }
  | { k: "best"; rating: number; opponentId: string }
  | { k: "hatTricks"; n: number }
  | { k: "rating"; from: number; to: number }
  | { k: "caps"; n: number }
  | { k: "debut" }
  | { k: "apps"; n: number }
  | { k: "stat"; id: StatId; value: number; pct?: boolean };

export interface SeasonRecap {
  tone: RecapTone;
  grade: string;
  facts: RecapFact[];
  /** Which line of each voice to use (index into the dictionary arrays). */
  pick: { press: number; fans: number; pundit: number };
}

/**
 * The grade. A striker is judged by goals and assists; a keeper or a defender
 * by his position's numbers (clean sheets, tackles won, saves, cards) — their
 * goals count for more, since they're rare.
 */
export function seasonTone(s: SeasonSummary, ctx?: { pos: Position; matches: MatchResult[] }): RecapTone {
  const defensive = !!ctx && DEFENSIVE.has(ctx.pos);
  const d = ctx ? defensiveScore(ctx.matches.filter((m) => m.minutes), ctx.pos) : 0;
  const avg = (s.avgRating ?? 0) + d * (defensive ? 0.4 : 0.15);
  const ga = (s.goals + s.assists) * (defensive ? 2.5 : 1);
  if (s.apps < 5) return "bench";
  if ((s.trophies?.length ?? 0) >= 2 || avg >= 7.6 || (avg >= 7.2 && ga >= 30)) return "legend";
  if (avg >= 7.15 || ga >= 20 || (s.trophies?.length ?? 0) >= 1) return "great";
  if (avg >= 6.8 || ga >= 10) return "good";
  if (avg >= 6.4) return "ok";
  return "poor";
}

export function seasonRecap(save: CareerSave, s: SeasonSummary): SeasonRecap {
  const matches = save.season?.matches ?? [];
  const pos = save.player.position;
  const tone = seasonTone(s, { pos, matches });
  const facts: RecapFact[] = [];
  for (const trophy of s.trophies ?? []) facts.push({ k: "trophy", trophy });
  // A defender's or keeper's best numbers come first.
  if (DEFENSIVE.has(pos)) for (const l of positionStats(matches.filter((m) => m.minutes), pos).filter((x) => x.tone === "good").slice(0, 2)) facts.push({ k: "stat", id: l.id, value: l.value, pct: l.pct });
  if (s.goals) facts.push({ k: "goals", n: s.goals });
  if (s.assists) facts.push({ k: "assists", n: s.assists });
  const hats = matches.filter((m) => m.goals >= 3).length;
  if (hats) facts.push({ k: "hatTricks", n: hats });
  const best = [...matches].filter((m) => m.rating).sort((a, b) => b.rating! - a.rating!)[0];
  if (best && best.rating! >= 7.5) facts.push({ k: "best", rating: best.rating!, opponentId: best.opponentId });
  const prev = save.history.at(-1)?.ratingEnd;
  if (prev !== undefined && Math.round(s.ratingEnd) !== Math.round(prev)) facts.push({ k: "rating", from: Math.round(prev), to: Math.round(s.ratingEnd) });
  if (s.intl?.caps) facts.push({ k: "caps", n: s.intl.caps });
  if (!save.history.some((h) => h.level === "first" && h.apps > 0) && s.level === "first" && s.apps > 0) facts.push({ k: "debut" });
  if (!s.goals && !s.assists) facts.push({ k: "apps", n: s.apps });
  const rng = new Rng(hash(`${save.id}:${s.year}:recap`));
  return { tone, grade: GRADE[tone], facts: facts.slice(0, 6), pick: { press: rng.int(0, 1), fans: rng.int(0, 1), pundit: rng.int(0, 1) } };
}
