import { awardsWon, leagueLeaders } from "./awards";
import { BALANCE } from "./balance";
import { bodyClock } from "./body";
import { canStepTo, tierOfClub } from "./lower-leagues";
import { isLeague, runOf } from "./competitions";
import { intlTotals } from "./international";
import { contractFor, loanClubFor, loanClubsFor, netWage, newSeason, offerRole, readPotential, roundWage, seniorWage, youngPay, youthWage } from "./career";
import { signingBonus } from "./negotiation";
import { askedForLoan, askedToLeave } from "./office";
import { archRival } from "./derby";
import { hash } from "./people";
import { madeTeams } from "./teams";
import { marketValue } from "./value";
import { homeMorale } from "./shop";
import { clamp, Rng } from "./rng";
import { sortTable } from "./season";
import { seasonTrophies, sumMatchStats } from "./stats";
import type { Tournament } from "./international";
import type { CareerSave, MatchResult, Offer, SeasonSummary, TransferFee, World, WorldClub } from "./types";

export function seasonSummary(save: CareerSave): SeasonSummary {
  const s = save.season!;
  const played = s.matches.filter((m) => m.minutes);
  const ratings = played.map((m) => m.rating!).filter(Boolean);
  const pos = sortTable(s.table).findIndex((r) => r.clubId === save.contract!.clubId);
  const { total, apps: statApps } = sumMatchStats(s.matches);
  const goals = s.matches.reduce((t, m) => t + m.goals, 0);
  const assists = s.matches.reduce((t, m) => t + m.assists, 0);
  const avgRating = ratings.length ? Math.round((ratings.reduce((t, r) => t + r, 0) / ratings.length) * 100) / 100 : null;
  const leaguePosition = pos >= 0 ? pos + 1 : null;
  const level = save.contract!.level;
  const league = s.matches.filter(isLeague);
  const cup = runOf(s.matches, "cup");
  const euro = s.europe ? runOf(s.matches, s.europe.comp) : null;
  const trophies = seasonTrophies({ level, leaguePosition, matches: league, awards: awardsWon(leagueLeaders(save)) });
  if (cup.won) trophies.unshift("cup");
  if (euro?.won && s.europe) trophies.unshift(s.europe.comp);
  const tour = s.tournament;
  if (tour?.won && tour.picked) trophies.unshift(tour.comp);
  if (s.ballon?.place === 1) trophies.unshift("ballonDor");
  return {
    year: s.year,
    clubId: save.contract!.clubId,
    level,
    apps: played.length,
    goals,
    assists,
    avgRating,
    ratingEnd: save.player.rating,
    leaguePosition,
    stats: total,
    statApps,
    trophies,
    qualified: level === "first" ? (s.qualified ?? null) : null,
    cup: cup.last && cup.last !== "league" ? cup.last : null,
    europe: s.europe && euro?.last ? { comp: s.europe.comp, last: euro.last } : null,
    intl: intlTotals(s.intl, tour),
    ...(save.contract!.parent ? { loanFrom: save.contract!.parent.clubId } : {}),
    tournament: tour?.qualified ? { comp: tour.comp, last: tour.last, won: tour.won, picked: tour.picked } : null,
    earned: netWage(save.contract!.wage, save.agent) * 52,
    ...(s.movedFrom ? { movedFrom: s.movedFrom } : {}),
    position: save.player.position,
    clGoals: s.matches.reduce((t, m) => t + (m.comp === "cl" ? m.goals : 0), 0),
    cards: { yellow: s.matches.filter((m) => m.yellow).length, red: s.matches.filter((m) => m.red).length },
    ...(s.ballon?.place && s.ballon.place <= 10 ? { ballon: s.ballon.place } : {}),
    ...recordNumbers(s.matches, tour),
  };
}

