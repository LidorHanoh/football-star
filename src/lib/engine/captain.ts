import { roleFor } from "./attrs";
import { teamStrength } from "./career";
import { hash } from "./people";
import { clamp, Rng } from "./rng";
import type { Bars, CareerSave, World } from "./types";

/**
 * The armband. A trusted, settled first-team player can be named captain at
 * the start of a season: a pay rise, more say in the dressing room, and the
 * captain's calls between matches. Lose the manager's trust (or your place)
 * and he gives it to someone else.
 */
export const CAPTAIN_RAISE = 0.1;
/** Every half with the armband: the squad follows you a little more. */
export const CAPTAIN_HALF: Partial<Bars> = { chemistry: 2, fans: 1 };

export const isCaptain = (s: CareerSave) => !!s.captain && !!s.contract && s.contract.clubId === s.captain.clubId && s.contract.level === "first" && !s.contract.parent;

/** First-team seasons you've finished at this club. */
export function seasonsAt(s: CareerSave, clubId: string) {
  return s.history.filter((h) => h.clubId === clubId && h.level === "first").length;
}

const roleOf = (s: CareerSave, world: World) => {
  const club = world.clubs.find((c) => c.id === s.contract?.clubId);
  return club && s.contract ? roleFor(s.player.rating, teamStrength(club, s.contract.level), s.bars.trust) : "bench";
};

/** Could you be captain here (before the coin is tossed)? */
export function captainMaterial(s: CareerSave, world: World) {
  const c = s.contract;
  if (!c || c.level !== "first" || c.parent || s.player.age < 21) return false;
  const role = roleOf(s, world);
  if (role !== "star" && role !== "starter") return false;
  const seasons = seasonsAt(s, c.clubId);
  return s.bars.trust >= 70 && s.bars.chemistry >= 45 && (seasons >= 1 || (role === "star" && s.player.age >= 25));
}

/** The chance he names you, from how long you've been here, your age and his trust. */
export function captainChance(s: CareerSave) {
  const seasons = s.contract ? seasonsAt(s, s.contract.clubId) : 0;
  return clamp(0.3 + seasons * 0.12 + (s.player.age >= 27 ? 0.15 : 0) + (s.bars.trust - 70) * 0.01 + (s.bars.chemistry - 50) * 0.004, 0.15, 0.9);
}

const askKey = (s: CareerSave) => `${s.contract?.clubId}:${s.season?.year}`;

/** At the start of a season: does the manager offer you the armband now? (Same answer after a reload.) */
export function captaincyOffer(s: CareerSave, world: World) {
  if (s.phase !== "season" || !s.season || s.season.halvesPlayed !== 0 || isCaptain(s) || s.captaincyAsked === askKey(s)) return false;
  // He promised it in his office last summer.
  if (s.armbandPromised && s.armbandPromised.clubId === s.contract?.clubId && s.armbandPromised.year === s.season.year && s.contract.level === "first" && !s.contract.parent) return true;
  if (!captainMaterial(s, world)) return false;
  return new Rng(hash(`${s.id}:${askKey(s)}:armband`)).chance(captainChance(s));
}

const bump = (bars: Bars, fx: Partial<Bars>) => {
  const out = { ...bars };
  for (const [k, v] of Object.entries(fx) as [keyof Bars, number][]) out[k] = Math.round(clamp((out[k] ?? 50) + v, 0, 100));
  return out;
};

/** Take the armband (a raise, the fans love it) or let a teammate have it. */
export function answerCaptaincy(s: CareerSave, yes: boolean): CareerSave {
  if (!s.contract || !s.season) return s;
  if (!yes) return { ...s, captaincyAsked: askKey(s), bars: bump(s.bars, { trust: -2, chemistry: 3 }) };
  return {
    ...s,
    captaincyAsked: askKey(s),
    captain: { clubId: s.contract.clubId, since: s.season.year },
    captainLost: undefined,
    contract: { ...s.contract, wage: Math.round(s.contract.wage * (1 + CAPTAIN_RAISE)) },
    bars: bump(s.bars, { trust: 5, fans: 4, morale: 8, chemistry: 3 }),
  };
}

/**
 * After every half: the captain's dressing room gets a little closer — unless
 * the manager stopped trusting you, or you lost your place. Then the armband goes.
 */
export function captainAfterHalf(s: CareerSave, world: World): CareerSave {
  if (!s.captain) return s;
  if (!isCaptain(s)) return { ...s, captain: undefined };
  const role = roleOf(s, world);
  if (s.bars.trust < 40 || role === "bench") return { ...s, captain: undefined, captainLost: `${s.captain.clubId}:${s.season?.year ?? 0}` };
  return { ...s, bars: bump(s.bars, CAPTAIN_HALF) };
}

/** Seasons wearing the armband so far (all clubs). */
export const captainYears = (s: CareerSave) => (s.captain && isCaptain(s) ? (s.season?.year ?? s.captain.since) - s.captain.since + 1 : 0);
