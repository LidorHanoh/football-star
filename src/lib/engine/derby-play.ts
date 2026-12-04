import { aerial, bodyOf, type GoalHow } from "./body";
import { hash } from "./people";
import { clamp, Rng } from "./rng";
import { record, sortTable, unrecord } from "./season";
import type { CareerSave, MatchResult } from "./types";

// ---------------------------------------------------------------------------
// Inside a derby: two moments in the match where you decide what to do —
// a hard foul to stop their counter, a shot from distance, a solo run, or
// getting your end on its feet. Your attributes against theirs decide the
// odds; the score, your numbers and the table follow.
// ---------------------------------------------------------------------------

export type DerbyAction = "foul" | "longShot" | "solo" | "crowd" | "header" | "keyPass" | "dive" | "provoke" | "slowDown";
export const DERBY_ACTIONS: DerbyAction[] = ["foul", "longShot", "solo", "crowd", "header", "keyPass", "dive", "provoke", "slowDown"];
/** How many calls you're offered in a moment (drawn from all of them). */
export const DERBY_OPTIONS = 6;
/** Two decisions a derby: one each half. */
export const DERBY_ROUNDS = 2;

/** When each moment comes (different every derby): first half 8'–43', second half 50'–87'. */
export function derbyMinute(m: Pick<MatchResult, "half" | "round" | "opponentId">, round: number) {
  const r = new Rng(hash(`${m.half}:${m.round}:${m.opponentId}:${round}:derbyMin`));
  return round === 0 ? r.int(8, 43) : r.int(50, 87);
}

/** The calls on the table in this moment (a different six each time). */
export function derbyOptions(save: CareerSave, m: Pick<MatchResult, "half" | "round" | "opponentId">, round: number): DerbyAction[] {
  const r = new Rng(hash(`${save.id}:${m.half}:${m.round}:${m.opponentId}:${round}:derbyOpts`));
  return r.shuffle([...DERBY_ACTIONS]).slice(0, DERBY_OPTIONS);
}

export interface DerbyPlay {
  a: DerbyAction;
  ok: boolean;
  /** The foul cost you a card. */
  card?: "yellow";
}

/** Your odds for an action (0.1–0.85). */
export function derbyChance(save: CareerSave, m: MatchResult, a: DerbyAction, oppLevel: number) {
  const at = save.player.attrs;
  const air = (aerial(bodyOf(save.player).h) - 1) * 20;
  const crowd = 50 + (save.bars.fans - 50) * 0.4 + (save.bars.chemistry - 50) * 0.2;
  const v = {
    foul: (at.defending + at.physical) / 2,
    longShot: at.shooting,
    solo: (at.dribbling + at.pace) / 2,
    crowd,
    header: at.physical + air,
    keyPass: at.passing,
    dive: (at.dribbling + at.pace) / 2,
    provoke: 50 + (save.bars.morale - 50) * 0.3,
    slowDown: (at.passing + at.physical) / 2,
  }[a];
  const base = { foul: 0.55, longShot: 0.24, solo: 0.2, crowd: 0.42, header: 0.26, keyPass: 0.32, dive: 0.22, provoke: 0.3, slowDown: 0.5 }[a];
  const gk = save.player.position === "GK";
  const keeperPenalty = gk && !["crowd", "provoke", "slowDown"].includes(a) ? -0.15 : 0;
  // Behind in the score, the crowd's roar counts for more.
  const behind = a === "crowd" && m.goalsFor < m.goalsAgainst ? 0.08 : 0;
  // The crowd and the wind-up depend on the atmosphere (fans, morale), not on how good their players are.
  const edge = a === "crowd" || a === "provoke" ? v - 50 - (oppLevel - 70) * 0.3 : v - oppLevel;
  return clamp(base + edge * 0.018 + keeperPenalty + behind, 0.1, 0.85);
}

/**
 * Play your call. foul: stop their counter (a goal kept out) but a card is
 * likely; longShot / solo: your goal; crowd: the stands lift the team (a goal
 * for your side, more fans) — or the ref and the other end turn on you.
 */
