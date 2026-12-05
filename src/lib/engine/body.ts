import { hash } from "./people";
import { clamp, Rng } from "./rng";
import type { Attrs, CareerPlayer, Position } from "./types";

// ---------------------------------------------------------------------------
// Your body and your game. Height and weight are chosen once, when you create
// the player: a tall player wins more headers (and a tall keeper reaches more),
// a heavy one is stronger but slower, a small one turns quicker. Your playing
// style is picked every summer, for your position: it shapes how you play,
// which attributes grow, and how your goals go in.
// ---------------------------------------------------------------------------

export const HEIGHT = { min: 160, max: 202 } as const;
export const WEIGHT = { min: 55, max: 100 } as const;

const TYPICAL: Record<Position, { h: number; w: number }> = {
  GK: { h: 189, w: 84 },
  CB: { h: 187, w: 82 },
  LB: { h: 176, w: 71 },
  RB: { h: 177, w: 72 },
  DM: { h: 181, w: 76 },
  CM: { h: 178, w: 73 },
  AM: { h: 175, w: 70 },
  LW: { h: 174, w: 68 },
  RW: { h: 174, w: 68 },
  ST: { h: 183, w: 78 },
};

/** The usual build for a position (the create screen starts here). */
export const typicalBody = (pos: Position) => TYPICAL[pos];

/** Your height and weight (old saves get a typical build for their position, seeded). */
export function bodyOf(p: Pick<CareerPlayer, "height" | "weight" | "position" | "face">) {
  if (p.height && p.weight) return { h: p.height, w: p.weight };
  const r = new Rng(hash(`${p.face}:body`));
  const t = TYPICAL[p.position];
  return { h: Math.round(t.h + r.range(-5, 5)), w: Math.round(t.w + r.range(-4, 4)) };
}

/**
 * How long your body lasts. Seeded per player, shaped by the build you chose
 * and the big injuries you've had: most careers end between 34 and 39, keepers
 * go on a few years longer, and a rare "iron body" plays into his forties
 * (Kazu Miura style). Never past 45.
 */
export interface BodyClock {
  /** The last age you can play a season at. */
  lastAge: number;
  /** From this age your level starts to fall. */
  declineFrom: number;
  /** How fast it falls (1 = normal; keepers and iron bodies fade slower). */
  fade: number;
  iron: boolean;
}
export const MAX_PLAYING_AGE = 45;
export function bodyClock(p: Pick<CareerPlayer, "height" | "weight" | "position" | "face" | "wear">): BodyClock {
  const r = new Rng(hash(`${p.face}:clock`));
  const { h, w } = bodyOf(p);
  const heavy = w - idealWeight(h);
  const gk = p.position === "GK";
  const iron = r.chance(0.06);
  let last = 35 + r.int(0, 3) + (gk ? 3 : 0);
  if (Math.abs(heavy) <= 3) last += 1; // a lean, balanced build
  if (heavy > 8) last -= 1; // carrying weight wears the knees
  if (!gk && h >= 194) last -= 1;
  if (iron) last += 5;
  last -= Math.floor((p.wear ?? 0) / 2); // every two big injuries take a year
  const lastAge = clamp(last, 33, MAX_PLAYING_AGE);
  return { lastAge, declineFrom: clamp(lastAge - 7, 29, 36), fade: (gk ? 0.6 : 1) * (iron ? 0.7 : 1), iron };
}

/** Weight that suits a height (for the "heavy"/"light" call). */
export const idealWeight = (h: number) => Math.round(22.8 * (h / 100) ** 2);

/** How good you are in the air: 1 = average, up to ~1.8 for a giant. */
export const aerial = (h: number) => clamp(1 + (h - 180) / 16, 0.45, 1.8);

/**
 * What height and weight do to your attributes when you start (and how they
 * read on the create screen): tall = headers and physical, a tall keeper reaches
 * more; heavy = strong but slow; small and light = quick feet.
 */
export function bodyAttrs(pos: Position, h: number, w: number): Partial<Attrs> {
  const heavy = w - idealWeight(h);
  if (pos === "GK") {
    // Keepers: diving (pace) and positioning (defending) like height; reflexes like a lighter build.
    return { pace: round1((h - 186) * 0.35), defending: round1((h - 186) * 0.2), dribbling: round1(-Math.max(0, heavy) * 0.25), physical: round1(heavy * 0.25 + (h - 186) * 0.15) };
  }
  return {
    pace: round1(-Math.max(0, heavy) * 0.35 - Math.max(0, h - 188) * 0.25 + Math.max(0, 176 - h) * 0.15),
    dribbling: round1((180 - h) * 0.15 - Math.max(0, heavy) * 0.15),
    physical: round1(heavy * 0.3 + (h - 180) * 0.15),
    defending: round1((h - 180) * (pos === "CB" ? 0.12 : 0.05)),
  };
}

