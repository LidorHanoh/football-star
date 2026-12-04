import { BALANCE } from "../balance";
import { afterLeaguePhase, countryOf, CUP_STAGES, EURO_KO, europeSlot, isEuropeTopFlight, knockoutOpponent } from "../competitions";
import { isLowerClub } from "../lower-leagues";
import { book, clubIncome, emptyLedger, GATE_SHARE, incomeFor, ledgerNet, wageBill } from "./finance";
import { careerWorld, homeLeague, leagueWorld, promoteRelegate, tierShift, zones } from "./leagues";
import { hash } from "../people";
import { clamp, newSeed, Rng } from "../rng";
import { record, roundRobin, sortTable } from "../season";
import type { EuroComp, KnockoutStage, Position, TableRow, World, WorldClub } from "../types";
import { bestXi, clampForm, clubBudget, FORMATIONS, learnSlot, matchXi, playerValue, teamLevel } from "./squad";
import { BASE_YEAR, originOf, potentialOf, returnLoans } from "./market";
import { academyIntake, growth, levelWithSkill, moraleAfterMatch, newBoard, seasonPoints, skillsOf, trainHalf } from "./staff";
import type { CareerSave } from "../types";
import type { ExPlayer, Formation, JobOffer, LiveMatch, ManagerSave, MarketPlayer, MMatch, MPlayer, MSeason, MSummary, MTrophy, Objective, TeamTalk } from "./types";

export const MANAGER_START_YEAR = 2026;
/** Rows of a league squad file: [name, position, number, rating, age, nationality]. */
export type SquadRow = [name: string, position: Position, number: number | null, rating: number, age: number | null, nationality: string | null];
export type SquadFiles = Record<string, SquadRow[]>;

const now = () => new Date().toISOString();
const touch = (s: ManagerSave): ManagerSave => ({ ...s, updatedAt: now() });
const clubOf = (world: World, id: string) => world.clubs.find((c) => c.id === id)!;
const leagueClubs = (world: World, leagueKey: string) => world.clubs.filter((c) => c.leagueKey === leagueKey).sort((a, b) => a.id.localeCompare(b.id));
/** Clubs a manager can take: real squads only (not the generated amateur divisions). */
const managerClub = (c: WorldClub) => !isLowerClub(c.id);
const israeliLeague = (world: World, key: string) => world.leagues.find((l) => l.key === key)?.country === "Israel";

// ---------------------------------------------------------------------------
// New manager and job offers
// ---------------------------------------------------------------------------
export function createManager(input: { name: string; face: number }, world: World, seed = newSeed()): ManagerSave {
  const save: ManagerSave = {
    version: 1,
    id: `m${seed.toString(36)}`,
    createdAt: now(),
    updatedAt: now(),
    rng: seed,
    manager: { name: input.name, face: input.face, age: 38, reputation: 22 },
    phase: "offers",
    clubId: null,
    squad: [],
    tactics: { formation: "4-4-2", mentality: "balanced", xi: [] },
    confidence: 60,
    budget: 0,
    season: null,
    history: [],
    offers: [],
    market: [],
    windowOpen: false,
    sold: [],
    sackedBy: [],
    titles: [],
  };
  return { ...save, offers: jobOffers(save, world, "start") };
}

/**
 * A retired player becomes a manager in the same world, the season after.
 * Reputation comes from the playing career; offers from the club where you
 * were a legend, a bigger club if your name is big enough, and a smaller one
 * from a league you played in.
 */
export function createFromPlayer(player: CareerSave, world: World, seed = newSeed(), thanks?: string): ManagerSave {
  const h = player.history;
  const first = h.filter((s) => s.level === "first");
  const bySeasons = new Map<string, number>();
  for (const s of first) bySeasons.set(s.clubId, (bySeasons.get(s.clubId) ?? 0) + 1 + (s.trophies?.length ?? 0));
  const legend = [...bySeasons.entries()].sort((a, b) => b[1] - a[1])[0];
  // The club you retired at: they offer you the bench if you're a legend there and they trust you.
  const lastClubId = player.contract?.parent?.clubId ?? player.contract?.clubId ?? h.at(-1)?.clubId;
  const atLast = first.filter((s) => s.clubId === lastClubId);
  const lastTrophies = atLast.reduce((a, s) => a + (s.trophies?.length ?? 0), 0);
  const lastClubWants = !!lastClubId && world.clubs.some((c) => c.id === lastClubId && managerClub(c)) && (player.bars?.trust ?? 50) >= 55 && (atLast.length >= 4 || (atLast.length >= 3 && lastTrophies >= 2) || (atLast.length >= 2 && lastTrophies >= 4));
  const ex: ExPlayer = {
    seasons: h.length,
    peak: Math.max(player.player.rating, ...h.map((s) => s.ratingEnd)),
    trophies: h.reduce((a, s) => a + (s.trophies?.length ?? 0), 0),
    caps: h.reduce((a, s) => a + (s.intl?.caps ?? 0), 0),
    goals: h.reduce((a, s) => a + s.goals, 0),
    ...(legend && legend[1] >= 4 && world.clubs.some((c) => c.id === legend[0] && managerClub(c)) ? { legendClubId: legend[0] } : {}),
    clubs: [...new Set(first.map((s) => s.clubId))],
    ...(lastClubId ? { lastClubId, lastClubWants } : {}),
    ...(thanks ? { thanks } : {}),
  };
  // Thanking the fans on your last day: people remember it.
  const reputation = Math.round(clamp(15 + (ex.peak - 55) * 0.9 + ex.trophies * 0.5 + ex.caps / 10 + ex.seasons * 0.4 + (thanks === "fans" ? 3 : 0), 15, 64));
  const base = createManager({ name: player.player.name, face: player.player.face }, world, seed);
  const save: ManagerSave = {
    ...base,
    manager: { ...base.manager, age: player.player.age + 1, reputation, playerFace: true },
    exPlayer: ex,
    startYear: (h.at(-1)?.year ?? MANAGER_START_YEAR - 1) + 1,
    // The transfer world you played in carries on: the same players are where you left them.
    ...(player.world ? { world: { ...player.world, window: "" } } : {}),
  };
  return { ...save, offers: exPlayerOffers(save, world) };
}