export function derbyAction(save: CareerSave, index: number, round: number, a: DerbyAction, oppLevel: number): { save: CareerSave; play: DerbyPlay; chance: number } {
  const season = save.season!;
  const m = season.matches[index];
  const plays = m.derbyPlays ?? [];
  if (plays[round]) return { save, play: plays[round], chance: 0 };
  const chance = derbyChance(save, m, a, oppLevel);
  const rng = new Rng(hash(`${save.id}:${season.year}:${index}:${round}:derbyPlay`));
  const ok = rng.next() < chance;
  const next: MatchResult = { ...m, hows: [...(m.hows ?? [])] };
  const play: DerbyPlay = { a, ok };
  let dRating = 0;
  const b = { ...save.bars };
  if (a === "foul") {
    // You took him down: their chance is gone. Did the ref see it?
    if (ok && next.goalsAgainst > 0) next.goalsAgainst--;
    if (!ok) next.goalsAgainst++;
    // (The match is already played: a booking, never a red that would change the bans.)
    const r = rng.next();
    if (!next.yellow && !next.red && r < (ok ? 0.5 : 0.7)) {
      play.card = "yellow";
      next.yellow = true;
    }
    if (next.stats) next.stats = { ...next.stats, tackles: next.stats.tackles + (ok ? 1 : 0), tacklesTried: (next.stats.tacklesTried ?? next.stats.tackles) + 1 };
    dRating = ok ? 0.3 : -0.4;
    b.fans += ok ? 3 : 0;
  } else if (a === "longShot" || a === "solo" || a === "header" || a === "dive") {
    // dive: you went down in the box — a penalty you score yourself, or a booking for diving.
    if (ok) {
      next.goalsFor++;
      next.goals++;
      next.hows!.push(({ longShot: "longShot", solo: "solo", header: "header", dive: "power" } as const)[a] as GoalHow);
    } else if (a === "dive" && !next.yellow && !next.red && rng.chance(0.6)) {
      play.card = "yellow";
      next.yellow = true;
    }
    if (next.stats) next.stats = { ...next.stats, shots: next.stats.shots + 1, onTarget: next.stats.onTarget + (ok || rng.chance(0.4) ? 1 : 0), ...(a === "solo" ? { dribbles: next.stats.dribbles + 1, dribblesWon: next.stats.dribblesWon + (ok ? 1 : 0) } : {}) };
    dRating = ok ? 0.8 : -0.15;
    b.fans += ok ? 5 : 0;
  } else if (a === "keyPass") {
    if (ok) {
      next.goalsFor++;
      next.assists++;
    }
    if (next.stats) next.stats = { ...next.stats, keyPasses: next.stats.keyPasses + 1 };
    dRating = ok ? 0.6 : -0.1;
    b.fans += ok ? 3 : 0;
  } else if (a === "provoke") {
    // Get under their hothead's skin: he loses it and is sent off (your side scores against ten men) — or you're booked.
    if (ok) next.goalsFor++;
    else if (!next.yellow && !next.red && rng.chance(0.55)) {
      play.card = "yellow";
      next.yellow = true;
    }
    dRating = ok ? 0.3 : -0.2;
    b.fans += ok ? 4 : 1;
  } else if (a === "slowDown") {
    // Kill the game: keep the ball in the corner, take your time. Fewer chances for them — or a booking for time-wasting.
    if (ok && next.goalsAgainst > 0) next.goalsAgainst--;
    else if (!ok && !next.yellow && !next.red && rng.chance(0.5)) {
      play.card = "yellow";
      next.yellow = true;
    }
    dRating = ok ? 0.2 : -0.1;
    b.fans += ok ? 1 : -1;
  } else {
    // Arms up to your end: the stadium shakes and the team pushes — a goal. Or it backfires.
    if (ok) next.goalsFor++;
    else if (!next.yellow && rng.chance(0.35)) {
      play.card = "yellow";
      next.yellow = true;
    }
    dRating = ok ? 0.3 : -0.1;
    b.fans += ok ? 6 : 2;
    b.morale = (b.morale ?? 55) + (ok ? 4 : 0);
  }
  next.rating = Math.round(clamp((m.rating ?? 6.3) + dRating, 3, 10) * 10) / 10;
  next.derbyPlays = Object.assign([...plays], { [round]: play });
  b.fans = clamp(Math.round(b.fans), 0, 100);
  b.morale = clamp(Math.round(b.morale ?? 55), 0, 100);

  const matches = [...season.matches];
  matches[index] = next;
  let table = season.table;
  const inTable = save.contract!.level === "first" && (!m.comp || m.comp === "league") && season.table.some((row) => row.clubId === m.opponentId);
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
  return { save: { ...save, bars: b, season: { ...season, matches, table } }, play, chance };
}

/** You're on the pitch at that minute (not injured/banned, not already sent off). */
export function canPlayRound(m: MatchResult, round: number) {
  if (!m.derby || m.out || m.banned || !m.minutes) return false;
  if (m.stage) return false; // a knockout tie is already decided (penalties etc.)
  const min = derbyMinute(m, round);
  const on = m.started ? 0 : 90 - m.minutes;
  const off = m.started ? m.minutes : 90;
  if (min < on || min > off) return false;
  return true;
}