/** The numbers the records need from a season's matches. */
export function recordNumbers(matches: MatchResult[], tour?: Tournament | null) {
  const cl = matches.filter((m) => m.comp === "cl");
  let run = 0;
  let streak = 0;
  for (const m of matches.filter(isLeague)) {
    if (!m.minutes) continue;
    run = m.goals > 0 ? run + 1 : 0;
    streak = Math.max(streak, run);
  }
  return {
    hatTricks: matches.filter((m) => m.goals >= 3).length + (tour?.picked ? tour.matches.filter((m) => m.goals >= 3).length : 0),
    derbyGoals: matches.reduce((t, m) => t + (m.derby ? m.goals : 0), 0),
    streak,
    clBest: cl.reduce((t, m) => Math.max(t, m.goals), 0),
    clApps: cl.filter((m) => m.minutes).length,
    clAssists: cl.reduce((t, m) => t + m.assists, 0),
    wcGoals: tour?.picked && tour.comp === "wc" ? tour.matches.reduce((t, m) => t + m.goals, 0) : 0,
  };
}

/**
 * What a club pays to take you while you're under contract: your market value,
 * more when they're desperate (the arch-rival, a winter raid). Free when your deal is up.
 */
export function transferFee(save: CareerSave, world: World, toClubId: string, opts: { winter?: boolean; rival?: boolean } = {}) {
  const c = save.contract;
  const year = save.season?.year ?? 0;
  if (!c || c.clubId === toClubId) return 0;
  const owner = c.parent && c.parent.until >= year + (opts.winter ? 0 : 1) ? c.parent.clubId : c.clubId;
  const until = c.parent ? c.parent.until : c.until;
  if (owner === toClubId) return 0;
  if (until < year + (opts.winter ? 0 : 1)) return 0;
  if (c.level === "youth") return Math.round(marketValue(save, world) * 0.5 / 1e4) * 1e4;
  const years = until - year;
  const premium = (opts.rival ? 1.3 : 1) * (opts.winter ? 1.2 : 1) * (1 + Math.min(0.25, Math.max(0, years - 1) * 0.08));
  const v = marketValue(save, world) * premium;
  const step = v >= 1e7 ? 5e5 : v >= 1e6 ? 1e5 : 1e4;
  return Math.round(v / step) * step;
}

// ---------------------------------------------------------------------------
// Talk with the agent: renewal (or not) + offers based on this season
// ---------------------------------------------------------------------------
export interface AgentReport {
  contractExpired: boolean;
  renewal: Offer | null;
  /** Club let you go (contract ended and they don't need you, or too old for the youth team). */
  released: boolean;
  offers: Offer[];
  /** Your loan is over: you go back to the club that owns you (unless you sign elsewhere). */
  loanOver?: boolean;
}

/** A season that makes people talk. */
const strongSeason = (save: CareerSave) => {
  const s = seasonSummary(save);
  return (s.avgRating ?? 0) >= 7 || s.goals + s.assists >= 12;
};

function clubOf(world: World, id: string) {
  return world.clubs.find((c) => c.id === id)!;
}

