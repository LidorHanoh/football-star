import { growAttrs, overall, roleFor } from "./attrs";
import { hidePotential, readPotential } from "./career";
import { hash } from "./people";
import { clamp, Rng } from "./rng";
import type { CareerSave, Position, World } from "./types";

// ---------------------------------------------------------------------------
// Positions. Out of your natural position you play below your rating — less
// the more often you've played there (you learn it). The manager sometimes
// puts you somewhere else when your place is taken; you can complain. And you
// can ask to switch for good: he tries you for a half and it sticks, or not.
// ---------------------------------------------------------------------------

/** Positions next to yours: easier to play, quicker to learn. */
export const NEAR: Record<Position, Position[]> = {
  GK: [],
  CB: ["DM", "LB", "RB"],
  LB: ["RB", "CB", "LW"],
  RB: ["LB", "CB", "RW"],
  DM: ["CM", "CB"],
  CM: ["DM", "AM"],
  AM: ["CM", "LW", "RW", "ST"],
  LW: ["RW", "AM", "LB", "ST"],
  RW: ["LW", "AM", "RB", "ST"],
  ST: ["AM", "LW", "RW"],
};

const LINE: Record<Position, number> = { GK: 0, CB: 1, LB: 1, RB: 1, DM: 2, CM: 2, AM: 3, LW: 3, RW: 3, ST: 3 };

/** Rating points lost playing `pos` instead of your natural position (less once you've learned it, 0–100). */
export function posPenalty(natural: Position, pos: Position, learned = 0) {
  if (natural === pos) return 0;
  const base = natural === "GK" || pos === "GK" ? 25 : NEAR[natural].includes(pos) ? 3 : LINE[natural] === LINE[pos] ? 6 : 10;
  return Math.round(base * (1 - clamp(learned, 0, 100) / 100));
}

/** How well you know a position (natural = 100). */
export const learnedOf = (save: CareerSave, pos: Position) => (pos === save.player.position ? 100 : (save.player.familiar?.[pos] ?? 0));

/** Where the manager plays you this half (null = your own position). */
export function deployedAt(save: CareerSave): Position | null {
  const d = save.deployed;
  if (!d || !save.season || d.year !== save.season.year || d.pos === save.player.position) return null;
  return d.pos;
}

/** Your rating where you actually play (your own position: your rating). */
export function playingRating(save: CareerSave, pos = deployedAt(save) ?? save.player.position) {
  if (pos === save.player.position) return save.player.rating;
  return Math.max(1, Math.round(overall(save.player.attrs, pos) - posPenalty(save.player.position, pos, learnedOf(save, pos))));
}

/**
 * Before a half: when your place is taken, the manager may play you somewhere
 * else to keep you in the side (seeded per half, so a reload is the same).
 */
export function coachDeployment(save: CareerSave, world: World): CareerSave["deployed"] {
  const s = save.season;
  if (!s || !save.contract || save.contract.level !== "first" || save.player.position === "GK") return save.deployed && save.deployed.year === s?.year ? save.deployed : undefined;
  // Already settled this season (moved, or sent back after a complaint): stays.
  if (save.deployed && save.deployed.year === s.year) return save.deployed;
  const club = world.clubs.find((c) => c.id === save.contract!.clubId);
  if (!club) return undefined;
  const role = roleFor(save.player.rating, club.teamRating, save.bars.trust);
  if (role === "star" || role === "starter") return undefined;
  const r = new Rng(hash(`${save.id}:${s.year}:deploy`));
  if (!r.chance(0.3)) return undefined;
  const options = NEAR[save.player.position].filter((p) => p !== "GK");
  if (!options.length) return undefined;
  const pos = [...options].sort((a, b) => overall(save.player.attrs, b) - overall(save.player.attrs, a))[0];
  return { year: s.year, pos };
}

