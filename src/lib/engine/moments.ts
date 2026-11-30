import { hash } from "./people";
import { clamp, Rng } from "./rng";
import { keeperSkill, record, sortTable, unrecord } from "./season";
import type { Attrs, CareerSave, Highlight, MatchResult, Position } from "./types";

/**
 * Big moments inside your matches: you get the ball with a defender in front
 * of you, or their striker is through on goal. You pick the move; your
 * attributes against the opponent's level decide the odds, and the dice decide.
 * A few a half season (more when the coach trusts you and the crowd is behind
 * you), so they matter but never win a season on their own.
 */
export type MomentSide = "attack" | "defend";
export type MoveId = "dribble" | "pace" | "shoot" | "pass" | "tackle" | "chase" | "shoulder" | "header" | "rush" | "stay";

export interface Move {
  id: MoveId;
  attr: keyof Attrs | "keeper";
  /** Odds shift for the move itself (a long shot is harder than a pass). */
  bias: number;
  /** What success gives: a goal of yours, an assist, or a goal stopped. */
  reward: "goal" | "assist" | "stop";
}

export const MOVES: Record<MoveId, Move> = {
  dribble: { id: "dribble", attr: "dribbling", bias: 0, reward: "goal" },
  pace: { id: "pace", attr: "pace", bias: 0.03, reward: "goal" },
  shoot: { id: "shoot", attr: "shooting", bias: -0.1, reward: "goal" },
  pass: { id: "pass", attr: "passing", bias: 0.1, reward: "assist" },
  tackle: { id: "tackle", attr: "defending", bias: 0, reward: "stop" },
  chase: { id: "chase", attr: "pace", bias: -0.03, reward: "stop" },
  shoulder: { id: "shoulder", attr: "physical", bias: 0.02, reward: "stop" },
  header: { id: "header", attr: "physical", bias: -0.04, reward: "goal" },
  rush: { id: "rush", attr: "pace", bias: 0, reward: "stop" },
  stay: { id: "stay", attr: "keeper", bias: 0.02, reward: "stop" },
};

const DEFENSIVE: Position[] = ["CB", "LB", "RB", "DM"];

/** The three moves on offer for a moment. */
export function movesFor(pos: Position, side: MomentSide): MoveId[] {
  if (pos === "GK") return ["rush", "stay"];
  if (side === "defend") return ["tackle", "chase", "shoulder"];
  if (pos === "CB") return ["header", "pass", "shoot"];
  if (DEFENSIVE.includes(pos)) return ["pace", "pass", "dribble"];
  if (pos === "CM") return ["pass", "dribble", "shoot"];
  if (pos === "AM") return ["pass", "dribble", "shoot"];
  if (pos === "ST") return ["shoot", "pace", "dribble"];
  return ["dribble", "pace", "pass"];
}

export interface PlannedMoment {
  /** Index in this half's matches. */
  index: number;
  side: MomentSide;
  minute: number;
  seed: number;
  /** The situation on the pitch: it makes some moves easier, others harder. */
  scene: SceneId;
}

/**
 * Where the moment happens. Each scene shifts the odds of the moves, so the
 * right choice changes from moment to moment (a long shot is a bad idea from
 * a tight angle, a great one with the keeper off his line).
 */
export type SceneGroup = "attack" | "push" | "defend" | "gk";
export const SCENES: Record<SceneGroup, Record<string, Partial<Record<MoveId, number>>>> = {
  attack: {
    oneOnOne: { shoot: 0.12, dribble: 0.06, pace: 0.02, pass: -0.1 },
    crowded: { shoot: -0.1, dribble: -0.07, pace: -0.04, pass: 0.09 },
    counter: { pace: 0.11, dribble: 0.03, shoot: -0.05, pass: 0.02 },
    wing: { dribble: 0.05, pace: 0.06, pass: 0.05, shoot: -0.13 },
    longRange: { shoot: 0.05, dribble: -0.04, pace: -0.06, pass: 0.01 },
    tightAngle: { shoot: -0.12, pass: 0.08, dribble: 0.02, pace: -0.02 },
  },
  push: {
    corner: { header: 0.12, pass: -0.05, shoot: -0.06, dribble: -0.08, pace: -0.08 },
    overlap: { pace: 0.09, pass: 0.05, dribble: -0.03, shoot: -0.08, header: -0.1 },
    midfield: { pass: 0.07, dribble: -0.02, pace: 0, shoot: -0.1, header: -0.1 },
  },
  defend: {
    breakaway: { chase: 0.07, tackle: -0.05, shoulder: 0.02 },
    boxDuel: { tackle: 0.05, shoulder: 0.03, chase: -0.07 },
    cross: { shoulder: 0.08, tackle: -0.06, chase: -0.08 },
    winger: { tackle: 0.02, chase: 0.04, shoulder: -0.04 },
  },
  gk: {
    oneOnOne: { rush: 0.08, stay: -0.06 },
    longShot: { stay: 0.1, rush: -0.12 },
    highCross: { rush: 0.05, stay: -0.03 },
    scramble: { stay: 0.04, rush: -0.02 },
  },
};
export type SceneId = string;

