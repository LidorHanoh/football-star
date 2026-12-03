import type { Rng } from "../rng";
import type { World, WorldClub } from "../types";

/**
 * Promotion and relegation. The world file is static, so each career keeps
 * its own list of clubs that have moved league (`moves`: club id → league),
 * and every engine call sees the world through it.
 */
export type Moves = Record<string, string>;

/** League ladders, top first, and how many clubs swap between each pair. */
const LADDERS: { keys: string[]; swaps: number[] }[] = [
  { keys: ["isr", "isr2", "isr3", "isr4"], swaps: [2, 2, 2] },
  { keys: ["eng1", "eng2"], swaps: [3] },
];

function ladderOf(leagueKey: string) {
  for (const l of LADDERS) {
    const i = l.keys.indexOf(leagueKey);
    if (i >= 0) return { ...l, i };
  }
  return null;
}

/** How many clubs go up from / down out of this league (0 when it can't happen). */
export function zones(leagueKey: string): { up: number; down: number } {
  const l = ladderOf(leagueKey);
  if (!l) return { up: 0, down: 0 };
  return { up: l.i > 0 ? l.swaps[l.i - 1] : 0, down: l.i < l.keys.length - 1 ? l.swaps[l.i] : 0 };
}

/** The league a club started in (its squad file lives there). */
export const homeLeague = (c: WorldClub) => c.homeLeague ?? c.leagueKey;

const memo = new WeakMap<World, Map<string, World>>();
/** The world with this career's league moves applied (safe to call on an already-moved world). */
export function leagueWorld(world: World, moves: Moves | undefined): World {
  const key = JSON.stringify(moves ?? {});
  let byKey = memo.get(world);
  const hit = byKey?.get(key);
  if (hit) return hit;
  let changed = false;
  const clubs = world.clubs.map((c) => {
    const home = homeLeague(c);
    const now = moves?.[c.id] ?? home;
    if (now === c.leagueKey && (now !== home) === !!c.homeLeague) return c;
    changed = true;
    if (now === home) {
      const { homeLeague: _h, ...rest } = c;
      void _h;
      return { ...rest, leagueKey: home };
    }
    return { ...c, leagueKey: now, homeLeague: home };
  });
  const out = changed ? { ...world, clubs } : world;
  if (!byKey) memo.set(world, (byKey = new Map()));
  byKey.set(key, out);
  return out;
}

/**
 * End of season on your ladder: your league's real final order, the others
 * simulated (strength plus luck). Returns the new moves.
 */
export function promoteRelegate(world: World, moves: Moves | undefined, ownLeague: string, ownOrder: string[], rng: Rng): Moves {
  const lad = ladderOf(ownLeague);
  if (!lad) return moves ?? {};
  const present = lad.keys.map((k) => world.clubs.some((c) => c.leagueKey === k));
  const order = lad.keys.map((k) =>
    k === ownLeague
      ? ownOrder
      : world.clubs
          .filter((c) => c.leagueKey === k)
          .map((c) => ({ id: c.id, k: c.teamRating + rng.normal() * 4 }))
          .sort((a, b) => b.k - a.k)
          .map((x) => x.id),
  );
  const next: Moves = { ...(moves ?? {}) };
  lad.swaps.forEach((n, i) => {
    if (!present[i] || !present[i + 1]) return;
    for (const id of order[i].slice(-n)) next[id] = lad.keys[i + 1];
    for (const id of order[i + 1].slice(0, n)) next[id] = lad.keys[i];
  });
  // Back where it started = no move.
  for (const id of Object.keys(next)) {
    const c = world.clubs.find((x) => x.id === id);
    if (!c || homeLeague(c) === next[id]) delete next[id];
  }
  return next;
}

/** Tiers above (+) or below (−) the club's home league: budgets follow the division. */
export function tierShift(world: World, club: WorldClub) {
  const tier = (k: string) => world.leagues.find((l) => l.key === k)?.tier ?? 1;
  return tier(homeLeague(club)) - tier(club.leagueKey);
}

const deltaMemo = new WeakMap<World, Map<string, World>>();
/**
 * The world as this career sees it: league moves, plus how much stronger or
 * weaker each club got from its transfers. Safe to call more than once.
 */
export function careerWorld(world: World, save: { moves?: Moves; world?: { delta?: Record<string, number> } } | null | undefined): World {
  const moved = leagueWorld(world, save?.moves);
  const delta = save?.world?.delta;
  if (!delta || !Object.keys(delta).length) return moved;
  const key = JSON.stringify(delta);
  let byKey = deltaMemo.get(moved);
  const hit = byKey?.get(key);
  if (hit) return hit;
  const out = {
    ...moved,
    clubs: moved.clubs.map((c) => {
      const d = delta[c.id];
      if (!d) return c;
      const base = c.baseRating ?? c.teamRating;
      return { ...c, baseRating: base, teamRating: Math.round((base + d) * 10) / 10 };
    }),
  };
  if (!byKey) deltaMemo.set(moved, (byKey = new Map()));
  byKey.set(key, out);
  return out;
}
