import { isLeague } from "./competitions";
import { intlTotals } from "./international";
import { recordNumbers } from "./season-end";
import type { CareerSave, MatchResult, RecordBroken, SeasonSummary, Trophy, World } from "./types";
import { marketValue } from "./value";

// ---------------------------------------------------------------------------
// Real-world records. Beat one and the world hears about it: a full-screen
// alert, and it goes in your career locker for good. Season records, career
// records, trophies and awards counted, money (fees, value, wages) and ages.
// ---------------------------------------------------------------------------

export type RecordGroup = "season" | "career" | "trophies" | "awards" | "money" | "age";

export interface RealRecord {
  id: string;
  group: RecordGroup;
  /** Who holds it in real life (shown as is, any language). */
  holder: string;
  /** The number to beat (an age record: the age to beat). */
  value: number;
  /** "950+" style labels for records still growing in real life. */
  label?: string;
  /** How the number reads: money (€), an age, or a plain count. */
  unit?: "money" | "age";
  /** Younger is better (youngest-ever records). */
  lower?: boolean;
}

const R = (id: string, group: RecordGroup, holder: string, value: number, more: Partial<RealRecord> = {}): RealRecord => ({ id, group, holder, value, ...more });

export const RECORDS: RealRecord[] = [
  // One season
  R("seasonLeagueGoals", "season", "Lionel Messi", 50),
  R("seasonGoals", "season", "Lionel Messi", 73),
  R("seasonLeagueAssists", "season", "Lionel Messi · Thomas Müller", 21),
  R("seasonClGoals", "season", "Cristiano Ronaldo", 17),
  R("seasonClAssists", "season", "James Milner", 9),
  R("seasonCleanSheets", "season", "Petr Čech", 24),
  R("seasonHatTricks", "season", "Lionel Messi", 10),
  R("scoringRun", "season", "Lionel Messi", 21),
  R("clMatchGoals", "season", "Lionel Messi · Luiz Adriano · Erling Haaland", 5),
  // A whole career
  R("careerGoals", "career", "Cristiano Ronaldo", 950, { label: "950+" }),
  R("careerAssists", "career", "Lionel Messi", 400, { label: "~400" }),
  R("careerClGoals", "career", "Cristiano Ronaldo", 140),
  R("careerClApps", "career", "Cristiano Ronaldo", 183),
  R("careerHatTricks", "career", "Cristiano Ronaldo", 66, { label: "66+" }),
  R("careerIntlGoals", "career", "Cristiano Ronaldo", 143, { label: "143+" }),
  R("careerCaps", "career", "Cristiano Ronaldo", 220, { label: "220+" }),
  R("wcGoals", "career", "Miroslav Klose", 16),
  R("derbyGoals", "career", "Lionel Messi (El Clásico)", 26),
  R("redCards", "career", "Sergio Ramos", 28, { label: "28+" }),
  // Trophies
  R("totalTrophies", "trophies", "Lionel Messi", 46, { label: "46" }),
  R("leagueTitles", "trophies", "Ryan Giggs", 13),
  R("cupTitles", "trophies", "Ashley Cole", 7),
  R("clTitles", "trophies", "Paco Gento · Luka Modrić · Toni Kroos", 6),
  R("elTitles", "trophies", "José Antonio Reyes", 5),
  R("wcTitles", "trophies", "Pelé", 3),
  R("euroTitles", "trophies", "Iker Casillas · Xavi · Andrés Iniesta", 2),
  R("trebles", "trophies", "Lionel Messi · Andrés Iniesta · Thomas Müller", 2),
  // Individual awards, counted
  R("ballonDors", "awards", "Lionel Messi", 8),
  R("goldenBoots", "awards", "Lionel Messi", 8),
  R("goldenGloves", "awards", "Petr Čech · Joe Hart", 4),
  R("fifproXi", "awards", "Lionel Messi", 17),
  // Money
  R("recordFee", "money", "Neymar", 222_000_000, { unit: "money", label: "€222M" }),
  R("recordValue", "money", "Kylian Mbappé · Erling Haaland", 200_000_000, { unit: "money", label: "€200M" }),
  R("recordWage", "money", "Cristiano Ronaldo", 3_800_000, { unit: "money", label: "~€3.8M" }),
  // Ages
  R("youngestBallon", "age", "Ronaldo Nazário", 21, { unit: "age", lower: true }),
  R("oldestBallon", "age", "Stanley Matthews", 41, { unit: "age" }),
  R("youngestClScorer", "age", "Ansu Fati", 17, { unit: "age", lower: true }),
  R("youngestWcScorer", "age", "Pelé", 17, { unit: "age", lower: true }),
  // Playing on: exact ages (years + days as a fraction); a season counts as your age + ½.
  R("oldestLeagueScorer", "age", "Zlatan Ibrahimović (Serie A)", 41 + 166 / 365, { unit: "age" }),
  R("oldestClScorer", "age", "Pepe", 40 + 254 / 365, { unit: "age" }),
  R("oldestClPlayer", "age", "Marco Ballotta", 43 + 253 / 365, { unit: "age" }),
  R("oldestWcScorer", "age", "Roger Milla", 42 + 39 / 365, { unit: "age" }),
  R("oldestWcPlayer", "age", "Essam El-Hadary", 45 + 161 / 365, { unit: "age" }),
];
/** The big five leagues (the oldest-scorer record is theirs). */
const BIG_FIVE = new Set(["eng1", "esp", "ita", "ger", "fra"]);
export const recordById = (id: string) => RECORDS.find((r) => r.id === id);
export const RECORD_GROUPS: RecordGroup[] = ["season", "career", "trophies", "awards", "money", "age"];

