import { BALANCE } from "./balance";
import { contractFor, offerRole, roundWage, seniorWage, youngPay } from "./career";
import { signingBonus } from "./negotiation";
import { canStepTo } from "./lower-leagues";
import { hash } from "./people";
import { clamp, Rng } from "./rng";
import { simulatedTable } from "./season";
import { transferFee } from "./season-end";
import type { CareerSave, Offer, World, WorldClub } from "./types";

/**
 * Dinner with another club's director (the agent's idea) can turn into a
 * surprise: they slide a contract across the table — they want to steal you
 * mid-season. From a first-half dinner the move can happen in the winter
 * window; from a second-half dinner they come back with it in the summer.
 *
 * In the winter window you can sign and move now (you're cup-tied for the
 * rest of the season), use the offer to squeeze a raise out of your club,
 * or turn it down and stay loyal.
 */
export interface Hijack {
  offer: Offer;
  half: 1 | 2;
}

const countryOf = (world: World, c: WorldClub) => world.leagues.find((l) => l.key === c.leagueKey)?.country;

/** Will the dinner end with an offer? Decided by a seed, so a reload gives the same answer. */
export function dinnerHijack(save: CareerSave, world: World, half: number): Offer | null {
  const contract = save.contract;
  if (!contract || contract.level !== "first" || contract.parent || !save.season) return null;
  const mine = world.clubs.find((c) => c.id === contract.clubId);
  if (!mine) return null;
  const rng = new Rng(hash(`${save.id}:${save.season.year}:${half}:hijack`));
  const rating = save.player.rating;
  const q = save.agent?.quality ?? 0;
  // Better than your team, famous, with a good agent: more clubs want to steal you.
  const chance = clamp(0.3 + (rating - mine.teamRating) * 0.04 + save.bars.fans / 250 + q * 0.04, 0.2, 0.75);
  if (!rng.chance(chance)) return null;
  const top = Math.max(mine.teamRating, rating) + 5;
  const pool = world.clubs.filter((c) => c.id !== mine.id && c.teamRating >= mine.teamRating - 1 && c.teamRating <= top && canStepTo(world, mine, c));
  if (!pool.length) return null;
  const home = countryOf(world, mine);
  const weighted = pool.flatMap((c) => (countryOf(world, c) === home ? [c, c, c, c] : rating >= mine.teamRating + 3 ? [c] : []));
  if (!weighted.length) return null;
  const club = rng.pick(weighted);
  // They pay over the odds to tempt you away.
  const wage = roundWage(seniorWage(club, rating, rng) * youngPay(save.player.age) * 1.3 * BALANCE.agents.wageBoost[q]);
  const trust = clamp(Math.round(55 + (rating - club.teamRating) * 3), 35, 85);
  return { id: `h${club.id.slice(0, 6)}${rng.int(100, 999)}`, clubId: club.id, level: "first", years: rng.int(3, 4), wage, trust, tag: "transfer", role: offerRole(rating, club, "first", trust) };
}

/** The winter window is open: a first-half offer waiting for your answer. */
export const winterOffer = (save: CareerSave) => (save.hijack?.half === 1 && save.phase === "season" && save.season?.halvesPlayed === 1 ? save.hijack.offer : null);

/** Sign now: the second half is with your new club (cup and Europe are over for you this season). */
export function acceptHijack(save: CareerSave, world: World): CareerSave {
  const offer = winterOffer(save);
  if (!offer || !save.season || !save.contract) return save;
  const club = world.clubs.find((c) => c.id === offer.clubId)!;
  const season = save.season;
  const rng = new Rng(hash(`${save.id}:${season.year}:winter`));
  // Another league: its table so far (the first half was played without you).
  const table = club.leagueKey === season.leagueKey ? season.table : simulatedTable(world, club.leagueKey, rng);
  const bonus = signingBonus(offer, save.agent);
  const fee = transferFee(save, world, club.id, { winter: true });
  return {
    ...save,
    transfers: [...(save.transfers ?? []), { year: season.year, from: save.contract.clubId, to: club.id, fee }],
    contract: contractFor(offer, season.year),
    bars: { ...save.bars, trust: offer.trust, chemistry: 35 },
    season: { ...season, leagueKey: club.leagueKey, table, europe: null, cupTied: true, movedFrom: save.contract.clubId },
    ...(bonus ? { wallet: { balance: (save.wallet?.balance ?? 0) + bonus, earned: (save.wallet?.earned ?? 0) + bonus } } : {}),
    hijack: null,
  };
}

/** Turn them down: your club and the fans love the loyalty. */
export function declineHijack(save: CareerSave): CareerSave {
  if (!winterOffer(save)) return save;
  const bars = { ...save.bars, trust: Math.min(100, save.bars.trust + 6), fans: Math.min(100, save.bars.fans + 5), morale: Math.min(100, save.bars.morale + 3) };
  return { ...save, bars, hijack: null };
}

/** Chance your club gives in when you wave the offer at them (your agent does the talking if you have one). */
export const leverageChance = (save: CareerSave) => clamp(0.3 + (save.agent?.quality ?? 0) * 0.1, 0.3, 0.8);

/** Use the offer to get a raise where you are. It works — or the manager takes it badly. */
export function leverageHijack(save: CareerSave): { save: CareerSave; won: boolean } {
  if (!winterOffer(save) || !save.contract || !save.season) return { save, won: false };
  const won = new Rng(hash(`${save.id}:${save.season.year}:leverage`)).chance(leverageChance(save));
  const bars = { ...save.bars, trust: clamp(save.bars.trust + (won ? -2 : -9), 0, 100) };
  const contract = won ? { ...save.contract, wage: roundWage(save.contract.wage * 1.2), until: Math.max(save.contract.until, save.season.year + 2) } : save.contract;
  return { save: { ...save, bars, contract, hijack: null }, won };
}