export function agentReport(save: CareerSave, world: World): { save: CareerSave; report: AgentReport } {
  const rng = new Rng(save.rng);
  const summary = seasonSummary(save);
  const contract = save.contract!;
  const myClub = clubOf(world, contract.clubId);
  const rating = save.player.rating;
  const nextAge = save.player.age + 1;
  const loanOver = !!contract.parent && contract.until <= summary.year;
  // Back from loan: the contract that counts is the one with the owning club.
  const contractExpired = loanOver ? contract.parent!.until <= summary.year : contract.until <= summary.year;
  const tooOldForYouth = contract.level === "youth" && nextAge >= 19;

  // Does the club want you?
  const valued = rating >= myClub.teamRating - (contract.level === "youth" ? 10 : 5) && save.bars.trust >= 35;
  let renewal: Offer | null = null;
  let released = false;
  if ((contractExpired || tooOldForYouth) && !contract.parent) {
    if (valued || (contract.level === "youth" && !tooOldForYouth && save.bars.trust >= 45)) {
      const level = tooOldForYouth || rating >= myClub.teamRating - 8 ? "first" : contract.level;
      renewal = {
        id: `r${rng.int(1000, 9999)}`,
        clubId: myClub.id,
        level,
        years: rng.int(2, 4),
        wage: roundWage((level === "first" ? seniorWage(myClub, rating, rng) * youngPay(nextAge, strongSeason(save)) : youthWage(myClub, rng)) * BALANCE.agents.wageBoost[save.agent?.quality ?? 0]),
        trust: clamp(save.bars.trust + 5, 0, 100),
        tag: "renew",
        role: offerRole(rating, myClub, level, clamp(save.bars.trust + 5, 0, 100)),
      };
    } else released = true;
  }

  // Offers from other clubs, from any league in the world: whoever fits your
  // level. Never more than three on the table (a renewal counts as one).
  const q = save.agent?.quality ?? 0;
  const reach = BALANCE.agents.reputationReach[q];
  const countryOf = (key: string) => world.leagues.find((l) => l.key === key)?.country;
  const myCountry = countryOf(myClub.leagueKey);
  const strong = strongSeason(save);
  const pot = readPotential(save.player.p);
  // Abroad only notices you when you stand out: better than the usual player
  // at home, or a young player clearly on the rise. Everyone else hears from
  // clubs in his own country.
  const homeTop = world.clubs.filter((c) => countryOf(c.leagueKey) === myCountry).map((c) => c.teamRating).sort((a, b) => b - a);
  const homeBar = homeTop.length ? homeTop[Math.min(homeTop.length - 1, 5)] : 0;
  const rising = nextAge <= 22 && rating - (save.history.at(-1)?.ratingEnd ?? rating - 3) >= 3 && pot >= rating + 10;
  const standsOut = rating >= homeBar - 1 || (rising && strong && rating >= homeBar - 7) || (contract.level === "first" && countryOf(myClub.leagueKey) !== "Israel" && myCountry !== "Israel");
  // A young player with a big future gets looked at above his current level.
  const promise = nextAge <= 22 ? clamp((pot - rating - 8) / 4, 0, 3) : 0;
  const ceiling = rating + 1 + (strong ? 2 : 0) + reach / 6 + promise;
  // Even a player who stands out mostly hears from home; only one better than the best at home gets a table full of foreign offers.
  const maxAbroad = !standsOut ? 0 : rating >= (homeTop[0] ?? 0) + 1 ? 3 : 1;
  // The lower divisions: one division up at a time (two after a season that tore the league apart).
  const dominant = (summary.avgRating ?? 0) >= 7.3 && rating >= myClub.teamRating + 6 && summary.apps >= 10;
  const scouted = new Set(save.season?.scouts ?? []);
  const fits = (c: WorldClub) => c.id !== myClub.id && c.teamRating <= ceiling && c.teamRating >= rating - 9 && (standsOut || countryOf(c.leagueKey) === myCountry) && canStepTo(world, myClub, c, dominant);
  // How much a club wants you: a team around your level wants you most; your
  // own country and a bigger reputation help; a strong season opens more doors.
  const weight = (c: WorldClub) => {
    const near = Math.exp(-Math.abs(c.teamRating - (rating - 1)) / 4);
    const home = countryOf(c.leagueKey) === myCountry ? (standsOut ? 1.8 : 1) : 0.55;
    return near * home * (0.6 + c.reputation / 120) * (scouted.has(c.id) ? 4 : 1);
  };
  const pool = world.clubs.filter(fits);
  // A better agent puts more offers on the table; asking to leave makes clubs call too.
  const tableSize = BALANCE.offers.count + BALANCE.agents.extraOffers[q] + (askedToLeave(save) ? 1 : 0) + (askedForLoan(save) ? 2 : 0);
  const room = tableSize - (renewal ? 1 : 0);
  // Your own club sends you out on loan when you're young and not playing (or you asked for it).
  const minutes = save.season!.matches.reduce((t, m) => t + (m.minutes ?? 0), 0) / Math.max(1, save.season!.matches.length * 90);
  const askedLoan = askedForLoan(save);
  const offers: Offer[] = [];
  // Asked for a loan: several clubs call, each with its own offer. Otherwise
  // the club may decide to send you out itself (one or two options).
  const clubLoans = !askedLoan && (contract.level === "first" || nextAge >= 18) && (minutes < 0.4 || rating < myClub.teamRating - 5) && rng.chance(contract.level === "first" ? 0.65 : 0.4);
  if (!contract.parent && !tooOldForYouth && !contractExpired && nextAge <= 24 && (askedLoan || clubLoans)) {
    for (const loanClub of loanClubsFor(world, myClub.id, rating, rng, askedLoan ? 3 : rng.int(1, 2), standsOut, askedLoan ? save.talks.loanPref : undefined)) {
      const trust = clamp(Math.round(52 + (rating - loanClub.teamRating) * 4 + rng.int(-4, 4)), 30, 88);
      // Some clubs add a little on top of your wage to win the race.
      const topUp = rng.pick([1, 1, 1.1, 1.2]);
      offers.push({
        id: `l${loanClub.id.slice(0, 6)}${rng.int(100, 999)}`,
        clubId: myClub.id,
        level: contract.level,
        years: contract.until - summary.year,
        wage: roundWage(contract.wage * topUp),
        trust,
        tag: "loan",
        role: offerRole(rating, loanClub, "first", trust),
        loan: { clubId: loanClub.id, years: 1 },
      });
    }
  }
  // Elite talent: a big club takes a chance on a young player with a huge future.
  let talent: WorldClub | undefined;
  if (nextAge <= 21 && pot >= 84 && (summary.avgRating ?? 0) >= 6.8 && rng.chance(0.45)) {
    const big = world.clubs.filter((c) => c.id !== myClub.id && c.teamRating >= myClub.teamRating + 6 && c.teamRating <= rating + 14 && canStepTo(world, myClub, c, dominant)).sort((a, b) => b.teamRating - a.teamRating).slice(0, 8);
    if (big.length) talent = rng.pick(big);
  }
  const wanted = Math.max(0, room - offers.length - (talent ? 1 : 0));
  const picked: WorldClub[] = [];
  const perLeague = new Map<string, number>();
  for (let n = 0; n < wanted && pool.length; n++) {
    const abroad = picked.filter((c) => countryOf(c.leagueKey) !== myCountry).length;
    const options = pool.filter((c) => !picked.includes(c) && (perLeague.get(c.leagueKey) ?? 0) < 2 && (countryOf(c.leagueKey) === myCountry || abroad < maxAbroad));
    const total = options.reduce((s, c) => s + weight(c), 0);
    if (!total) break;
    let roll = rng.range(0, total);
    const club = options.find((c) => (roll -= weight(c)) <= 0) ?? options.at(-1)!;
    picked.push(club);
    perLeague.set(club.leagueKey, (perLeague.get(club.leagueKey) ?? 0) + 1);
  }
  // Safety net: someone always wants you — the weakest clubs of your league (or the division below).
  if (!picked.length && !offers.length && !renewal && !talent) {
    const fallback = world.clubs.filter((c) => c.leagueKey === myClub.leagueKey && c.id !== myClub.id).sort((a, b) => a.teamRating - b.teamRating);
    if (fallback[0]) picked.push(fallback[0]);
  }
  for (const club of picked) {
    const level = nextAge < 19 && club.teamRating > rating + 8 ? "youth" : "first";
    // Even a small club's first team pays more than an academy.
    const wage = level === "first" ? Math.max(seniorWage(club, rating, rng) * youngPay(nextAge, strong), youthWage(club, rng) * 1.15, 180) : youthWage(club, rng);
    const trust = clamp(45 + (rating - club.teamRating) * 3, 15, 80);
    const offer: Offer = { id: `t${club.id.slice(0, 6)}${rng.int(100, 999)}`, clubId: club.id, level, years: rng.int(2, 4), wage: roundWage(wage * BALANCE.agents.wageBoost[q]), trust, tag: "transfer", role: offerRole(rating, club, level, trust) };
    // A big club that would bench you: sign, then a season on loan somewhere you'll play.
    if (level === "first" && nextAge <= 23 && club.teamRating - rating >= 6 && rng.chance(0.55)) {
      const loanClub = loanClubFor(world, club.id, rating, rng);
      if (loanClub) {
        offer.tag = "loan";
        offer.loan = { clubId: loanClub.id, years: 1 };
        offer.role = offerRole(rating, loanClub, "first", 60);
      }
    }
    offers.push(offer);
  }
  if (talent) {
    const level = nextAge < 19 ? "youth" : "first";
    const trust = 40;
    offers.unshift({ id: `g${talent.id.slice(0, 6)}${rng.int(100, 999)}`, clubId: talent.id, level, years: 4, wage: roundWage((level === "first" ? seniorWage(talent, rating, rng) * youngPay(nextAge, true) : youthWage(talent, rng)) * BALANCE.agents.wageBoost[q]), trust, tag: "talent", role: offerRole(rating, talent, level, trust) });
  }
  // Rare: your club's arch-rival wants you. Sign and the country is in shock.
  const archId = contract.level === "first" && !contract.parent ? archRival(myClub.id) : null;
  const arch = archId ? world.clubs.find((c) => c.id === archId) : undefined;
  if (arch && rating >= myClub.teamRating - 3 && arch.teamRating >= rating - 10 && !save.betrayal && new Rng(hash(`${save.id}:${summary.year}:rivalOffer`)).chance(0.08)) {
    const trust = clamp(48 + (rating - arch.teamRating) * 3, 25, 80);
    offers.unshift({ id: `v${arch.id.slice(0, 6)}${summary.year}`, clubId: arch.id, level: "first", years: 3, wage: roundWage(seniorWage(arch, rating, rng) * 1.4 * BALANCE.agents.wageBoost[q]), trust, tag: "rival", role: offerRole(rating, arch, "first", trust) });
  }
  // A club that tried to steal you at a second-half dinner comes back with its offer.
  const hijacked = save.hijack?.half === 2 && save.hijack.offer.clubId !== myClub.id ? save.hijack.offer : null;
  const all = [...(hijacked ? [hijacked] : []), ...(renewal ? [renewal] : []), ...offers.filter((o) => o.clubId !== hijacked?.clubId)].slice(0, tableSize + (hijacked ? 1 : 0));
  return { save: { ...save, rng: rng.state, offers: all, hijack: null }, report: { contractExpired, renewal, released, offers: all.filter((o) => o !== renewal), loanOver } };
}

