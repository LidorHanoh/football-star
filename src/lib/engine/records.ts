import { isLeague } from "./competitions";
import { intlTotals } from "./international";
import type { CareerSave, MatchResult, RecordBroken, SeasonSummary } from "./types";

// ---------------------------------------------------------------------------
// Real-world records. Beat one and the world hears about it: a full-screen
// alert, and it goes in your career locker for good.
// ---------------------------------------------------------------------------

export type RecordId =
  | "seasonLeagueGoals"
  | "seasonGoals"
  | "seasonLeagueAssists"
  | "seasonClGoals"
  | "seasonCleanSheets"
  | "careerClGoals"
  | "careerGoals"
  | "careerAssists"
  | "careerIntlGoals"
  | "clTitles"
  | "ballonDors"
  | "youngestBallon";

export interface RealRecord {
  id: RecordId;
  /** Who holds it in real life (shown as is, any language). */
  holder: string;
  /** The number to beat (youngestBallon: the age to be younger than). */
  value: number;
  /** "950+" style labels for records still growing in real life. */
  label?: string;
}

export const RECORDS: RealRecord[] = [
  { id: "seasonLeagueGoals", holder: "Lionel Messi", value: 50 },
  { id: "seasonGoals", holder: "Lionel Messi", value: 73 },
  { id: "seasonLeagueAssists", holder: "Lionel Messi · Thomas Müller", value: 21 },
  { id: "seasonClGoals", holder: "Cristiano Ronaldo", value: 17 },
  { id: "seasonCleanSheets", holder: "Petr Čech", value: 24 },
  { id: "careerClGoals", holder: "Cristiano Ronaldo", value: 140 },
  { id: "careerGoals", holder: "Cristiano Ronaldo", value: 950, label: "950+" },
  { id: "careerAssists", holder: "Lionel Messi", value: 400, label: "~400" },
  { id: "careerIntlGoals", holder: "Cristiano Ronaldo", value: 143, label: "143+" },
  { id: "clTitles", holder: "Paco Gento · Luka Modrić · Toni Kroos", value: 6 },
  { id: "ballonDors", holder: "Lionel Messi", value: 8 },
  { id: "youngestBallon", holder: "Ronaldo Nazário", value: 21 },
];
export const recordById = (id: string) => RECORDS.find((r) => r.id === id);

const sum = (ms: MatchResult[], f: (m: MatchResult) => number) => ms.reduce((t, m) => t + f(m), 0);
const club = (m: MatchResult) => m.goals;

/** Your numbers for each record right now (this season + the career so far). */
export function recordValues(save: CareerSave): Record<RecordId, number> {
  const ms = save.season?.matches ?? [];
  const h: SeasonSummary[] = save.history;
  const intlNow = save.season ? intlTotals(save.season.intl, save.season.tournament).goals : 0;
  const cl = (x: MatchResult) => (x.comp === "cl" ? x.goals : 0);
  const ballons = h.filter((s) => s.trophies?.includes("ballonDor")).length + (save.season?.ballon?.place === 1 ? 1 : 0);
  const clWins = h.filter((s) => s.trophies?.includes("cl")).length;
  return {
    seasonLeagueGoals: sum(ms.filter(isLeague), club),
    seasonGoals: sum(ms, club),
    seasonLeagueAssists: sum(ms.filter(isLeague), (m) => m.assists),
    seasonClGoals: sum(ms, cl),
    seasonCleanSheets: save.player.position === "GK" ? ms.filter((m) => isLeague(m) && m.minutes && m.minutes >= 60 && m.goalsAgainst === 0).length : 0,
    careerClGoals: h.reduce((t, s) => t + (s.clGoals ?? 0), 0) + sum(ms, cl),
    careerGoals: h.reduce((t, s) => t + s.goals + (s.intl?.goals ?? 0), 0) + sum(ms, club) + intlNow,
    careerAssists: h.reduce((t, s) => t + s.assists, 0) + sum(ms, (m) => m.assists),
    careerIntlGoals: h.reduce((t, s) => t + (s.intl?.goals ?? 0), 0) + intlNow,
    clTitles: clWins,
    ballonDors: ballons,
    youngestBallon: save.season?.ballon?.place === 1 ? save.player.age : 99,
  };
}

/** Records beaten since the last check: added to the save (unseen) for the alert. */
export function checkRecords(save: CareerSave): CareerSave {
  const have = new Set((save.records ?? []).map((r) => r.id));
  const v = recordValues(save);
  const year = save.season?.year ?? save.history.at(-1)?.year ?? 0;
  const fresh: RecordBroken[] = [];
  for (const r of RECORDS) {
    if (have.has(r.id)) continue;
    const mine = v[r.id];
    const beat = r.id === "youngestBallon" ? mine < r.value : mine > r.value;
    if (beat) fresh.push({ id: r.id, year, value: mine, age: save.player.age });
  }
  return fresh.length ? { ...save, records: [...(save.records ?? []), ...fresh] } : save;
}

export const unseenRecords = (save: CareerSave) => (save.records ?? []).filter((r) => !r.seen);
export const markRecordsSeen = (save: CareerSave): CareerSave => ({ ...save, records: (save.records ?? []).map((r) => ({ ...r, seen: true })) });
