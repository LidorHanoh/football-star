import { hash } from "./people";
import { clamp, Rng } from "./rng";
import type { Agent, Bars, CareerSave } from "./types";

/**
 * End of season, in the manager's office: he tells you something about your
 * season and you answer. Answers matter — the right one wins him over (and
 * next season's minutes), the wrong one can sour things for a year.
 *
 * You can bring your agent. On a money talk (contract, captaincy, big clubs)
 * he belongs there: he can do the asking for you. On a football talk the
 * manager doesn't like seeing him. In the room, he whispers which answer to
 * give — a good agent reads the manager well, a weak one sometimes gets it wrong.
 */
export type OfficeMood = "happy" | "neutral" | "unhappy";

export interface OfficeReaction {
  id: string;
  /** Change in the manager's trust in you. */
  trust: number;
  bars?: Partial<Omit<Bars, "trust">>;
  /** Did he like it? */
  good: boolean;
  /** You asked to leave: more clubs hear about it (more offers). */
  leave?: boolean;
  /** He gives you a raise (20%) and a longer contract. */
  raise?: boolean;
}

export interface OfficeTopic {
  id: string;
  mood: OfficeMood;
  /** A talk about money/your future: the agent belongs in the room. */
  money?: boolean;
  when?: (s: CareerSave) => boolean;
  reactions: OfficeReaction[];
}

const r = (id: string, trust: number, good: boolean, extra: Omit<OfficeReaction, "id" | "trust" | "good"> = {}): OfficeReaction => ({ id, trust, good, ...extra });

export const OFFICE_TOPICS: OfficeTopic[] = [
  // He's happy with you
  { id: "praise", mood: "happy", money: true, reactions: [r("thanks", 7, true, { bars: { form: 4, morale: 6 } }), r("moreGoals", 5, true, { bars: { morale: 8 } }), r("humble", 3, true, { bars: { chemistry: 6 } }), r("raise", -8, false, { bars: { morale: -3 } }), r("startEvery", -6, false)] },
  { id: "captaincy", mood: "happy", money: true, when: (s) => s.player.age >= 22 && s.contract?.level === "first", reactions: [r("proud", 9, true, { bars: { chemistry: 10, fans: 6 } }), r("askTeam", 6, true, { bars: { chemistry: 12 } }), r("vice", 3, true, { bars: { chemistry: 5 } }), r("notReady", -4, false, { bars: { morale: -4 } }), r("onlyWithRaise", -12, false, { bars: { chemistry: -6 } })] },
  { id: "bigClubs", mood: "happy", money: true, when: (s) => s.contract?.level === "first", reactions: [r("staying", 11, true, { bars: { fans: 8 } }), r("showIt", -2, true, { raise: true }), r("seeOffers", -7, false, { leave: true }), r("ifRight", -4, false, { leave: true, bars: { fans: -3 } }), r("wantToGo", -15, false, { leave: true, bars: { fans: -8 } })] },
  { id: "newContract", mood: "happy", money: true, when: (s) => s.bars.trust >= 60, reactions: [r("signNow", 6, true, { raise: true, bars: { morale: 5 } }), r("longer", 8, true, { raise: true, bars: { morale: 8, fans: 3 } }), r("agentTalks", 0, true), r("thinkAboutIt", -4, false), r("wantMore", -10, false, { bars: { morale: -4 } })] },
  // He wants more
  { id: "wantMore", mood: "neutral", reactions: [r("workHarder", 6, true, { bars: { training: 9 } }), r("extraSessions", 8, true, { bars: { training: 7, fitness: 5 } }), r("askHelp", 5, true, { bars: { form: 4 } }), r("needMinutes", -4, false, { bars: { morale: -3 } }), r("blameSystem", -12, false, { bars: { chemistry: -5 } })] },
  { id: "newSigning", mood: "neutral", reactions: [r("competition", 7, true, { bars: { training: 7 } }), r("helpHim", 6, true, { bars: { chemistry: 10 } }), r("showMe", 4, true, { bars: { morale: 7 } }), r("noChance", -5, false, { bars: { fans: 4 } }), r("leaveThen", -12, false, { leave: true })] },
  { id: "fitness", mood: "neutral", reactions: [r("summerGym", 6, true, { bars: { fitness: 10 } }), r("dietPlan", 5, true, { bars: { fitness: 8 } }), r("physioPlan", 4, true, { bars: { fitness: 6 } }), r("imFine", -7, false), r("blameLoad", -9, false, { bars: { morale: -3 } })] },
  { id: "position", mood: "neutral", reactions: [r("tryIt", 8, true, { bars: { training: 6 } }), r("trainIt", 7, true, { bars: { training: 9 } }), r("askWhy", 2, true, { bars: { form: 2 } }), r("ifIPlay", 1, false), r("myPosition", -8, false, { bars: { morale: -3 } })] },
  // He's not happy
  { id: "benched", mood: "unhappy", reactions: [r("whatToDo", 8, true, { bars: { training: 6 } }), r("proveWrong", 6, true, { bars: { form: 5, morale: 5 } }), r("loanMe", -2, false, { leave: true }), r("publicMoan", -12, false, { bars: { fans: 5, chemistry: -6 } }), r("slamDoor", -16, false, { bars: { fans: -4, morale: -5 } })] },
  { id: "attitude", mood: "unhappy", reactions: [r("sorry", 9, true, { bars: { chemistry: 6 } }), r("changeNow", 7, true, { bars: { morale: 4, training: 4 } }), r("silence", -3, false), r("notTrue", -8, false), r("blameOthers", -12, false, { bars: { chemistry: -10 } })] },
  { id: "notReady", mood: "unhappy", when: (s) => s.player.age <= 20, reactions: [r("learn", 8, true, { bars: { training: 8 } }), r("watchSeniors", 6, true, { bars: { chemistry: 7 } }), r("youthAgain", 3, true, { bars: { form: 4 } }), r("loanMe", 0, true, { leave: true }), r("readyNow", -7, false, { bars: { morale: -3 } })] },
  { id: "lastChance", mood: "unhappy", when: (s) => s.bars.trust < 45, reactions: [r("allIn", 8, true, { bars: { training: 7 } }), r("fullPreseason", 7, true, { bars: { fitness: 8 } }), r("loanMe", -1, false, { leave: true }), r("agentCall", -7, false, { leave: true }), r("shrug", -14, false, { bars: { morale: -5 } })] },
];

