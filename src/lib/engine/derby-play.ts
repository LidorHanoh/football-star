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

export type DerbyAction =
  | "foul" | "longShot" | "solo" | "crowd" | "header" | "keyPass" | "dive" | "provoke" | "slowDown"
  | "volley" | "freeKick" | "chip" | "counter" | "cross" | "slide" | "nutmeg" | "rally" | "press"
  | "rushOut" | "quickThrow";
export const DERBY_ACTIONS: DerbyAction[] = ["foul", "longShot", "solo", "crowd", "header", "keyPass", "dive", "provoke", "slowDown", "volley", "freeKick", "chip", "counter", "cross", "slide", "nutmeg", "rally", "press", "rushOut", "quickThrow"];
/** What a call does: your goal, a goal you set up, a goal kept out, the team lifted, or showing them up. */
export type DerbyKind = "score" | "assist" | "stop" | "team" | "show";
export const DERBY_KIND: Record<DerbyAction, DerbyKind> = {
  longShot: "score", solo: "score", header: "score", dive: "score", volley: "score", freeKick: "score", chip: "score", counter: "score",
  keyPass: "assist", cross: "assist",
  foul: "stop", slide: "stop", slowDown: "stop", rushOut: "stop",
  crowd: "team", provoke: "team", rally: "team", press: "team", quickThrow: "team",
  nutmeg: "show",
};
/** Only a keeper gets these (and a keeper gets nothing that needs him up front). */
const KEEPER_ONLY: DerbyAction[] = ["rushOut", "quickThrow"];
const KEEPER_CAN: DerbyAction[] = ["rushOut", "quickThrow", "crowd", "provoke", "slowDown", "rally"];
/** How many calls you're offered in a moment (drawn from all of them). */
export const DERBY_OPTIONS = 3;
/** Two decisions a derby: one each half. */
export const DERBY_ROUNDS = 2;

/** When each moment comes (different every derby): first half 8'–43', second half 50'–87'. */
export function derbyMinute(m: Pick<MatchResult, "half" | "round" | "opponentId">, round: number) {
  const r = new Rng(hash(`${m.half}:${m.round}:${m.opponentId}:${round}:derbyMin`));
  return round === 0 ? r.int(8, 43) : r.int(50, 87);
}

/**
 * The three calls on the table in this moment: one to go for goal (or set one
 * up), one to stop them or show them up, one for the team or the stands —
 * a different three every time.
 */