// ---------------------------------------------------------------------------
// Next season: stay (if still under contract) or sign one of the offers.
// ---------------------------------------------------------------------------
export function startNextSeason(save: CareerSave, world: World, offerId: string | null): CareerSave {
  const summary = seasonSummary(save);
  const year = summary.year + 1;
  let contract = save.contract!;
  let trust = save.bars.trust;
  let signed: CareerSave["signed"];
  let transfers: TransferFee[] = save.transfers ?? [];
  let wallet = save.wallet;
  let betrayal = save.betrayal;
  let fans = save.bars.fans;
  if (offerId) {
    const offer = save.offers.find((o) => o.id === offerId)!;
    // You crossed to the arch-rival: a scandal. Their fans don't trust you yet; your old fans will never forgive you.
    if (offer.tag === "rival") {
      betrayal = { from: save.contract!.clubId, to: offer.clubId, year };
      fans = Math.max(10, fans - 18);
    }
    // Your agent got you a signing bonus (not on a loan).
    const bonus = signingBonus(offer, save.agent);
    if (bonus) wallet = { balance: (wallet?.balance ?? 0) + bonus, earned: (wallet?.earned ?? 0) + bonus };
    contract = contractFor(offer, year);
    trust = offer.trust;
    const fee = offer.clubId !== save.contract!.clubId ? transferFee(save, world, offer.clubId, { rival: offer.tag === "rival" }) : 0;
    if (offer.clubId !== save.contract!.clubId && !(save.contract!.parent?.clubId === offer.clubId)) transfers = [...transfers, { year, from: save.contract!.parent && save.contract!.parent.until >= year ? save.contract!.parent.clubId : save.contract!.clubId, to: offer.clubId, fee }];
    signed = { clubId: offer.clubId, level: offer.level, wage: offer.wage, years: offer.years, role: offer.role, tag: offer.tag, year, ...(offer.clubId !== save.contract!.clubId ? { fromClubId: save.contract!.clubId } : {}), ...(offer.loan ? { loanClubId: offer.loan.clubId } : {}), ...(fee ? { fee } : {}) };
  } else if (contract.parent && contract.until < year) {
    // Back from loan.
    if (contract.parent.until < year) return save;
    contract = { clubId: contract.parent.clubId, level: contract.parent.level, wage: contract.wage, until: contract.parent.until };
    trust = 50;
  } else if (contract.until < year) {
    return save; // must choose an offer: contract over
  }
  const club = clubOf(world, contract.clubId);
  return {
    ...save,
    phase: "season",
    wallet,
    // The summer heals you; a new dressing room means building chemistry again.
    player: { ...save.player, age: save.player.age + 1, injury: undefined },
    contract,
    betrayal,
    bars: { ...save.bars, fans, trust, morale: Math.round(clamp((save.bars.morale ?? 55) * 0.6 + 22 + homeMorale(save), 0, 100)), fitness: 95, form: Math.round((save.bars.form + 50) / 2), chemistry: contract.clubId === save.contract!.clubId ? Math.min(100, (save.bars.chemistry ?? 50) + 5) : 35 },
    offers: [],
    history: [...save.history, { ...summary, value: marketValue(save, world), teams: madeTeams(save.season?.xis) }],
    season: newSeason(year, club.leagueKey),
    talks: {},
    ...(signed ? { signed } : {}),
    ...(transfers.length ? { transfers } : {}),
    updatedAt: new Date().toISOString(),
  };
}

