import { isLowerClub } from "../lower-leagues";
import { hash, personName } from "../people";
import { clamp, Rng } from "../rng";
import type { Position, World, WorldClub } from "../types";
import type { SquadFiles, SquadRow } from "./career";
import { book, clubIncome, wageBill, wageOf } from "./finance";
import { bestXi, playerValue, teamLevel } from "./squad";
import type { Bid, Deal, ManagerSave, MPlayer, WorldMove, WorldState } from "./types";

// ---------------------------------------------------------------------------
// The transfer world. Every window the other clubs buy, sell, loan and let
// players go — big clubs take the best players from smaller ones, old
// players are released, young ones go out on loan. You can search the whole
// world, bid, talk contracts, sign free agents and take players on loan; the
// clubs and the players decide.
// ---------------------------------------------------------------------------

/** The squad files are the 2026/27 squads; everything ages from there. */
export const BASE_YEAR = 2026;
export const windowKey = (save: ManagerSave) => `${save.season?.year ?? 0}:${save.season?.halvesPlayed ?? 0}`;
const summer = (save: ManagerSave) => (save.season?.halvesPlayed ?? 0) === 0;

/** The club a squad-file player id belongs to ("<clubId>-<row>"). */
export const originOf = (id: string) => id.slice(0, id.lastIndexOf("-"));

/** A player's hidden ceiling: young players have room to grow, everyone else is what he is. */
export function potentialOf(id: string, rating: number, age: number) {
  const r = new Rng(hash(`${id}:pot`));
  const room = age <= 17 ? r.int(6, 26) : age <= 19 ? r.int(4, 21) : age <= 21 ? r.int(2, 15) : age <= 24 ? r.int(0, 8) : age <= 27 ? r.int(0, 3) : 0;
  return clamp(rating + room, rating, 95);
}

/** A player `years` later: the young grow toward their ceiling, the old fade. */
export function aged(id: string, rating: number, age: number, years: number) {
  const pot = potentialOf(id, rating, age);
  let r = rating;
  let a = age;
  for (let y = 0; y < years; y++) {
    a++;
    const n = (hash(`${id}:age${a}`) % 3) - 1;
    const d = a <= 21 ? 2 + n : a <= 24 ? 1 + n : a <= 29 ? (n > 0 ? 1 : 0) - (n < 0 ? 1 : 0) * 0.5 : a <= 31 ? -1 + n * 0.5 : a <= 33 ? -2 : -3;
    r = clamp(Math.min(r + d, Math.max(pot, r)), 30, 95);
  }
  return { rating: Math.round(r), age: a, pot: Math.max(Math.round(r), pot) };
}

/** How long a transfer ties a player to his new club (2–4 seasons). */
export const contractYears = (id: string, year: number) => 2 + (hash(`${id}:${year}:contract`) % 3);

/** When a player hangs up his boots (34–37). */
const retireAge = (id: string) => 34 + (hash(`${id}:retire`) % 4);

/**
 * A squad-file place `years` after the base year. The real player while he
 * still plays; once he retires, a youngster takes his place (and after him
 * another), so the world never runs out of players however long a career lasts.
 */
export function slotAt(id: string, row: SquadRow, years: number): { id: string; row: SquadRow; pot: number } | null {
  const a0 = row[4] ?? 26;
  if (a0 + years <= retireAge(id)) {
    const a = aged(id, row[3], a0, years);
    return { id, row: [row[0], row[1], row[2], a.rating, a.age, row[5]], pot: a.pot };
  }
  let start = Math.max(1, retireAge(id) - a0 + 1);
  for (let g = 1; g < 20; g++) {
    const sid = `${id}~${g}`;
    const span = retireAge(sid) - 18;
    if (years <= start + span) {
      const seed = hash(`${sid}:regen`);
      const r18 = clamp(row[3] - 14 + (seed % 9), 32, 88);
      const a = aged(sid, r18, 18, years - start);
      return { id: sid, row: [personName(seed, row[5] === "Israel"), row[1], row[2], a.rating, a.age, row[5]], pot: a.pot };
    }
    start += span + 1;
  }
  return null;
}

/** Fewest players a squad needs in each line (a real squad always has them). */
const NEED: [Position[], number][] = [
  [["GK"], 3],
  [["CB"], 4],
  [["LB"], 1],
  [["RB"], 1],
  [["DM", "CM"], 4],
  [["AM", "LW", "RW"], 4],
  [["ST"], 2],
];
export const MIN_SQUAD_ROWS = 23;

