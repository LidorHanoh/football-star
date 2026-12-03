import { playerValue } from "./squad";
import type { Ledger, ManagerSave, MPlayer } from "./types";

/**
 * Club money, casual: one bank account (the transfer budget). In: home gate
 * money, TV and sponsors each half, prize money, sales. Out: wages each half,
 * signings. The squad you inherit costs about 70% of what the club earns, so
 * the rest is yours to spend — and every signing adds to the wage bill.
 */
export const WAGE_SHARE = 0.7;

/** A player's wage for a season (€): follows his market value. */
export const wageOf = (p: Pick<MPlayer, "rating" | "age">) => Math.max(10_000, Math.round((playerValue(p.rating, p.age) * 0.15) / 1000) * 1000);
/** What the squad costs a season: agreed wages, or what each player's value says. */
export const wageBill = (squad: (Pick<MPlayer, "rating" | "age"> & { wage?: number })[]) => squad.reduce((a, p) => a + (p.wage ?? wageOf(p)), 0);

/** The club's yearly income (gate + TV + sponsors) at its normal level. */
export const incomeFor = (squad: Pick<MPlayer, "rating" | "age">[]) => Math.round(wageBill(squad) / WAGE_SHARE / 10_000) * 10_000;
export const clubIncome = (save: ManagerSave) => save.finance?.income ?? incomeFor(save.squad);

/** Share of a season's income from home gates (the rest: TV and sponsors, paid each half). */
export const GATE_SHARE = 0.3;

export const emptyLedger = (): Ledger => ({ tickets: 0, tv: 0, prizes: 0, sales: 0, wages: 0, buys: 0 });
export const ledgerNet = (l: Ledger | undefined) => (l ? l.tickets + l.tv + l.prizes + l.sales - l.wages - l.buys : 0);

/** Money in (+) or out (−) of the bank, booked on this season's ledger. */
export function book(save: ManagerSave, key: keyof Ledger, amount: number): ManagerSave {
  const a = Math.round(amount);
  if (!a) return save;
  const out = key === "wages" || key === "buys";
  const s = save.season;
  const ledger = { ...(s?.ledger ?? emptyLedger()) };
  ledger[key] += Math.abs(a);
  return { ...save, budget: save.budget + (out ? -Math.abs(a) : Math.abs(a)), ...(s ? { season: { ...s, ledger } } : {}) };
}
