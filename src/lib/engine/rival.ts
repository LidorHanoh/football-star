import { hash } from "./people";
import { Rng } from "./rng";
import type { CareerSave, Position } from "./types";

/**
 * Your rival for a place: the teammate in your position just above you. Get
 * better than him and the place is yours (the manager notices).
 */
export interface Mate {
  name: string;
  position: Position;
  rating: number;
}

const LINE: Record<Position, string> = { GK: "gk", CB: "def", LB: "def", RB: "def", DM: "mid", CM: "mid", AM: "mid", LW: "att", RW: "att", ST: "att" };

export function findRival(save: CareerSave, squad: Mate[]): { rival: Mate | null; chaser: Mate | null } {
  const me = save.player;
  const key = (m: Mate) => `${save.contract?.clubId}:${m.name}`;
  const beaten = new Set(save.rivalsBeaten ?? []);
  const same = squad.filter((m) => m.name !== me.name && m.position === me.position);
  const pool = same.length ? same : squad.filter((m) => m.name !== me.name && LINE[m.position] === LINE[me.position]);
  const sorted = [...pool].sort((a, b) => a.rating - b.rating);
  // The next one up that you haven't already overtaken (and claimed).
  const rival = sorted.find((m) => m.rating >= me.rating && !beaten.has(key(m))) ?? sorted.find((m) => !beaten.has(key(m)) && m.rating >= me.rating - 1) ?? null;
  const chaser = [...sorted].reverse().find((m) => m.rating < me.rating && m !== rival) ?? null;
  return { rival, chaser };
}

export const rivalKey = (save: CareerSave, m: Mate) => `${save.contract?.clubId}:${m.name}`;

/** You passed him: the place is yours. The manager and the fans notice. */
export function claimPlace(save: CareerSave, m: Mate): CareerSave {
  const k = rivalKey(save, m);
  if (save.rivalsBeaten?.includes(k) || save.player.rating <= m.rating) return save;
  const b = save.bars;
  return { ...save, rivalsBeaten: [...(save.rivalsBeaten ?? []), k], bars: { ...b, trust: Math.min(100, b.trust + 6), fans: Math.min(100, b.fans + 3), morale: Math.min(100, b.morale + 5) } };
}

// ---------------------------------------------------------------------------
// Fight for the place: when he's only a little better than you, ask the
// manager for a chance. He tests how you read the game — answer well and the
// place is yours, even a point or three below him. Too far behind and he
// won't even listen.
// ---------------------------------------------------------------------------

export type Line = "gk" | "def" | "mid" | "att";
export const lineOf = (p: Position): Line => LINE[p] as Line;

/** The manager's questions per line: the index of the right answer. */
export const QUIZ: Record<Line, { id: string; answer: number }[]> = {
  gk: [
    { id: "gk1", answer: 1 },
    { id: "gk2", answer: 0 },
    { id: "gk3", answer: 2 },
    { id: "gk4", answer: 1 },
    { id: "gk5", answer: 0 },
    { id: "gk6", answer: 2 },
  ],
  def: [
    { id: "def1", answer: 2 },
    { id: "def2", answer: 0 },
    { id: "def3", answer: 1 },
    { id: "def4", answer: 2 },
    { id: "def5", answer: 1 },
    { id: "def6", answer: 0 },
  ],
  mid: [
    { id: "mid1", answer: 0 },
    { id: "mid2", answer: 2 },
    { id: "mid3", answer: 1 },
    { id: "mid4", answer: 0 },
    { id: "mid5", answer: 2 },
    { id: "mid6", answer: 1 },
  ],
  att: [
    { id: "att1", answer: 1 },
    { id: "att2", answer: 2 },
    { id: "att3", answer: 0 },
    { id: "att4", answer: 1 },
    { id: "att5", answer: 2 },
    { id: "att6", answer: 0 },
  ],
};

/** The most a rival can be ahead of you for the manager to give you the chance. */
export const CHALLENGE_GAP = 3;
const halfKey = (save: CareerSave) => `${save.contract?.clubId}:${save.season?.year}:${save.season?.halvesPlayed ?? 0}`;

/** Can you challenge him now? (once per half, only when he's close enough) */
export function canChallenge(save: CareerSave, rival: Mate): "ok" | "far" | "done" {
  if (save.challenge === halfKey(save)) return "done";
  return rival.rating - save.player.rating > CHALLENGE_GAP ? "far" : "ok";
}

/** Three of his questions for your line (the same three after a reload). */
export function challengeQuestions(save: CareerSave) {
  const pool = QUIZ[lineOf(save.player.position)];
  // A copy: shuffling the shared pool itself changed the questions on every call.
  return new Rng(hash(`${save.id}:${halfKey(save)}:quiz`)).shuffle([...pool]).slice(0, 3);
}

/** How many you need right: the further behind, the more convincing you must be. */
export const needRight = (save: CareerSave, rival: Mate) => (rival.rating - save.player.rating >= 2 ? 3 : 2);

/** The test is over. Pass and the place is yours for the season; fail and he's not impressed. */
export function finishChallenge(save: CareerSave, rival: Mate, right: number): { save: CareerSave; won: boolean } {
  if (canChallenge(save, rival) !== "ok") return { save, won: false };
  const won = right >= needRight(save, rival);
  const b = save.bars;
  if (!won) return { save: { ...save, challenge: halfKey(save), bars: { ...b, trust: Math.max(0, b.trust - 2), morale: Math.max(0, b.morale - 4) } }, won };
  return {
    save: {
      ...save,
      challenge: halfKey(save),
      rivalsBeaten: [...(save.rivalsBeaten ?? []), rivalKey(save, rival)],
      placeWon: { year: save.season?.year ?? 0, clubId: save.contract?.clubId ?? "" },
      bars: { ...b, trust: Math.min(100, b.trust + 10), morale: Math.min(100, b.morale + 7), fans: Math.min(100, b.fans + 2) },
    },
    won,
  };
}

/** A place won in the manager's test counts in selection all season. */
export const PLACE_BONUS = 0.9;