/** Fill a thin squad with academy youngsters so every position is covered (seeded per club and year). */
export function topUpSquad(clubId: string, rows: SquadRow[], ids: string[], year: number, level: number, israeli: boolean) {
  const out = { rows: [...rows], ids: [...ids] };
  let k = 0;
  const add = (pos: Position) => {
    const id = `${clubId}-y${year}-${k++}`;
    const seed = hash(`${id}:youth`);
    const age = 18 + (seed % 5);
    out.rows.push([personName(seed, israeli), pos, null, clamp(Math.round(level - 7 + (seed % 7) - (22 - age)), 32, 85), age, israeli ? "Israel" : null]);
    out.ids.push(id);
  };
  for (const [poss, n] of NEED) for (let have = out.rows.filter((r) => poss.includes(r[1])).length; have < n; have++) add(poss[have % poss.length]);
  const fill: Position[] = ["CM", "CB", "ST", "LW", "RB", "LB", "DM", "RW", "AM", "GK"];
  for (let f = 0; out.rows.length < MIN_SQUAD_ROWS; f++) add(fill[f % fill.length]);
  return out;
}

/** A player somewhere in the world (not in your squad). */
export interface WPlayer {
  id: string;
  name: string;
  pos: Position;
  number: number | null;
  rating: number;
  age: number;
  nat: string | null;
  /** Where he plays now, or "free". */
  clubId: string;
  pot: number;
  value: number;
  /** On loan at clubId from this club, until the end of that season. */
  loanFrom?: string;
  loanUntil?: number;
}

const yearOf = (save: ManagerSave) => save.season?.year ?? save.startYear ?? BASE_YEAR;

function wp(id: string, row: SquadRow, clubId: string, years: number, loan?: { from: string; until: number }): WPlayer | null {
  const [name, pos, number, rating, age, nat] = row;
  const a = aged(id, rating, age ?? 26, years);
  if (a.age > 37) return null;
  return { id, name, pos, number, rating: a.rating, age: a.age, nat, clubId, pot: a.pot, value: playerValue(a.rating, a.age), ...(loan ? { loanFrom: loan.from, loanUntil: loan.until } : {}) };
}

/** Everyone in the world right now: the squad files, with every move since applied. Your own players are not in it. */
export function worldPlayers(save: ManagerSave, files: SquadFiles): WPlayer[] {
  const moves = save.world?.moves ?? {};
  const year = yearOf(save);
  const mine = new Set([...save.squad.map((p) => p.id), ...(save.loanedOut ?? []).map((l) => l.player.id)]);
  const out: WPlayer[] = [];
  for (const [clubId, rows] of Object.entries(files)) {
    if (clubId === save.clubId) continue;
    rows.forEach((row, i) => {
      const slot = slotAt(`${clubId}-${i}`, row, year - BASE_YEAR);
      if (!slot || moves[slot.id] || mine.has(slot.id)) return;
      const p = wp(slot.id, slot.row, clubId, 0);
      if (p) out.push({ ...p, pot: Math.max(p.pot, slot.pot) });
    });
  }
  for (const m of Object.values(moves)) {
    if (mine.has(m.id) || m.to === save.clubId || m.to === "gone") continue;
    const p = wp(m.id, m.row, m.to, year - m.year, m.loanUntil !== undefined ? { from: m.from, until: m.loanUntil } : undefined);
    if (p) out.push(p);
  }
  return out;
}

/** A club's squad as it is now (for taking a job there): its file minus who left, plus who arrived, aged to `year`. */
export function squadRowsFor(save: ManagerSave, clubId: string, fileRows: SquadRow[], year: number): { rows: SquadRow[]; ids: string[] } {
  return clubSquadRows(clubId, fileRows, year, save.world?.moves);
}

/**
 * Any club's squad in any season: the file's players aged (the retired
 * replaced by youngsters), the world's moves applied, and topped up so every
 * line is covered. The player career and the manager career both use it.
 */
export function clubSquadRows(clubId: string, fileRows: SquadRow[], year: number, worldMoves?: Record<string, WorldMove>): { rows: SquadRow[]; ids: string[] } {
  const moves = worldMoves ?? {};
  const rows: SquadRow[] = [];
  const ids: string[] = [];
  const add = (id: string, row: SquadRow, from: number) => {
    const a = aged(id, row[3], row[4] ?? 26, year - from);
    if (a.age > 37) return;
    rows.push([row[0], row[1], row[2], a.rating, a.age, row[5]]);
    ids.push(id);
  };
  fileRows.forEach((row, i) => {
    const slot = slotAt(`${clubId}-${i}`, row, year - BASE_YEAR);
    if (!slot) return;
    const m = moves[slot.id];
    if (!m) add(slot.id, slot.row, year);
    else if (m.to === clubId) add(slot.id, m.row, m.year);
  });
  for (const m of Object.values(moves)) if (m.to === clubId && originOf(m.id) !== clubId && m.loanUntil === undefined && !ids.includes(m.id)) add(m.id, m.row, m.year);
  // However the years went, the club still has a full squad.
  const level = fileRows.length ? fileRows.slice().sort((a, b) => b[3] - a[3]).slice(0, 11).reduce((s, r) => s + r[3], 0) / Math.min(11, fileRows.length) : 55;
  const israeli = fileRows.filter((r) => r[5] === "Israel").length > fileRows.length / 2;
  return rows.length >= MIN_SQUAD_ROWS && NEED.every(([poss, n]) => rows.filter((r) => poss.includes(r[1])).length >= n) ? { rows, ids } : topUpSquad(clubId, rows, ids, year, level, israeli);
}

