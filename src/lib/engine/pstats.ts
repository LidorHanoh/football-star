import type { MatchResult, Position } from "./types";

// ---------------------------------------------------------------------------
// The numbers that matter for your position. A striker is judged on goals; a
// centre-back on clean sheets, tackles won and keeping out of the referee's
// book; a keeper on saves and clean sheets; a midfielder on his passing.
// ---------------------------------------------------------------------------

export type StatId = "cleanSheets" | "savePct" | "saves" | "tacklePct" | "tackles" | "interceptions" | "aerialPct" | "passPct" | "keyPasses" | "dribblePct" | "shotPct" | "cards" | "goalsPerGame";

export interface StatLine {
  id: StatId;
  /** The number to show (a percentage when `pct`). */
  value: number;
  pct?: boolean;
  /** Good, fine or poor for the position. */
  tone: "good" | "ok" | "bad";
}

export type Line = "gk" | "def" | "mid" | "att";
export const lineOfPos = (p: Position): Line => (p === "GK" ? "gk" : ["CB", "LB", "RB"].includes(p) ? "def" : ["DM", "CM", "AM"].includes(p) ? "mid" : "att");

/** Totals of the matches you played (with stats). */
export function totals(ms: MatchResult[]) {
  const played = ms.filter((m) => m.minutes);
  const withStats = played.filter((m) => m.stats);
  const t = { apps: played.length, statApps: withStats.length, cleanSheets: 0, ga: 0, shots: 0, onTarget: 0, passes: 0, passesDone: 0, keyPasses: 0, dribbles: 0, dribblesWon: 0, tackles: 0, tacklesTried: 0, interceptions: 0, saves: 0, aerials: 0, aerialsWon: 0, yellow: 0, red: 0, goals: 0 };
  for (const m of played) {
    t.goals += m.goals;
    t.ga += m.goalsAgainst;
    if (m.yellow) t.yellow++;
    if (m.red) t.red++;
    if ((m.minutes ?? 0) >= 60 && m.goalsAgainst === 0) t.cleanSheets++;
    const s = m.stats;
    if (!s) continue;
    t.shots += s.shots;
    t.onTarget += s.onTarget;
    t.passes += s.passes;
    t.passesDone += s.passesDone;
    t.keyPasses += s.keyPasses;
    t.dribbles += s.dribbles;
    t.dribblesWon += s.dribblesWon;
    t.tackles += s.tackles;
    // Old saves have no attempts: count what was won.
    t.tacklesTried += s.tacklesTried ?? s.tackles;
    t.interceptions += s.interceptions;
    t.saves += s.saves;
    t.aerials += s.aerials ?? 0;
    t.aerialsWon += s.aerialsWon ?? 0;
  }
  return t;
}

const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
const tone = (v: number, good: number, bad: number, lowIsGood = false): StatLine["tone"] => (lowIsGood ? (v <= good ? "good" : v >= bad ? "bad" : "ok") : v >= good ? "good" : v <= bad ? "bad" : "ok");

/** The lines for your position, most important first (empty when you didn't play). */
export function positionStats(ms: MatchResult[], pos: Position): StatLine[] {
  const t = totals(ms);
  if (!t.apps) return [];
  const per = (n: number) => Math.round((n / Math.max(1, t.statApps)) * 10) / 10;
  const cs = pct(t.cleanSheets, t.apps);
  const cards = t.yellow + t.red * 3;
  const cardsLine: StatLine = { id: "cards", value: cards, tone: tone(cards / t.apps, 0.12, 0.3, true) };
  const line = lineOfPos(pos);
  const out: StatLine[] = [];
  if (line === "gk") {
    const faced = t.saves + t.ga;
    out.push({ id: "cleanSheets", value: cs, pct: true, tone: tone(cs, 38, 18) });
    if (faced) out.push({ id: "savePct", value: pct(t.saves, faced), pct: true, tone: tone(pct(t.saves, faced), 72, 60) });
    out.push({ id: "saves", value: per(t.saves), tone: tone(per(t.saves), 3, 1.5) });
    return out;
  }
  if (line === "def" || pos === "DM") {
    out.push({ id: "cleanSheets", value: cs, pct: true, tone: tone(cs, 38, 18) });
    if (t.tacklesTried) out.push({ id: "tacklePct", value: pct(t.tackles, t.tacklesTried), pct: true, tone: tone(pct(t.tackles, t.tacklesTried), 65, 48) });
    if (t.aerials) out.push({ id: "aerialPct", value: pct(t.aerialsWon, t.aerials), pct: true, tone: tone(pct(t.aerialsWon, t.aerials), 60, 42) });
    out.push({ id: "interceptions", value: per(t.interceptions), tone: tone(per(t.interceptions), 1.6, 0.8) });
    if (t.passes) out.push({ id: "passPct", value: pct(t.passesDone, t.passes), pct: true, tone: tone(pct(t.passesDone, t.passes), 85, 74) });
    out.push(cardsLine);
    return out;
  }
  if (line === "mid") {
    if (t.passes) out.push({ id: "passPct", value: pct(t.passesDone, t.passes), pct: true, tone: tone(pct(t.passesDone, t.passes), 86, 76) });
    out.push({ id: "keyPasses", value: per(t.keyPasses), tone: tone(per(t.keyPasses), 1.8, 0.8) });
    if (t.dribbles) out.push({ id: "dribblePct", value: pct(t.dribblesWon, t.dribbles), pct: true, tone: tone(pct(t.dribblesWon, t.dribbles), 58, 40) });
    if (t.tacklesTried) out.push({ id: "tacklePct", value: pct(t.tackles, t.tacklesTried), pct: true, tone: tone(pct(t.tackles, t.tacklesTried), 62, 45) });
    out.push(cardsLine);
    return out;
  }
  if (t.shots) out.push({ id: "shotPct", value: pct(t.onTarget, t.shots), pct: true, tone: tone(pct(t.onTarget, t.shots), 48, 32) });
  if (t.dribbles) out.push({ id: "dribblePct", value: pct(t.dribblesWon, t.dribbles), pct: true, tone: tone(pct(t.dribblesWon, t.dribbles), 55, 38) });
  if (t.aerials) out.push({ id: "aerialPct", value: pct(t.aerialsWon, t.aerials), pct: true, tone: tone(pct(t.aerialsWon, t.aerials), 50, 30) });
  out.push({ id: "goalsPerGame", value: Math.round((t.goals / t.apps) * 100) / 100, tone: tone(t.goals / t.apps, 0.45, 0.15) });
  out.push({ id: "keyPasses", value: per(t.keyPasses), tone: tone(per(t.keyPasses), 1.5, 0.6) });
  return out;
}

/**
 * A defensive season in one number (−1 … +1): clean sheets, tackles won and
 * staying out of the book. Used for the grade of keepers and defenders.
 */
export function defensiveScore(ms: MatchResult[], pos: Position) {
  const lines = positionStats(ms, pos);
  if (!lines.length) return 0;
  const v = (t: StatLine["tone"]) => (t === "good" ? 1 : t === "bad" ? -1 : 0);
  const w: Partial<Record<StatId, number>> = { cleanSheets: 1.4, savePct: 1.2, tacklePct: 1, aerialPct: 0.6, interceptions: 0.6, passPct: 0.5, cards: 0.8, saves: 0.6, keyPasses: 0.6, dribblePct: 0.5 };
  let s = 0;
  let n = 0;
  for (const l of lines) {
    const k = w[l.id] ?? 0;
    s += v(l.tone) * k;
    n += k;
  }
  return n ? s / n : 0;
}
