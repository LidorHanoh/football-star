import { roundWage } from "./career";
import { hash } from "./people";
import { clamp, Rng } from "./rng";
import type { Agent, CareerSave, Offer, Role } from "./types";

/**
 * Asking a club for more money. You choose how much to ask for and whether
 * your agent does the talking. A "no" has a price: they lower the offer, the
 * manager starts out trusting you less, sometimes your role shrinks. Ask
 * again and fail, and they may walk away altogether — nobody wants a player
 * who's trouble before he's even signed.
 */
export type Ask = "small" | "medium" | "big";
export const ASKS: Ask[] = ["small", "medium", "big"];
const ASK: Record<Ask, { chance: number; raise: [number, number] }> = {
  small: { chance: 0.72, raise: [0.07, 0.11] },
  medium: { chance: 0.52, raise: [0.15, 0.22] },
  big: { chance: 0.3, raise: [0.28, 0.4] },
};
/** Two tries per offer at most. */
export const MAX_ATTEMPTS = 2;

const ROLES: Role[] = ["bench", "rotation", "starter", "star"];
const roleDown = (r: Role): Role => ROLES[Math.max(0, ROLES.indexOf(r) - 1)];

/** Can you still negotiate this offer? */
export const canNegotiate = (o: Offer) => o.negotiated !== "won" && (o.attempts ?? 0) < MAX_ATTEMPTS;

/** Chance the club says yes: how much you ask, who asks, how much they want you, and whether you already tried. */
export function negotiationChance(agent: Agent | null, offer: Offer, ask: Ask, withAgent: boolean) {
  const q = withAgent && agent ? agent.quality : 0;
  const who = q ? q * 0.045 - 0.02 : -0.06;
  const want = offer.trust >= 60 ? 0.05 : offer.trust < 35 ? -0.1 : 0;
  return clamp(ASK[ask].chance + who + want - (offer.attempts ?? 0) * 0.15, 0.08, 0.92);
}

/** The raise you'd get if they say yes (range, as fractions). */
export const askRaise = (ask: Ask, attempt: number): [number, number] => ASK[ask].raise.map((x) => x * (attempt > 0 ? 0.6 : 1)) as [number, number];

/** If they say no, how bad can it get (to show before you ask). */
export function failRisk(agent: Agent | null, offer: Offer, withAgent: boolean) {
  const q = withAgent && agent ? agent.quality : 0;
  const second = (offer.attempts ?? 0) >= 1;
  return {
    wageCut: q ? [0.03, 0.06] : [0.06, 0.12],
    trust: q ? 6 + (5 - q) : 14,
    roleChance: q ? 0.15 : 0.45,
    withdrawChance: second ? (q ? Math.max(0.1, 0.35 - q * 0.05) : 0.6) : 0,
  };
}

export interface NegotiationResult {
  won: boolean;
  withdrawn: boolean;
  chance: number;
  before: Offer;
  /** The offer after the talk (null if they withdrew it). */
  after: Offer | null;
  /** What it cost when they said no. */
  lost?: { wage: number; trust: number; roleDown: boolean };
}

export function negotiate(save: CareerSave, offerId: string, ask: Ask, withAgent: boolean): { save: CareerSave; result: NegotiationResult | null } {
  const before = save.offers.find((o) => o.id === offerId);
  if (!before || !canNegotiate(before)) return { save, result: null };
  const rng = new Rng(save.rng);
  const agent = save.agent;
  const chance = negotiationChance(agent, before, ask, withAgent && !!agent);
  const won = rng.chance(chance);
  const attempts = (before.attempts ?? 0) + 1;
  let after: Offer | null;
  let lost: NegotiationResult["lost"];
  if (won) {
    const [lo, hi] = askRaise(ask, attempts - 1);
    after = { ...before, wage: roundWage(before.wage * (1 + rng.range(lo, hi))), negotiated: "won", attempts };
  } else {
    const risk = failRisk(agent, before, withAgent && !!agent);
    if (rng.chance(risk.withdrawChance)) after = null;
    else {
      const cut = rng.range(risk.wageCut[0], risk.wageCut[1]);
      const down = rng.chance(risk.roleChance) && before.role !== "bench";
      after = { ...before, wage: roundWage(before.wage * (1 - cut)), trust: Math.max(5, before.trust - risk.trust), role: down ? roleDown(before.role) : before.role, negotiated: "lost", attempts };
      lost = { wage: after.wage - before.wage, trust: after.trust - before.trust, roleDown: down };
    }
  }
  const offers = after ? save.offers.map((o) => (o.id === offerId ? after! : o)) : save.offers.filter((o) => o.id !== offerId);
  return { save: { ...save, rng: rng.state, offers }, result: { won, withdrawn: !after, chance, before, after, ...(lost ? { lost } : {}) } };
}

/**
 * A good agent gets you a signing bonus when you join a club: a few weeks'
 * wages up front (more weeks the better the agent). Paid once, into your bank.
 */
export const signingBonus = (offer: Pick<Offer, "wage" | "tag">, agent: Agent | null) => (agent && offer.tag !== "loan" ? roundWage(offer.wage * agent.quality * 1.5) : 0);

/** Which ask the agent would go for (better agents read the room; weaker ones guess). */
export function agentAsk(agent: Agent, offer: Offer, underpaid: boolean): Ask {
  const right: Ask = offer.trust < 40 ? "small" : underpaid && offer.trust >= 60 ? "big" : "medium";
  const miss = [0.5, 0.45, 0.35, 0.2, 0.1, 0.03][agent.quality] ?? 0.3;
  const r = new Rng(hash(`${agent.id}:${offer.id}:ask`));
  return r.chance(miss) ? r.pick(ASKS.filter((a) => a !== right)) : right;
}