/** The row to store for a player leaving your club (as he is now). */
const rowOf = (p: MPlayer): SquadRow => [p.name, p.pos, p.number, p.rating, p.age, p.nat];

function emptyWorld(): WorldState {
  return { window: "", moves: {}, news: [], delta: {} };
}

/** Record a move in the world (and what it does to both clubs' strength). */
function move(w: WorldState, world: World, m: WorldMove, rating: number) {
  w.moves[m.id] = m;
  const to = world.clubs.find((c) => c.id === m.to);
  const from = world.clubs.find((c) => c.id === m.from);
  // A player better than the team lifts it a little; losing one hurts.
  if (to && m.loanUntil === undefined) w.delta[to.id] = clamp((w.delta[to.id] ?? 0) + Math.max(0, rating - to.teamRating + 2) * 0.07, -4, 4);
  if (from && m.loanUntil === undefined) w.delta[from.id] = clamp((w.delta[from.id] ?? 0) - Math.max(0, rating - from.teamRating + 2) * 0.07, -4, 4);
}

const managerClub = (c: WorldClub) => !isLowerClub(c.id);

/**
 * The window opens: the rest of the world does its business. Runs once per
 * window (summer and winter), seeded, so the same career sees the same news.
 * Also brings bids for your players and your scouts' talent report.
 */
