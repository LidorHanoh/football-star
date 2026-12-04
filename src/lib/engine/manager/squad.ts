import { clamp } from "../rng";
import type { Position } from "../types";
import type { Formation, Mentality, MPlayer, Tactics } from "./types";

/** Formation slots: the position each slot wants, and where it sits on the pitch (x 0–100 left→right, y 0 attack → 100 own goal). */
export const FORMATIONS: Record<Formation, { pos: Position; x: number; y: number }[]> = {
  "4-4-2": [
    { pos: "GK", x: 50, y: 92 }, { pos: "LB", x: 14, y: 72 }, { pos: "CB", x: 38, y: 76 }, { pos: "CB", x: 62, y: 76 }, { pos: "RB", x: 86, y: 72 },
    { pos: "LW", x: 14, y: 45 }, { pos: "CM", x: 38, y: 50 }, { pos: "CM", x: 62, y: 50 }, { pos: "RW", x: 86, y: 45 },
    { pos: "ST", x: 38, y: 16 }, { pos: "ST", x: 62, y: 16 },
  ],
  "4-3-3": [
    { pos: "GK", x: 50, y: 92 }, { pos: "LB", x: 14, y: 72 }, { pos: "CB", x: 38, y: 76 }, { pos: "CB", x: 62, y: 76 }, { pos: "RB", x: 86, y: 72 },
    { pos: "CM", x: 28, y: 48 }, { pos: "DM", x: 50, y: 58 }, { pos: "CM", x: 72, y: 48 },
    { pos: "LW", x: 16, y: 20 }, { pos: "ST", x: 50, y: 13 }, { pos: "RW", x: 84, y: 20 },
  ],
  "4-2-3-1": [
    { pos: "GK", x: 50, y: 92 }, { pos: "LB", x: 14, y: 72 }, { pos: "CB", x: 38, y: 76 }, { pos: "CB", x: 62, y: 76 }, { pos: "RB", x: 86, y: 72 },
    { pos: "DM", x: 36, y: 56 }, { pos: "DM", x: 64, y: 56 },
    { pos: "LW", x: 16, y: 32 }, { pos: "AM", x: 50, y: 34 }, { pos: "RW", x: 84, y: 32 }, { pos: "ST", x: 50, y: 12 },
  ],
  "3-5-2": [
    { pos: "GK", x: 50, y: 92 }, { pos: "CB", x: 26, y: 76 }, { pos: "CB", x: 50, y: 78 }, { pos: "CB", x: 74, y: 76 },
    { pos: "LB", x: 10, y: 48 }, { pos: "CM", x: 32, y: 48 }, { pos: "DM", x: 50, y: 58 }, { pos: "CM", x: 68, y: 48 }, { pos: "RB", x: 90, y: 48 },
    { pos: "ST", x: 38, y: 15 }, { pos: "ST", x: 62, y: 15 },
  ],
  "5-3-2": [
    { pos: "GK", x: 50, y: 92 }, { pos: "LB", x: 10, y: 66 }, { pos: "CB", x: 30, y: 76 }, { pos: "CB", x: 50, y: 78 }, { pos: "CB", x: 70, y: 76 }, { pos: "RB", x: 90, y: 66 },
    { pos: "CM", x: 28, y: 46 }, { pos: "DM", x: 50, y: 54 }, { pos: "CM", x: 72, y: 46 },
    { pos: "ST", x: 38, y: 16 }, { pos: "ST", x: 62, y: 16 },
  ],
};
export const FORMATION_KEYS = Object.keys(FORMATIONS) as Formation[];

/** Formation and mentality shift attack/defence a little (in rating points). */
const SHAPE: Record<Formation, { att: number; def: number }> = {
  "4-4-2": { att: 0, def: 0 },
  "4-3-3": { att: 1, def: -0.5 },
  "4-2-3-1": { att: 0.5, def: 0.5 },
  "3-5-2": { att: 0.5, def: -0.5 },
  "5-3-2": { att: -1, def: 1.5 },
};
const MIND: Record<Mentality, { att: number; def: number }> = {
  defensive: { att: -2, def: 2 },
  balanced: { att: 0, def: 0 },
  attacking: { att: 2, def: -2 },
};

/** Positions a player can cover reasonably well. */
const NEAR: Record<Position, Position[]> = {
  GK: [],
  CB: ["DM", "LB", "RB"],
  LB: ["RB", "CB", "LW"],
  RB: ["LB", "CB", "RW"],
  DM: ["CM", "CB"],
  CM: ["DM", "AM"],
  AM: ["CM", "LW", "RW", "ST"],
  LW: ["RW", "AM", "LB"],
  RW: ["LW", "AM", "RB"],
  ST: ["AM", "LW", "RW"],
};

/**
 * How well a player fits a slot: 1 natural, 0.93 close, 0.82 out of position,
 * 0.45 keeper/outfield swap. Playing there teaches him the position
 * (`learned` 0–100 closes most of the gap; a keeper never really becomes a striker).
 */
export function fit(player: Position, slot: Position, learned = 0) {
  if (player === slot) return 1;
  const base = player === "GK" || slot === "GK" ? 0.45 : NEAR[player].includes(slot) ? 0.93 : 0.82;
  const cap = player === "GK" || slot === "GK" ? 0.2 : 0.9;
  return 1 - (1 - base) * (1 - (Math.min(100, learned) / 100) * cap);
}

