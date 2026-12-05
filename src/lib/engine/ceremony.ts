import { AWARD_KEYS, type AwardKey, awardTable, leagueLeaders, type LeaderLine, teamBonus } from "./awards";
import { isLeague } from "./competitions";
import { hash } from "./people";
import { clamp, Rng } from "./rng";
import { sortTable } from "./season";
import type { Bars, BallonResult, CareerSave, World } from "./types";

// ---------------------------------------------------------------------------
// The awards night at the end of the season: every award is presented on
// stage, nominees first, then the envelope. Win one and you make a speech.
// ---------------------------------------------------------------------------

export type ShowSection = "champion" | AwardKey;

export interface Nominee {
  line?: LeaderLine;
  clubId: string;
  you?: boolean;
  /** The number that got them here (goals, assists, rating, clean sheets; points for the champion). */
  value: number;
  /** What their team's season added (player of the season / defender of the season). */
  bonus?: number;
}

/** The night's sections, each with its top three (the winner first). */
export function awardsNight(save: CareerSave): { key: ShowSection; nominees: Nominee[] }[] {
  const s = save.season;
  if (!s || !save.contract) return [];
  const table = sortTable(s.table);
  const out: { key: ShowSection; nominees: Nominee[] }[] = [];
  if (table.length && save.contract.level === "first") out.push({ key: "champion", nominees: table.slice(0, 3).map((r) => ({ clubId: r.clubId, you: r.clubId === save.contract!.clubId, value: r.pts })) });
  const lines = leagueLeaders(save);
  const value = (k: AwardKey, l: LeaderLine) => (k === "goldenBoot" ? l.goals : k === "playmaker" ? l.assists : k === "goldenGlove" ? l.cleanSheets : l.rating);
  for (const k of AWARD_KEYS) {
    const top = awardTable(lines, k).slice(0, 3);
    if (top.length) out.push({ key: k, nominees: top.map((l) => ({ line: l, clubId: l.clubId, you: l.you, value: value(k, l), ...((k === "playerOfSeason" || k === "wall") && teamBonus(l) ? { bonus: teamBonus(l) } : {}) })) });
  }
  return out;
}

/** What you won on the night (the league title counts if you played your part). */
export const wonOnNight = (save: CareerSave) => awardsNight(save).filter((x) => x.nominees[0]?.you).map((x) => x.key);

/** Things you can say on stage. */
export type SpeechId = "team" | "fans" | "family" | "cocky" | "coach" | "rivals" | "country" | "humble" | "hungry";
export const SPEECHES: Record<SpeechId, Partial<Bars>> = {
  team: { chemistry: 7, trust: 3 },
  fans: { fans: 9, chemistry: 1 },
  family: { morale: 8, fans: 3 },
  coach: { trust: 8, chemistry: 2 },
  cocky: { fans: 5, morale: 6, chemistry: -6, trust: -3 },
  rivals: { fans: 4, chemistry: 3, morale: 2 },
  country: { fans: 8, morale: 3 },
  humble: { trust: 4, chemistry: 4 },
  hungry: { training: 8, morale: 4 },
};
export const SPEECH_IDS = Object.keys(SPEECHES) as SpeechId[];

const addBars = (bars: Bars, d: Partial<Bars>, scale = 1): Bars => {
  const out = { ...bars };
  for (const [k, v] of Object.entries(d) as [keyof Bars, number][]) out[k] = Math.round(clamp((out[k] ?? 50) + v * scale, 0, 100));
  return out;
};

/** The awards night is over: what you said (if you won something) moves your bars. */
export function finishAwardsNight(save: CareerSave, speech?: SpeechId): CareerSave {
  if (!save.season) return save;
  const bars = speech ? addBars(save.bars, SPEECHES[speech]) : save.bars;
  return { ...save, bars, season: { ...save.season, ceremony: { done: true, ...(speech ? { speech } : {}) } } };
}

// ---------------------------------------------------------------------------
// The Ballon d'Or. The best players in the world against your season: goals,
// assists, ratings, trophies — and the stage you did it on. A different legend
// hands it over every year.
// ---------------------------------------------------------------------------

