import { attrWeight, DEFAULT_KIT, makeAttrs, overall, roleFor, upgradePlayerFields } from "./attrs";
import { BALANCE } from "./balance";
import { negotiate, signingBonus } from "./negotiation";
import { withBody } from "./body";
import { hash, personName } from "./people";
import { clamp, newSeed, Rng } from "./rng";
import type { LoanPref } from "./types";
import type { Agent, Attrs, CareerSave, Contract, Level, Offer, Position, TriviaTopic, World, WorldClub } from "./types";

// ---------------------------------------------------------------------------
// Hidden potential: stored obfuscated, never shown.
// ---------------------------------------------------------------------------
const KEY = 0x5a17;
export const hidePotential = (p: number) => ((p * 131 + KEY) ^ 0x3c3c).toString(36);
export const readPotential = (s: string) => ((parseInt(s, 36) ^ 0x3c3c) - KEY) / 131;

// ---------------------------------------------------------------------------
// New career
// ---------------------------------------------------------------------------
export interface NewPlayerInput {
  name: string;
  /** Always Israel: the game is about an Israeli footballer. */
  nationality?: string;
  position: Position;
  foot: "right" | "left";
  kit?: number;
  face?: number;
  /** cm / kg */
  height?: number;
  weight?: number;
}

/** Every trivia topic: questions just come, nobody picks them. */
export const ALL_TOPICS: TriviaTopic[] = ["general", "cl", "top5", "israel"];

export function createCareer(input: NewPlayerInput, seed = newSeed()): CareerSave {
  const rng = new Rng(seed);
  const { potential, rating } = BALANCE.start;
  const pot = Math.round(clamp(potential.mean + rng.normal() * potential.sd, potential.min, potential.max));
  const start = rng.int(rating[0], rating[1]);
  const body = input.height && input.weight ? { h: input.height, w: input.weight } : null;
  const raw = makeAttrs(input.position, start, rng);
  // Your build shapes you from day one (a tall keeper, a quick little winger…).
  const attrs = body ? withBody(raw, input.position, body.h, body.w) : raw;
  const now = new Date().toISOString();
  return {
    version: 2,
    id: `c${seed.toString(36)}${Date.now().toString(36)}`,
    createdAt: now,
    updatedAt: now,
    rng: rng.state,
    phase: "offers",
    player: {
      name: input.name,
      nationality: input.nationality ?? "Israel",
      position: input.position,
      foot: input.foot,
      age: BALANCE.start.age,
      rating: overall(attrs, input.position),
      attrs,
      p: hidePotential(pot),
      trainingPoints: 2,
      kit: clamp(Math.round(input.kit ?? DEFAULT_KIT[input.position]), 1, 99),
      face: input.face ?? rng.int(1, 2 ** 30),
      ...(body ? { height: body.h, weight: body.w } : {}),
    },
    bars: { ...BALANCE.start.bars },
    contract: null,
    agent: null,
    offers: [],
    agentsOnOffer: [],
    season: null,
    history: [],
    talks: {},
    trivia: { topics: ALL_TOPICS, seen: [], right: 0, asked: 0 },
    wallet: { balance: 0, earned: 0 },
    items: [],
  };
}

// ---------------------------------------------------------------------------
// Wages
// ---------------------------------------------------------------------------
export const roundWage = (w: number) => (w >= 10_000 ? Math.round(w / 500) * 500 : w >= 1_000 ? Math.round(w / 50) * 50 : Math.round(w / 10) * 10);

export function youthWage(club: WorldClub, rng: Rng) {
  const o = BALANCE.offers;
  return roundWage(o.youthWageBase * Math.pow(o.youthWageGrowth, club.reputation) * rng.range(0.85, 1.15));
}

/**
 * Young players earn far less than established ones at the same level: an
 * 18-year-old on his first pro deal gets a fraction of what a 25-year-old
 * regular does. A strong season speeds it up a little.
 */
export const youngPay = (age: number, strong = false) => Math.min(1, ([0.28, 0.28, 0.28, 0.36, 0.48, 0.62, 0.78, 0.9][age - 16] ?? (age < 16 ? 0.28 : 1)) * (strong ? 1.2 : 1));

export function seniorWage(club: WorldClub, rating: number, rng: Rng) {
  const o = BALANCE.offers;
  return roundWage(o.seniorWageBase * Math.pow(o.seniorWageGrowth, club.reputation) * Math.pow(1.12, rating - 60) * rng.range(0.85, 1.15));
}