const round1 = (v: number) => Math.round(v * 10) / 10;

/** Apply the body to a fresh set of attributes. */
export function withBody(a: Attrs, pos: Position, h: number, w: number): Attrs {
  const d = bodyAttrs(pos, h, w);
  const out = { ...a };
  for (const [k, v] of Object.entries(d) as [keyof Attrs, number][]) out[k] = round1(clamp(out[k] + v, 1, 99));
  return out;
}

// ---------------------------------------------------------------------------
// Playing style
// ---------------------------------------------------------------------------

export type PlayStyle =
  | "poacher"
  | "targetMan"
  | "dribbler"
  | "longShot"
  | "speedster"
  | "playmaker"
  | "technical"
  | "physical"
  | "ballWinner"
  | "overlapper"
  | "crosser"
  | "insideForward"
  | "boxToBox"
  | "stopper"
  | "ballPlayer"
  | "shotStopper"
  | "sweeperKeeper";

export const STYLES: Record<Position, PlayStyle[]> = {
  GK: ["shotStopper", "sweeperKeeper"],
  CB: ["stopper", "ballPlayer", "physical"],
  LB: ["overlapper", "stopper", "speedster", "crosser"],
  RB: ["overlapper", "stopper", "speedster", "crosser"],
  DM: ["ballWinner", "playmaker", "physical"],
  CM: ["boxToBox", "playmaker", "longShot", "technical"],
  AM: ["playmaker", "dribbler", "longShot", "technical"],
  LW: ["dribbler", "speedster", "insideForward", "crosser"],
  RW: ["dribbler", "speedster", "insideForward", "crosser"],
  ST: ["poacher", "targetMan", "dribbler", "speedster", "longShot", "physical"],
};

/** How a goal went in. */
export type GoalHow = "solo" | "header" | "longShot" | "tapIn" | "rebound" | "volley" | "curler" | "chip" | "counter" | "power" | "bodyFeint";
export const GOAL_HOWS: GoalHow[] = ["solo", "header", "longShot", "tapIn", "rebound", "volley", "curler", "chip", "counter", "power", "bodyFeint"];

interface StyleFx {
  /** Plays as if these attributes were this much higher (or lower). */
  attrs: Partial<Attrs>;
  /** Grows a little faster each half. */
  grow?: keyof Attrs;
  /** Match numbers × this. */
  rates?: Partial<Record<"shots" | "dribbles" | "keyPasses" | "tackles" | "aerials" | "passes", number>>;
  goal?: number;
  assist?: number;
  yellow?: number;
  /** Shots on target: more (+) or fewer (−). */
  aim?: number;
  /** How the goals go in (added to the usual mix). */
  hows?: Partial<Record<GoalHow, number>>;
}

