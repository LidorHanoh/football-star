import { overall } from "./attrs";
import { keyAttrs } from "./attrs";
import { clamp } from "./rng";
import type { Attrs, Bars, CareerSave } from "./types";

/**
 * What you can spend your wages on. Every item can be bought once, some only
 * after the one before it (better boots after your first proper pair). The
 * boosts are small on purpose: money helps, it doesn't make you a star.
 */
export type ShopCategory = "boots" | "training" | "health" | "life";

export interface ShopItem {
  id: string;
  cat: ShopCategory;
  icon: string;
  price: number;
  /** Must own this first. */
  after?: string;
  /** One-time attribute boosts ("key" = your position's most important attribute). */
  attrs?: Partial<Record<keyof Attrs | "key", number>>;
  /** One-time bar changes (some things have a downside too). */
  bars?: Partial<Bars>;
  /** Running costs every half season, as a share of the price (negative = it earns you money). */
  upkeep?: number;
}

export const SHOP: ShopItem[] = [
  { id: "boots1", cat: "boots", icon: "👟", price: 1_200, attrs: { dribbling: 0.5 }, bars: { morale: 4 } },
  { id: "boots2", cat: "boots", icon: "👟", price: 18_000, after: "boots1", attrs: { shooting: 0.6, dribbling: 0.3 }, bars: { morale: 4 } },
  { id: "boots3", cat: "boots", icon: "✨", price: 300_000, after: "boots2", attrs: { key: 0.8 }, bars: { fans: 6, morale: 5 } },
  { id: "shinPads", cat: "boots", icon: "🛡️", price: 600, bars: { fitness: 3, morale: 2 } },
  { id: "speedBoots", cat: "boots", icon: "⚡", price: 45_000, after: "boots2", attrs: { pace: 0.6 }, bars: { morale: 3 } },
  { id: "gripSocks", cat: "boots", icon: "🧦", price: 400, attrs: { dribbling: 0.2 } },
  { id: "goldBoots", cat: "boots", icon: "🥇", price: 3_000_000, after: "boots3", attrs: { key: 1 }, bars: { fans: 10, morale: 6, chemistry: -3 } },
  { id: "bands", cat: "training", icon: "🟠", price: 800, attrs: { physical: 0.4 }, bars: { training: 4 } },
  { id: "ball", cat: "training", icon: "⚽", price: 2_500, attrs: { passing: 0.4 }, bars: { training: 3 } },
  { id: "homeGym", cat: "training", icon: "🏋️", price: 70_000, after: "bands", attrs: { physical: 0.8 }, bars: { fitness: 6 } },
  { id: "sprintCoach", cat: "training", icon: "⚡", price: 100_000, attrs: { pace: 1 }, bars: { training: 4 } },
  { id: "skillsCoach", cat: "training", icon: "🎯", price: 180_000, after: "ball", attrs: { key: 1 }, bars: { training: 6 } },
  { id: "analyst", cat: "training", icon: "📊", price: 120_000, attrs: { passing: 0.5, defending: 0.5 }, bars: { trust: 4 } },
  { id: "ladder", cat: "training", icon: "🪜", price: 1_500, attrs: { pace: 0.3 }, bars: { training: 3 } },
  { id: "rebounder", cat: "training", icon: "🥅", price: 9_000, after: "ball", attrs: { passing: 0.3, shooting: 0.3 }, bars: { training: 4 } },
  { id: "mentalCoach", cat: "training", icon: "🧠", price: 220_000, bars: { morale: 8, form: 6 } },
  { id: "altitude", cat: "training", icon: "🏔️", price: 600_000, after: "homeGym", attrs: { physical: 0.6 }, bars: { fitness: 8, chemistry: -2 } },
  { id: "vr", cat: "training", icon: "🥽", price: 1_500_000, after: "analyst", attrs: { key: 0.7, passing: 0.4 }, bars: { training: 6 } },
  { id: "sleepKit", cat: "health", icon: "😴", price: 6_000, bars: { fitness: 6, morale: 3 } },
  { id: "chef", cat: "health", icon: "🥗", price: 150_000, attrs: { physical: 0.5 }, bars: { fitness: 8 } },
  { id: "physio", cat: "health", icon: "🩺", price: 240_000, bars: { fitness: 6 } },
  { id: "cryo", cat: "health", icon: "🧊", price: 900_000, after: "physio", attrs: { pace: 0.5, physical: 0.5 }, bars: { fitness: 8 } },
  { id: "massageGun", cat: "health", icon: "🔫", price: 3_000, bars: { fitness: 4 } },
  { id: "yoga", cat: "health", icon: "🧘", price: 15_000, attrs: { physical: 0.2 }, bars: { fitness: 5, morale: 4 } },
  { id: "psych", cat: "health", icon: "💬", price: 300_000, bars: { morale: 10, trust: 3 } },
  { id: "hyperbaric", cat: "health", icon: "🫧", price: 3_500_000, after: "cryo", bars: { fitness: 10 } },
  { id: "car", cat: "life", icon: "🚗", price: 120_000, upkeep: 0.02, bars: { morale: 6, fans: 2 } },
  { id: "flat", cat: "life", icon: "🏢", price: 1_400_000, upkeep: 0.012, bars: { morale: 8, training: 4 } },
  { id: "house", cat: "life", icon: "🏡", price: 5_500_000, after: "flat", upkeep: 0.012, bars: { morale: 10 } },
  { id: "villa", cat: "life", icon: "🏝️", price: 24_000_000, after: "house", upkeep: 0.015, bars: { morale: 10, fans: 5 } },
  { id: "charity", cat: "life", icon: "💚", price: 2_000_000, bars: { fans: 12, morale: 6 } },
  { id: "dog", cat: "life", icon: "🐕", price: 2_000, bars: { morale: 6 } },
  { id: "watch", cat: "life", icon: "⌚", price: 40_000, bars: { morale: 4, fans: 3, chemistry: -1 } },
  { id: "superCar", cat: "life", icon: "🏎️", price: 800_000, after: "car", upkeep: 0.03, bars: { morale: 6, fans: 4, trust: -3 } },
  { id: "restaurant", cat: "life", icon: "🍽️", price: 3_000_000, upkeep: -0.025, bars: { fans: 7, morale: 5, training: -3 } },
  { id: "youthPitch", cat: "life", icon: "🏟️", price: 6_000_000, after: "charity", bars: { fans: 15, chemistry: 4 } },
  { id: "yacht", cat: "life", icon: "🛥️", price: 45_000_000, after: "villa", upkeep: 0.03, bars: { morale: 10, fans: 4, trust: -4 } },
];