function exPlayerOffers(save: ManagerSave, world: World): JobOffer[] {
  const ex = save.exPlayer!;
  const rng = new Rng(hash(`${save.id}:explayer`));
  const rep = save.manager.reputation;
  const leagues = new Set(ex.clubs.map((id) => world.clubs.find((c) => c.id === id)?.leagueKey));
  const ok = (c: WorldClub) => managerClub(c) && !picks.some((p) => p.c.id === c.id);
  const picks: { c: WorldClub; why: JobOffer["why"] }[] = [];
  // The club you retired at wants you (a legend they trust)…
  const current = ex.lastClubWants && ex.lastClubId ? world.clubs.find((c) => c.id === ex.lastClubId) : undefined;
  if (current) picks.push({ c: current, why: "current" });
  // …otherwise the clubs you played for remember you.
  const legend = ex.legendClubId ? world.clubs.find((c) => c.id === ex.legendClubId) : undefined;
  if (legend && ok(legend)) picks.push({ c: legend, why: "legend" });
  if (!current) {
    const former = ex.clubs.filter((id) => id !== ex.lastClubId).map((id) => world.clubs.find((c) => c.id === id)).filter((c): c is WorldClub => !!c && ok(c));
    for (const c of rng.shuffle(former).slice(0, 2)) if (picks.length < 2) picks.push({ c, why: "played" });
  }
  // Your name opens a door: a big club in a league you played in; abroad only if none fits.
  const home = rng.shuffle(world.clubs.filter((c) => ok(c) && leagues.has(c.leagueKey) && c.reputation >= rep - 12 && c.reputation <= rep + 6)).sort((a, b) => b.reputation - a.reputation).slice(0, 3);
  const away = rng.shuffle(world.clubs.filter((c) => ok(c) && c.reputation >= rep - 4 && c.reputation <= rep + 6));
  const big = home.length ? rng.pick(home) : away[0];
  if (big) picks.push({ c: big, why: "name" });
  // A smaller club in a league you know.
  const small = rng.shuffle(world.clubs.filter((c) => ok(c) && leagues.has(c.leagueKey) && c.reputation < rep - 4 && c.reputation >= rep - 25));
  if (small[0] && picks.length < 3) picks.push({ c: small[0], why: "played" });
  const offers = picks.slice(0, 3).map(({ c, why }) => ({ id: `${c.id}:ex`, clubId: c.id, ...objectiveFor(world, c), budget: divisionBudget(world, c), why }));
  // Nobody knew you? The usual Israeli start.
  return offers.length >= 2 ? offers : [...offers, ...jobOffers(save, world, "start").filter((o) => !offers.some((x) => x.clubId === o.clubId))].slice(0, 3);
}

/** What the board expects, from where the club ranks in its league. */
export function objectiveFor(world: World, club: WorldClub): { objective: Objective; target: number } {
  const clubs = leagueClubs(world, club.leagueKey).sort((a, b) => b.teamRating - a.teamRating || b.reputation - a.reputation);
  const rank = clubs.findIndex((c) => c.id === club.id) + 1;
  const n = clubs.length;
  const z = zones(club.leagueKey);
  // Lower divisions: the best want to go up.
  if (z.up && rank <= z.up + 1) return { objective: "promotion", target: z.up };
  if (!z.up && rank === 1) return { objective: "title", target: 1 };
  if (!z.up && rank <= 3) return { objective: "top3", target: 3 };
  if (rank <= Math.floor(n / 2)) return { objective: "topHalf", target: Math.floor(n / 2) };
  return { objective: "survive", target: n - (z.down || 2) };
}

/**
 * Who calls you. A new manager starts in Israel: a struggling Premier League
 * club and two Liga Leumit sides. Later it depends on your reputation; after
 * a sacking the phone rings less (and maybe not at all).
 */
export function jobOffers(save: ManagerSave, world: World, mode: "start" | "season" | "sacked"): JobOffer[] {
  world = careerWorld(world, save);
  const rng = new Rng(hash(`${save.id}:${save.season?.year ?? 0}:${save.history.length}:${mode}:jobs`));
  const make = (club: WorldClub): JobOffer => ({ id: `${club.id}:${save.history.length}`, clubId: club.id, ...objectiveFor(world, club), budget: divisionBudget(world, club) });
  if (mode === "start") {
    const top = leagueClubs(world, "isr").sort((a, b) => a.teamRating - b.teamRating).slice(0, 5);
    const second = leagueClubs(world, "isr2").sort((a, b) => b.teamRating - a.teamRating);
    const picks = [rng.pick(top), rng.pick(second.slice(0, Math.ceil(second.length / 2))), rng.pick(second.slice(Math.ceil(second.length / 2)))];
    return picks.map(make);
  }
  const rep = save.manager.reputation;
  const current = save.clubId ? clubOf(world, save.clubId) : null;
  const max = mode === "sacked" ? rep - 2 : rep + 8;
  const min = mode === "sacked" ? rep - 22 : Math.max(current?.reputation ?? 0, rep - 6);
  const pool = world.clubs.filter((c) => managerClub(c) && c.id !== save.clubId && !save.sackedBy.includes(c.id) && c.reputation <= max && c.reputation >= min);
  // Israeli clubs know you best.
  const weighted = pool.map((c) => ({ c, k: rng.next() + (israeliLeague(world, c.leagueKey) ? 0.5 : 0) })).sort((a, b) => b.k - a.k).map((x) => x.c);
  const want = mode === "season" ? 2 : 3;
  const out: WorldClub[] = [];
  for (const c of weighted) {
    if (out.length >= want) break;
    if (mode === "sacked" && !rng.chance(clamp(0.35 + rep / 100, 0.35, 0.85))) continue;
    if (!out.some((o) => o.leagueKey === c.leagueKey)) out.push(c);
  }
  return out.map(make);
}

/** Summer budget: the club's size, more after going up a division, less after going down. */
const divisionBudget = (world: World, club: WorldClub) => Math.round(clubBudget(club.reputation) * 1.5 ** tierShift(world, club));

/** Sign for a club: its real squad becomes yours, the board sets a target, the summer window opens. */
export function takeJob(save: ManagerSave, offerId: string, world: World, squadRows: SquadRow[], ids?: string[]): ManagerSave {
  world = careerWorld(world, save);
  const offer = save.offers.find((o) => o.id === offerId);
  if (!offer) return save;
  const club = clubOf(world, offer.clubId);
  // After a sacking (mid-season or at the end) the new job starts next summer.
  const year = save.season ? save.season.year + 1 : (save.startYear ?? MANAGER_START_YEAR);
  // A former player's first job: the dressing room respects him (more at his old club), the board is patient.
  const ex = save.exPlayer && save.history.length === 0;
  const respect = ex ? (offer.why === "legend" || offer.why === "current" ? 1.2 : 0.6) + (save.exPlayer?.thanks === "team" ? 0.3 : 0) : 0;
  const squad: MPlayer[] = squadRows.map(([name, pos, number, rating, age, nat], i) => withPot({ id: ids?.[i] ?? `${club.id}-${i}`, name, pos, number, rating, age: age ?? 26, nat, form: respect, injured: 0, apps: 0, goals: 0, assists: 0, morale: 62 }));
  const formation = pickFormation(squad);
  const next: ManagerSave = {
    ...leaveClub(save),
    // A former great starts with a point more to spend.
    skills: save.skills ?? { tactics: 0, youth: 0, chemistry: 0, points: save.exPlayer && save.exPlayer.peak >= 80 ? 3 : 2 },
    staff: save.staff && save.clubId === club.id ? save.staff : { scouts: 1, training: clamp(Math.round(club.reputation / 25), 1, 4), academy: clamp(Math.round(club.reputation / 25), 1, 4) },
    loanedOut: [],
    bids: [],
    deals: {},
    calib: calibrate(club, squad, formation),
    phase: "season",
    clubId: club.id,
    squad,
    tactics: { formation, mentality: "balanced", xi: bestXi(squad, formation) },
    confidence: clamp(55 + Math.round(save.manager.reputation / 10), 50, 70) + (ex ? 10 : 0) + (ex && offer.why === "current" && save.exPlayer?.thanks === "club" ? 5 : 0),
    budget: offer.budget,
    finance: { income: incomeFor(squad) },
    offers: [],
    market: [],
    sold: [],
  };
  return touch(startSeason(next, world, year));
}

