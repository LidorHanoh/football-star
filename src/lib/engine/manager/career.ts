import { BALANCE } from "../balance";
import { isLowerClub } from "../lower-leagues";
import { hash, personName } from "../people";
import { clamp, newSeed, Rng } from "../rng";
import { record, roundRobin, sortTable } from "../season";
import type { Position, TableRow, World, WorldClub } from "../types";
import { bestXi, clampForm, clubBudget, matchXi, playerValue, teamLevel } from "./squad";
import type { Formation, JobOffer, LiveMatch, ManagerSave, MarketPlayer, MMatch, MPlayer, MSeason, MSummary, Objective, TeamTalk } from "./types";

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

/** What the board expects, from where the club ranks in its league. */
export function objectiveFor(world: World, club: WorldClub): { objective: Objective; target: number } {
  const clubs = leagueClubs(world, club.leagueKey).sort((a, b) => b.teamRating - a.teamRating || b.reputation - a.reputation);
  const rank = clubs.findIndex((c) => c.id === club.id) + 1;
  const n = clubs.length;
  if (rank === 1) return { objective: "title", target: 1 };
  if (rank <= 3) return { objective: "top3", target: 3 };
  if (rank <= Math.floor(n / 2)) return { objective: "topHalf", target: Math.floor(n / 2) };
  return { objective: "survive", target: n - 2 };
}

/**
 * Who calls you. A new manager starts in Israel: a struggling Premier League
 * club and two Liga Leumit sides. Later it depends on your reputation; after
 * a sacking the phone rings less (and maybe not at all).
 */