/** Former winners and legends who present the Golden Ball. */
export const PRESENTERS = [
  "Zinedine Zidane",
  "Ronaldo Nazário",
  "Kaká",
  "Ronaldinho",
  "Luís Figo",
  "Andriy Shevchenko",
  "George Weah",
  "Marco van Basten",
  "Fabio Cannavaro",
  "Luka Modrić",
  "Karim Benzema",
  "Pavel Nedvěd",
  "Rivaldo",
  "Michael Owen",
  "Lothar Matthäus",
  "Ruud Gullit",
  "Hristo Stoichkov",
  "Didier Drogba",
];
/** This year's presenter: a new face every year (the order is shuffled per career). */
export function presenterFor(careerId: string, year: number) {
  const order = new Rng(hash(`${careerId}:presenters`)).shuffle([...PRESENTERS]);
  return order[((year % order.length) + order.length) % order.length];
}

/** One of the world's best (from the real squads). */
export interface Candidate {
  name: string;
  clubId: string;
  rating: number;
}

const TROPHY_POINTS: Record<string, number> = { cl: 30, el: 11, league: 14, cup: 5, wc: 34, euro: 24, copa: 24, goldenBoot: 6, playerOfSeason: 6, playmaker: 4, goldenGlove: 4, wall: 4 };
const TEAM_TROPHIES = ["league", "cup", "cl", "el", "wc", "euro", "copa"];

/** How the voters see your season, part by part (same scale as the world's best). */
export interface BallonParts {
  /** Your match ratings. */
  form: number;
  /** Goals and assists (clean sheets for keepers and defenders). */
  numbers: number;
  /** Team trophies — the league, cups, Europe, a national tournament — plus doubles and trebles. */
  team: number;
  /** Individual awards from the league's night. */
  awards: number;
  /** Your name: how good you are. */
  name: number;
  /** Not enough games. */
  missed: number;
  /** League strength: a great season in a small league barely registers (0.15–1.05). */
  stage: number;
  total: number;
}

export function ballonParts(save: CareerSave, world: World, trophies: string[]): BallonParts | null {
  const s = save.season;
  if (!s || !save.contract || save.contract.level !== "first") return null;
  const league = world.leagues.find((l) => l.key === s.leagueKey);
  const played = s.matches.filter((m) => m.minutes);
  const ratings = played.map((m) => m.rating ?? 0).filter(Boolean);
  const avg = ratings.length ? ratings.reduce((a, b) => a + b, 0) / ratings.length : 6;
  const goals = s.matches.reduce((t, m) => t + m.goals, 0);
  const assists = s.matches.reduce((t, m) => t + m.assists, 0);
  const keeper = save.player.position === "GK";
  const defender = ["CB", "LB", "RB", "DM"].includes(save.player.position);
  const cleanSheets = played.filter((m) => isLeague(m) && m.goalsAgainst === 0).length;
  // Defenders and keepers are judged on ratings and clean sheets more than numbers.
  const numbers = keeper ? cleanSheets * 2.2 : defender ? goals * 1.6 + assists * 1 + cleanSheets * 0.8 : goals * 1.1 + assists * 0.7;
  const won = trophies.filter((k) => TEAM_TROPHIES.includes(k));
  const has = (k: string) => trophies.includes(k);
  // The voters love a double, and a treble most of all; a season with nothing won costs you.
  const combo = has("league") && has("cup") && has("cl") ? 22 : has("league") && has("cl") ? 12 : has("league") && has("cup") ? 6 : has("cl") && has("cup") ? 6 : 0;
  const team = won.reduce((t, k) => t + (TROPHY_POINTS[k] ?? 0), 0) + combo - (won.length ? 0 : 10);
  const awards = trophies.filter((k) => !TEAM_TROPHIES.includes(k)).reduce((t, k) => t + (TROPHY_POINTS[k] ?? 0), 0);
  const form = (avg - 6.5) * 22;
  const name = (save.player.rating - 80) * 3;
  const missed = played.length < 15 ? -25 : 0;
  const stage = clamp(((league?.strength ?? 50) / 90) ** 2, 0.15, 1.05);
  const total = Math.round((form + numbers + team + awards + name + missed) * stage * 10) / 10;
  return { form, numbers, team, awards, name, missed, stage, total };
}

/** How the voters see your season (same scale as the world's best). */
export function ballonScore(save: CareerSave, world: World, trophies: string[]): number {
  return ballonParts(save, world, trophies)?.total ?? 0;
}