/** Your best XI's level vs the club's rating: the gap is made up, so a club plays like itself under you. */
function calibrate(club: WorldClub, squad: MPlayer[], formation: Formation) {
  const avg = teamLevel(squad, { formation, mentality: "balanced", xi: bestXi(squad, formation) }).avg;
  return clamp(Math.round((club.teamRating - avg) * 10) / 10, -3, 6);
}

/** The shape that suits the squad best (by best-XI average). */
function pickFormation(squad: MPlayer[]): Formation {
  let best: Formation = "4-4-2";
  let bestAvg = -1;
  for (const f of ["4-4-2", "4-3-3", "4-2-3-1", "3-5-2", "5-3-2"] as Formation[]) {
    const avg = teamLevel(squad, { formation: f, mentality: "balanced", xi: bestXi(squad, f) }).avg;
    if (avg > bestAvg + 0.2) {
      best = f;
      bestAvg = avg;
    }
  }
  return best;
}

export function startSeason(save: ManagerSave, world: World, year: number): ManagerSave {
  world = careerWorld(world, save);
  const club = clubOf(world, save.clubId!);
  const rng = new Rng(save.rng);
  const n = leagueClubs(world, club.leagueKey).length;
  const euroComp = europeFor(save, world, club);
  const europe = euroComp ? { comp: euroComp, draw: euroDraw(new Rng(hash(`${save.id}:${year}:draw`)), world, club, euroComp) } : null;
  const season: MSeason = {
    year,
    leagueKey: club.leagueKey,
    halvesPlayed: 0,
    round: 0,
    table: leagueClubs(world, club.leagueKey).map((c) => ({ clubId: c.id, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 })),
    matches: [],
    ...objectiveFor(world, club),
    bigRounds: planBigRounds(rng, n - 1, 0),
    europe,
    slots: cupAndEuropeDates(n - 1, europe?.comp ?? null),
    slotsDone: 0,
    ledger: emptyLedger(),
  };
  // Europe brings prize money.
  const bonus = europe ? Math.round(clubBudget(club.reputation) * (europe.comp === "cl" ? 0.5 : 0.25)) : 0;
  const withBonus = book({ ...save, season, windowOpen: true, market: [], rng: rng.state }, "prizes", bonus);
  return { ...withBonus, board: newBoard(withBonus, year) };
}

/** In Europe this season? From last season's finish here, or (new job) where the club ranks in its league. */
function europeFor(save: ManagerSave, world: World, club: WorldClub): EuroComp | null {
  const last = save.history.at(-1);
  if (last && last.clubId === club.id && !last.sacked && last.qualified !== undefined) return last.qualified ?? null;
  const ranked = leagueClubs(world, club.leagueKey).sort((a, b) => b.teamRating - a.teamRating || b.reputation - a.reputation);
  return europeSlot(world, club.leagueKey, ranked.findIndex((c) => c.id === club.id) + 1);
}

/**
 * Europe in pots, like the real draw: a few giants, mostly clubs from
 * mid-sized leagues. Pots are rating bands, strongest first.
 */
const EURO_POTS: Record<EuroComp, [number, number][]> = {
  cl: [[82, 99], [77, 81], [72, 76], [64, 71]],
  el: [[77, 81], [73, 76], [69, 72], [62, 68]],
};
function euroPot(world: World, club: WorldClub, comp: EuroComp, pot: number) {
  const [lo, hi] = EURO_POTS[comp][pot];
  const me = countryOf(world, club.leagueKey);
  return world.clubs.filter((c) => c.teamRating >= lo && c.teamRating <= hi && isEuropeTopFlight(world, c.leagueKey) && countryOf(world, c.leagueKey) !== me);
}
/** Six league-phase opponents: one from pot 1, two from pots 2 and 3, one from pot 4. */
function euroDraw(rng: Rng, world: World, club: WorldClub, comp: EuroComp) {
  const picks: string[] = [];
  [1, 2, 2, 1].forEach((n, pot) => {
    for (const c of rng.shuffle(euroPot(world, club, comp, pot))) {
      if (n <= 0) break;
      if (!picks.includes(c.id)) {
        picks.push(c.id);
        n--;
      }
    }
  });
  return rng.shuffle(picks);
}
/** European knockout opponent: the further you go, the stronger they get. */
function euroKoOpponent(rng: Rng, world: World, club: WorldClub, comp: EuroComp, stage: KnockoutStage, avoid: string[]) {
  const pots = { po: [2, 3], r16: [1, 2], qf: [0, 1], sf: [0], final: [0] }[stage];
  const pool = pots.flatMap((p) => euroPot(world, club, comp, p));
  const free = pool.filter((c) => !avoid.includes(c.id));
  return rng.pick(free.length ? free : pool);
}

/**
 * When cup and European matches come (before which league round). Europe:
 * three league-phase games in the first half, then three more and up to five
 * knockouts. The cup: four rounds in the second half.
 */
function cupAndEuropeDates(per: number, euro: EuroComp | null) {
  const at = (fs: number[], half: 0 | 1, comp: "cup" | EuroComp) => fs.map((f) => ({ round: Math.min(per - 1, Math.floor(f * per)) + half * per, comp }));
  const euroDates = euro ? [...at([0.18, 0.5, 0.82], 0, euro), ...at([0.07, 0.19, 0.31, 0.45, 0.58, 0.7, 0.82, 0.96], 1, euro)] : [];
  return [...euroDates, ...at([0.25, 0.52, 0.76, 0.99], 1, "cup")].sort((a, b) => a.round - b.round);
}

/** 3 matches a half get a half-time call from you. */
function planBigRounds(rng: Rng, roundsPerHalf: number, start: number) {
  const picks = rng.shuffle([...Array(roundsPerHalf).keys()]).slice(0, Math.min(3, roundsPerHalf));
  return picks.map((r) => r + start).sort((a, b) => a - b);
}