export function simulateWindow(save: ManagerSave, world: World, files: SquadFiles): ManagerSave {
  const key = windowKey(save);
  if (!save.season || !save.clubId || save.world?.window === key) return save;
  const year = save.season.year;
  const rng = new Rng(hash(`${save.id}:${key}:world`));
  const w: WorldState = save.world ? { ...save.world, moves: { ...save.world.moves }, delta: { ...save.world.delta }, news: [] } : emptyWorld();
  const isSummer = summer(save);
  const half = save.season.halvesPlayed;
  const clubById = new Map(world.clubs.map((c) => [c.id, c]));

  // Loans end in the summer: players go back.
  if (isSummer)
    for (const m of Object.values(w.moves))
      if (m.loanUntil !== undefined && m.loanUntil < year) {
        if (originOf(m.id) === m.from) delete w.moves[m.id];
        else w.moves[m.id] = { ...m, to: m.from, loanUntil: undefined };
      }
  // Teams settle: last year's ups and downs fade a little.
  if (isSummer) for (const k of Object.keys(w.delta)) w.delta[k] = Math.round(w.delta[k] * 0.7 * 100) / 100;

  const pool = worldPlayers({ ...save, world: w }, files);
  const moved = new Set<string>();
  // Signed on a contract: nobody sells a player a year after buying him.
  const settled = (p: WPlayer) => {
    const last = save.world?.moves?.[p.id];
    return !!last && last.to !== "free" && last.loanUntil === undefined && year - last.year < contractYears(p.id, last.year);
  };
  const sold = new Map<string, number>();
  const israeli = new Set(world.clubs.filter((c) => world.leagues.find((l) => l.key === c.leagueKey)?.country === "Israel").map((c) => c.id));
  const foreign = new Map<string, number>();
  for (const p of pool) if (israeli.has(p.clubId) && !!p.nat && p.nat !== "Israel") foreign.set(p.clubId, (foreign.get(p.clubId) ?? 0) + 1);
  const foreignFull = (clubId: string, p: WPlayer) => israeli.has(clubId) && !!p.nat && p.nat !== "Israel" && (foreign.get(clubId) ?? 0) >= FOREIGN_LIMIT;
  const deals: WorldMove[] = [];
  const doMove = (p: WPlayer, to: string, fee: number, loan = false) => {
    const m: WorldMove = { id: p.id, row: [p.name, p.pos, p.number, p.rating, p.age, p.nat], from: p.clubId, to, fee: Math.round(fee / 10_000) * 10_000, year, half, ...(loan ? { loanUntil: year } : {}) };
    move(w, world, m, p.rating);
    moved.add(p.id);
    deals.push(m);
    sold.set(p.clubId, (sold.get(p.clubId) ?? 0) + 1);
    if (p.nat && p.nat !== "Israel") {
      if (israeli.has(to)) foreign.set(to, (foreign.get(to) ?? 0) + 1);
      if (israeli.has(p.clubId)) foreign.set(p.clubId, (foreign.get(p.clubId) ?? 1) - 1);
    }
  };

  // Free agents retire or find a club; in the summer, clubs release old players they don't need.
  for (const p of pool.filter((x) => x.clubId === "free")) {
    if (p.age >= 35 && rng.chance(0.5)) {
      w.moves[p.id] = { ...w.moves[p.id], to: "gone" };
      continue;
    }
    if (!rng.chance(isSummer ? 0.45 : 0.25)) continue;
    const fits = world.clubs.filter((c) => managerClub(c) && files[c.id] && c.id !== save.clubId && c.teamRating >= p.rating - 1 && c.teamRating <= p.rating + 6 && !foreignFull(c.id, p));
    if (fits.length) doMove(p, rng.pick(fits).id, 0);
  }
  if (isSummer)
    for (const p of pool) {
      const club = clubById.get(p.clubId);
      if (!club || p.loanFrom || moved.has(p.id)) continue;
      if (p.age >= 31 && p.rating < club.teamRating - 5 && rng.chance(0.3)) doMove(p, "free", 0);
    }

  // Transfers: richer clubs buy more, and they buy from smaller clubs.
  const buyers = world.clubs.filter((c) => managerClub(c) && files[c.id] && c.id !== save.clubId);
  const weightOf = (c: WorldClub) => Math.exp(c.reputation / 18);
  const totalW = buyers.reduce((s, c) => s + weightOf(c), 0);
  const pickBuyer = () => {
    let roll = rng.range(0, totalW);
    return buyers.find((c) => (roll -= weightOf(c)) <= 0) ?? buyers[0];
  };
  const transfers = isSummer ? 110 : 30;
  const sellCap = isSummer ? 2 : 1;
  for (let n = 0; n < transfers; n++) {
    const buyer = pickBuyer();
    const options = pool.filter((p) => {
      if (moved.has(p.id) || p.clubId === buyer.id || p.clubId === "free" || p.loanFrom || p.age > 31) return false;
      if ((sold.get(p.clubId) ?? 0) >= sellCap || settled(p) || foreignFull(buyer.id, p)) return false;
      if (p.rating < buyer.teamRating - 2 || p.rating > buyer.teamRating + 5) return false;
      const seller = clubById.get(p.clubId);
      return !!seller && seller.reputation <= buyer.reputation + 4;
    });
    if (!options.length) continue;
    // The best of a few names the scouts liked.
    const shortlist = rng.shuffle(options).slice(0, 6).sort((a, b) => b.rating + (b.pot - b.rating) * 0.5 - (a.rating + (a.pot - a.rating) * 0.5));
    const p = shortlist[0];
    doMove(p, buyer.id, p.value * rng.range(0.85, 1.45) * (buyer.reputation >= 80 ? 1.2 : 1));
  }
  // Loans: young players who don't play go where they will.
  const loans = isSummer ? 35 : 14;
  const young = rng.shuffle(pool.filter((p) => !moved.has(p.id) && !p.loanFrom && p.clubId !== "free" && p.age <= 22 && p.rating < (clubById.get(p.clubId)?.teamRating ?? 0) - 5));
  for (const p of young.slice(0, loans)) {
    if (settled(p)) continue;
    const to = buyers.filter((c) => c.id !== p.clubId && c.teamRating >= p.rating - 3 && c.teamRating <= p.rating + 2 && !foreignFull(c.id, p));
    if (to.length) doMove(p, rng.pick(to).id, 0, true);
  }
  w.news = deals.sort((a, b) => Number(a.loanUntil !== undefined) - Number(b.loanUntil !== undefined) || b.fee - a.fee || b.row[3] - a.row[3]).slice(0, 150);
  w.window = key;

  return { ...save, world: w, bids: save.squad.length ? bidsForYou({ ...save, world: w }, world, rng) : [], deals: {}, scoutTrips: { window: key, n: 0 }, scouted: talentReport({ ...save, world: w }, pool, rng) };
}

/** Clubs that want your players: your stars draw big clubs, listed players draw anyone. */
function bidsForYou(save: ManagerSave, world: World, rng: Rng): Bid[] {
  const me = world.clubs.find((c) => c.id === save.clubId)!;
  const avg = teamLevel(save.squad, save.tactics).avg;
  const bids: Bid[] = [];
  for (const p of save.squad) {
    if (p.loan) continue;
    const star = p.rating >= avg + 2;
    const chance = p.listed ? 0.85 : star ? 0.25 : 0.04;
    if (!rng.chance(chance)) continue;
    const clubs = world.clubs.filter((c) => managerClub(c) && c.id !== me.id && (p.listed ? Math.abs(c.teamRating - p.rating) <= 5 : c.teamRating >= p.rating - 2 && c.reputation >= me.reputation - 3));
    const n = p.listed ? rng.int(1, 3) : 1;
    for (const c of rng.shuffle(clubs).slice(0, n)) {
      const fee = Math.round((playerValue(p.rating, p.age) * (p.listed ? rng.range(0.6, 1.1) : rng.range(0.95, 1.5))) / 10_000) * 10_000;
      bids.push({ id: `${p.id}:${c.id}`, playerId: p.id, clubId: c.id, fee });
    }
  }
  return bids;
}

// ---------------------------------------------------------------------------
// Scouting: how well you know a player's ceiling.
// ---------------------------------------------------------------------------