const byId = new Map(SHOP.map((i) => [i.id, i]));
export const shopItem = (id: string) => byId.get(id);
export const owns = (save: CareerSave, id: string) => (save.items ?? []).includes(id);
/** Bought and still working for you (staff you let go don't count). */
export const has = (save: CareerSave, id: string) => owns(save, id) && !(save.dismissed ?? []).includes(id);
/** How many people you can have working for you at once. */
export const STAFF_LIMIT = 3;
export const staffHired = (save: CareerSave) => STAFF.filter((id) => has(save, id)).length;

/** Can you buy it now? Already bought, not unlocked yet, or not enough money. */
export function canBuy(save: CareerSave, item: ShopItem) {
  if (owns(save, item.id)) return "owned" as const;
  if (item.after && !owns(save, item.after)) return "locked" as const;
  if (STAFF.includes(item.id) && staffHired(save) >= STAFF_LIMIT) return "staffFull" as const;
  if ((save.wallet?.balance ?? 0) < item.price) return "money" as const;
  return "ok" as const;
}

export function buy(save: CareerSave, id: string): CareerSave {
  const item = byId.get(id);
  if (!item || canBuy(save, item) !== "ok") return save;
  const p = save.player;
  const attrs = { ...p.attrs };
  for (const [k, v] of Object.entries(item.attrs ?? {})) {
    const a = k === "key" ? keyAttrs(p.position)[0] : (k as keyof Attrs);
    attrs[a] = Math.round(clamp(attrs[a] + (v ?? 0), 1, 99) * 10) / 10;
  }
  const bars = { ...save.bars };
  for (const [k, v] of Object.entries(item.bars ?? {}) as [keyof Bars, number][]) bars[k] = Math.round(clamp((bars[k] ?? 50) + v, 0, 100));
  return {
    ...save,
    player: { ...p, attrs, rating: overall(attrs, p.position) },
    bars,
    wallet: { balance: (save.wallet?.balance ?? 0) - item.price, earned: save.wallet?.earned ?? 0 },
    items: [...(save.items ?? []), id],
  };
}

/** Owning a personal physio / recovery room keeps you fitter: injury chance × this. */
export const injuryFactor = (save: CareerSave) => (owns(save, "hyperbaric") ? 0.55 : owns(save, "cryo") ? 0.65 : has(save, "physio") ? 0.8 : 1);

