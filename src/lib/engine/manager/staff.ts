import { keyAttrs, makeAttrs, overall } from "../attrs";
import { hash, nationalName, personName } from "../people";
import { clamp, Rng } from "../rng";
import type { Attrs, World, WorldClub } from "../types";
import { book, clubIncome } from "./finance";
import { tierShift } from "./leagues";
import { windowKey } from "./market";
import { clubBudget, teamLevel } from "./squad";
import type { Board, Facility, ManagerSave, MPlayer, SkillKey, Skills } from "./types";

// ---------------------------------------------------------------------------
// The manager's own growth (skill points), the club's facilities and scouts,
// the board upstairs, and the players as people: talks, training focus,
// the academy.
// ---------------------------------------------------------------------------

export const SKILL_MAX = 10;
export const SKILLS: SkillKey[] = ["tactics", "youth", "chemistry"];
export const FACILITIES: Facility[] = ["scouts", "training", "academy"];
export const FACILITY_MAX = 5;

export const skillsOf = (save: ManagerSave): Skills => save.skills ?? { tactics: 0, youth: 0, chemistry: 0, points: 2 };
export const staffOf = (save: ManagerSave): Record<Facility, number> => save.staff ?? { scouts: 1, training: 1, academy: 1 };

/** Spend a skill point. */
export function addSkill(save: ManagerSave, k: SkillKey): ManagerSave {
  const s = skillsOf(save);
  if (s.points <= 0 || s[k] >= SKILL_MAX) return save;
  return { ...save, skills: { ...s, [k]: s[k] + 1, points: s.points - 1 } };
}

/** Tactics: your team plays above its level (attack and defence). */
export const tacticsBonus = (save: ManagerSave) => skillsOf(save).tactics * 0.2;

/** Points earned in a season: more for hitting targets and winning things. */
export function seasonPoints(met: boolean, champion: boolean, promoted: boolean, trophies: number) {
  return 1 + (met ? 1 : 0) + (champion || promoted ? 1 : 0) + trophies;
}

// --- Facilities ----------------------------------------------------------------

/** The club's normal summer budget (used to price upgrades and board asks). */
export const baseBudget = (world: World, club: WorldClub) => Math.round(clubBudget(club.reputation) * 1.5 ** tierShift(world, club));

/** What the next level costs. */
export function upgradeCost(save: ManagerSave, world: World, f: Facility) {
  const club = world.clubs.find((c) => c.id === save.clubId);
  if (!club) return 0;
  const lvl = staffOf(save)[f];
  return Math.round((baseBudget(world, club) * (f === "scouts" ? 0.12 : 0.22) * lvl) / 10_000) * 10_000;
}

/** Pay for the next level yourself (from the transfer budget). */
export function upgrade(save: ManagerSave, world: World, f: Facility): ManagerSave {
  const st = staffOf(save);
  const cost = upgradeCost(save, world, f);
  if (st[f] >= FACILITY_MAX || cost > save.budget) return save;
  return book({ ...save, staff: { ...st, [f]: st[f] + 1 } }, "buys", cost);
}

// --- The board -----------------------------------------------------------------

/** The real chairman / president of the best-known clubs (by English name); everyone else gets a made-up one. */
const CHAIRMEN: Record<string, string> = {
  "Maccabi Tel Aviv": "Mitch Goldhar",
  "Maccabi Haifa": "Yaakov Shahar",
  "Hapoel Be'er Sheva": "Alona Barkat",
  "Beitar Jerusalem": "Barak Abramov",
  "Manchester United": "Sir Jim Ratcliffe",
  "Manchester City": "Khaldoon Al Mubarak",
  Chelsea: "Todd Boehly",
  Arsenal: "Stan Kroenke",
  Liverpool: "John W. Henry",
  "Newcastle United": "Yasir Al-Rumayyan",
  "Aston Villa": "Nassef Sawiris",
  "Real Madrid": "Florentino Pérez",
  Barcelona: "Joan Laporta",
  "Atletico Madrid": "Enrique Cerezo",
  "Bayern Munich": "Herbert Hainer",
  "Paris Saint-Germain": "Nasser Al-Khelaifi",
  Juventus: "John Elkann",
  "Inter Milan": "Giuseppe Marotta",
  "AC Milan": "Paolo Scaroni",
  Napoli: "Aurelio De Laurentiis",
  "AS Roma": "Dan Friedkin",
  Benfica: "Rui Costa",
  "FC Porto": "André Villas-Boas",
  "Sporting CP": "Frederico Varandas",
  Celtic: "Dermot Desmond",
  Galatasaray: "Dursun Özbek",
  Fenerbahçe: "Sadettin Saran",
  "Inter Miami": "Jorge Mas",
  "Boca Juniors": "Juan Román Riquelme",
};
export function chairmanOf(world: World, club: WorldClub) {
  const real = CHAIRMEN[club.name.en];
  if (real) return { name: real, real: true };
  const israeli = world.leagues.find((l) => l.key === club.leagueKey)?.country === "Israel";
  return { name: personName(hash(`${club.id}:chairman`), israeli), real: false };
}