/** How wide a scout's guess is at each level (rating points). */
export const SCOUT_WIDTH = [20, 16, 12, 9, 6, 3];
export const scoutLevel = (save: ManagerSave) => save.staff?.scouts ?? 1;
/** Scout trips a window. */
export const scoutTrips = (save: ManagerSave) => 1 + scoutLevel(save) * 2;
export const tripsLeft = (save: ManagerSave) => scoutTrips(save) - (save.scoutTrips?.window === windowKey(save) ? save.scoutTrips.n : 0);

/** The guess: a range that usually holds the truth, wider with worse scouts. */
export function guess(id: string, pot: number, rating: number, width: number) {
  if (width <= 1) return { lo: pot, hi: pot };
  const off = ((hash(`${id}:guess:${width}`) % 1000) / 1000 - 0.5) * width * 0.9;
  const mid = pot + off;
  const lo = Math.max(rating, Math.round(mid - width / 2));
  return { lo, hi: Math.max(lo, Math.round(mid + width / 2)) };
}

/** What you know about a world player's ceiling (null = nobody watched him). */
export function scoutedRange(save: ManagerSave, p: Pick<WPlayer, "id" | "pot" | "rating">) {
  const lvl = save.scouted?.[p.id];
  if (!lvl) return null;
  return guess(p.id, p.pot, p.rating, Math.max(2, SCOUT_WIDTH[lvl] - (save.skills?.youth ?? 0) * 0.4));
}

/** Your own players: the longer they train with you (and the better your staff), the better you know them. */
export function ownRange(save: ManagerSave, p: MPlayer) {
  const pot = p.pot ?? potentialOf(p.id, p.rating, p.age);
  const seasons = p.joined !== undefined ? Math.max(0, (save.season?.year ?? p.joined) - p.joined) : 2;
  const staff = save.staff ?? { scouts: 1, training: 1, academy: 1 };
  const width = Math.max(1, SCOUT_WIDTH[staff.scouts] - seasons * 3 - (staff.training - 1) * 2 - (p.academy ? staff.academy : 0) - (save.skills?.youth ?? 0) * 0.4);
  return guess(p.id, Math.max(pot, p.rating), p.rating, width);
}

/** Send a scout to watch a player. */
export function scoutPlayer(save: ManagerSave, id: string): ManagerSave {
  if (tripsLeft(save) <= 0 || save.scouted?.[id] === scoutLevel(save)) return save;
  const key = windowKey(save);
  const used = save.scoutTrips?.window === key ? save.scoutTrips.n : 0;
  return { ...save, scouted: { ...save.scouted, [id]: scoutLevel(save) }, scoutTrips: { window: key, n: used + 1 } };
}

/** The scouts' report at the start of a window: the young talents they rate highest. Bad scouts get it wrong more often. */
function talentReport(save: ManagerSave, pool: WPlayer[], rng: Rng): Record<string, number> {
  const lvl = scoutLevel(save);
  const noise = SCOUT_WIDTH[lvl] / 2;
  const n = 2 + lvl;
  const picks = pool
    .filter((p) => p.age <= 21 && p.clubId !== "free")
    .map((p) => ({ p, seen: p.pot + rng.normal() * noise }))
    .sort((a, b) => b.seen - a.seen)
    .slice(0, n);
  const out = { ...(save.scouted ?? {}) };
  for (const { p } of picks) out[p.id] = Math.max(out[p.id] ?? 0, lvl);
  return out;
}
export const reportIds = (save: ManagerSave, pool: WPlayer[]) => pool.filter((p) => save.scouted?.[p.id] && p.age <= 21).sort((a, b) => (scoutedRange(save, b)?.hi ?? 0) - (scoutedRange(save, a)?.hi ?? 0));

// ---------------------------------------------------------------------------
// Buying: the club first (fee), then the player (contract).
// ---------------------------------------------------------------------------

const clubOf = (world: World, id: string) => world.clubs.find((c) => c.id === id);
const leagueOf = (world: World, c: WorldClub | undefined) => world.leagues.find((l) => l.key === c?.leagueKey);

/** What his club wants for him (null = not for sale at any normal price). */
export function askingPrice(save: ManagerSave, world: World, p: WPlayer): number | null {
  if (p.clubId === "free") return 0;
  const club = clubOf(world, p.clubId);
  const me = clubOf(world, save.clubId!);
  if (!club || !me) return null;
  const r = new Rng(hash(`${p.id}:${windowKey(save)}:ask`));
  const key = p.rating >= club.teamRating;
  const star = p.rating >= club.teamRating + 3;
  // A star at a club as big as yours: they won't talk unless you go crazy.
  if (star && club.reputation >= me.reputation) return Math.round((p.value * 2.2) / 10_000) * 10_000;
  const mult = (key ? 1.3 : 1.05) * r.range(0.92, 1.12) * (club.reputation > me.reputation + 10 ? 1.15 : 1);
  return Math.round((p.value * mult) / 10_000) * 10_000;
}

