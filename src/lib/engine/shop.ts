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
  /** One-time bar boosts. */
  bars?: Partial<Bars>;
}

export const SHOP: ShopItem[] = [
  { id: "boots1", cat: "boots", icon: "👟", price: 350, attrs: { dribbling: 0.5 }, bars: { morale: 4 } },
  { id: "boots2", cat: "boots", icon: "👟", price: 4_500, after: "boots1", attrs: { shooting: 0.6, dribbling: 0.3 }, bars: { morale: 4 } },
  { id: "boots3", cat: "boots", icon: "✨", price: 80_000, after: "boots2", attrs: { key: 0.8 }, bars: { fans: 6, morale: 5 } },
  { id: "bands", cat: "training", icon: "🟠", price: 200, attrs: { physical: 0.4 }, bars: { training: 4 } },
  { id: "ball", cat: "training", icon: "⚽", price: 600, attrs: { passing: 0.4 }, bars: { training: 3 } },
  { id: "homeGym", cat: "training", icon: "🏋️", price: 18_000, after: "bands", attrs: { physical: 0.8 }, bars: { fitness: 6 } },
  { id: "sprintCoach", cat: "training", icon: "⚡", price: 25_000, attrs: { pace: 1 }, bars: { training: 4 } },
  { id: "skillsCoach", cat: "training", icon: "🎯", price: 45_000, after: "ball", attrs: { key: 1 }, bars: { training: 6 } },
  { id: "analyst", cat: "training", icon: "📊", price: 30_000, attrs: { passing: 0.5, defending: 0.5 }, bars: { trust: 4 } },
  { id: "sleepKit", cat: "health", icon: "😴", price: 1_500, bars: { fitness: 6, morale: 3 } },
  { id: "chef", cat: "health", icon: "🥗", price: 40_000, attrs: { physical: 0.5 }, bars: { fitness: 8 } },
  { id: "physio", cat: "health", icon: "🩺", price: 60_000, bars: { fitness: 6 } },
  { id: "cryo", cat: "health", icon: "🧊", price: 220_000, after: "physio", attrs: { pace: 0.5, physical: 0.5 }, bars: { fitness: 8 } },
  { id: "car", cat: "life", icon: "🚗", price: 30_000, bars: { morale: 6, fans: 2 } },
  { id: "flat", cat: "life", icon: "🏢", price: 350_000, bars: { morale: 8, training: 4 } },
  { id: "house", cat: "life", icon: "🏡", price: 1_400_000, after: "flat", bars: { morale: 10 } },
  { id: "villa", cat: "life", icon: "🏝️", price: 6_000_000, after: "house", bars: { morale: 10, fans: 5 } },
  { id: "charity", cat: "life", icon: "💚", price: 500_000, bars: { fans: 12, morale: 6 } },
];

const byId = new Map(SHOP.map((i) => [i.id, i]));
export const shopItem = (id: string) => byId.get(id);
export const owns = (save: CareerSave, id: string) => (save.items ?? []).includes(id);

/** Can you buy it now? Already bought, not unlocked yet, or not enough money. */
export function canBuy(save: CareerSave, item: ShopItem) {
  if (owns(save, item.id)) return "owned" as const;
  if (item.after && !owns(save, item.after)) return "locked" as const;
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
export const injuryFactor = (save: CareerSave) => (owns(save, "cryo") ? 0.65 : owns(save, "physio") ? 0.8 : 1);

/** A nice home lifts your mood every summer. */
export const homeMorale = (save: CareerSave) => (owns(save, "villa") ? 8 : owns(save, "house") ? 6 : owns(save, "flat") ? 4 : 0);

/** Wages for half a season (26 weeks, after the agent's cut) go into the bank. */
export function payHalf(save: CareerSave, net: number): CareerSave {
  const pay = Math.round(net * 26);
  return { ...save, wallet: { balance: (save.wallet?.balance ?? 0) + pay, earned: (save.wallet?.earned ?? 0) + pay } };
}