/** How the board feels about giving you more: results, trust, your name, the bank. */
export function boardOdds(save: ManagerSave, kind: "small" | "big" | "emergency" | "facility") {
  const last = save.history.at(-1);
  const base = 0.25 + (save.confidence - 50) / 120 + (save.manager.reputation - 40) / 250 + (last && !last.sacked && last.clubId === save.clubId ? (last.met ? 0.12 : -0.08) : 0) - (save.budget < 0 ? 0.3 : 0);
  const add = { small: 0.3, big: -0.05, emergency: -0.08, facility: 0.05 }[kind];
  return clamp(base + add, 0.05, 0.9);
}

/** A new season: the board meets you and puts a transfer budget on the table. */
export function newBoard(save: ManagerSave, year: number): Board {
  return { year, met: false, offered: Math.max(0, save.budget) };
}

const roll = (save: ManagerSave, what: string) => new Rng(hash(`${save.id}:${save.season?.year}:${what}:board`)).next();

/** Accept what they offer, or ask for more. A big ask can annoy them. */
export function boardAsk(save: ManagerSave, world: World, ask: "none" | "small" | "big"): { save: ManagerSave; answer: Board["answer"]; amount: number } {
  const b = save.board;
  if (!b || b.met) return { save, answer: undefined, amount: 0 };
  if (ask === "none") return { save: { ...save, board: { ...b, met: true } }, answer: undefined, amount: 0 };
  const club = world.clubs.find((c) => c.id === save.clubId)!;
  const extra = Math.round((baseBudget(world, club) * (ask === "small" ? 0.25 : 0.6)) / 10_000) * 10_000;
  const r = roll(save, ask);
  const p = boardOdds(save, ask);
  const answer = r < p ? "yes" : ask === "big" && r > p + (1 - p) * 0.55 ? "angry" : "no";
  let next: ManagerSave = { ...save, board: { ...b, met: true, ask, answer } };
  if (answer === "yes") next = { ...next, budget: next.budget + extra };
  if (answer === "angry") next = { ...next, confidence: Math.max(0, next.confidence - 6) };
  return { save: next, answer, amount: answer === "yes" ? extra : 0 };
}

/** Mid-season: ask for emergency money once a season. */
export function emergencyAsk(save: ManagerSave, world: World): { save: ManagerSave; yes: boolean; amount: number } {
  const b = save.board;
  if (!b || b.emergency) return { save, yes: false, amount: 0 };
  const club = world.clubs.find((c) => c.id === save.clubId)!;
  const amount = Math.round((baseBudget(world, club) * 0.2) / 10_000) * 10_000;
  const yes = roll(save, "emergency") < boardOdds(save, "emergency");
  const next: ManagerSave = { ...save, board: { ...b, emergency: yes ? "yes" : "no" }, budget: save.budget + (yes ? amount : 0), confidence: yes ? save.confidence : Math.max(0, save.confidence - 2) };
  return { save: next, yes, amount: yes ? amount : 0 };
}

