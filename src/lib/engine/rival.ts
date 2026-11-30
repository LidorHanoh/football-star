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