// ---------------------------------------------------------------------------
// Matches
// ---------------------------------------------------------------------------
function poisson(lambda: number, rng: Rng) {
  const l = Math.exp(-lambda);
  let k = 0;
  let p = 1;
  do {
    k++;
    p *= rng.next();
  } while (p > l);
  return k - 1;
}
/** Expected goals from attack vs defence. */
export function xg(att: number, def: number, home: boolean) {
  return clamp(BALANCE.season.baseGoals * Math.exp((att - def + (home ? BALANCE.season.homeAdvantage : 0)) * 0.055), 0.15, 4.5);
}
const pmf = (lambda: number) => {
  const out: number[] = [];
  let p = Math.exp(-lambda);
  for (let k = 0; k <= 9; k++) {
    out.push(p);
    p = (p * lambda) / (k + 1);
  }
  return out;
};
/** Win/draw/loss odds from a score and the goals still expected. */
export function outcomeOdds(gf: number, ga: number, xgFor: number, xgAgainst: number) {
  const a = pmf(xgFor);
  const b = pmf(xgAgainst);
  let win = 0;
  let draw = 0;
  for (let i = 0; i < a.length; i++)
    for (let j = 0; j < b.length; j++) {
      const p = a[i] * b[j];
      if (gf + i > ga + j) win += p;
      else if (gf + i === ga + j) draw += p;
    }
  return { win, draw, loss: Math.max(0, 1 - win - draw) };
}

/** How a half-time call changes the second half. */
export const TALK: Record<TeamTalk, { for: number; against: number }> = {
  attack: { for: 1.4, against: 1.35 },
  steady: { for: 1, against: 1 },
  defend: { for: 0.65, against: 0.6 },
};

/** The rounds of a season: first half as drawn, second half with home and away swapped. */
function fixtures(n: number, round: number) {
  const rounds = roundRobin(n);
  const per = rounds.length;
  const pairs = rounds[round % per];
  return round < per ? pairs : pairs.map(([h, a]) => [a, h] as [number, number]);
}
export const roundsInSeason = (world: World, leagueKey: string) => (leagueClubs(world, leagueKey).length - 1) * 2;

/** A cup or European match in slot i (null when you're out or that date isn't needed). */
interface Extra {
  slot: number;
  comp: "cup" | EuroComp;
  stage?: KnockoutStage;
  opp: WorldClub;
  home: boolean;
  /** Finals are on neutral ground. */
  neutral: boolean;
}
export const wonKo = (m: MMatch) => m.gf > m.ga || (m.gf === m.ga && m.pens === "won");
export const euroLeaguePoints = (ms: MMatch[]) => ms.filter((m) => !m.stage).reduce((a, m) => a + (m.gf > m.ga ? 3 : m.gf === m.ga ? 1 : 0), 0);
function extraAt(save: ManagerSave, world: World, i: number): Extra | null {
  const s = save.season!;
  const slot = s.slots![i];
  const club = clubOf(world, save.clubId!);
  const rng = new Rng(hash(`${save.id}:${s.year}:x${i}`));
  const ko = (stage: KnockoutStage, comp: "cup" | EuroComp, avoid: string[]): Extra => ({ slot: i, comp, stage, opp: comp === "cup" ? knockoutOpponent(rng, world, club, comp, stage, avoid) : euroKoOpponent(rng, world, club, comp, stage, avoid), home: stage === "final" ? false : rng.chance(0.5), neutral: stage === "final" });
  if (slot.comp === "cup") {
    const played = s.matches.filter((m) => m.comp === "cup");
    const last = played.at(-1);
    if (last && (!wonKo(last) || last.stage === "final")) return null;
    const stage = CUP_STAGES[played.length];
    return stage ? ko(stage, "cup", played.map((m) => m.opponentId)) : null;
  }
  const eu = s.europe;
  if (!eu) return null;
  const done = s.matches.filter((m) => m.comp === eu.comp);
  const lp = done.filter((m) => !m.stage).length;
  if (lp < 6) {
    const opp = world.clubs.find((c) => c.id === eu.draw[lp]);
    return opp ? { slot: i, comp: eu.comp, opp, home: lp % 2 === 0, neutral: false } : null;
  }
  const kos = done.filter((m) => m.stage);
  const last = kos.at(-1);
  const stage = !last ? afterLeaguePhase(euroLeaguePoints(done)) : wonKo(last) && last.stage !== "final" ? EURO_KO[EURO_KO.indexOf(last.stage!) + 1] : null;
  return stage ? ko(stage, eu.comp, [...eu.draw, ...kos.map((m) => m.opponentId)]) : null;
}
/** The cup/European match due now, if any (dates you're no longer needed for are skipped). */
function dueExtra(save: ManagerSave, world: World): Extra | null {
  const s = save.season;
  if (!s?.slots) return null;
  for (let i = s.slotsDone ?? 0; i < s.slots.length && s.slots[i].round <= s.round; i++) {
    const x = extraAt(save, world, i);
    if (x) return x;
  }
  return null;
}

/** Your next match (league, cup or Europe), or null when the half is done. */
export function nextFixture(save: ManagerSave, world: World): { opp: WorldClub; home: boolean; round: number; comp?: "cup" | EuroComp; stage?: KnockoutStage } | null {
  world = careerWorld(world, save);
  const lf = leagueFixture(save, world);
  if (!lf) return null;
  const x = dueExtra(save, world);
  return x ? { opp: x.opp, home: x.home, round: lf.round, comp: x.comp, stage: x.stage } : lf;
}

function leagueFixture(save: ManagerSave, world: World) {
  const s = save.season;
  if (!s || !save.clubId) return null;
  const clubs = leagueClubs(world, s.leagueKey);
  const half = s.halvesPlayed + 1;
  if (s.round >= (clubs.length - 1) * half) return null;
  const me = clubs.findIndex((c) => c.id === save.clubId);
  const pair = fixtures(clubs.length, s.round).find(([h, a]) => h === me || a === me);
  if (!pair) return null;
  const home = pair[0] === me;
  return { opp: clubs[home ? pair[1] : pair[0]], home, round: s.round };
}

/**
 * Play the next round: every other match in the league, and yours. In a big
 * match yours stops at half-time (season.live) and waits for your call.
 */