/** Ask the board to pay for a facility upgrade (once a season per facility). */
export function facilityAsk(save: ManagerSave, world: World, f: Facility): { save: ManagerSave; yes: boolean } {
  const b = save.board;
  const st = staffOf(save);
  if (!b || b.asked?.includes(f) || st[f] >= FACILITY_MAX) return { save, yes: false };
  const yes = roll(save, `fac-${f}`) < boardOdds(save, "facility") - st[f] * 0.06;
  return { save: { ...save, board: { ...b, asked: [...(b.asked ?? []), f] }, ...(yes ? { staff: { ...st, [f]: st[f] + 1 } } : {}) }, yes };
}

// --- Players as people -----------------------------------------------------------

/** His six attributes (made once from his rating, the same every time). */
export const attrsOf = (p: MPlayer): Attrs => p.attrs ?? makeAttrs(p.pos, p.rating, new Rng(hash(`${p.id}:attrs`)));

/** What he lacks: the weakest of the attributes that matter in his position. */
export function lacks(p: MPlayer): (keyof Attrs)[] {
  const a = attrsOf(p);
  return keyAttrs(p.pos)
    .slice(0, 4)
    .sort((x, y) => a[x] - a[y])
    .slice(0, 2);
}

export function setFocus(save: ManagerSave, id: string, focus: keyof Attrs | null): ManagerSave {
  return { ...save, squad: save.squad.map((p) => (p.id !== id ? p : focus ? { ...p, focus } : { ...p, focus: undefined })) };
}

/**
 * End of a half: players with a training focus work on it. Young players and
 * good facilities improve faster; someone at his ceiling barely moves.
 */
export function trainHalf(save: ManagerSave, rng: Rng): { save: ManagerSave; improved: { id: string; attr: keyof Attrs; up: number }[] } {
  const lvl = staffOf(save).training;
  const youth = skillsOf(save).youth;
  const improved: { id: string; attr: keyof Attrs; up: number }[] = [];
  const squad = save.squad.map((p) => {
    if (!p.focus) return p;
    const a = attrsOf(p);
    const pot = p.pot ?? p.rating;
    const room = p.rating < pot ? 1 : 0.3;
    const gain = rng.range(0.8, 2.2) * (p.age <= 21 ? 1.3 + youth * 0.03 : p.age >= 31 ? 0.6 : 1) * (1 + (lvl - 1) * 0.15) * room;
    const next = { ...a, [p.focus]: Math.round(clamp(a[p.focus] + gain, 1, 99) * 10) / 10 };
    const before = overall(a, p.pos);
    const after = overall(next, p.pos);
    const rating = clamp(p.rating + (after - before), 30, 95);
    improved.push({ id: p.id, attr: p.focus, up: Math.round(gain * 10) / 10 });
    return { ...p, attrs: next, rating };
  });
  return { save: { ...save, squad }, improved };
}

export type TalkKind = "praise" | "push" | "promise" | "calm";

/** Chance a talk lands well: your man-management, his mood, and what you say. */
export function talkChance(save: ManagerSave, p: MPlayer, kind: TalkKind) {
  const base = { praise: 0.7, push: 0.45, promise: 0.8, calm: 0.62 }[kind];
  return clamp(base + skillsOf(save).chemistry * 0.035 + ((p.morale ?? 60) - 55) / 250 + (kind === "push" && p.form > 0.8 ? -0.15 : 0), 0.1, 0.95);
}

/** Talk to a player (once a half). It can lift him — or backfire. */
export function talkTo(save: ManagerSave, id: string, kind: TalkKind): { save: ManagerSave; ok: boolean } {
  const p = save.squad.find((x) => x.id === id);
  const key = windowKey(save);
  if (!p || p.talked === key) return { save, ok: false };
  const ok = new Rng(hash(`${save.id}:${id}:${key}:${kind}:talk`)).chance(talkChance(save, p, kind));
  const eff = {
    praise: ok ? { morale: 10, form: 0.5 } : { morale: -4, form: -0.3 },
    push: ok ? { morale: 4, form: 1.2 } : { morale: -14, form: -0.8 },
    promise: ok ? { morale: 16, form: 0.4 } : { morale: 4, form: 0 },
    calm: ok ? { morale: 12, form: 0.3 } : { morale: -6, form: -0.2 },
  }[kind];
  const squad = save.squad.map((x) =>
    x.id !== id ? x : { ...x, talked: key, morale: clamp((x.morale ?? 60) + eff.morale, 0, 100), form: clamp(Math.round((x.form + eff.form) * 10) / 10, -3, 3), ...(kind === "promise" ? { promised: true } : {}) },
  );
  return { save: { ...save, squad }, ok };
}