export const STYLE_FX: Record<PlayStyle, StyleFx> = {
  poacher: { attrs: { shooting: 3, passing: -2 }, grow: "shooting", rates: { shots: 1.1, dribbles: 0.8 }, goal: 1.14, assist: 0.85, hows: { tapIn: 5, rebound: 3 } },
  targetMan: { attrs: { physical: 3, pace: -2 }, grow: "physical", rates: { aerials: 1.8, dribbles: 0.7 }, goal: 1.05, assist: 1.05, hows: { header: 6, volley: 1.5, power: 1 } },
  dribbler: { attrs: { dribbling: 4, passing: -1, physical: -1 }, grow: "dribbling", rates: { dribbles: 1.7, passes: 0.9 }, goal: 1.03, assist: 1.05, hows: { solo: 5, bodyFeint: 2.5, chip: 1 } },
  longShot: { attrs: { shooting: 2, dribbling: -1 }, grow: "shooting", rates: { shots: 1.4 }, goal: 1.04, aim: -0.04, hows: { longShot: 6, curler: 2, volley: 1 } },
  speedster: { attrs: { pace: 4, passing: -1, defending: -1 }, grow: "pace", rates: { dribbles: 1.2 }, goal: 1.04, assist: 1.04, hows: { counter: 5, chip: 1.5 } },
  playmaker: { attrs: { passing: 4, shooting: -1 }, grow: "passing", rates: { keyPasses: 1.5, passes: 1.15, shots: 0.85 }, goal: 0.9, assist: 1.25, hows: { curler: 1.5, longShot: 1 } },
  technical: { attrs: { passing: 2, dribbling: 2, physical: -2 }, grow: "dribbling", rates: { keyPasses: 1.15, dribbles: 1.15 }, aim: 0.03, hows: { curler: 3, chip: 2, volley: 1.5 } },
  physical: { attrs: { physical: 4, dribbling: -2 }, grow: "physical", rates: { tackles: 1.25, aerials: 1.4 }, yellow: 1.3, hows: { power: 4, header: 2.5, bodyFeint: 1 } },
  ballWinner: { attrs: { defending: 3, passing: -1 }, grow: "defending", rates: { tackles: 1.5, passes: 0.95 }, yellow: 1.4, assist: 0.9, hows: { power: 2, longShot: 1 } },
  overlapper: { attrs: { pace: 2, passing: 1, defending: -2 }, grow: "pace", rates: { keyPasses: 1.3, dribbles: 1.2, tackles: 0.85 }, assist: 1.3, hows: { counter: 2, power: 1 } },
  crosser: { attrs: { passing: 3, dribbling: -1 }, grow: "passing", rates: { keyPasses: 1.35 }, assist: 1.3, goal: 0.9, hows: { volley: 1, curler: 1.5 } },
  insideForward: { attrs: { shooting: 2, dribbling: 1, passing: -2 }, grow: "shooting", rates: { shots: 1.25, dribbles: 1.1 }, goal: 1.12, assist: 0.9, hows: { curler: 5, solo: 1.5 } },
  boxToBox: { attrs: { physical: 2, pace: 1, passing: -1 }, grow: "physical", rates: { tackles: 1.2, shots: 1.15 }, goal: 1.08, hows: { rebound: 2.5, longShot: 1.5, power: 1 } },
  stopper: { attrs: { defending: 3, passing: -2 }, grow: "defending", rates: { tackles: 1.35, aerials: 1.2, passes: 0.9 }, yellow: 1.25, assist: 0.85, hows: { header: 4, power: 1 } },
  ballPlayer: { attrs: { passing: 3, physical: -1, defending: -1 }, grow: "passing", rates: { passes: 1.2, keyPasses: 1.4, tackles: 0.9 }, assist: 1.2, hows: { header: 2, longShot: 2, curler: 1 } },
  shotStopper: { attrs: { dribbling: 3, passing: -2 }, grow: "dribbling" },
  sweeperKeeper: { attrs: { passing: 3, defending: 1, dribbling: -2 }, grow: "passing", rates: { passes: 1.3 } },
};

/** Your style (null until you pick one, or when it doesn't fit your position any more). */
export const styleOf = (p: Pick<CareerPlayer, "style" | "position">): PlayStyle | null => (p.style && STYLES[p.position].includes(p.style) ? p.style : null);

/** No style picked: you play your attributes as they are. */
const NEUTRAL: StyleFx = { attrs: {} };
export const styleFx = (p: Pick<CareerPlayer, "style" | "position">): StyleFx => {
  const s = styleOf(p);
  return s ? STYLE_FX[s] : NEUTRAL;
};

/** The attributes you play with: your own, plus what your style leans on. */
export function playingAttrs(p: Pick<CareerPlayer, "attrs" | "style" | "position">): Attrs {
  const fx = styleFx(p).attrs;
  const out = { ...p.attrs };
  for (const [k, v] of Object.entries(fx) as [keyof Attrs, number][]) out[k] = clamp(out[k] + v, 1, 99);
  return out;
}

/** How each goal went in: your style, your height and your foot decide the mix (seeded). */
export function goalHow(p: Pick<CareerPlayer, "style" | "position" | "height" | "weight" | "face">, rng: Rng, opts: { counter?: boolean } = {}): GoalHow {
  const { h } = bodyOf(p);
  const base: Record<GoalHow, number> = { tapIn: 3, rebound: 2, power: 2, curler: 1.5, header: 1.5, volley: 1, counter: opts.counter ? 2.5 : 1, chip: 0.6, solo: 0.5, longShot: 0.7, bodyFeint: 0.6 };
  // Defenders score from set pieces: mostly headers.
  if (["CB", "LB", "RB", "DM"].includes(p.position)) Object.assign(base, { header: 5, tapIn: 1.5, solo: 0.2, chip: 0.2, bodyFeint: 0.2 });
  for (const [k, v] of Object.entries(styleFx(p).hows ?? {}) as [GoalHow, number][]) base[k] += v;
  base.header *= aerial(h);
  const total = GOAL_HOWS.reduce((s, k) => s + base[k], 0);
  let roll = rng.range(0, total);
  for (const k of GOAL_HOWS) if ((roll -= base[k]) <= 0) return k;
  return "tapIn";
}
