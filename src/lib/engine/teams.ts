import { ballonScore } from "./ceremony";
import { hash } from "./people";
import { Rng } from "./rng";
import type { CareerSave, Position, World } from "./types";

// ---------------------------------------------------------------------------
// The teams of the year. UEFA, FIFA (FIFPro) and the Ballon d'Or each pick
// their own XI — they don't talk to each other, so the teams differ: UEFA
// counts European nights, FIFPro what the players vote for (rating), the
// Ballon d'Or jury the big names. You make it in by having a great season.
// ---------------------------------------------------------------------------

export type XiBody = "uefa" | "fifpro" | "ballon";
export const XI_BODIES: XiBody[] = ["uefa", "fifpro", "ballon"];

/** 4-3-3 (where each slot sits on the pitch: x 0–100 left→right, y 0 attack → 100 own goal). */
export const XI_SHAPE: { pos: Position; x: number; y: number }[] = [
  { pos: "GK", x: 50, y: 90 },
  { pos: "RB", x: 85, y: 70 },
  { pos: "CB", x: 62, y: 74 },
  { pos: "CB", x: 38, y: 74 },
  { pos: "LB", x: 15, y: 70 },
  { pos: "CM", x: 70, y: 48 },
  { pos: "CM", x: 50, y: 54 },
  { pos: "CM", x: 30, y: 48 },
  { pos: "RW", x: 82, y: 22 },
  { pos: "ST", x: 50, y: 14 },
  { pos: "LW", x: 18, y: 22 },
];

/** Who can fill a slot. */
const FITS: Record<Position, Position[]> = {
  GK: ["GK"],
  RB: ["RB"],
  LB: ["LB"],
  CB: ["CB"],
  CM: ["CM", "DM", "AM"],
  RW: ["RW", "LW", "AM"],
  LW: ["LW", "RW", "AM"],
  ST: ["ST"],
  DM: ["DM"],
  AM: ["AM"],
};

export interface XiCandidate {
  name: string;
  clubId: string;
  pos: Position;
  rating: number;
}

export interface XiPick {
  name: string;
  clubId: string;
  pos: Position;
  you?: boolean;
}

export type TeamsOfYear = Record<XiBody, XiPick[]>;

/** Each body's eye: what it counts, and how much it disagrees with the others (noise). */
const EYE: Record<XiBody, { club: number; europe: number; noise: number }> = {
  uefa: { club: 0.9, europe: 2.2, noise: 2.4 },
  fifpro: { club: 0.3, europe: 0.4, noise: 3.2 },
  ballon: { club: 1.2, europe: 1.2, noise: 2.8 },
};

/**
 * The three XIs for this season. `you` is in the running when your season
 * (the Ballon d'Or score) is up there with the world's best at your position.
 */
export function teamsOfYear(save: CareerSave, world: World, candidates: XiCandidate[], trophies: string[]): TeamsOfYear | null {
  const s = save.season;
  if (!s || !save.contract) return null;
  const clubRating = new Map(world.clubs.map((c) => [c.id, c.teamRating]));
  const euroClubs = new Set(world.clubs.filter((c) => (c.reputation ?? 0) >= 80).map((c) => c.id));
  const seen = new Set<string>();
  const field = candidates.filter((c) => c.name !== save.player.name && !seen.has(c.name) && seen.add(c.name)).sort((a, b) => b.rating - a.rating).slice(0, 160);
  // Your season on the same scale: a Ballon-level season counts as a 90+.
  const mine = save.contract.level === "first" ? ballonScore(save, world, trophies) : -99;
  const myScore = save.player.rating + (mine - 30) * 0.12;
  const out = {} as TeamsOfYear;
  for (const body of XI_BODIES) {
    const eye = EYE[body];
    const rng = new Rng(hash(`${save.id}:${s.year}:${body}:xi`));
    const scored = field.map((c) => ({ ...c, score: c.rating + ((clubRating.get(c.clubId) ?? 75) - 80) * 0.08 * eye.club + (euroClubs.has(c.clubId) ? eye.europe : 0) + rng.normal() * eye.noise }));
    const you = { name: save.player.name, clubId: save.contract.clubId, pos: save.player.position, rating: save.player.rating, score: myScore + rng.normal() * 1.2, you: true as const };
    const used = new Set<string>();
    const xi: XiPick[] = [];
    for (const slot of XI_SHAPE) {
      const pool = [...scored, you].filter((c) => !used.has(c.name) && FITS[slot.pos].includes(c.pos)).sort((a, b) => b.score - a.score);
      const pick = pool[0];
      if (!pick) continue;
      used.add(pick.name);
      xi.push({ name: pick.name, clubId: pick.clubId, pos: slot.pos, ...("you" in pick ? { you: true } : {}) });
    }
    out[body] = xi;
  }
  return out;
}

/** The teams you made this season. */
export const madeTeams = (t: TeamsOfYear | null | undefined) => (t ? XI_BODIES.filter((b) => t[b].some((p) => p.you)) : []);