const sum = (ms: MatchResult[], f: (m: MatchResult) => number) => ms.reduce((t, m) => t + f(m), 0);
const club = (m: MatchResult) => m.goals;
const hsum = (h: SeasonSummary[], f: (s: SeasonSummary) => number) => h.reduce((t, s) => t + (f(s) || 0), 0);

/**
 * Your numbers for each record right now (this season + the career so far).
 * `now` = this season's trophies, once the season is over (the awards night).
 */
export function recordValues(save: CareerSave, world?: World, now: Trophy[] = []): Record<string, number> {
  const s = save.season;
  const ms = s?.matches ?? [];
  const h: SeasonSummary[] = save.history;
  const tour = s?.tournament;
  const intlNow = s ? intlTotals(s.intl, tour) : { caps: 0, goals: 0 };
  const cur = recordNumbers(ms, tour);
  const cl = (x: MatchResult) => (x.comp === "cl" ? x.goals : 0);
  const wonBallon = s?.ballon?.place === 1;
  const ballons = h.filter((x) => x.trophies?.includes("ballonDor")).length + (wonBallon ? 1 : 0);
  const count = (k: Trophy) => h.filter((x) => x.trophies?.includes(k)).length + (now.includes(k) ? 1 : 0);
  const all = (x: Trophy[]) => x.filter((k) => k !== "ballonDor" && k !== "youthCup").length;
  const treble = (x: Trophy[] = []) => (x.includes("league") && x.includes("cup") && x.includes("cl") ? 1 : 0);
  const keeperCs = save.player.position === "GK" ? ms.filter((m) => isLeague(m) && m.minutes && m.minutes >= 60 && m.goalsAgainst === 0).length : 0;
  const values = [...h.map((x) => x.value ?? 0), world && save.contract ? marketValue(save, world) : 0];
  const age = save.player.age;
  const xisNow = s?.xis?.fifpro?.some((p) => p.you) ? 1 : 0;
  return {
    seasonLeagueGoals: sum(ms.filter(isLeague), club),
    seasonGoals: sum(ms, club),
    seasonLeagueAssists: sum(ms.filter(isLeague), (m) => m.assists),
    seasonClGoals: sum(ms, cl),
    seasonClAssists: cur.clAssists,
    seasonCleanSheets: keeperCs,
    seasonHatTricks: cur.hatTricks,
    scoringRun: cur.streak,
    clMatchGoals: cur.clBest,
    careerGoals: hsum(h, (x) => x.goals + (x.intl?.goals ?? 0)) + sum(ms, club) + intlNow.goals,
    careerAssists: hsum(h, (x) => x.assists) + sum(ms, (m) => m.assists),
    careerClGoals: hsum(h, (x) => x.clGoals ?? 0) + sum(ms, cl),
    careerClApps: hsum(h, (x) => x.clApps ?? 0) + cur.clApps,
    careerHatTricks: hsum(h, (x) => x.hatTricks ?? 0) + cur.hatTricks,
    careerIntlGoals: hsum(h, (x) => x.intl?.goals ?? 0) + intlNow.goals,
    careerCaps: hsum(h, (x) => x.intl?.caps ?? 0) + intlNow.caps,
    wcGoals: hsum(h, (x) => x.wcGoals ?? 0) + cur.wcGoals,
    derbyGoals: hsum(h, (x) => x.derbyGoals ?? 0) + cur.derbyGoals,
    redCards: hsum(h, (x) => x.cards?.red ?? 0) + ms.filter((m) => m.red).length,
    totalTrophies: hsum(h, (x) => all(x.trophies ?? [])) + all(now) + ballons,
    leagueTitles: count("league"),
    cupTitles: count("cup"),
    clTitles: count("cl"),
    elTitles: count("el"),
    wcTitles: count("wc"),
    euroTitles: count("euro"),
    trebles: hsum(h, (x) => treble(x.trophies)) + treble(now),
    ballonDors: ballons,
    goldenBoots: count("goldenBoot"),
    goldenGloves: count("goldenGlove"),
    fifproXi: h.filter((x) => x.teams?.includes("fifpro")).length + xisNow,
    recordFee: Math.max(0, ...(save.transfers ?? []).map((x) => x.fee)),
    recordValue: Math.max(0, ...values),
    recordWage: save.contract?.level === "first" ? save.contract.wage : 0,
    youngestBallon: wonBallon ? age : 99,
    oldestBallon: wonBallon ? age : 0,
    youngestClScorer: sum(ms, cl) > 0 ? age : 99,
    youngestWcScorer: cur.wcGoals > 0 ? age : 99,
    oldestLeagueScorer: s && BIG_FIVE.has(s.leagueKey) && sum(ms.filter(isLeague), club) > 0 ? age + 0.5 : 0,
    oldestClScorer: sum(ms, cl) > 0 ? age + 0.5 : 0,
    oldestClPlayer: ms.some((m) => m.comp === "cl" && m.minutes) ? age + 0.5 : 0,
    oldestWcScorer: cur.wcGoals > 0 ? age + 0.5 : 0,
    oldestWcPlayer: tour?.comp === "wc" && tour.picked && tour.matches.some((m) => m.minutes) ? age + 0.5 : 0,
  };
}