export function playRound(save: ManagerSave, world: World): ManagerSave {
  world = careerWorld(world, save);
  const s = save.season;
  if (!s || s.live || save.phase !== "season") return save;
  const fx = leagueFixture(save, world);
  if (!fx) return save;
  const x = dueExtra(save, world);
  if (x) return playExtra(save, world, x);
  const rng = new Rng(save.rng);
  const clubs = leagueClubs(world, s.leagueKey);
  const table = new Map(s.table.map((r) => [r.clubId, { ...r }]));
  for (const [h, a] of fixtures(clubs.length, s.round)) {
    const home = clubs[h];
    const away = clubs[a];
    if (home.id === save.clubId || away.id === save.clubId) continue;
    const hg = poisson(xg(home.teamRating, away.teamRating, true), rng);
    const ag = poisson(xg(away.teamRating, home.teamRating, false), rng);
    record(table.get(home.id)!, hg, ag);
    record(table.get(away.id)!, ag, hg);
  }
  const lvl = levelWithSkill(save);
  const cal = save.calib ?? 0;
  const xgFor = xg(lvl.att + cal, fx.opp.teamRating, fx.home);
  const xgAgainst = xg(fx.opp.teamRating, lvl.def + cal, !fx.home);
  const next: ManagerSave = { ...save, windowOpen: false, market: [], season: { ...s, table: [...table.values()] } };
  if (s.bigRounds.includes(s.round)) {
    const live: LiveMatch = { round: s.round, opponentId: fx.opp.id, home: fx.home, htFor: poisson(xgFor * 0.45, rng), htAgainst: poisson(xgAgainst * 0.45, rng), xgFor: xgFor * 0.55, xgAgainst: xgAgainst * 0.55, seed: rng.int(1, 2 ** 30) };
    return touch({ ...next, rng: rng.state, season: { ...next.season!, live } });
  }
  const gf = poisson(xgFor, rng);
  const ga = poisson(xgAgainst, rng);
  return touch(finishMatch({ ...next, rng: rng.state }, world, rng, { round: s.round, opponentId: fx.opp.id, home: fx.home, gf, ga }, outcomeOdds(0, 0, xgFor, xgAgainst)));
}

/** A cup or European match. From the quarter-finals on, it stops at half-time for your call. */
function playExtra(save: ManagerSave, world: World, x: Extra): ManagerSave {
  const rng = new Rng(save.rng);
  const lvl = levelWithSkill(save);
  const cal = save.calib ?? 0;
  const xgFor = xg(lvl.att + cal, x.opp.teamRating, x.home && !x.neutral);
  const xgAgainst = xg(x.opp.teamRating, lvl.def + cal, !x.home && !x.neutral);
  const base: ManagerSave = { ...save, windowOpen: false, market: [] };
  const round = 1000 + x.slot;
  if (x.stage === "qf" || x.stage === "sf" || x.stage === "final") {
    const live: LiveMatch = { round, opponentId: x.opp.id, home: x.home, htFor: poisson(xgFor * 0.45, rng), htAgainst: poisson(xgAgainst * 0.45, rng), xgFor: xgFor * 0.55, xgAgainst: xgAgainst * 0.55, seed: rng.int(1, 2 ** 30), comp: x.comp, stage: x.stage, slot: x.slot };
    return touch({ ...base, rng: rng.state, season: { ...base.season!, live } });
  }
  const gf = poisson(xgFor, rng);
  const ga = poisson(xgAgainst, rng);
  return touch(finishMatch({ ...base, rng: rng.state }, world, rng, { round, opponentId: x.opp.id, home: x.home, gf, ga, comp: x.comp, ...(x.stage ? { stage: x.stage } : {}) }, outcomeOdds(0, 0, xgFor, xgAgainst)));
}

/** Your half-time call in a big match: finish the second half. */
export function halfTime(save: ManagerSave, world: World, talk: TeamTalk): ManagerSave {
  world = careerWorld(world, save);
  const live = save.season?.live;
  if (!live) return save;
  const r = new Rng(live.seed);
  // A sharper tactician gets more out of the call.
  const sharp = 1 + skillsOf(save).tactics * 0.015;
  const gf = live.htFor + poisson(live.xgFor * TALK[talk].for * sharp, r);
  const ga = live.htAgainst + poisson((live.xgAgainst * TALK[talk].against) / sharp, r);
  const rng = new Rng(save.rng);
  const odds = outcomeOdds(0, 0, live.xgFor / 0.55, live.xgAgainst / 0.55);
  const season = { ...save.season!, live: undefined };
  return touch(finishMatch({ ...save, season }, world, rng, { round: live.round, opponentId: live.opponentId, home: live.home, gf, ga, talk: { pick: talk, htFor: live.htFor, htAgainst: live.htAgainst }, ...(live.comp ? { comp: live.comp } : {}), ...(live.stage ? { stage: live.stage } : {}) }, odds));
}

const SCORE_W: Record<Position, number> = { GK: 0, CB: 0.5, LB: 0.6, RB: 0.6, DM: 0.7, CM: 1.5, AM: 3, LW: 3, RW: 3, ST: 5 };
const ASSIST_W: Record<Position, number> = { GK: 0.05, CB: 0.5, LB: 1.5, RB: 1.5, DM: 1.5, CM: 3, AM: 4, LW: 3, RW: 3, ST: 2 };
function weighted(rng: Rng, xi: MPlayer[], w: Record<Position, number>, not?: string) {
  const ws = xi.map((p) => (p.id === not ? 0 : w[p.pos] * Math.exp((p.rating - 60) * 0.04)));
  let x = rng.next() * ws.reduce((s, v) => s + v, 0);
  for (let i = 0; i < xi.length; i++) if ((x -= ws[i]) <= 0) return xi[i];
  return xi[0];
}

