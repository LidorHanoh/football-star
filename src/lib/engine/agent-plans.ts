import { roleFor } from "./attrs";
import { teamStrength } from "./career";
import { dinnerHijack } from "./hijack";
import { hash } from "./people";
import { clamp, Rng } from "./rng";
import type { Agent, Bars, CareerSave, World } from "./types";

/**
 * Your agent has ideas. Once a half he comes to you with a scheme — leak a
 * big club's interest to squeeze a raise, push for a move, land a boot deal,
 * play hardball over the next contract. Each has a chance (better agents pull
 * it off more often) and a price if it goes wrong. You decide.
 *
 * Every agent has a style: the shark plays tricks on the club, the fixer
 * deals in sponsors and image, the guardian looks after your minutes and
 * your next contract.
 */
export type AgentStyle = "shark" | "fixer" | "guardian";
export const agentStyle = (a: Agent): AgentStyle => (["shark", "fixer", "guardian"] as const)[hash(`${a.id}:style`) % 3];

export type SchemeId = "leak" | "minutes" | "pushMove" | "renewEarly" | "boots" | "image" | "hardball" | "releaseClause" | "pressFriend" | "bonusClause";

export interface SchemeOutcome {
  bars?: Partial<Bars>;
  /** Wage × this. */
  raise?: number;
  /** Contract extended by this many years. */
  years?: number;
  /** Money into your account (× your weekly wage). */
  cashWeeks?: number;
  /** A club is told you're available: an offer waits for you in the summer. */
  move?: boolean;
  /** Paid out of your account first (× weekly wage), win or lose. */
  costWeeks?: number;
}

export interface Scheme {
  id: SchemeId;
  /** Styles that come up with it (more often for these). */
  styles: AgentStyle[];
  /** Base chance it works (agent quality, form and fame are added). */
  base: number;
  /** Needs a decent agent (quality ≥). */
  minQuality?: number;
  when: (s: CareerSave, ctx: Ctx) => boolean;
  win: SchemeOutcome;
  lose: SchemeOutcome;
}

interface Ctx {
  role: "star" | "starter" | "rotation" | "bench";
  avg: number;
  year: number;
  /** A club that would come for you if pushed (null = nobody). */
  suitor: boolean;
}

const firstTeam = (s: CareerSave) => s.contract?.level === "first" && !s.contract.parent;

export const SCHEMES: Scheme[] = [
  { id: "leak", styles: ["shark"], base: 0.4, minQuality: 2, when: (s, c) => firstTeam(s) && (c.role === "star" || c.role === "starter"), win: { raise: 1.18, bars: { fans: 3 } }, lose: { bars: { trust: -8, chemistry: -3 } } },
  { id: "hardball", styles: ["shark"], base: 0.35, minQuality: 3, when: (s, c) => firstTeam(s) && !!s.contract && s.contract.until <= c.year + 1 && c.avg >= 6.6, win: { raise: 1.32, years: 3 }, lose: { bars: { trust: -9, morale: -4 } } },
  { id: "pushMove", styles: ["shark", "fixer"], base: 0.5, when: (s, c) => firstTeam(s) && c.suitor && (s.season?.halvesPlayed ?? 0) === 1, win: { move: true, bars: { morale: 3 } }, lose: { bars: { trust: -6, fans: -3 } } },
  { id: "minutes", styles: ["guardian", "shark"], base: 0.45, when: (s, c) => c.role === "rotation" || c.role === "bench", win: { bars: { trust: 10, morale: 3 } }, lose: { bars: { trust: -7, morale: -3 } } },
  { id: "renewEarly", styles: ["guardian"], base: 0.55, when: (s, c) => firstTeam(s) && !!s.contract && s.contract.until <= c.year + 1 && c.avg >= 6.8, win: { raise: 1.22, years: 2, bars: { trust: 3 } }, lose: { bars: { morale: -3 } } },
  { id: "boots", styles: ["fixer"], base: 0.45, when: (s) => s.bars.fans >= 40, win: { cashWeeks: 10, bars: { fans: 2 } }, lose: { bars: { morale: -2, training: -3 } } },
  { id: "image", styles: ["fixer"], base: 0.55, when: (s) => (s.wallet?.balance ?? 0) > 0, win: { bars: { fans: 9, morale: 2 }, costWeeks: 3 }, lose: { bars: { fans: -3 }, costWeeks: 3 } },
  { id: "releaseClause", styles: ["shark", "fixer"], base: 0.4, minQuality: 3, when: (s, c) => firstTeam(s) && c.suitor && (s.season?.halvesPlayed ?? 0) === 0, win: { move: true }, lose: { bars: { trust: -5 } } },
  { id: "pressFriend", styles: ["fixer", "guardian"], base: 0.5, when: (s, c) => c.role !== "star", win: { bars: { fans: 5, trust: 3 } }, lose: { bars: { trust: -4, chemistry: -2 } } },
  { id: "bonusClause", styles: ["guardian", "fixer"], base: 0.5, when: (s, c) => firstTeam(s) && c.avg >= 6.5, win: { raise: 1.08, bars: { morale: 2 } }, lose: { bars: { trust: -3 } } },
];
const byId = new Map(SCHEMES.map((x) => [x.id, x]));
export const schemeById = (id: string) => byId.get(id as SchemeId);