export const sceneGroup = (pos: Position, side: MomentSide): SceneGroup => (pos === "GK" ? "gk" : side === "defend" ? "defend" : DEFENSIVE.includes(pos) || pos === "CB" ? "push" : "attack");

/** How many moments this half: 2, +1 when the coach trusts you, +1 when the fans love you, −1 when out of favour (1–4). */
export function momentCount(save: CareerSave) {
  const b = save.bars;
  return clamp(2 + (b.trust >= 70 ? 1 : 0) + (b.fans >= 70 ? 1 : 0) - (b.trust < 35 ? 1 : 0), 1, 4);
}

const momentKey = (half: number, m: MatchResult) => `${half}:${m.comp ?? "league"}:${m.round}`;
export const momentResult = (save: CareerSave, half: number, m: MatchResult) => save.season?.moments?.[momentKey(half, m)];

/**
 * Which of this half's matches get a moment (league matches you played a good
 * part of; cup ties are already decided). Seeded: a reload brings the same ones.
 */
export function planMoments(before: CareerSave, after: CareerSave, half: number): PlannedMoment[] {
  const offset = before.season!.matches.length;
  const ms = after.season!.matches.slice(offset);
  const rng = new Rng(hash(`${after.id}:${after.season!.year}:${half}:moments`));
  const ok = ms.map((m, i) => ({ m, i })).filter(({ m }) => (m.minutes ?? 0) >= 25 && !m.out && !m.stage && m.comp !== "cup");
  const n = Math.min(momentCount(before), ok.length);
  const picked = rng.shuffle([...ok]).slice(0, n).sort((a, b) => a.i - b.i);
  const pos = before.player.position;
  const defendShare = pos === "GK" ? 1 : DEFENSIVE.includes(pos) ? 0.6 : pos === "CM" ? 0.3 : 0.12;
  return picked.map(({ i }) => {
    const side: MomentSide = rng.chance(defendShare) ? "defend" : "attack";
    return { index: i, side, minute: rng.int(8, 86), seed: rng.int(1, 2 ** 30), scene: rng.pick(Object.keys(SCENES[sceneGroup(pos, side)])) };
  });
}

/** Waiting too long to choose costs this much. */
export const HESITATE = 0.1;
/** The move a scene favours (for the scene's hint arrows). */
export const sceneBonus = (save: CareerSave, planned: Pick<PlannedMoment, "scene" | "side">, move: MoveId) => SCENES[sceneGroup(save.player.position, planned.side)][planned.scene]?.[move] ?? 0;

/** The opponent you're up against in this moment: their team level, give or take (some players are better than their team). */
export const duelLevel = (planned: Pick<PlannedMoment, "seed">, oppLevel: number) => Math.round(oppLevel + ((planned.seed % 9) - 4) * 0.75);

/**
 * Your odds for a move (0.08–0.9): your attribute against the man in front of
 * you, the situation on the pitch, how your season is going (match ratings),
 * your morale, and — for running moves — your legs.
 */
export function moveChance(save: CareerSave, move: MoveId, oppLevel: number, planned?: Pick<PlannedMoment, "seed" | "scene" | "side">, hesitated = false) {
  const mv = MOVES[move];
  const a = save.player.attrs;
  const value = mv.attr === "keeper" ? keeperSkill(a) : a[mv.attr];
  const opp = planned ? duelLevel(planned, oppLevel) : oppLevel;
  const scene = planned ? (SCENES[sceneGroup(save.player.position, planned.side)][planned.scene]?.[move] ?? 0) : 0;
  const rated = (save.season?.matches ?? []).filter((m) => m.rating && m.minutes);
  const form = rated.length >= 3 ? clamp((rated.reduce((s, m) => s + m.rating!, 0) / rated.length - 6.6) * 0.05, -0.05, 0.05) : 0;
  const legs = mv.attr === "pace" || move === "chase" ? (save.bars.fitness - 70) * 0.0015 : 0;
  return clamp(0.4 + (value - opp) * 0.024 + mv.bias + scene + form + legs + ((save.bars.morale ?? 55) - 55) * 0.002 - (hesitated ? HESITATE : 0), 0.05, 0.9);
}

/**
 * Play the move in match `index` (of the whole season). Success: a goal of
 * yours, an assist, or a goal kept out. Failure in defence costs a goal. The
 * score, your numbers, the table and your morale all change with it.
 */