export type BidAnswer = "accept" | "counter" | "reject";

/** Make his club an offer. Close to their price: a counter-offer; far below: no. */
export function bid(save: ManagerSave, world: World, p: WPlayer, fee: number): { save: ManagerSave; answer: BidAnswer; counter?: number } {
  const ask = askingPrice(save, world, p) ?? Infinity;
  const deal: Deal = { ...(save.deals?.[p.id] ?? {}), window: windowKey(save) };
  let answer: BidAnswer;
  let counter: number | undefined;
  if (fee >= ask) {
    answer = "accept";
    deal.fee = fee;
  } else if (fee >= ask * 0.82) {
    answer = "counter";
    counter = ask;
    deal.counter = ask;
  } else {
    answer = "reject";
    // A lowball twice and they stop picking up the phone.
    if (deal.counter === -1) deal.refused = true;
    deal.counter = -1;
  }
  return { save: { ...save, deals: { ...save.deals, [p.id]: deal } }, answer, counter };
}
export const acceptCounter = (save: ManagerSave, p: WPlayer): ManagerSave => {
  const d = save.deals?.[p.id];
  return d?.counter && d.counter > 0 ? { ...save, deals: { ...save.deals, [p.id]: { ...d, fee: d.counter } } } : save;
};

export type NoReason = "smallClub" | "weakLeague" | "wage" | "bench" | "manager";

/** The wage he expects to move (a season, €). */
export const expectedWage = (p: Pick<WPlayer, "rating" | "age">) => Math.round((wageOf(p) * 1.15) / 1000) * 1000;

/**
 * Would he come? Your club and league against his, whether he'd play, your
 * name as a manager — and the money (older players care more about it).
 */
export function interest(save: ManagerSave, world: World, p: WPlayer, wage: number) {
  const me = clubOf(world, save.clubId!)!;
  const his = p.clubId === "free" ? undefined : clubOf(world, p.clubId);
  const myLeague = leagueOf(world, me)?.strength ?? 50;
  const hisLeague = his ? (leagueOf(world, his)?.strength ?? 50) : myLeague - 6;
  const avg = teamLevel(save.squad, save.tactics).avg + (save.calib ?? 0);
  const money = p.age >= 30 ? 1.5 : 1;
  const parts: Record<NoReason, number> = {
    smallClub: ((me.reputation - (his?.reputation ?? me.reputation - 8)) * 1.1) / money,
    weakLeague: ((myLeague - hisLeague) * 0.8) / money,
    wage: 45 * (wage / expectedWage(p) - 1) * money,
    bench: p.rating >= avg + 1 ? 8 : p.rating >= avg - 3 ? 2 : -10 + (p.rating - avg + 3) * 1.5,
    manager: (save.manager.reputation - 40) / 6 + (save.skills?.chemistry ?? 0) * 0.6,
  };
  const score = 52 + Object.values(parts).reduce((a, b) => a + b, 0) + ((hash(`${p.id}:${save.id}:mood`) % 13) - 6);
  const worst = (Object.entries(parts) as [NoReason, number][]).sort((a, b) => a[1] - b[1])[0][0];
  return { score: Math.round(score), yes: score >= 50, worst };
}

export type SignBlock = "money" | "wages" | "full" | "fee" | "foreign" | null;

/** The Israeli league: at most this many foreign players in a squad. */
export const FOREIGN_LIMIT = 6;
const israeliClub = (world: World, clubId: string | null | undefined) => world.leagues.find((l) => l.key === world.clubs.find((c) => c.id === clubId)?.leagueKey)?.country === "Israel";
/** Foreign players in your squad, and whether the league caps them. */
export function foreigners(save: ManagerSave, world: World) {
  return { n: save.squad.filter((p) => !!p.nat && p.nat !== "Israel").length, capped: israeliClub(world, save.clubId) };
}

/** Can the deal go through on your side? (budget, wage bill, squad size, the foreigner limit) */
export function canSign(save: ManagerSave, p: WPlayer, wage: number, loan = false, world?: World): SignBlock {
  const deal = save.deals?.[p.id];
  const fee = loan ? Math.round(p.value * 0.08) : p.clubId === "free" ? 0 : (deal?.fee ?? -1);
  if (fee < 0) return "fee";
  if (save.squad.length >= 30) return "full";
  if (world && !!p.nat && p.nat !== "Israel") {
    const f = foreigners(save, world);
    if (f.capped && f.n >= FOREIGN_LIMIT) return "foreign";
  }
  if (fee > save.budget) return "money";
  // The board caps wages at what the club earns.
  if (wageBill(save.squad) + wage > clubIncome(save) * 0.95) return "wages";
  return null;
}