/** Your body says stop: next season you'd be past your body clock (never past 45). */
export const mustRetire = (save: CareerSave) => save.player.age + 1 > Math.min(BALANCE.retirementAge, bodyClock(save.player).lastAge);

/** Hang up the boots: the last season goes into the history and the career is over. */
export function retire(save: CareerSave): CareerSave {
  if (save.phase === "retired") return save;
  return { ...save, phase: "retired", offers: [], history: save.season ? [...save.history, { ...seasonSummary(save), teams: madeTeams(save.season.xis) }] : save.history, updatedAt: new Date().toISOString() };
}

/**
 * The club doctor's word on your body (from 30): roughly how many seasons it
 * has left, "this is the last one", or the rare iron body that goes on and on.
 */
export function bodyReport(save: CareerSave): { kind: "years" | "last" | "iron"; n: number } | null {
  const age = save.player.age;
  if (age < 30) return null;
  const clock = bodyClock(save.player);
  const left = Math.min(BALANCE.retirementAge, clock.lastAge) - age; // seasons still to play, the next one included
  if (left <= 0) return null;
  if (left === 1) return { kind: "last", n: 1 };
  if (clock.iron && age >= 34) return { kind: "iron", n: left };
  // Doctors aren't exact: give or take a season.
  const off = (hash(`${save.id}:${age}:doc`) % 3) - 1;
  return { kind: "years", n: Math.max(2, left + off) };
}