/** Book the result: table, scorers, form, injuries, the board's mood; end the half or the season. */
function finishMatch(save: ManagerSave, world: World, rng: Rng, m: Omit<MMatch, "half" | "scorers" | "assists">, odds: { win: number; draw: number }): ManagerSave {
  const s = save.season!;
  const clubs = leagueClubs(world, s.leagueKey);
  const half = (s.halvesPlayed + 1) as 1 | 2;
  const xi = matchXi(save.squad, save.tactics);
  const scorers: string[] = [];
  const assists: string[] = [];
  for (let g = 0; g < m.gf; g++) {
    const sc = weighted(rng, xi, SCORE_W);
    scorers.push(sc.id);
    if (rng.chance(0.75)) assists.push(weighted(rng, xi, ASSIST_W, sc.id).id);
  }
  const extra = !!m.comp && m.comp !== "league";
  const table = s.table.map((r) => ({ ...r }));
  if (!extra) {
    record(table.find((r) => r.clubId === save.clubId)!, m.gf, m.ga);
    record(table.find((r) => r.clubId === m.opponentId)!, m.ga, m.gf);
  }
  // A knockout draw goes to penalties (the better side is a little likelier to win them).
  const pens: MMatch["pens"] = extra && m.stage && m.gf === m.ga ? (rng.chance(clamp(0.5 + (odds.win - (1 - odds.win - odds.draw)) * 0.5, 0.25, 0.75)) ? "won" : "lost") : undefined;
  const res = m.gf > m.ga ? 1 : m.gf === m.ga ? 0 : -1;
  const inXi = new Set(xi.map((p) => p.id));
  const slotOf = new Map(xi.map((p, i) => [p.id, FORMATIONS[save.tactics.formation][i]?.pos ?? p.pos]));
  const avgNow = teamLevel(save.squad, save.tactics).avg;
  const squad = save.squad.map((p) => {
    if (!inXi.has(p.id)) return moraleAfterMatch({ ...p, injured: Math.max(0, p.injured - 1), form: clampForm(p.form * 0.9) }, false, res === 1, avgNow);
    const g = scorers.filter((id) => id === p.id).length;
    const a = assists.filter((id) => id === p.id).length;
    const hurt = rng.chance(0.012) ? rng.int(1, 6) : 0;
    return moraleAfterMatch({ ...learnSlot(p, slotOf.get(p.id) ?? p.pos), apps: p.apps + 1, goals: p.goals + g, assists: p.assists + a, injured: hurt, form: clampForm(p.form * 0.8 + res * 0.5 + g * 0.6 + a * 0.3 + rng.normal() * 0.3) }, true, res === 1, avgNow);
  });
  // The board: points against what they expected from this fixture.
  const pts = res === 1 ? 3 : res === 0 ? 1 : 0;
  const expected = odds.win * 3 + odds.draw;
  let confidence = clamp(save.confidence + (pts - expected) * (extra ? 1.4 : 3.2) + rng.normal() * 1.2, 0, 100);
  const match: MMatch = { ...m, half, scorers, assists, ...(pens ? { pens } : {}) };
  // Money: a home gate (fuller when things go well), prize money for cup and European wins.
  const income = clubIncome(save);
  const gate = (income * GATE_SHARE) / (clubs.length - 1);
  const mood = clamp(1 + (s.target - positionNow(save)) * 0.03 + res * 0.06, 0.7, 1.35);
  const gateMoney = m.home ? gate * mood * (extra ? (m.comp === "cup" ? 0.8 : 1.6) : 1) : 0;
  const won = extra ? wonKo(match) : false;
  const prize = !extra ? 0 : m.comp === "cup" ? (won ? income * (m.stage === "final" ? 0.12 : 0.03) : 0) : (res === 1 ? income * 0.06 : res === 0 ? income * 0.02 : 0) + (m.stage && won ? income * 0.1 : 0);
  if (extra) {
    // A trophy makes the board very happy.
    if (m.stage === "final" && wonKo(match)) confidence = clamp(confidence + (m.comp === "cup" ? 10 : 18), 0, 100);
    const done: ManagerSave = { ...save, squad, rng: rng.state, confidence: Math.round(confidence), season: { ...s, matches: [...s.matches, match], slotsDone: m.round - 1000 + 1 } };
    return book(book(done, "tickets", gateMoney), "prizes", prize);
  }
  const round = s.round + 1;
  // Cup/European dates up to this round that weren't needed are behind us.
  const slotsDone = Math.max(s.slotsDone ?? 0, (s.slots ?? []).filter((x) => x.round <= s.round).length);
  let next: ManagerSave = book({ ...save, squad, rng: rng.state, season: { ...s, table, round, slotsDone, matches: [...s.matches, match] } }, "tickets", gateMoney);
  const perHalf = clubs.length - 1;
  if (round === perHalf * half) {
    // End of the half: the table against the target.
    const pos = sortTable(table).findIndex((r) => r.clubId === save.clubId) + 1;
    confidence = clamp(confidence + clamp((s.target - pos) * 1.6, -10, 8), 0, 100);
    next = book(book(next, "tv", (income * (1 - GATE_SHARE)) / 2), "wages", wageBill(next.squad) / 2);
    if (next.budget < 0) confidence = clamp(confidence - 6, 0, 100);
    // Training focus pays off at the end of each half.
    const trained = trainHalf(next, rng);
    next = { ...trained.save, lastTraining: trained.improved, confidence: Math.round(confidence) };
    if (confidence < 15) return sack(next, world);
    if (half === 1) return { ...next, windowOpen: true, season: { ...next.season!, halvesPlayed: 1, bigRounds: planBigRounds(rng, perHalf, perHalf) }, rng: rng.state };
    return { ...next, phase: "season-end", season: { ...next.season!, halvesPlayed: 2 } };
  }
  next = { ...next, confidence: Math.round(confidence) };
  if (confidence < 8 && round >= 6) return sack(next, world);
  return next;
}

// ---------------------------------------------------------------------------
// The board
// ---------------------------------------------------------------------------
export const confidenceMood = (c: number) => (c >= 70 ? "great" : c >= 45 ? "ok" : c >= 25 ? "worried" : "danger");

export function summarize(save: ManagerSave, world: World, sacked = false): MSummary {
  world = careerWorld(world, save);
  const s = save.season!;
  const table = sortTable(s.table);
  const row = table.find((r) => r.clubId === save.clubId)!;
  const pos = table.indexOf(row) + 1;
  const top = [...save.squad].sort((a, b) => b.goals - a.goals)[0];
  const cup = s.matches.filter((m) => m.comp === "cup");
  const cupWon = !!cup.at(-1) && cup.at(-1)!.stage === "final" && wonKo(cup.at(-1)!);
  const eu = s.europe ? s.matches.filter((m) => m.comp === s.europe!.comp) : [];
  const euLast = eu.filter((m) => m.stage).at(-1);
  const euroWon = !!euLast && euLast.stage === "final" && wonKo(euLast);
  const champion = !sacked && pos === 1 && s.halvesPlayed === 2;
  const z = zones(s.leagueKey);
  const complete = s.round >= (table.length - 1) * 2;
  const moved = !complete ? undefined : pos <= z.up ? ("up" as const) : pos > table.length - z.down ? ("down" as const) : undefined;
  const trophies: MTrophy[] = [...(champion ? ["league" as const] : []), ...(cupWon ? ["cup" as const] : []), ...(euroWon && s.europe ? [s.europe.comp] : [])];
  return {
    year: s.year,
    clubId: save.clubId!,
    pos,
    of: table.length,
    objective: s.objective,
    target: s.target,
    met: !sacked && pos <= s.target,
    w: row.w,
    d: row.d,
    l: row.l,
    gf: row.gf,
    ga: row.ga,
    ...(top && top.goals ? { topScorer: { name: top.name, goals: top.goals } } : {}),
    champion,
    ...(sacked ? { sacked: true } : {}),
    trophies,
    qualified: sacked || s.halvesPlayed < 2 ? null : europeSlot(world, s.leagueKey, pos),
    cupRun: { last: cup.at(-1)?.stage ?? null, won: cupWon },
    euroRun: s.europe ? { comp: s.europe.comp, last: euLast?.stage ?? "league", won: euroWon } : null,
    ...(moved ? { moved } : {}),
    profit: ledgerNet(s.ledger),
  };
}