export function derbyOptions(save: CareerSave, m: Pick<MatchResult, "half" | "round" | "opponentId">, round: number): DerbyAction[] {
  const r = new Rng(hash(`${save.id}:${m.half}:${m.round}:${m.opponentId}:${round}:derbyOpts`));
  if (save.player.position === "GK") return r.shuffle([...KEEPER_CAN]).slice(0, DERBY_OPTIONS);
  const pool = DERBY_ACTIONS.filter((a) => !KEEPER_ONLY.includes(a));
  const groups: DerbyKind[][] = [["score", "assist"], ["stop", "show"], ["team"]];
  const defensive = ["CB", "LB", "RB", "DM"].includes(save.player.position);
  // A defender sometimes gets two defensive calls, a forward two attacking ones.
  const extra: DerbyKind[] = defensive ? ["stop", "show"] : ["score", "assist"];
  if (r.chance(0.35)) groups[2] = extra;
  const out: DerbyAction[] = [];
  for (const g of groups) {
    const left = r.shuffle(pool.filter((a) => g.includes(DERBY_KIND[a]) && !out.includes(a)));
    if (left.length) out.push(left[0]);
  }
  return r.shuffle(out).slice(0, DERBY_OPTIONS);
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
  const keeping = save.player.rating;
  const lift = 50 + (save.bars.chemistry - 50) * 0.35 + ((save.bars.morale ?? 55) - 50) * 0.25;
  const v = {
    volley: at.shooting * 0.7 + at.physical * 0.3,
    freeKick: (at.shooting * 2 + at.passing) / 3,
    chip: (at.shooting + at.dribbling) / 2,
    counter: (at.pace * 2 + at.shooting) / 3,
    cross: (at.passing * 2 + at.pace) / 3,
    slide: (at.defending * 2 + at.pace) / 3,
    nutmeg: at.dribbling,
    rally: lift,
    press: (at.pace + at.physical) / 2,
    rushOut: keeping,
    quickThrow: (keeping + at.passing) / 2,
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
  const base = {
    foul: 0.55, longShot: 0.24, solo: 0.2, crowd: 0.42, header: 0.26, keyPass: 0.32, dive: 0.22, provoke: 0.3, slowDown: 0.5,
    volley: 0.21, freeKick: 0.2, chip: 0.23, counter: 0.28, cross: 0.3, slide: 0.5, nutmeg: 0.45, rally: 0.36, press: 0.3, rushOut: 0.5, quickThrow: 0.3,
  }[a];
  const gk = save.player.position === "GK";
  const keeperPenalty = gk && !KEEPER_CAN.includes(a) ? -0.15 : 0;
  // Behind in the score, the crowd's roar counts for more.
  const behind = a === "crowd" && m.goalsFor < m.goalsAgainst ? 0.08 : 0;
  // The crowd and the wind-up depend on the atmosphere (fans, morale), not on how good their players are.
  const edge = a === "crowd" || a === "provoke" || a === "rally" ? v - 50 - (oppLevel - 70) * 0.3 : v - oppLevel;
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
  const kind = DERBY_KIND[a];
  const book = (p: number) => {
    if (!next.yellow && !next.red && rng.chance(p)) {
      play.card = "yellow";
      next.yellow = true;
    }
  };
  if (a === "slide" || a === "rushOut") {
    // A clean slide / the keeper off his line: their chance is gone — miss it and they're through.
    if (ok && next.goalsAgainst > 0) next.goalsAgainst--;
    if (!ok && rng.chance(0.6)) next.goalsAgainst++;
    if (a === "slide") book(ok ? 0.12 : 0.4);
    if (next.stats && a === "slide") next.stats = { ...next.stats, tackles: next.stats.tackles + (ok ? 1 : 0), tacklesTried: (next.stats.tacklesTried ?? next.stats.tackles) + 1 };
    if (next.stats && a === "rushOut" && ok) next.stats = { ...next.stats, saves: next.stats.saves + 1 };
    dRating = ok ? 0.4 : -0.35;
    b.fans += ok ? 3 : 0;
  } else if (a === "nutmeg") {
    // Through his legs, in front of their end: no goal, but nobody forgets it. Lose it and they laugh.
    if (next.stats) next.stats = { ...next.stats, dribbles: next.stats.dribbles + 1, dribblesWon: next.stats.dribblesWon + (ok ? 1 : 0) };
    dRating = ok ? 0.3 : -0.15;
    b.fans += ok ? 8 : -2;
    b.morale = (b.morale ?? 55) + (ok ? 5 : -2);
  } else if (a === "cross") {
    if (ok) {
      next.goalsFor++;
      next.assists++;
    }
    if (next.stats) next.stats = { ...next.stats, keyPasses: next.stats.keyPasses + 1 };
    dRating = ok ? 0.55 : -0.1;
    b.fans += ok ? 3 : 0;
  } else if (a === "rally" || a === "press" || a === "quickThrow") {
    // Get the lads going / hunt their keeper / start a counter from the back: a goal for your side.
    if (ok) next.goalsFor++;
    else if (a === "press" && rng.chance(0.3)) next.goalsAgainst++;
    else if (a === "rally") book(0.15);
    if (a === "quickThrow" && ok) next.assists++;
    dRating = ok ? (a === "quickThrow" ? 0.5 : 0.3) : -0.1;
    b.fans += ok ? 4 : 0;
    b.chemistry += a === "rally" ? (ok ? 6 : 2) : 0;
  } else if (a === "foul") {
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
  } else if (kind === "score") {
    // dive: you went down in the box — a penalty you score yourself, or a booking for diving.
    if (ok) {
      next.goalsFor++;
      next.goals++;
      next.hows!.push(({ longShot: "longShot", solo: "solo", header: "header", dive: "power", volley: "volley", freeKick: "curler", chip: "chip", counter: "counter" } as Record<string, GoalHow>)[a]);
    } else if (a === "dive") book(0.6);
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
  b.chemistry = clamp(Math.round(b.chemistry), 0, 100);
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
