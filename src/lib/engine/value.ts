import { readPotential } from "./career";
import { playerValue } from "./manager/squad";
import type { CareerSave, MatchResult, World } from "./types";

// ---------------------------------------------------------------------------
// Your market value, like the real market: rating and age first, then how you
// played this season, the league you play in, and the room you still have to
// grow. Shown on the home screen; at the end of a season you see how much it
// rose or fell.
// ---------------------------------------------------------------------------

const avgOf = (ms: MatchResult[]) => {
  const r = ms.filter((m) => m.minutes && m.rating).map((m) => m.rating!);
  return r.length >= 4 ? r.reduce((a, b) => a + b, 0) / r.length : null;
};

/** What clubs would pay for you now (€). */
export function marketValue(save: CareerSave, world: World): number {
  const p = save.player;
  const club = world.clubs.find((c) => c.id === save.contract?.clubId);
  const league = world.leagues.find((l) => l.key === club?.leagueKey);
  const base = playerValue(p.rating, p.age);
  const avg = avgOf(save.season?.matches ?? []) ?? save.history.at(-1)?.avgRating ?? 6.6;
  const form = Math.min(1.5, Math.max(0.65, 1 + (avg - 6.7) * 0.35));
  const stage = Math.min(1.15, Math.max(0.45, 0.4 + (league?.strength ?? 50) / 120));
  const room = Math.max(0, readPotential(p.p) - p.rating);
  const promise = p.age <= 23 ? 1 + Math.min(0.6, room * 0.03) : 1;
  const youth = save.contract?.level === "youth" ? 0.6 : 1;
  const v = base * form * stage * promise * youth;
  const step = v >= 1e7 ? 5e5 : v >= 1e6 ? 1e5 : v >= 1e5 ? 1e4 : 1e3;
  return Math.max(10_000, Math.round(v / step) * step);
}

/** Change since the last season's end, in % (null when there's nothing to compare). */
export function valueChange(now: number, before?: number) {
  if (!before) return null;
  return Math.round(((now - before) / before) * 100);
}