export const planKey = (s: CareerSave) => `${s.season?.year ?? 0}:${s.season?.halvesPlayed ?? 0}`;

function context(s: CareerSave, world: World): Ctx {
  const club = world.clubs.find((c) => c.id === s.contract?.clubId);
  const role = club && s.contract ? roleFor(s.player.rating, teamStrength(club, s.contract.level), s.bars.trust) : "bench";
  const played = (s.history.at(-1)?.avgRating ?? null) as number | null;
  const now = (s.season?.matches ?? []).filter((m) => m.minutes && m.rating);
  const avg = now.length >= 4 ? now.reduce((a, m) => a + m.rating!, 0) / now.length : (played ?? 6.4);
  return { role, avg, year: s.season?.year ?? 0, suitor: !!suitorFor(s, world) };
}

/** Who'd come if the agent rang round (a club better than yours, same as the dinner). */
function suitorFor(s: CareerSave, world: World) {
  return dinnerHijack({ ...s, bars: { ...s.bars, fans: Math.min(100, s.bars.fans + 40) } }, world, 30 + (s.season?.halvesPlayed ?? 0));
}

/** Your chance the scheme works: his quality, your form and your fame. */
export function schemeChance(s: CareerSave, sc: Scheme, world: World) {
  const q = s.agent?.quality ?? 1;
  const c = context(s, world);
  return clamp(sc.base + (q - 3) * 0.07 + (c.avg - 6.6) * 0.15 + (s.bars.fans - 50) * 0.002, 0.12, 0.88);
}

/** This half's idea from your agent (null when he has none — or you have no agent). Same idea after a reload. */
export function agentScheme(s: CareerSave, world: World): Scheme | null {
  const a = s.agent;
  if (!a || s.phase !== "season" || !s.season || s.season.halvesPlayed >= 2) return null;
  const rng = new Rng(hash(`${s.id}:${planKey(s)}:${a.id}:scheme`));
  // Not every half: a weak agent calls less often.
  if (!rng.chance(clamp(0.45 + a.quality * 0.1, 0.5, 0.95))) return null;
  const c = context(s, world);
  const style = agentStyle(a);
  const fits = SCHEMES.filter((x) => (x.minQuality ?? 0) <= a.quality && x.when(s, c));
  if (!fits.length) return null;
  const weighted = fits.flatMap((x) => (x.styles.includes(style) ? [x, x, x] : [x]));
  return rng.pick(weighted);
}

/** The plan waiting for your answer this half. */
export function pendingScheme(s: CareerSave, world: World) {
  if (s.agentPlan?.key === planKey(s)) return null;
  return agentScheme(s, world);
}

/** Said yes or no. Yes: it works or it doesn't (seeded), and the effects land now. */
export function answerScheme(s: CareerSave, world: World, yes: boolean, shown?: Scheme | null): { save: CareerSave; won: boolean | null } {
  // The scheme he pitched (things may have moved since he walked in).
  const sc = s.agentPlan?.key === planKey(s) ? null : (shown ?? pendingScheme(s, world));
  if (!sc || !s.contract) return { save: s, won: null };
  const key = planKey(s);
  if (!yes) return { save: { ...s, agentPlan: { key, id: sc.id, accepted: false } }, won: null };
  const won = new Rng(hash(`${s.id}:${key}:${sc.id}:won`)).chance(schemeChance(s, sc, world));
  const out = won ? sc.win : sc.lose;
  const weekly = s.contract.wage;
  const bars = { ...s.bars };
  for (const [k, v] of Object.entries(out.bars ?? {}) as [keyof Bars, number][]) bars[k] = Math.round(clamp((bars[k] ?? 50) + v, 0, 100));
  const contract = { ...s.contract, ...(out.raise ? { wage: Math.round(s.contract.wage * out.raise) } : {}), ...(out.years ? { until: Math.max(s.contract.until, (s.season?.year ?? 0) + out.years) } : {}) };
  const cash = Math.round(((out.cashWeeks ?? 0) - (out.costWeeks ?? 0)) * weekly);
  const wallet = cash ? { balance: Math.max(0, (s.wallet?.balance ?? 0) + cash), earned: (s.wallet?.earned ?? 0) + Math.max(0, cash) } : s.wallet;
  let next: CareerSave = { ...s, bars, contract, wallet, agentPlan: { key, id: sc.id, accepted: true, won } };
  if (out.move && !s.hijack) {
    const offer = suitorFor(s, world);
    // The club comes in the summer (it waits with the other offers).
    if (offer) next = { ...next, hijack: { offer, half: 2 } };
  }
  return { save: next, won };
}

/** What a scheme costs or brings, for the card (money in €). */
export function schemeMoney(s: CareerSave, sc: Scheme) {
  const weekly = s.contract?.wage ?? 0;
  return { cash: Math.round((sc.win.cashWeeks ?? 0) * weekly), cost: Math.round((sc.win.costWeeks ?? 0) * weekly) };
}