// ---------------------------------------------------------------------------
// Start offers: three Israeli clubs — a big academy, a mid club and a small
// club that puts you straight into its first team. A rare talent (hidden
// potential) can instead hear from an academy abroad; nobody tells you why.
// ---------------------------------------------------------------------------
export function startOffers(save: CareerSave, world: World, leagueKey?: string | string[]): CareerSave {
  const rng = new Rng(save.rng);
  // The country you start in: Israel (tests may pass another country's leagues).
  const first = Array.isArray(leagueKey) ? leagueKey[0] : leagueKey;
  const country = (first && world.leagues.find((l) => l.key === first)?.country) || "Israel";
  const israel = world.leagues.filter((l) => l.country === country).sort((a, b) => a.tier - b.tier);
  const clubsOf = (k: string | undefined) => world.clubs.filter((c) => c.leagueKey === k).sort((a, b) => b.reputation - a.reputation);
  const used = new Set<string>();
  const pick = (...lists: WorldClub[][]) => {
    for (const list of lists) {
      const pool = list.filter((c) => !used.has(c.id));
      if (pool.length) {
        const c = rng.pick(pool);
        used.add(c.id);
        return c;
      }
    }
    return null;
  };
  const top = clubsOf(israel[0]?.key);
  const third = Math.max(1, Math.floor(top.length / 3));
  const rating = save.player.rating;
  const pot = readPotential(save.player.p);
  // Amateur clubs (3rd tier and below) have no academy: you go straight into the first team.
  const amateur = (club: WorldClub) => (world.leagues.find((l) => l.key === club.leagueKey)?.tier ?? 1) >= 3;
  const make = (club: WorldClub | null, tag: Offer["tag"], trust: number): Offer | null => {
    if (!club) return null;
    const level = amateur(club) ? "first" : "youth";
    return {
      id: `o${club.id.slice(0, 8)}${rng.int(0, 9999)}`,
      clubId: club.id,
      level,
      years: level === "first" ? rng.int(1, 2) : rng.int(BALANCE.offers.youthYears[0], BALANCE.offers.youthYears[1]),
      wage: level === "first" ? seniorWage(club, rating, rng) : youthWage(club, rng),
      trust,
      tag,
      role: offerRole(rating, club, level, trust),
    };
  };
  const lower = [...clubsOf(israel[2]?.key), ...clubsOf(israel[3]?.key)];
  const offers: (Offer | null)[] = [
    make(pick(top.slice(0, third)), "big", 40),
    make(pick(top.slice(third), clubsOf(israel[1]?.key)), "steady", 52),
    make(pick(lower, clubsOf(israel[1]?.key)), "fast", 62),
  ];
  // A special talent: scouts from abroad heard about you (an academy in a strong league).
  if (pot >= 85 && rng.chance(0.25 + (pot - 85) * 0.06)) {
    const abroad = world.clubs.filter((c) => world.leagues.find((l) => l.key === c.leagueKey && l.country !== country && l.tier === 1 && l.strength >= 72) && c.reputation >= 55);
    const club = pick(abroad);
    if (club) offers[1] = make(club, "talent", 36);
  }
  return { ...save, rng: rng.state, offers: offers.filter((o): o is Offer => !!o).slice(0, BALANCE.offers.count) };
}

// ---------------------------------------------------------------------------
// "Ask for more": a medium ask (your agent talks if you have one). See negotiation.ts.
// ---------------------------------------------------------------------------
export function askForMore(save: CareerSave, offerId: string): { save: CareerSave; won: boolean; offer: Offer } {
  const { save: next, result } = negotiate(save, offerId, "medium", !!save.agent);
  const before = save.offers.find((o) => o.id === offerId)!;
  return { save: next, won: !!result?.won, offer: result?.after ?? before };
}

// ---------------------------------------------------------------------------
// Agents (fictional people). Better agents cost a bigger cut but bring better offers.
// ---------------------------------------------------------------------------

/**
 * Best agent quality (1..5) that will work with you: they want a good rating
 * AND a name people know (fans). A young player only gets 1★ agents.
 */
export const agentTierFor = (rating: number, fans = 0) => [5, 4, 3, 2, 1].find((q) => rating >= BALANCE.agents.unlockRating[q] && fans >= BALANCE.agents.unlockFans[q])!;
export const agentUnlockFans = (quality: number) => BALANCE.agents.unlockFans[quality];
export const agentUnlockRating = (quality: number) => BALANCE.agents.unlockRating[quality];

/** A better agent than the current one now wants to represent you. */
export const betterAgentAvailable = (save: CareerSave) => agentTierFor(save.player.rating, save.bars.fans) > (save.agent?.quality ?? 1);

export function rollAgents(save: CareerSave): CareerSave {
  const rng = new Rng(save.rng);
  const qualities = [1, 2, 3, 4, 5];
  const agentsOnOffer: Agent[] = qualities.map((quality) => {
    const [lo, hi] = BALANCE.agents.commission[quality];
    const face = rng.int(1, 2 ** 30);
    return { id: `a${quality}${rng.int(100, 999)}`, name: personName(face, save.player.nationality === "Israel" && rng.chance(0.7)), face, quality, commission: rng.int(lo, hi) };
  });
  return { ...save, rng: rng.state, agentsOnOffer };
}