export function jobOffers(save: ManagerSave, world: World, mode: "start" | "season" | "sacked"): JobOffer[] {
  const rng = new Rng(hash(`${save.id}:${save.season?.year ?? 0}:${save.history.length}:${mode}:jobs`));
  const make = (club: WorldClub): JobOffer => ({ id: `${club.id}:${save.history.length}`, clubId: club.id, ...objectiveFor(world, club), budget: clubBudget(club.reputation) });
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

/** Sign for a club: its real squad becomes yours, the board sets a target, the summer window opens. */
export function takeJob(save: ManagerSave, offerId: string, world: World, squadRows: SquadRow[]): ManagerSave {
  const offer = save.offers.find((o) => o.id === offerId);
  if (!offer) return save;
  const club = clubOf(world, offer.clubId);
  // After a sacking (mid-season or at the end) the new job starts next summer.
  const year = save.season ? save.season.year + 1 : MANAGER_START_YEAR;
  const squad: MPlayer[] = squadRows.map(([name, pos, number, rating, age, nat], i) => ({ id: `${club.id}-${i}`, name, pos, number, rating, age: age ?? 26, nat, form: 0, injured: 0, apps: 0, goals: 0, assists: 0 }));
  const formation = pickFormation(squad);
  const next: ManagerSave = {
    ...save,
    calib: calibrate(club, squad, formation),
    phase: "season",
    clubId: club.id,
    squad,
    tactics: { formation, mentality: "balanced", xi: bestXi(squad, formation) },
    confidence: clamp(55 + Math.round(save.manager.reputation / 10), 50, 70),
    budget: offer.budget,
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
  const club = clubOf(world, save.clubId!);
  const rng = new Rng(save.rng);
  const n = leagueClubs(world, club.leagueKey).length;
  const season: MSeason = {
    year,
    leagueKey: club.leagueKey,
    halvesPlayed: 0,
    round: 0,
    table: leagueClubs(world, club.leagueKey).map((c) => ({ clubId: c.id, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 })),
    matches: [],
    ...objectiveFor(world, club),
    bigRounds: planBigRounds(rng, n - 1, 0),
  };
  return { ...save, season, windowOpen: true, market: [], rng: rng.state };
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

/** Your next match (opponent and venue), or null when the half is done. */
export function nextFixture(save: ManagerSave, world: World) {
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
  const s = save.season;
  if (!s || s.live || save.phase !== "season") return save;
  const fx = nextFixture(save, world);
  if (!fx) return save;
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
  const lvl = teamLevel(save.squad, save.tactics);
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

/** Your half-time call in a big match: finish the second half. */
export function halfTime(save: ManagerSave, world: World, talk: TeamTalk): ManagerSave {
  const live = save.season?.live;
  if (!live) return save;
  const r = new Rng(live.seed);
  const gf = live.htFor + poisson(live.xgFor * TALK[talk].for, r);
  const ga = live.htAgainst + poisson(live.xgAgainst * TALK[talk].against, r);
  const rng = new Rng(save.rng);
  const odds = outcomeOdds(0, 0, live.xgFor / 0.55, live.xgAgainst / 0.55);
  const season = { ...save.season!, live: undefined };
  return touch(finishMatch({ ...save, season }, world, rng, { round: live.round, opponentId: live.opponentId, home: live.home, gf, ga, talk: { pick: talk, htFor: live.htFor, htAgainst: live.htAgainst } }, odds));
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
  const table = s.table.map((r) => ({ ...r }));
  record(table.find((r) => r.clubId === save.clubId)!, m.gf, m.ga);
  record(table.find((r) => r.clubId === m.opponentId)!, m.ga, m.gf);
  const res = m.gf > m.ga ? 1 : m.gf === m.ga ? 0 : -1;
  const inXi = new Set(xi.map((p) => p.id));
  const squad = save.squad.map((p) => {
    if (!inXi.has(p.id)) return { ...p, injured: Math.max(0, p.injured - 1), form: clampForm(p.form * 0.9) };
    const g = scorers.filter((id) => id === p.id).length;
    const a = assists.filter((id) => id === p.id).length;
    const hurt = rng.chance(0.012) ? rng.int(1, 6) : 0;
    return { ...p, apps: p.apps + 1, goals: p.goals + g, assists: p.assists + a, injured: hurt, form: clampForm(p.form * 0.8 + res * 0.5 + g * 0.6 + a * 0.3 + rng.normal() * 0.3) };
  });
  // The board: points against what they expected from this fixture.
  const pts = res === 1 ? 3 : res === 0 ? 1 : 0;
  const expected = odds.win * 3 + odds.draw;
  let confidence = clamp(save.confidence + (pts - expected) * 3.2 + rng.normal() * 1.2, 0, 100);
  const round = s.round + 1;
  const match: MMatch = { ...m, half, scorers, assists };
  let next: ManagerSave = { ...save, squad, rng: rng.state, season: { ...s, table, round, matches: [...s.matches, match] } };
  const perHalf = clubs.length - 1;
  if (round === perHalf * half) {
    // End of the half: the table against the target.
    const pos = sortTable(table).findIndex((r) => r.clubId === save.clubId) + 1;
    confidence = clamp(confidence + clamp((s.target - pos) * 1.6, -10, 8), 0, 100);
    next = { ...next, confidence: Math.round(confidence) };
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

export function summarize(save: ManagerSave, sacked = false): MSummary {
  const s = save.season!;
  const table = sortTable(s.table);
  const row = table.find((r) => r.clubId === save.clubId)!;
  const pos = table.indexOf(row) + 1;
  const top = [...save.squad].sort((a, b) => b.goals - a.goals)[0];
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
    champion: !sacked && pos === 1 && s.halvesPlayed === 2,
    ...(sacked ? { sacked: true } : {}),
  };
}

function sack(save: ManagerSave, world: World): ManagerSave {
  const summary = summarize(save, true);
  const fired: ManagerSave = {
    ...save,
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
  if (save.phase !== "season-end" || !save.season) return save;
  const rng = new Rng(save.rng);
  const sum = summarize(save);
  const club = clubOf(world, save.clubId!);
  const repDelta = sum.met ? 4 + (sum.champion ? 8 : 0) + (sum.target - sum.pos) * 0.8 : -3 - (sum.pos - sum.target) * 0.8;
  const manager = { ...save.manager, age: save.manager.age + 1, reputation: Math.round(clamp(save.manager.reputation + repDelta, 1, 99)) };
  const base: ManagerSave = { ...save, manager, history: [...save.history, sum], titles: sum.champion ? [...save.titles, { year: sum.year, clubId: club.id }] : save.titles };
  if (!sum.met && sum.pos > sum.target + 3 && save.confidence < 35) {
    const fired: ManagerSave = { ...base, phase: "sacked", sackedBy: [...save.sackedBy, club.id] };
    const offers = jobOffers(fired, world, "sacked");
    return touch({ ...fired, rng: rng.state, offers, phase: offers.length ? "sacked" : "finished" });
  }
  const squad = develop(save.squad, rng, club, world, save.season.year + 1);
  const xi = save.tactics.xi.every((id) => squad.some((p) => p.id === id)) ? save.tactics.xi : bestXi(squad, save.tactics.formation);
  const next: ManagerSave = {
    ...base,
    phase: "season",
    squad,
    tactics: { ...save.tactics, xi },
    budget: Math.round(save.budget * 0.5 + clubBudget(club.reputation) * (sum.met ? 1 : 0.7)),
    confidence: Math.round(clamp(50 + (sum.met ? 15 : -5) + (save.confidence - 50) * 0.3, 35, 80)),
    offers: sum.met ? jobOffers(base, world, "season") : [],
    rng: rng.state,
  };
  return touch(startSeason(next, world, save.season.year + 1));
}

const ACADEMY_POS: Position[] = ["GK", "CB", "LB", "RB", "DM", "CM", "AM", "LW", "RW", "ST"];
function develop(squad: MPlayer[], rng: Rng, club: WorldClub, world: World, year: number): MPlayer[] {
  const grown = squad
    .map((p) => {
      const age = p.age + 1;
      const d = age <= 21 ? rng.int(1, 4) : age <= 25 ? rng.int(0, 2) : age <= 29 ? rng.int(-1, 1) : age <= 32 ? -rng.int(0, 2) : -rng.int(1, 4);
      const played = p.apps >= 15 && age <= 25 ? 1 : 0;
      return { ...p, age, rating: clamp(p.rating + d + played, 30, 95), apps: 0, goals: 0, assists: 0, form: 0, injured: 0 };
    })
    .filter((p) => !(p.age >= 37 || (p.age >= 35 && rng.chance(0.5))));
  const israeli = world.leagues.find((l) => l.key === club.leagueKey)?.country === "Israel";
  for (let i = 0; i < 2; i++) {
    const seed = hash(`${club.id}:${year}:academy${i}`);
    grown.push({ id: `${club.id}-a${year}-${i}`, name: personName(seed, israeli), pos: rng.pick(ACADEMY_POS), number: null, rating: clamp(club.teamRating - 14 + rng.int(-3, 4), 30, 80), age: 17, nat: israeli ? "Israel" : null, form: 0, injured: 0, apps: 0, goals: 0, assists: 0, joined: year, academy: true });
  }
  return grown;
}

/** Leave for a club that called after a good season (squad rows of the new club). */
export function moveClub(save: ManagerSave, offerId: string, world: World, squadRows: SquadRow[]): ManagerSave {
  const offer = save.offers.find((o) => o.id === offerId);
  if (!offer || !save.season) return save;
  const club = clubOf(world, offer.clubId);
  const squad: MPlayer[] = squadRows.map(([name, pos, number, rating, age, nat], i) => ({ id: `${club.id}-${i}`, name, pos, number, rating, age: (age ?? 26) + 1, nat, form: 0, injured: 0, apps: 0, goals: 0, assists: 0 }));
  const formation = pickFormation(squad);
  const moved: ManagerSave = { ...save, calib: calibrate(club, squad, formation), clubId: club.id, squad, tactics: { formation, mentality: "balanced", xi: bestXi(squad, formation) }, budget: offer.budget, confidence: 60, offers: [], sold: [] };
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
  const own = world.leagues.find((l) => l.key === save.season?.leagueKey);
  if (!own) return [];
  const rng = new Rng(hash(`${save.id}:${save.season!.year}:${save.season!.halvesPlayed}:mkt`));
  const near = rng.shuffle(world.leagues.filter((l) => l.key !== own.key && Math.abs(l.strength - own.strength) <= 14 && !["isr3", "isr4"].includes(l.key)));
  return [own.key, ...near.slice(0, 2).map((l) => l.key)];
}

/** Ten players you could sign, around your level (a few a bit better). */
export function buildMarket(save: ManagerSave, world: World, files: SquadFiles): ManagerSave {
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
  return p.fee > save.budget ? "money" : "ok";
}
export function buyPlayer(save: ManagerSave, id: string): ManagerSave {
  const p = save.market.find((m) => m.id === id);
  if (!p || canBuy(save, p) !== "ok") return save;
  const { clubId: _from, fee, refuses: _r, ...rest } = p;
  void _from;
  void _r;
  const player: MPlayer = { ...rest, form: 0.5, injured: 0, apps: 0, goals: 0, assists: 0, joined: save.season?.year };
  return touch({ ...save, budget: save.budget - fee, squad: [...save.squad, player], market: save.market.filter((m) => m.id !== id) });
}
export const saleFee = (p: MPlayer) => Math.round(playerValue(p.rating, p.age) * 0.85 / 1000) * 1000;
export function sellPlayer(save: ManagerSave, id: string): ManagerSave {
  const p = save.squad.find((x) => x.id === id);
  if (!p || !save.windowOpen || save.squad.length <= MIN_SQUAD) return save;
  const squad = save.squad.filter((x) => x.id !== id);
  const xi = save.tactics.xi.includes(id) ? bestXi(squad, save.tactics.formation) : save.tactics.xi;
  return touch({ ...save, squad, budget: save.budget + saleFee(p), sold: [...save.sold, id], tactics: { ...save.tactics, xi } });
}

/** League position now. */
export const positionNow = (save: ManagerSave) => (save.season ? sortTable(save.season.table).findIndex((r: TableRow) => r.clubId === save.clubId) + 1 : 0);