/** After a half there: you learn the position (faster with more minutes). */
export function learnFromHalf(save: CareerSave, minutesShare: number): CareerSave["player"]["familiar"] {
  const pos = deployedAt(save);
  if (!pos) return save.player.familiar;
  const now = save.player.familiar?.[pos] ?? 0;
  return { ...save.player.familiar, [pos]: Math.round(clamp(now + 10 + minutesShare * 22, 0, 100)) };
}

/** Your chance a complaint gets you back to your position (trust and form talk). */
export function complainChance(save: CareerSave) {
  const avg = recentAvg(save);
  return clamp(0.35 + (save.bars.trust - 55) * 0.01 + (avg - 6.6) * 0.25, 0.1, 0.85);
}

const recentAvg = (save: CareerSave) => {
  const played = (save.season?.matches ?? []).filter((m) => m.minutes && m.rating);
  return played.length ? played.reduce((a, m) => a + m.rating!, 0) / played.length : 6.5;
};

/** You told him you want your own position back. Once a season. */
export function complain(save: CareerSave): { save: CareerSave; ok: boolean } {
  const pos = deployedAt(save);
  const s = save.season;
  if (!pos || !s || save.deployed?.complained) return { save, ok: false };
  const ok = new Rng(hash(`${save.id}:${s.year}:${s.halvesPlayed}:complain`)).chance(complainChance(save));
  const b = save.bars;
  if (ok) return { save: { ...save, deployed: { year: s.year, pos: save.player.position, complained: true }, bars: { ...b, morale: Math.min(100, b.morale + 5), trust: Math.max(0, b.trust - 1) } }, ok };
  return { save: { ...save, deployed: { ...save.deployed!, complained: true }, bars: { ...b, trust: Math.max(0, b.trust - 5), morale: Math.max(0, b.morale - 3) } }, ok };
}

// ---------------------------------------------------------------------------
// Asking to switch for good
// ---------------------------------------------------------------------------

/** Positions you could ask to move to (not the keeper's gloves, not your own). */
export const switchTargets = (save: CareerSave) => (save.player.position === "GK" ? [] : (["CB", "LB", "RB", "DM", "CM", "AM", "LW", "RW", "ST"] as Position[]).filter((p) => p !== save.player.position));

/** Your chance the switch sticks: how your attributes suit it, how well you know it, his trust. */
export function switchChance(save: CareerSave, to: Position) {
  const fit = overall(save.player.attrs, to) - save.player.rating;
  const near = NEAR[save.player.position].includes(to);
  return clamp(0.32 + fit * 0.05 + (near ? 0.12 : -0.08) + learnedOf(save, to) * 0.003 + (save.bars.trust - 55) * 0.004, 0.08, 0.85);
}

/** Ask the manager: he tries you there in the coming half (decided after it). */
export function askToSwitch(save: CareerSave, to: Position): CareerSave {
  if (!save.season || save.trial || save.player.position === "GK" || to === save.player.position || save.season.halvesPlayed >= 2) return save;
  return { ...save, trial: { to, from: save.player.position, asked: true } };
}

/**
 * The switch worked. Most players stay about the same or lose a point or two
 * while they settle; some find their real position and grow. The ceiling can
 * move a little either way.
 */
export function settleSwitch(save: CareerSave, to: Position, rng: Rng): { player: CareerSave["player"]; delta: number; potDelta: number } {
  const p = save.player;
  const roll = rng.next();
  const delta = roll < 0.45 ? 0 : roll < 0.8 ? -rng.int(1, 2) : rng.int(1, 3);
  let attrs = p.attrs;
  if (delta) attrs = growAttrs(attrs, to, delta, rng);
  const pot = readPotential(p.p);
  const fit = overall(p.attrs, to) - p.rating;
  const potDelta = clamp(Math.round(rng.range(-2, 2.6) + fit * 0.3), -3, 4);
  return { player: { ...p, position: to, attrs, rating: overall(attrs, to), p: hidePotential(clamp(pot + potDelta, 40, 96)), familiar: { ...p.familiar, [p.position]: 70, [to]: 100 } }, delta, potDelta };
}