function sack(save: ManagerSave, world: World): ManagerSave {
  world = careerWorld(world, save);
  const summary = summarize(save, world, true);
  const s = save.season!;
  const done = s.round >= (s.table.length - 1) * 2;
  const moves = done ? promoteRelegate(world, save.moves, s.leagueKey, sortTable(s.table).map((r) => r.clubId), new Rng(hash(`${save.id}:${s.year}:moves`))) : save.moves;
  world = leagueWorld(world, moves);
  const fired: ManagerSave = {
    ...save,
    moves,
    phase: "sacked",
    history: [...save.history, summary],
    sackedBy: [...save.sackedBy, save.clubId!],
    manager: { ...save.manager, reputation: clamp(save.manager.reputation - 6, 1, 99) },
    windowOpen: false,
    market: [],
  };
  const offers = jobOffers(fired, world, "sacked");
  return touch({ ...fired, offers, phase: offers.length ? "sacked" : "finished" });
}

/**
 * Season over: reputation moves with the result, players age (the young ones
 * improve, the old ones fade, the oldest retire), two academy kids come up,
 * the summer budget arrives. A season far below target with an unhappy board
 * ends with the sack.
 */
export function endSeason(save: ManagerSave, world: World): ManagerSave {
  world = careerWorld(world, save);
  if (save.phase !== "season-end" || !save.season) return save;
  const rng = new Rng(save.rng);
  const sum = summarize(save, world);
  const club = clubOf(world, save.clubId!);
  const cups = (sum.trophies ?? []).reduce((a, k) => a + ({ league: 0, cup: 4, el: 8, cl: 15 } as const)[k], 0);
  const promo = sum.moved === "up" ? 6 : sum.moved === "down" ? -4 : 0;
  const repDelta = (sum.met ? 4 + (sum.champion ? 8 : 0) + (sum.target - sum.pos) * 0.8 : -3 - (sum.pos - sum.target) * 0.8) + cups + promo;
  // Clubs go up and down; from here on the world is next season's.
  const moves = promoteRelegate(world, save.moves, save.season.leagueKey, sortTable(save.season.table).map((r) => r.clubId), new Rng(hash(`${save.id}:${save.season.year}:moves`)));
  const prev = world;
  world = leagueWorld(world, moves);
  const manager = { ...save.manager, age: save.manager.age + 1, reputation: Math.round(clamp(save.manager.reputation + repDelta, 1, 99)) };
  const sk = skillsOf(save);
  const skills = { ...sk, points: sk.points + seasonPoints(sum.met, sum.champion, sum.moved === "up", (sum.trophies ?? []).filter((k) => k !== "league").length) };
  const base: ManagerSave = { ...returnLoans(save, prev, rng), skills, moves, manager, history: [...save.history, sum], titles: [...save.titles, ...(sum.trophies ?? []).map((kind) => ({ year: sum.year, clubId: club.id, kind }))] };
  // Relegation usually costs the manager his job (unless the board still believes).
  if ((!sum.met && sum.pos > sum.target + 3 && save.confidence < 35) || (sum.moved === "down" && save.confidence < 55)) {
    const fired: ManagerSave = { ...base, phase: "sacked", sackedBy: [...save.sackedBy, club.id] };
    const offers = jobOffers(fired, world, "sacked");
    return touch({ ...fired, rng: rng.state, offers, phase: offers.length ? "sacked" : "finished" });
  }
  const squad = develop(base, base.squad, rng, clubOf(prev, club.id), world, save.season.year + 1);
  const newClub = clubOf(world, club.id);
  const xi = save.tactics.xi.every((id) => squad.some((p) => p.id === id)) ? save.tactics.xi : bestXi(squad, save.tactics.formation);
  const next: ManagerSave = {
    ...base,
    phase: "season",
    squad,
    tactics: { ...save.tactics, xi },
    budget: Math.round(save.budget + divisionBudget(world, newClub) * (sum.met ? 0.35 : 0.2)),
    finance: { income: Math.round(clubIncome(save) * (sum.moved === "up" ? 1.5 : sum.moved === "down" ? 0.67 : 1) * (sum.champion ? 1.05 : 1)) },
    confidence: Math.round(clamp(50 + (sum.met ? 15 : -5) + (sum.moved === "up" ? 12 : 0) + (save.confidence - 50) * 0.3, 35, 85)),
    offers: sum.met ? jobOffers(base, world, "season") : [],
    rng: rng.state,
  };
  return touch(startSeason(next, world, save.season.year + 1));
}

function develop(save: ManagerSave, squad: MPlayer[], rng: Rng, club: WorldClub, world: World, year: number): MPlayer[] {
  const grown = squad
    .map((p) => {
      const q = withPot(p);
      const d = growth(save, q, rng);
      // Attributes move with the rating (the training focus stays where you put it).
      const attrs = q.attrs ? Object.fromEntries(Object.entries(q.attrs).map(([k, v]) => [k, clamp(Math.round((v + d) * 10) / 10, 1, 99)])) as unknown as MPlayer["attrs"] : undefined;
      return { ...q, age: q.age + 1, rating: clamp(q.rating + d, 30, 95), ...(attrs ? { attrs } : {}), apps: 0, goals: 0, assists: 0, form: 0, injured: 0, promised: false, talked: undefined, listed: q.listed };
    })
    .filter((p) => !(p.age >= 37 || (p.age >= 35 && rng.chance(0.5))));
  const country = world.leagues.find((l) => l.key === club.leagueKey)?.country;
  return [...grown, ...academyIntake(save, club, country === "Israel", year, rng, country)];
}

/** Every player gets a hidden ceiling the first time it matters. */
function withPot(p: MPlayer): MPlayer {
  return p.pot !== undefined ? p : { ...p, pot: Math.max(p.rating, potentialOf(p.id, p.rating, p.age)) };
}

/**
 * Leaving a club: the players you brought in stay there (the world keeps
 * them), the ones you loaned out go back to it.
 */
function leaveClub(save: ManagerSave): ManagerSave {
  if (!save.clubId) return save;
  const year = save.season?.year ?? save.startYear ?? BASE_YEAR;
  const w = save.world ?? { window: "", moves: {}, news: [], delta: {} };
  const moves = { ...w.moves };
  const players = [...save.squad.filter((p) => !p.loan), ...(save.loanedOut ?? []).map((l) => l.player)];
  for (const p of players) if (originOf(p.id) !== save.clubId || moves[p.id]) moves[p.id] = { id: p.id, row: [p.name, p.pos, p.number, p.rating, p.age, p.nat], from: save.clubId, to: save.clubId, fee: 0, year, half: 0 };
  return { ...save, world: { ...w, moves } };
}