export function hireAgent(save: CareerSave, agentId: string | null): CareerSave {
  const agent = agentId ? (save.agentsOnOffer.find((a) => a.id === agentId && a.quality <= agentTierFor(save.player.rating, save.bars.fans)) ?? null) : null;
  return { ...save, agent, phase: save.contract ? "season" : save.phase };
}

/** At the end of a season: switch to a better agent who now wants you (or keep yours). Doesn't change the phase. */
export function switchAgent(save: CareerSave, agentId: string | null): CareerSave {
  const agent = agentId ? save.agentsOnOffer.find((a) => a.id === agentId && a.quality <= agentTierFor(save.player.rating, save.bars.fans)) : undefined;
  return { ...save, agent: agent ?? save.agent, talks: { ...save.talks, newAgent: agent ? agent.id : "kept" } };
}

/** Wage after the agent's commission. */
export const netWage = (wage: number, agent: Agent | null) => Math.round(wage * (1 - (agent?.commission ?? 0) / 100));

// ---------------------------------------------------------------------------
// Signing
// ---------------------------------------------------------------------------
export const SEASON_START_YEAR = 2026;

export function signOffer(save: CareerSave, offerId: string, world: World): CareerSave {
  const signed = signOfferRaw(save, offerId, world);
  return signed.phase === "agent" && !signed.agentsOnOffer.length ? rollAgents(signed) : signed;
}

function signOfferRaw(save: CareerSave, offerId: string, world: World): CareerSave {
  const offer = save.offers.find((o) => o.id === offerId);
  if (!offer) return save;
  const year = save.season ? save.season.year + (save.season.halvesPlayed === 2 ? 1 : 0) : SEASON_START_YEAR;
  const contract = contractFor(offer, year);
  const club = world.clubs.find((c) => c.id === contract.clubId)!;
  const bonus = signingBonus(offer, save.agent);
  return {
    ...save,
    ...(bonus ? { wallet: { balance: (save.wallet?.balance ?? 0) + bonus, earned: (save.wallet?.earned ?? 0) + bonus } } : {}),
    contract,
    bars: { ...save.bars, trust: offer.trust },
    offers: [],
    phase: save.agent || save.history.length ? "season" : "agent",
    season: newSeason(year, club.leagueKey),
    signed: { clubId: offer.clubId, level: offer.level, wage: offer.wage, years: offer.years, role: offer.role, tag: offer.tag, year, ...(offer.loan ? { loanClubId: offer.loan.clubId } : {}) },
  };
}

/** The contract an offer turns into. A loan deal: you play at the loan club, owned by the other. */
export function contractFor(offer: Offer, year: number): Contract {
  const own = { clubId: offer.clubId, level: offer.level, wage: offer.wage, until: year + offer.years - 1 };
  if (!offer.loan) return own;
  return { clubId: offer.loan.clubId, level: "first", wage: offer.wage, until: year + offer.loan.years - 1, parent: { clubId: offer.clubId, level: offer.level, until: own.until } };
}

/**
 * A club that will play you every week on loan: same country, a division or
 * two down, a team around your level.
 */
export function loanClubFor(world: World, ownerId: string, rating: number, rng: Rng): WorldClub | null {
  return loanClubsFor(world, ownerId, rating, rng, 1)[0] ?? null;
}

/**
 * Different clubs that want you on loan, each a different kind of move: one
 * where you'd start every week, one a step closer to your level where you'd
 * have to fight for it, and (for a player who stands out) one abroad.
 */
export function loanClubsFor(world: World, ownerId: string, rating: number, rng: Rng, n: number, abroad = false, pref?: LoanPref): WorldClub[] {
  const owner = world.clubs.find((c) => c.id === ownerId);
  const league = world.leagues.find((l) => l.key === owner?.leagueKey);
  if (!owner || !league) return [];
  const tierOf = (key: string) => world.leagues.find((l) => l.key === key)?.tier ?? 1;
  const countryOf = (key: string) => world.leagues.find((l) => l.key === key)?.country;
  const home = world.clubs.filter((c) => c.id !== ownerId && countryOf(c.leagueKey) === league.country && tierOf(c.leagueKey) >= league.tier && c.teamRating < owner.teamRating - 2);
  const near = (target: number) => (c: WorldClub) => Math.abs(c.teamRating - target);
  const out: WorldClub[] = [];
  const take = (pool: WorldClub[], target: number) => {
    const options = pool.filter((c) => !out.includes(c)).sort((a, b) => near(target)(a) - near(target)(b)).slice(0, 4);
    if (options.length) out.push(rng.pick(options));
  };
  const foreign = abroad ? world.clubs.filter((c) => countryOf(c.leagueKey) !== league.country && c.teamRating < owner.teamRating + 4 && Math.abs(c.teamRating - rating) <= 4) : [];
  // What you asked the manager for comes first (and twice).
  const plan: [WorldClub[], number][] =
    pref === "stretch" ? [[home, rating + 2], [home, rating + 3], [home, rating - 2]] : pref === "abroad" && foreign.length ? [[foreign, rating], [foreign, rating - 2], [home, rating - 2]] : pref === "start" ? [[home, rating - 2], [home, rating - 4], [home, rating + 2]] : [[home, rating - 2], [home, rating + 2], [foreign.length ? foreign : home, rating]];
  for (const [pool, target] of plan.slice(0, n)) take(pool, target);
  return out;
}