/** Offer him a contract. Yes: he signs. No: he tells you why (twice no and he's gone for this window). */
export function offerContract(save: ManagerSave, world: World, p: WPlayer, wage: number, loan = false): { save: ManagerSave; ok: boolean; reason?: NoReason | SignBlock } {
  const block = canSign(save, p, wage, loan, world);
  if (block) return { save, ok: false, reason: block };
  const i = interest(save, world, p, wage);
  if (!i.yes) {
    const d: Deal = { ...(save.deals?.[p.id] ?? { window: windowKey(save) }), noes: (save.deals?.[p.id]?.noes ?? 0) + 1 };
    return { save: { ...save, deals: { ...save.deals, [p.id]: d } }, ok: false, reason: i.worst };
  }
  const fee = loan ? Math.round(p.value * 0.08) : p.clubId === "free" ? 0 : save.deals![p.id].fee!;
  const year = save.season!.year;
  const player: MPlayer = {
    id: p.id,
    name: p.name,
    pos: p.pos,
    number: p.number,
    rating: p.rating,
    age: p.age,
    nat: p.nat,
    form: 0.3 + (save.skills?.chemistry ?? 0) * 0.05,
    injured: 0,
    apps: 0,
    goals: 0,
    assists: 0,
    joined: year,
    pot: p.pot,
    morale: 70,
    wage,
    ...(loan ? { loan: { from: p.clubId, until: year } } : {}),
  };
  const w = save.world ?? emptyWorld();
  const moves = { ...w.moves };
  const news = [...w.news];
  if (!loan) {
    const m: WorldMove = { id: p.id, row: [p.name, p.pos, p.number, p.rating, p.age, p.nat], from: p.clubId, to: save.clubId!, fee, year, half: save.season!.halvesPlayed };
    moves[p.id] = m;
    news.unshift(m);
  }
  const deals = { ...save.deals };
  delete deals[p.id];
  const next: ManagerSave = { ...save, squad: [...save.squad, player], world: { ...w, moves, news }, deals };
  return { save: book(next, "buys", fee), ok: true };
}

/** Will his club lend him to you? Only a young or fringe player, and only if you'll play him. */
export function loanAnswer(save: ManagerSave, world: World, p: WPlayer): "yes" | "noKey" | "noPlay" | "free" {
  if (p.clubId === "free") return "free";
  const club = clubOf(world, p.clubId);
  if (!club || p.loanFrom) return "noKey";
  if (p.rating >= club.teamRating - 2 && p.age > 22) return "noKey";
  const avg = teamLevel(save.squad, save.tactics).avg + (save.calib ?? 0);
  return p.rating >= avg - 4 ? "yes" : "noPlay";
}

// ---------------------------------------------------------------------------
// Selling and loaning out your own players.
// ---------------------------------------------------------------------------

/** Put him on the transfer list (or take him off). A starter takes it badly. */
export function toggleListed(save: ManagerSave, id: string): ManagerSave {
  const avg = teamLevel(save.squad, save.tactics).avg;
  return { ...save, squad: save.squad.map((p) => (p.id !== id ? p : { ...p, listed: !p.listed, morale: clamp((p.morale ?? 60) + (p.listed ? 6 : p.rating >= avg ? -18 : -6), 0, 100) })) };
}

/** Sell to the club that bid. */
export function acceptBid(save: ManagerSave, bidId: string): ManagerSave {
  const b = save.bids?.find((x) => x.id === bidId);
  const p = save.squad.find((x) => x.id === b?.playerId);
  if (!b || !p || save.squad.length <= 16) return save;
  const squad = save.squad.filter((x) => x.id !== p.id);
  const xi = save.tactics.xi.includes(p.id) ? bestXi(squad, save.tactics.formation) : save.tactics.xi;
  const w = save.world ?? emptyWorld();
  const m: WorldMove = { id: p.id, row: rowOf(p), from: save.clubId!, to: b.clubId, fee: b.fee, year: save.season!.year, half: save.season!.halvesPlayed };
  const next: ManagerSave = {
    ...save,
    squad,
    tactics: { ...save.tactics, xi },
    sold: [...save.sold, p.id],
    bids: (save.bids ?? []).filter((x) => x.playerId !== p.id),
    world: { ...w, moves: { ...w.moves, [p.id]: m }, news: [m, ...w.news] },
  };
  return book(next, "sales", b.fee);
}

/** Turn a bid down. A player who wanted the move may sulk. */
export function rejectBid(save: ManagerSave, world: World, bidId: string): { save: ManagerSave; upset: boolean } {
  const b = save.bids?.find((x) => x.id === bidId);
  if (!b) return { save, upset: false };
  const club = clubOf(world, b.clubId);
  const me = clubOf(world, save.clubId!);
  const bigger = !!club && !!me && club.reputation > me.reputation + 5;
  const upset = bigger && new Rng(hash(`${bidId}:${windowKey(save)}:upset`)).chance(0.55 - (save.skills?.chemistry ?? 0) * 0.03);
  return {
    save: { ...save, bids: (save.bids ?? []).filter((x) => x.id !== bidId), squad: upset ? save.squad.map((p) => (p.id === b.playerId ? { ...p, morale: clamp((p.morale ?? 60) - 20, 0, 100), form: clamp(p.form - 0.8, -3, 3) } : p)) : save.squad },
    upset,
  };
}