/** The agent speaks for you (only when he's in the room, on a money talk). */
export const AGENT_DEAL = "agentDeal";

const byId = new Map(OFFICE_TOPICS.map((t) => [t.id, t]));

/** What the manager thinks of your season. */
export function officeMood(save: CareerSave): OfficeMood {
  const ms = save.season?.matches ?? [];
  const played = ms.filter((m) => m.minutes && m.rating);
  const avg = played.length ? played.reduce((s, m) => s + m.rating!, 0) / played.length : null;
  if (avg === null || played.length < 5) return "unhappy";
  if (avg >= 6.9 || save.bars.trust >= 72) return "happy";
  if (avg < 6.3 && save.bars.trust < 60) return "unhappy";
  return "neutral";
}

/** This season's talk (the same one after a reload). */
export function officeTopic(save: CareerSave): OfficeTopic {
  const mood = officeMood(save);
  const pool = OFFICE_TOPICS.filter((t) => t.mood === mood && (!t.when || t.when(save)));
  const rng = new Rng(hash(`${save.id}:${save.season?.year}:office`));
  return rng.pick(pool);
}

/** The manager doesn't want your agent at a football talk. */
export const AGENT_UNWANTED_TRUST = -4;

/** Chance the agent's ask works: better agents get it done. */
export const agentDealChance = (agent: Agent) => clamp(0.25 + agent.quality * 0.13, 0.3, 0.9);
const agentDealWon = (save: CareerSave, agent: Agent) => new Rng(hash(`${save.id}:${save.season?.year}:agentDeal`)).chance(agentDealChance(agent));

/** The answers you can give (the agent adds one on a money talk if he came). */
export function officeReactions(save: CareerSave, withAgent: boolean): OfficeReaction[] {
  const topic = officeTopic(save);
  if (!withAgent || !save.agent || !topic.money) return topic.reactions;
  const won = agentDealWon(save, save.agent);
  // Shown before the choice as just "your agent asks"; the outcome is decided by his quality.
  const deal = won ? r(AGENT_DEAL, -1, true, { raise: true, bars: { morale: 4 } }) : r(AGENT_DEAL, -7, false, { bars: { morale: -3 } });
  return [...topic.reactions.filter((x) => x.id !== "agentTalks"), deal];
}

/** How much an answer is worth to you (for the agent's pick). */
const worth = (x: OfficeReaction) => x.trust + Object.values(x.bars ?? {}).reduce((a, v) => a + v * 0.4, 0) + (x.raise ? 7 : 0) - (x.leave ? 2 : 0);