/** After each match: playing lifts morale, the bench drains it (a broken promise drains it a lot). */
export function moraleAfterMatch(p: MPlayer, played: boolean, won: boolean, avg: number): MPlayer {
  let m = p.morale ?? 60;
  if (played) m += 1.2 + (won ? 1 : 0);
  else m -= p.promised ? 3 : p.rating >= avg ? 1.5 : 0.5;
  m = clamp(m, 0, 100);
  // Unhappy players drift out of form, happy ones hold it.
  const form = clamp(Math.round((p.form + (m - 60) / 400) * 10) / 10, -3, 3);
  return { ...p, morale: Math.round(m * 10) / 10, form };
}

// --- The academy -------------------------------------------------------------------

/**
 * The summer intake. A better academy brings more kids and better ones; your
 * youth skill helps find the gems (a few have a world-class ceiling).
 */
export function academyIntake(save: ManagerSave, club: WorldClub, israeli: boolean, year: number, rng: Rng, country?: string): MPlayer[] {
  const lvl = staffOf(save).academy;
  const youth = skillsOf(save).youth;
  // Two to four kids a summer (a better academy finds more).
  const n = 2 + (lvl >= 3 ? 1 : 0) + (lvl >= 5 ? 1 : 0);
  const POS = ["GK", "CB", "LB", "RB", "DM", "CM", "AM", "LW", "RW", "ST"] as const;
  const kids: MPlayer[] = [];
  for (let i = 0; i < n; i++) {
    const seed = hash(`${club.id}:${year}:academy${i}`);
    const rating = Math.round(clamp(club.teamRating - 16 + lvl * 1.2 + youth * 0.5 + rng.int(-3, 4), 30, 80));
    // Most kids have a modest ceiling; a few are real prospects; a gem is rare.
    const gem = rng.chance(0.01 + lvl * 0.008 + youth * 0.005);
    const prospect = !gem && rng.chance(0.18 + lvl * 0.03);
    const room = gem ? rng.int(18, 26) : prospect ? rng.int(8, 16) : rng.int(2, 9);
    const pot = clamp(rating + room + Math.round(lvl * 0.6 + youth * 0.4), rating + 2, gem ? 92 : 86);
    const nat = country ?? (israeli ? "Israel" : null);
    kids.push({ id: `${club.id}-a${year}-${i}`, name: nat ? nationalName(seed, nat) : personName(seed, israeli), pos: rng.pick([...POS]), number: null, rating, age: rng.int(16, 17), nat, form: 0, injured: 0, apps: 0, goals: 0, assists: 0, joined: year, academy: true, pot, morale: 75 });
  }
  return kids;
}

/** Season-end growth: toward his ceiling when young (faster with good training, your youth skill and minutes). */
export function growth(save: ManagerSave, p: MPlayer, rng: Rng): number {
  const age = p.age + 1;
  const pot = p.pot ?? p.rating;
  const lvl = staffOf(save).training;
  const youth = skillsOf(save).youth;
  if (age <= 23) {
    const gap = Math.max(0, pot - p.rating);
    const played = p.apps >= 15 ? 1.25 : p.apps >= 5 ? 1 : 0.7;
    return Math.round(clamp(gap * rng.range(0.15, 0.35) * played * (1 + (lvl - 1) * 0.08 + youth * 0.03), 0, 7));
  }
  if (age <= 29) return rng.int(-1, 1) + (p.rating < pot ? 1 : 0);
  if (age <= 32) return -rng.int(0, 2);
  return -rng.int(1, 4);
}

/** Wage bill against what the club earns (for the board's cap). */
export const wageRoom = (save: ManagerSave, wageBillNow: number) => clubIncome(save) * 0.95 - wageBillNow;

/** Team level with the tactics skill (what the match engine uses). */
export const levelWithSkill = (save: ManagerSave) => {
  const l = teamLevel(save.squad, save.tactics);
  const b = tacticsBonus(save);
  return { ...l, att: l.att + b, def: l.def + b };
};