/** Clubs that would take him on loan (where he'd play). */
export function loanClubs(save: ManagerSave, world: World, id: string): WorldClub[] {
  const p = save.squad.find((x) => x.id === id);
  if (!p) return [];
  const rng = new Rng(hash(`${id}:${windowKey(save)}:loanout`));
  const pool = world.clubs.filter((c) => managerClub(c) && c.id !== save.clubId && c.teamRating >= p.rating - 5 && c.teamRating <= p.rating + 3);
  return rng.shuffle(pool).slice(0, 3).sort((a, b) => b.teamRating - a.teamRating);
}

/** Send him out on loan for the rest of the season. Older or important players may refuse. */
export function loanOut(save: ManagerSave, id: string, clubId: string): { save: ManagerSave; ok: boolean } {
  const p = save.squad.find((x) => x.id === id);
  if (!p || p.loan || save.squad.length <= 16) return { save, ok: false };
  const avg = teamLevel(save.squad, save.tactics).avg;
  const refuse = (p.age >= 27 || p.rating >= avg) && new Rng(hash(`${id}:${clubId}:${windowKey(save)}:refuse`)).chance(p.age >= 27 ? 0.6 : 0.4);
  if (refuse) return { save: { ...save, squad: save.squad.map((x) => (x.id === id ? { ...x, morale: clamp((x.morale ?? 60) - 10, 0, 100) } : x)) }, ok: false };
  const squad = save.squad.filter((x) => x.id !== id);
  const xi = save.tactics.xi.includes(id) ? bestXi(squad, save.tactics.formation) : save.tactics.xi;
  return { save: { ...save, squad, tactics: { ...save.tactics, xi }, loanedOut: [...(save.loanedOut ?? []), { player: { ...p, listed: false }, clubId, until: save.season!.year }] }, ok: true };
}

/**
 * End of season: your loanees come back (better if they played), players you
 * borrowed go home.
 */
export function returnLoans(save: ManagerSave, world: World, rng: Rng): ManagerSave {
  const year = save.season?.year ?? 0;
  const back: MPlayer[] = [];
  const still: NonNullable<ManagerSave["loanedOut"]> = [];
  for (const l of save.loanedOut ?? []) {
    if (l.until > year) {
      still.push(l);
      continue;
    }
    const club = clubOf(world, l.clubId);
    const starter = !!club && l.player.rating >= club.teamRating - 2;
    const pot = l.player.pot ?? l.player.rating;
    const grow = l.player.age <= 23 ? (starter ? rng.int(1, 4) : rng.int(0, 1)) : starter ? rng.int(0, 1) : 0;
    back.push({ ...l.player, rating: Math.min(Math.max(pot, l.player.rating), l.player.rating + grow), morale: starter ? 72 : 52, form: starter ? 0.6 : -0.3 });
  }
  const squad = [...save.squad.filter((p) => !p.loan || p.loan.until > year), ...back];
  return { ...save, squad, loanedOut: still };
}

/**
 * The same transfer world, seen by a player: before each half the clubs do
 * their business (yours too — a teammate can be sold, a star can arrive).
 * The result is kept on the player's save and carried into a manager career.
 */
export function playerWorldWindow(base: { id: string; year: number; half: number; world?: WorldState }, world: World, files: SquadFiles): WorldState {
  const shim = { id: base.id, clubId: "-", squad: [], loanedOut: [], season: { year: base.year, halvesPlayed: base.half }, world: base.world } as unknown as ManagerSave;
  return simulateWindow(shim, world, files).world ?? emptyWorld();
}

/** A club's squad rows with the world's moves applied: who left is gone, who arrived is in (rating as he was when he moved). */
export function movedSquad<T extends { id: string }>(clubId: string, players: T[], moves: Record<string, WorldMove> | undefined, make: (m: WorldMove) => T): T[] {
  if (!moves) return players;
  const out = players.filter((p) => !moves[p.id] || moves[p.id].to === clubId);
  for (const m of Object.values(moves)) if (m.to === clubId && !out.some((p) => p.id === m.id)) out.push(make(m));
  return out;
}

/** The window's headline deals: the biggest fees in the world, plus every deal touching these clubs. */
export function notableDeals(w: WorldState | undefined, clubIds: string[] = [], n = 6): WorldMove[] {
  if (!w) return [];
  const mine = w.news.filter((m) => clubIds.includes(m.to) || clubIds.includes(m.from));
  const big = w.news.filter((m) => m.loanUntil === undefined && m.to !== "free" && m.fee > 0 && !mine.includes(m));
  return [...mine.slice(0, 3), ...big].slice(0, n);
}