// ---------------------------------------------------------------------------
// How good a club is (stars) and where it finished last season.
// ---------------------------------------------------------------------------
/** 0.5..5 stars from the team's level (Liga Bet ≈ ½, Ligat Ha'Al 2–3, the giants 5). */
export const clubStars = (club: WorldClub) => Math.round(clamp((club.teamRating - 40) / 9, 0.5, 5) * 2) / 2;

/** Last season's final position: the league's pecking order with a bit of luck (the same every time). */
export function lastSeasonPlace(world: World, club: WorldClub, seasonYear: number) {
  const league = world.clubs.filter((c) => c.leagueKey === club.leagueKey);
  const score = (c: WorldClub) => c.teamRating + new Rng(hash(`${c.id}:${seasonYear - 1}:finish`)).normal() * 2.2;
  const order = [...league].sort((a, b) => score(b) - score(a));
  return { pos: order.findIndex((c) => c.id === club.id) + 1, of: league.length };
}

export function newSeason(year: number, leagueKey: string) {
  return { year, leagueKey, halvesPlayed: 0 as const, matches: [], table: [], highlights: [] };
}

// ---------------------------------------------------------------------------
// Squad role and strength of the team you'd play in
// ---------------------------------------------------------------------------
/** The youth team is about 12 points weaker than the first team. */
export const teamStrength = (club: WorldClub, level: Level) => (level === "youth" ? club.teamRating - 12 : club.teamRating);

export const offerRole = (rating: number, club: WorldClub, level: Level, trust: number) => roleFor(rating, teamStrength(club, level), trust);

// ---------------------------------------------------------------------------
// Training: spend points on attributes.
// ---------------------------------------------------------------------------
export function canTrain(save: CareerSave, k: keyof Attrs) {
  const p = save.player;
  return p.trainingPoints > 0 && p.attrs[k] < 99;
}

/** One point = +1, but past your natural ceiling every point gives less (points never get stuck). */
export function trainingGain(save: CareerSave) {
  const over = save.player.rating - readPotential(save.player.p);
  return over < 0 ? 1 : over < 3 ? 0.7 : over < 6 ? 0.45 : 0.3;
}

export function train(save: CareerSave, k: keyof Attrs): CareerSave {
  if (!canTrain(save, k)) return save;
  const p = save.player;
  const attrs = { ...p.attrs, [k]: Math.min(99, Math.round((p.attrs[k] + trainingGain(save)) * 10) / 10) };
  return {
    ...save,
    player: { ...p, attrs, rating: overall(attrs, p.position), trainingPoints: p.trainingPoints - 1 },
    bars: { ...save.bars, training: Math.min(100, save.bars.training + 2) },
  };
}

export { attrWeight };

// ---------------------------------------------------------------------------
// Old saves → current shape.
// ---------------------------------------------------------------------------
export function migrateSave(save: CareerSave): CareerSave {
  return fillNew(migrateV1(save));
}

/** Fields added later (morale, money, trivia for everyone). */
function fillNew(save: CareerSave): CareerSave {
  return {
    ...save,
    bars: { ...save.bars, chemistry: save.bars.chemistry ?? 50, morale: save.bars.morale ?? 55 },
    trivia: save.trivia?.topics.length ? save.trivia : { seen: [], right: 0, asked: 0, ...save.trivia, topics: ALL_TOPICS },
    wallet: save.wallet ?? { balance: 0, earned: 0 },
    items: save.items ?? [],
  };
}

function migrateV1(save: CareerSave): CareerSave {
  if ((save as { version: number }).version === 2) return save;
  const seed = hash(save.id);
  const player = upgradePlayerFields(save.player, seed);
  const rating = overall(player.attrs, player.position);
  return {
    ...save,
    version: 2,
    player: { ...player, rating },
    agent: save.agent ? { ...save.agent, face: save.agent.face ?? hash(save.agent.id) } : null,
    agentsOnOffer: save.agentsOnOffer.map((a) => ({ ...a, face: a.face ?? hash(a.id) })),
    offers: save.offers.map((o) => ({ ...o, role: o.role ?? "rotation" })),
  };
}