/**
 * The agent's whisper: which answer to give, and (if he's good) which to avoid.
 * A weaker agent misreads the manager more often. Same advice after a reload.
 */
export interface OfficeTip {
  pick: string;
  avoid?: string;
  /** How sure he sounds (from his quality). */
  sure: "low" | "mid" | "high";
  /** He got it right (not shown to the player). */
  right: boolean;
}
const READS = [0, 0.45, 0.6, 0.75, 0.88, 0.96];

export function officeTip(save: CareerSave, withAgent: boolean): OfficeTip | null {
  const agent = save.agent;
  if (!agent || !withAgent) return null;
  const reactions = officeReactions(save, true);
  const ranked = [...reactions].sort((a, b) => worth(b) - worth(a));
  const rng = new Rng(hash(`${save.id}:${save.season?.year}:${agent.id}:tip`));
  // The agent believes in himself: a good one suggests letting him talk when there's money to win.
  const deal = reactions.find((x) => x.id === AGENT_DEAL);
  const right = rng.chance(READS[agent.quality] ?? 0.5);
  const best = deal && agent.quality >= 4 && deal.raise ? deal : ranked[0];
  const wrongPool = ranked.slice(Math.ceil(ranked.length / 2));
  const pick = right ? best : rng.pick(wrongPool.length ? wrongPool : ranked.slice(1));
  const sure = agent.quality >= 4 ? "high" : agent.quality >= 3 ? "mid" : "low";
  return { pick: pick.id, ...(agent.quality >= 3 && right ? { avoid: ranked.at(-1)!.id } : {}), sure, right };
}

/** Should the agent come? (He thinks so on a money talk — a weak agent may guess wrong.) */
export function agentShouldCome(save: CareerSave): { come: boolean; right: boolean } | null {
  const agent = save.agent;
  if (!agent) return null;
  const truth = !!officeTopic(save).money;
  const right = new Rng(hash(`${save.id}:${save.season?.year}:${agent.id}:come`)).chance(READS[agent.quality] ?? 0.5);
  return { come: right ? truth : !truth, right };
}

/** The answer you gave this season (if any). */
export function officeAnswer(save: CareerSave) {
  const [topicId, reactionId] = (save.talks.manager ?? "").split(":");
  const topic = byId.get(topicId);
  if (!topic) return null;
  const withAgent = !!save.talks.agentIn;
  const reaction = (topic.id === officeTopic(save).id ? officeReactions(save, withAgent) : topic.reactions).find((x) => x.id === reactionId);
  return reaction ? { topic, reaction, withAgent } : null;
}

/** You asked to go: the agent brings an extra offer. */
export const askedToLeave = (save: CareerSave) => !!officeAnswer(save)?.reaction.leave;
/** You asked to go on loan. */
export const askedForLoan = (save: CareerSave) => officeAnswer(save)?.reaction.id === "loanMe";

/** Everything the talk changed in the end (with the agent's unwelcome visit counted in). */
export function officeEffects(save: CareerSave, reaction: OfficeReaction, withAgent: boolean) {
  const unwanted = withAgent && save.agent && !officeTopic(save).money ? AGENT_UNWANTED_TRUST : 0;
  return { trust: reaction.trust + unwanted, bars: reaction.bars ?? {}, raise: !!reaction.raise, leave: !!reaction.leave, unwanted: !!unwanted };
}

export function reactInOffice(save: CareerSave, reactionId: string, withAgent = false): CareerSave {
  if (save.talks.manager) return save;
  const topic = officeTopic(save);
  const reaction = officeReactions(save, withAgent).find((x) => x.id === reactionId);
  if (!reaction) return save;
  const fx = officeEffects(save, reaction, withAgent && !!save.agent);
  const bars = { ...save.bars, trust: Math.round(clamp(save.bars.trust + fx.trust, 0, 100)) };
  for (const [k, v] of Object.entries(fx.bars) as [keyof Bars, number][]) bars[k] = Math.round(clamp((bars[k] ?? 50) + v, 0, 100));
  const contract = fx.raise && save.contract ? { ...save.contract, wage: Math.round(save.contract.wage * 1.2), until: Math.max(save.contract.until, (save.season?.year ?? 2026) + 3) } : save.contract;
  return { ...save, bars, contract, talks: { ...save.talks, manager: `${topic.id}:${reaction.id}`, ...(withAgent && save.agent ? { agentIn: true } : {}) } };
}
