import { dinnerHijack } from "./hijack";
import { hash } from "./people";
import { Rng } from "./rng";
import type { CareerSave, MatchResult, World } from "./types";

/**
 * On fire: a run of goals, assists or big ratings. While it lasts you play
 * above yourself (a temporary boost to your level in matches), the hype
 * grows, and a club may come for you in the middle of the season.
 *
 * 0 = normal, 1 = hot, 2 = on fire.
 */
export type FireLevel = 0 | 1 | 2;
/** How much higher you play (rating points) while hot / on fire. */
export const FIRE_BOOST = [0, 2, 4] as const;

export function fireLevel(matches: MatchResult[]): FireLevel {
  const played = matches.filter((m) => m.minutes && !m.out).slice(-4);
  if (played.length < 3) return 0;
  const ga = played.reduce((s, m) => s + m.goals + m.assists, 0);
  const last3 = played.slice(-3);
  const avg = last3.reduce((s, m) => s + (m.rating ?? 6), 0) / last3.length;
  if (ga >= 5 || (ga >= 4 && avg >= 7.6) || avg >= 8.2) return 2;
  if (ga >= 3 || avg >= 7.5) return 1;
  return 0;
}

export const seasonFire = (save: CareerSave): FireLevel => fireLevel(save.season?.matches ?? []);

/**
 * After a half on fire, a club may try to steal you: from the first half the
 * winter window opens, from the second they come back in the summer.
 */
export function withStreakOffer(save: CareerSave, world: World): CareerSave {
  if (!save.season || save.hijack || seasonFire(save) < 2) return save;
  const half = save.season.halvesPlayed as 1 | 2;
  if (!new Rng(hash(`${save.id}:${save.season.year}:${half}:streak`)).chance(0.6)) return save;
  const offer = dinnerHijack({ ...save, bars: { ...save.bars, fans: Math.min(100, save.bars.fans + 30) } }, world, half + 10);
  return offer ? { ...save, hijack: { offer, half, streak: true } } : save;
}