/** His fit in a slot, with what he's learned there. */
export const fitOf = (p: Pick<MPlayer, "pos" | "learned">, slot: Position) => fit(p.pos, slot, p.learned?.[slot] ?? 0);

/** What he's worth in that slot (the rating you see on the pitch). */
export const ratingIn = (p: MPlayer, slot: Position) => Math.round(p.rating * fitOf(p, slot));

/** A player's strength in a slot right now (form counts a little). */
export const slotRating = (p: MPlayer, slot: Position) => p.rating * fitOf(p, slot) + p.form * 0.6;

/** A match in a slot that isn't his: he learns it a little (faster when young). */
export function learnSlot(p: MPlayer, slot: Position): MPlayer {
  if (slot === p.pos) return p;
  const now = p.learned?.[slot] ?? 0;
  const step = (p.age <= 23 ? 5 : p.age <= 29 ? 3.5 : 2.5) * (slot === "GK" || p.pos === "GK" ? 0.3 : 1);
  return { ...p, learned: { ...p.learned, [slot]: Math.min(100, Math.round((now + step) * 10) / 10) } };
}

/** The best XI for a formation (fit players only), greedy slot by slot — keeper first, then the hardest-to-fill slots. */
export function bestXi(squad: MPlayer[], formation: Formation): string[] {
  const slots = FORMATIONS[formation].map((s, i) => ({ ...s, i }));
  const order = [...slots].sort((a, b) => (a.pos === "GK" ? -1 : b.pos === "GK" ? 1 : countFor(squad, a.pos) - countFor(squad, b.pos)));
  const used = new Set<string>();
  const out: string[] = Array(slots.length).fill("");
  for (const s of order) {
    const pick = squad.filter((p) => !used.has(p.id) && p.injured === 0).sort((a, b) => slotRating(b, s.pos) - slotRating(a, s.pos))[0] ?? squad.find((p) => !used.has(p.id));
    if (pick) {
      used.add(pick.id);
      out[s.i] = pick.id;
    }
  }
  return out;
}
const countFor = (squad: MPlayer[], pos: Position) => squad.filter((p) => p.pos === pos && p.injured === 0).length;

/** The XI that actually plays: your picks, with injured players swapped for the best fit on the bench. */
export function matchXi(squad: MPlayer[], tactics: Tactics): MPlayer[] {
  const byId = new Map(squad.map((p) => [p.id, p]));
  const slots = FORMATIONS[tactics.formation];
  const used = new Set(tactics.xi.filter((id) => byId.get(id)?.injured === 0));
  return slots.map((s, i) => {
    const p = byId.get(tactics.xi[i]);
    if (p && p.injured === 0) return p;
    const sub = squad.filter((q) => !used.has(q.id) && q.injured === 0).sort((a, b) => slotRating(b, s.pos) - slotRating(a, s.pos))[0] ?? p ?? squad[0];
    used.add(sub.id);
    return sub;
  });
}

/** Your side's attack and defence level (comparable to a club's teamRating). */
export function teamLevel(squad: MPlayer[], tactics: Tactics) {
  const xi = matchXi(squad, tactics);
  const slots = FORMATIONS[tactics.formation];
  const r = xi.map((p, i) => slotRating(p, slots[i].pos));
  const avg = r.reduce((s, v) => s + v, 0) / r.length;
  // Attack leans on the front players, defence on the back ones.
  const front = xi.map((_, i) => i).filter((i) => slots[i].y < 50);
  const back = xi.map((_, i) => i).filter((i) => slots[i].y >= 50);
  const mean = (ix: number[]) => (ix.length ? ix.reduce((s, i) => s + r[i], 0) / ix.length : avg);
  const att = avg * 0.6 + mean(front) * 0.4 + SHAPE[tactics.formation].att + MIND[tactics.mentality].att;
  const def = avg * 0.6 + mean(back) * 0.4 + SHAPE[tactics.formation].def + MIND[tactics.mentality].def;
  return { avg: Math.round(avg * 10) / 10, att, def };
}

/** Transfer value in euros: rating matters most, then age. */
/**
 * Market value (€), close to the real market: a 75 in his prime ≈ €18M, an
 * 85 ≈ €80M, a 90 ≈ €150M+; a 60 ≈ €2M. Young players cost more, thirty-
 * somethings much less.
 */
export function playerValue(rating: number, age: number) {
  const ageF = age <= 19 ? 1.5 : age <= 21 ? 1.4 : age <= 25 ? 1.2 : age <= 28 ? 1 : age <= 30 ? 0.75 : age <= 32 ? 0.45 : age <= 34 ? 0.25 : 0.12;
  const v = 270 * Math.exp(rating * 0.148) * ageF;
  const step = v > 1e6 ? 1e5 : v > 1e5 ? 1e4 : 1e3;
  return Math.max(10_000, Math.round(v / step) * step);
}

/** Summer budget from the club's size. */
export const clubBudget = (reputation: number) => Math.round((1_000_000 * Math.exp(reputation * 0.056)) / 10_000) * 10_000;

export const clampForm = (f: number) => clamp(Math.round(f * 10) / 10, -3, 3);