export function resolveMoment(save: CareerSave, index: number, half: number, planned: PlannedMoment, move: MoveId, oppLevel: number, hesitated = false): { save: CareerSave; ok: boolean; clip: Highlight | null; roll: number; chance: number } {
  const season = save.season!;
  const m = season.matches[index];
  const key = momentKey(half, m);
  const chance = moveChance(save, move, oppLevel, planned, hesitated);
  // The dice: under the chance is a success (the screen shows this roll).
  const roll = new Rng(planned.seed).next();
  if (season.moments?.[key]) return { save, ok: season.moments[key].ok, clip: null, roll, chance };
  const ok = roll < chance;
  const reward = MOVES[move].reward;
  const next: MatchResult = { ...m };
  let highlight: Highlight | null = null;
  if (reward === "stop") {
    if (ok && next.goalsAgainst > 0) next.goalsAgainst--;
    if (!ok) next.goalsAgainst++;
    if (ok && save.player.position === "GK" && next.stats) next.stats = { ...next.stats, saves: next.stats.saves + 1 };
    if (ok && next.stats && save.player.position !== "GK") next.stats = { ...next.stats, tackles: next.stats.tackles + 1 };
  } else if (ok) {
    next.goalsFor++;
    if (reward === "goal") next.goals++;
    else next.assists++;
    if (next.stats) next.stats = { ...next.stats, ...(reward === "goal" ? { shots: next.stats.shots + 1, onTarget: next.stats.onTarget + 1 } : { keyPasses: next.stats.keyPasses + 1 }), ...(move === "dribble" ? { dribbles: next.stats.dribbles + 1, dribblesWon: next.stats.dribblesWon + 1 } : {}) };
    highlight = { id: `hm${half}-${m.round}-${planned.minute}`, half: half as 1 | 2, round: m.round, opponentId: m.opponentId, minute: planned.minute, kind: reward === "goal" ? "goal" : "assist", move, seed: planned.seed, score: [Math.max(1, Math.round((planned.minute / 90) * next.goalsFor)), Math.round((planned.minute / 90) * next.goalsAgainst)] };
  }
  next.rating = Math.round(clamp((m.rating ?? 6) + (ok ? (reward === "stop" ? 0.6 : 0.8) : reward === "stop" ? -0.6 : -0.2), 3, 10) * 10) / 10;

  const matches = [...season.matches];
  matches[index] = next;
  let table = season.table;
  const inTable = save.contract!.level === "first" && !m.comp && season.table.some((row) => row.clubId === m.opponentId);
  if (inTable && (next.goalsFor !== m.goalsFor || next.goalsAgainst !== m.goalsAgainst)) {
    const myId = save.contract!.clubId;
    table = sortTable(
      season.table.map((row) => {
        if (row.clubId !== myId && row.clubId !== m.opponentId) return row;
        const mine = row.clubId === myId;
        const out = { ...row };
        unrecord(out, mine ? m.goalsFor : m.goalsAgainst, mine ? m.goalsAgainst : m.goalsFor);
        record(out, mine ? next.goalsFor : next.goalsAgainst, mine ? next.goalsAgainst : next.goalsFor);
        return out;
      }),
    );
  }
  // The clip of the moment, win or lose (shown right away, not in the replays).
  const gk = save.player.position === "GK";
  const scoreAt = (gf: number, ga: number): [number, number] => [Math.round((planned.minute / 90) * gf), Math.round((planned.minute / 90) * ga)];
  const clip: Highlight | null =
    highlight ??
    (reward !== "stop" ? { id: `hx${half}-${m.round}-${planned.minute}`, half: half as 1 | 2, round: m.round, opponentId: m.opponentId, minute: planned.minute, kind: "chance", move, seed: planned.seed, score: scoreAt(next.goalsFor, next.goalsAgainst) } : gk ? { id: `hx${half}-${m.round}-${planned.minute}`, half: half as 1 | 2, round: m.round, opponentId: m.opponentId, minute: planned.minute, kind: "save", conceded: !ok, move, seed: planned.seed, score: scoreAt(next.goalsFor, next.goalsAgainst) } : null);
  const b = save.bars;
  const bars = { ...b, morale: clamp(Math.round((b.morale ?? 55) + (ok ? 5 : -4)), 0, 100), fans: clamp(b.fans + (ok ? 3 : 0), 0, 100), trust: clamp(b.trust + (ok ? 2 : -1), 0, 100) };
  return {
    ok,
    clip,
    roll,
    chance,
    save: {
      ...save,
      bars,
      season: { ...season, matches, table, highlights: highlight ? [...season.highlights, highlight] : season.highlights, moments: { ...season.moments, [key]: { move, ok } } },
    },
  };
}