/** Leave for a club that called after a good season (squad rows of the new club). */
export function moveClub(save: ManagerSave, offerId: string, world: World, squadRows: SquadRow[], ids?: string[]): ManagerSave {
  world = careerWorld(world, save);
  const offer = save.offers.find((o) => o.id === offerId);
  if (!offer || !save.season) return save;
  const club = clubOf(world, offer.clubId);
  const squad: MPlayer[] = squadRows.map(([name, pos, number, rating, age, nat], i) => withPot({ id: ids?.[i] ?? `${club.id}-${i}`, name, pos, number, rating, age: (age ?? 26) + 1, nat, form: 0, injured: 0, apps: 0, goals: 0, assists: 0, morale: 62 }));
  const formation = pickFormation(squad);
  const staff = { scouts: 1, training: clamp(Math.round(club.reputation / 25), 1, 4), academy: clamp(Math.round(club.reputation / 25), 1, 4) };
  const moved: ManagerSave = { ...leaveClub(save), staff, loanedOut: [], bids: [], deals: {}, calib: calibrate(club, squad, formation), clubId: club.id, squad, tactics: { formation, mentality: "balanced", xi: bestXi(squad, formation) }, budget: offer.budget, finance: { income: incomeFor(squad) }, confidence: 60, offers: [], sold: [] };
  return touch(startSeason(moved, world, save.season.year));
}

// ---------------------------------------------------------------------------
// Tactics
// ---------------------------------------------------------------------------
export function setFormation(save: ManagerSave, formation: Formation): ManagerSave {
  return touch({ ...save, tactics: { ...save.tactics, formation, xi: bestXi(save.squad, formation) } });
}
export function setMentality(save: ManagerSave, mentality: ManagerSave["tactics"]["mentality"]): ManagerSave {
  return touch({ ...save, tactics: { ...save.tactics, mentality } });
}
export const autoPick = (save: ManagerSave) => touch({ ...save, tactics: { ...save.tactics, xi: bestXi(save.squad, save.tactics.formation) } });
/** Put a player in a slot; if he was already in the XI, the two swap. */
export function putInSlot(save: ManagerSave, slot: number, playerId: string): ManagerSave {
  const xi = [...save.tactics.xi];
  const from = xi.indexOf(playerId);
  if (from >= 0) xi[from] = xi[slot];
  xi[slot] = playerId;
  return touch({ ...save, tactics: { ...save.tactics, xi } });
}

// ---------------------------------------------------------------------------
// Transfers (window open before each half)
// ---------------------------------------------------------------------------
export const MIN_SQUAD = 16;
export const MAX_SQUAD = 30;

/** Which league files the market draws from: yours and two of similar level. */
export function marketLeagues(save: ManagerSave, world: World) {
  world = careerWorld(world, save);
  const own = world.leagues.find((l) => l.key === save.season?.leagueKey);
  if (!own) return [];
  const rng = new Rng(hash(`${save.id}:${save.season!.year}:${save.season!.halvesPlayed}:mkt`));
  const files = (key: string) => world.clubs.filter((c) => c.leagueKey === key && !isLowerClub(c.id)).map(homeLeague);
  const ownFiles = [...new Set(files(own.key))];
  const near = rng.shuffle(world.leagues.filter((l) => l.key !== own.key && Math.abs(l.strength - own.strength) <= 14 && !["isr3", "isr4"].includes(l.key)));
  // Amateur divisions have no squad files: their market is the league above.
  const fallback = ownFiles.length ? [] : ["isr2"];
  return [...new Set([...ownFiles, ...fallback, ...near.slice(0, 2).map((l) => l.key)])];
}

/** Ten players you could sign, around your level (a few a bit better). */
export function buildMarket(save: ManagerSave, world: World, files: SquadFiles): ManagerSave {
  world = careerWorld(world, save);
  if (!save.windowOpen || !save.clubId) return save;
  const club = clubOf(world, save.clubId);
  const avg = teamLevel(save.squad, save.tactics).avg;
  const rng = new Rng(hash(`${save.id}:${save.season?.year}:${save.season?.halvesPlayed}:market`));
  const have = new Set(save.squad.map((p) => p.id));
  const pool: MarketPlayer[] = [];
  for (const [clubId, rows] of Object.entries(files)) {
    if (clubId === save.clubId) continue;
    const from = world.clubs.find((c) => c.id === clubId);
    if (!from) continue;
    rows.forEach(([name, pos, number, rating, age, nat], i) => {
      const id = `${clubId}-${i}`;
      const a = age ?? 26;
      if (have.has(id) || save.sold.includes(id) || rating < avg - 4 || rating > avg + 10 || a < 18 || a > 33) return;
      const fee = playerValue(rating, a);
      pool.push({ id, name, pos, number, rating, age: a, nat, clubId, fee, refuses: from.reputation > club.reputation + 18 && rating > avg + 4 });
    });
  }
  // A mix: four who'd improve the team, six around your level; mostly ones who'd actually come.
  const better = rng.shuffle(pool.filter((p) => p.rating > avg + 2)).sort((a, b) => Number(a.refuses) - Number(b.refuses)).slice(0, 4);
  const similar = rng.shuffle(pool.filter((p) => p.rating <= avg + 2 && !p.refuses)).slice(0, 10 - better.length);
  const market = [...better, ...similar].sort((a, b) => b.rating - a.rating);
  return { ...save, market };
}

export function canBuy(save: ManagerSave, p: MarketPlayer): "ok" | "money" | "refuses" | "full" {
  if (p.refuses) return "refuses";
  if (save.squad.length >= MAX_SQUAD) return "full";
  return p.fee > save.budget || save.budget < 0 ? "money" : "ok";
}
export function buyPlayer(save: ManagerSave, id: string): ManagerSave {
  const p = save.market.find((m) => m.id === id);
  if (!p || canBuy(save, p) !== "ok") return save;
  const { clubId: _from, fee, refuses: _r, ...rest } = p;
  void _from;
  void _r;
  const player: MPlayer = { ...rest, form: 0.5, injured: 0, apps: 0, goals: 0, assists: 0, joined: save.season?.year };
  return touch(book({ ...save, squad: [...save.squad, player], market: save.market.filter((m) => m.id !== id) }, "buys", fee));
}
export const saleFee = (p: MPlayer) => Math.round(playerValue(p.rating, p.age) * 0.85 / 1000) * 1000;
export function sellPlayer(save: ManagerSave, id: string): ManagerSave {
  const p = save.squad.find((x) => x.id === id);
  if (!p || !save.windowOpen || save.squad.length <= MIN_SQUAD) return save;
  const squad = save.squad.filter((x) => x.id !== id);
  const xi = save.tactics.xi.includes(id) ? bestXi(squad, save.tactics.formation) : save.tactics.xi;
  return touch(book({ ...save, squad, sold: [...save.sold, id], tactics: { ...save.tactics, xi } }, "sales", saleFee(p)));
}

/** League position now. */
export const positionNow = (save: ManagerSave) => (save.season ? sortTable(save.season.table).findIndex((r: TableRow) => r.clubId === save.clubId) + 1 : 0);