/** A nice home lifts your mood every summer. */
export const homeMorale = (save: CareerSave) => (owns(save, "villa") ? 8 : owns(save, "house") ? 6 : owns(save, "flat") ? 4 : 0);

/** Tax and living costs take this share of what you earn. */
export const TAX = 0.5;
/** People you hire get paid: every half season, this share of what you paid to hire them. */
export const STAFF_UPKEEP = 0.08;
export const STAFF = ["sprintCoach", "skillsCoach", "analyst", "chef", "physio", "mentalCoach", "psych"];
export const staffCost = (save: CareerSave) => Math.round(STAFF.filter((id) => has(save, id)).reduce((a, id) => a + byId.get(id)!.price * STAFF_UPKEEP, 0));
/** Running costs of what you own (a restaurant brings money in: it can be negative). */
export const lifeCost = (save: CareerSave) => Math.round(SHOP.filter((i) => i.upkeep && owns(save, i.id)).reduce((a, i) => a + i.price * i.upkeep!, 0));
/** What one item costs (or earns) you every half. */
export const itemUpkeep = (item: ShopItem) => Math.round(item.price * (STAFF.includes(item.id) ? STAFF_UPKEEP : (item.upkeep ?? 0)));

/** Let someone you hired go: no more wages, no more help (and he won't come back). */
export function dismiss(save: CareerSave, id: string): CareerSave {
  if (!STAFF.includes(id) || !has(save, id)) return save;
  return { ...save, dismissed: [...(save.dismissed ?? []), id] };
}

/**
 * Worth it for you right now? "forYou" when it trains what your position needs
 * most or lifts your lowest bar; "luxury" when it costs more than a year's pay
 * and only buys you mood.
 */
export function shopAdvice(save: CareerSave, item: ShopItem, halfPayNet: number): "forYou" | "luxury" | null {
  const key = keyAttrs(save.player.position).slice(0, 2);
  const trainsKey = Object.keys(item.attrs ?? {}).some((k) => k === "key" || key.includes(k as keyof Attrs));
  const low = (Object.entries(save.bars) as [keyof Bars, number][]).filter(([k]) => k !== "form").sort((a, b) => a[1] - b[1])[0]?.[0];
  const liftsLow = !!low && (item.bars?.[low] ?? 0) >= 4;
  if (trainsKey || liftsLow) return "forYou";
  if (!item.attrs && item.price > Math.max(1, halfPayNet) * 2) return "luxury";
  return null;
}

/** What half a season pays into the bank: 26 weeks (after the agent), minus tax and living costs, minus your staff. */
export const halfPay = (save: CareerSave, net: number) => Math.round(net * 26 * (1 - TAX)) - staffCost(save) - lifeCost(save);

export function payHalf(save: CareerSave, net: number): CareerSave {
  const pay = halfPay(save, net);
  return { ...save, wallet: { balance: Math.max(0, (save.wallet?.balance ?? 0) + pay), earned: (save.wallet?.earned ?? 0) + Math.max(0, Math.round(net * 26 * (1 - TAX))) } };
}

/**
 * Advice from the people you hired (only the ones you own):
 * the personal coach says what to train next, the analyst which relationship
 * needs work, the physio / chef how your body is doing.
 */
export type StaffTip =
  | { who: "skillsCoach"; attr: keyof Attrs }
  | { who: "analyst"; bar: "trust" | "chemistry" | "fans" | "form" }
  | { who: "physio" | "chef"; fitness: number; ok: boolean };

export function staffTips(save: CareerSave): StaffTip[] {
  const out: StaffTip[] = [];
  const p = save.player;
  if (has(save, "skillsCoach")) {
    // The weakest of the four attributes that matter most for your position.
    const key = keyAttrs(p.position).slice(0, 4).filter((k) => p.attrs[k] < 99);
    const attr = key.sort((a, b) => p.attrs[a] - p.attrs[b])[0];
    if (attr) out.push({ who: "skillsCoach", attr });
  }
  if (has(save, "analyst")) {
    const bars = (["trust", "chemistry", "fans", "form"] as const).map((k) => [k, save.bars[k] ?? 50] as const).sort((a, b) => a[1] - b[1]);
    out.push({ who: "analyst", bar: bars[0][0] });
  }
  const body = has(save, "physio") ? "physio" : has(save, "chef") ? "chef" : null;
  if (body) out.push({ who: body, fitness: save.bars.fitness, ok: save.bars.fitness >= 70 });
  return out;
}