/** The lower divisions: clubs that scouted you this season, and how far a move can climb. */
export function climbNote(save: CareerSave, world: World): { tier: number; scouts: string[] } | null {
  const club = save.contract && world.clubs.find((c) => c.id === save.contract!.clubId);
  if (!club || save.contract!.level !== "first") return null;
  const tier = tierOfClub(world, club);
  return tier >= 2 ? { tier, scouts: [...new Set(save.season?.scouts ?? [])] } : null;
}

/** Old enough to choose to retire (from 33). */
export const canRetire = (save: CareerSave) => save.player.age >= 33;

/**
 * Staying, but on better terms: your club's extension offer to negotiate
 * (your current wage, a longer deal). Added to the table when you ask.
 */
export function extensionOffer(save: CareerSave, world: World): Offer | null {
  const c = save.contract;
  if (!c || c.parent || !save.season) return null;
  const club = world.clubs.find((x) => x.id === c.clubId);
  if (!club) return null;
  const trust = save.bars.trust;
  return { id: `x${save.season.year}`, clubId: c.clubId, level: c.level, years: Math.max(2, c.until - save.season.year + 1), wage: c.wage, trust, tag: "renew", role: offerRole(save.player.rating, club, c.level, trust) };
}

export function openExtension(save: CareerSave, world: World): { save: CareerSave; id: string | null } {
  const offer = extensionOffer(save, world);
  if (!offer) return { save, id: null };
  if (save.offers.some((o) => o.id === offer.id)) return { save, id: offer.id };
  return { save: { ...save, offers: [offer, ...save.offers] }, id: offer.id };
}