/** Records beaten since the last check: added to the save (unseen) for the alert. */
export function checkRecords(save: CareerSave, world?: World, now: Trophy[] = []): CareerSave {
  const have = new Set((save.records ?? []).map((r) => r.id));
  const v = recordValues(save, world, now);
  const year = save.season?.year ?? save.history.at(-1)?.year ?? 0;
  const fresh: RecordBroken[] = [];
  for (const r of RECORDS) {
    if (have.has(r.id)) continue;
    const mine = v[r.id];
    if (mine === undefined) continue;
    const beat = r.lower ? mine < r.value : mine > r.value;
    if (beat) fresh.push({ id: r.id, year, value: r.unit === "age" ? Math.floor(mine) : mine, age: save.player.age });
  }
  return fresh.length ? { ...save, records: [...(save.records ?? []), ...fresh] } : save;
}

/** How close you are to each record not broken yet (0–1), closest first. */
export function recordChase(save: CareerSave, world?: World) {
  const v = recordValues(save, world);
  const have = new Set((save.records ?? []).map((r) => r.id));
  return RECORDS.filter((r) => !have.has(r.id) && !r.lower && r.unit !== "age")
    .map((r) => ({ r, mine: v[r.id] ?? 0, pct: Math.min(1, (v[r.id] ?? 0) / r.value) }))
    .sort((a, b) => b.pct - a.pct);
}

export const unseenRecords = (save: CareerSave) => (save.records ?? []).filter((r) => !r.seen);
export const markRecordsSeen = (save: CareerSave): CareerSave => ({ ...save, records: (save.records ?? []).map((r) => ({ ...r, seen: true })) });