/** The world's best this year (seeded per career and year). */
function fieldScore(c: Candidate, world: World, rng: Rng) {
  const club = world.clubs.find((x) => x.id === c.clubId);
  return 50 + (c.rating - 85) * 6 + ((club?.teamRating ?? 75) - 80) * 1.5 + rng.normal() * 14;
}

/** Your place among the world's best, and the night's top ten (null = not one of the 30 nominees). */
export function ballonVote(save: CareerSave, world: World, candidates: Candidate[], trophies: string[]): BallonResult | null {
  const s = save.season;
  if (!s) return null;
  const rng = new Rng(hash(`${save.id}:${s.year}:ballon`));
  // One entry per name (some players appear in two squad files).
  const seen = new Set<string>();
  const field = candidates
    .filter((c) => c.name !== save.player.name && !seen.has(c.name) && seen.add(c.name))
    .sort((a, b) => b.rating - a.rating)
    .slice(0, 40)
    .map((c) => ({ ...c, score: fieldScore(c, world, rng) }));
  const mine = ballonScore(save, world, trophies);
  const all = [...field, { name: "you", clubId: save.contract!.clubId, rating: save.player.rating, score: mine, you: true as const }].sort((a, b) => b.score - a.score);
  const place = all.findIndex((x) => "you" in x) + 1;
  const presenter = presenterFor(save.id, s.year);
  const top = all.slice(0, 10).map((x) => ({ name: x.name, clubId: x.clubId, ...("you" in x ? { you: true } : {}) }));
  if (place > 30) return { place: 0, winner: top[0].name, top, presenter };
  return { place, winner: place === 1 ? save.player.name : top[0].name, top, presenter };
}

/** Store the vote on the season (once). */
export const setBallon = (save: CareerSave, result: BallonResult | null): CareerSave => (save.season ? { ...save, season: { ...save.season, ballon: result } } : save);

/** You won it: the speech. Bigger stage, bigger reactions. */
export function ballonSpeech(save: CareerSave, speech: SpeechId): CareerSave {
  const b = save.season?.ballon;
  if (!b || b.place !== 1 || b.answer) return save;
  return { ...save, bars: addBars(save.bars, SPEECHES[speech], 1.6), season: { ...save.season!, ballon: { ...b, answer: speech } } };
}

/** How you take a near miss. Each answer has a chance to fire you up — or to make you lose your way. */
export type MissAnswer = "fuel" | "blame" | "congrats" | "silent" | "joke" | "team";
export const MISS_ODDS: Record<MissAnswer, { motivated: number; lost: number }> = {
  fuel: { motivated: 0.72, lost: 0.15 },
  blame: { motivated: 0.3, lost: 0.55 },
  congrats: { motivated: 0.35, lost: 0.08 },
  silent: { motivated: 0.5, lost: 0.25 },
  joke: { motivated: 0.25, lost: 0.1 },
  team: { motivated: 0.45, lost: 0.1 },
};
export const MISS_ANSWERS = Object.keys(MISS_ODDS) as MissAnswer[];

export function ballonMiss(save: CareerSave, answer: MissAnswer): CareerSave {
  const b = save.season?.ballon;
  if (!b || b.place <= 1 || b.answer) return save;
  const roll = new Rng(hash(`${save.id}:${save.season!.year}:${answer}:drive`)).next();
  const o = MISS_ODDS[answer];
  const drive = roll < o.motivated ? "motivated" : roll < o.motivated + o.lost ? "lost" : "calm";
  const d: Partial<Bars> = drive === "motivated" ? { morale: 12, training: 14 } : drive === "lost" ? { morale: -14, training: -12, form: -10 } : { morale: 3 };
  if (answer === "blame") d.fans = (d.fans ?? 0) + 4;
  if (answer === "congrats") d.fans = (d.fans ?? 0) + 3;
  if (answer === "joke") d.fans = (d.fans ?? 0) + 5;
  if (answer === "team") d.chemistry = (d.chemistry ?? 0) + 6;
  const year = save.season!.year + 1;
  return {
    ...save,
    bars: addBars(save.bars, d),
    ...(drive === "calm" ? {} : { drive: { year, kind: drive } }),
    season: { ...save.season!, ballon: { ...b, answer, drive } },
  };
}
