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
}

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
  return picked.map(({ i }) => ({ index: i, side: rng.chance(defendShare) ? "defend" : "attack", minute: rng.int(8, 86), seed: rng.int(1, 2 ** 30) }));
}

/** Your odds for a move against this opponent (0.12–0.88). Morale and form tip it a little. */
export function moveChance(save: CareerSave, move: MoveId, oppLevel: number) {
  const mv = MOVES[move];
  const a = save.player.attrs;
  const value = mv.attr === "keeper" ? keeperSkill(a) : a[mv.attr];
  return clamp(0.42 + (value - oppLevel) * 0.022 + mv.bias + ((save.bars.morale ?? 55) - 55) * 0.0025 + (save.bars.form - 50) * 0.001, 0.12, 0.88);
}

/**
 * Play the move in match `index` (of the whole season). Success: a goal of
 * yours, an assist, or a goal kept out. Failure in defence costs a goal. The
 * score, your numbers, the table and your morale all change with it.
 */
export function resolveMoment(save: CareerSave, index: number, half: number, planned: PlannedMoment, move: MoveId, oppLevel: number): { save: CareerSave; ok: boolean } {
  const season = save.season!;
  const m = season.matches[index];
  const key = momentKey(half, m);
  if (season.moments?.[key]) return { save, ok: season.moments[key].ok };
  const ok = new Rng(planned.seed).chance(moveChance(save, move, oppLevel));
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
    highlight = { id: `hm${half}-${m.round}-${planned.minute}`, half: half as 1 | 2, round: m.round, opponentId: m.opponentId, minute: planned.minute, kind: reward === "goal" ? "goal" : "assist", seed: planned.seed, score: [Math.max(1, Math.round((planned.minute / 90) * next.goalsFor)), Math.round((planned.minute / 90) * next.goalsAgainst)] };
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
  const b = save.bars;
  const bars = { ...b, morale: clamp(Math.round((b.morale ?? 55) + (ok ? 5 : -4)), 0, 100), fans: clamp(b.fans + (ok ? 3 : 0), 0, 100), trust: clamp(b.trust + (ok ? 2 : -1), 0, 100) };
  return {
    ok,
    save: {
      ...save,
      bars,
      season: { ...season, matches, table, highlights: highlight ? [...season.highlights, highlight] : season.highlights, moments: { ...season.moments, [key]: { move, ok } } },
    },
  };
}
