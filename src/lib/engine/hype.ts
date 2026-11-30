import { readPotential } from "./career";
import { hash } from "./people";
import { clamp } from "./rng";
import type { CareerSave } from "./types";

/**
 * What people say about you. You never see your potential: you hear it, in
 * how scouts, journalists and fans talk about you. It mixes what you could
 * become (hidden potential) with what you are showing now (rating for your
 * age, this season's form), so a talent who plays badly gets talked down and
 * an ordinary player on a hot streak gets talked up.
 */
export type HypeLevel = "unknown" | "hopeful" | "talent" | "special" | "generational";
export type HypeTone = "young" | "prime" | "veteran";

/** Rating a normal pro has at this age (rough). */
const typical = (age: number) => (age <= 16 ? 40 : age <= 18 ? 40 + (age - 16) * 6 : age <= 23 ? 52 + (age - 18) * 3 : 67);

export function hypeScore(save: CareerSave) {
  const p = save.player;
  const pot = readPotential(p.p);
  const young = p.age <= 23;
  const ahead = (p.rating - typical(p.age)) / 5; // how far ahead of the normal path you are
  const future = young ? (pot - 70) / 9 : 0;
  const ms = (save.season?.matches ?? []).filter((m) => m.rating);
  const avg = ms.length ? ms.reduce((s, m) => s + m.rating!, 0) / ms.length : null;
  const form = avg === null ? 0 : (avg - 6.7) / 0.5;
  const fans = (save.bars.fans - 40) / 40;
  return (young ? 0.45 * future + 0.3 * ahead : 0.6 * ahead) + 0.2 * clamp(form, -2, 2) + 0.1 * fans;
}

export function hypeLevel(save: CareerSave): HypeLevel {
  const s = hypeScore(save);
  const pot = readPotential(save.player.p);
  if (s >= 1.55 && pot >= 86) return "generational";
  if (s >= 0.95) return "special";
  if (s >= 0.35) return "talent";
  if (s >= -0.35) return "hopeful";
  return "unknown";
}

export const hypeTone = (age: number): HypeTone => (age <= 23 ? "young" : age <= 31 ? "prime" : "veteran");

/** Which quote to show (changes every half season, stays put on reload). */
export const hypeQuote = (save: CareerSave, count: number) => hash(`${save.id}:${save.season?.year}:${save.season?.halvesPlayed}:hype`) % count;

/** "One of the best in the world" etc. for an attribute value. */
export type AttrTier = "worldBest" | "worldClass" | "elite" | "veryGood" | "good" | "average" | "weak";
export const attrTier = (v: number): AttrTier => (v >= 90 ? "worldBest" : v >= 85 ? "worldClass" : v >= 78 ? "elite" : v >= 70 ? "veryGood" : v >= 60 ? "good" : v >= 48 ? "average" : "weak");
