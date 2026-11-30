"use client";

import type { Locale } from "@/i18n/config";
import { clubIncome, ledgerNet, wageBill } from "@/lib/engine/manager/finance";
import type { Ledger, ManagerSave } from "@/lib/engine/manager/types";
import { cn } from "@/lib/utils";
import { fill, money } from "../career/helpers";
import type { ManagerDict } from "./common";

/** Wage bill against income: the number that decides if the bank fills or empties. */
export function WageMeter({ save, t, locale }: { save: ManagerSave; t: ManagerDict; locale: Locale }) {
  const f = t.finance;
  const wages = wageBill(save.squad);
  const income = clubIncome(save);
  const pct = Math.round((wages / income) * 100);
  const tone = pct <= 75 ? "bg-emerald-500" : pct <= 95 ? "bg-amber-500" : "bg-rose-600";
  return (
    <div className="rounded-2xl border bg-card p-3">
      <div className="flex justify-between text-xs text-muted-foreground">
        <span>
          {f.wageBill}: <strong className="text-foreground tabular-nums">{money(wages, locale)}</strong>
        </span>
        <span>
          {f.incomeYear}: <strong className="text-foreground tabular-nums">{money(income, locale)}</strong>
        </span>
      </div>
      <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-muted">
        <div className={cn("h-full rounded-full transition-all duration-700", tone)} style={{ width: `${Math.min(100, pct)}%` }} />
      </div>
      <p className={cn("mt-1 text-xs font-semibold", pct > 95 ? "text-rose-600" : "text-muted-foreground")}>{pct > 95 ? f.wageHigh : fill(f.wageRatio, { pct })}</p>
    </div>
  );
}

export function DebtWarning({ save, t }: { save: ManagerSave; t: ManagerDict }) {
  if (save.budget >= 0) return null;
  return <p className="animate-pop rounded-2xl bg-rose-600 p-3 text-sm font-bold text-white">💸 {t.finance.debt}</p>;
}

const IN: (keyof Ledger)[] = ["tickets", "tv", "prizes", "sales"];
const OUT: (keyof Ledger)[] = ["wages", "buys"];

/** This season's money: what came in, what went out, the balance. */
export function FinanceCard({ save, t, locale }: { save: ManagerSave; t: ManagerDict; locale: Locale }) {
  const f = t.finance;
  const l = save.season?.ledger;
  const net = ledgerNet(l);
  const row = (k: keyof Ledger, sign: 1 | -1) => (
    <li key={k} className="flex justify-between py-0.5">
      <span className="text-muted-foreground">{f[k]}</span>
      <span dir="ltr" className={cn("font-semibold tabular-nums", sign > 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400")}>
        {sign > 0 ? "+" : "−"}
        {money(l?.[k] ?? 0, locale)}
      </span>
    </li>
  );
  return (
    <div className="grid gap-3 rounded-3xl border bg-card p-3">
      <div className="flex items-baseline justify-between">
        <h3 className="font-heading text-lg font-bold">💰 {f.title}</h3>
        <span className="text-xs text-muted-foreground">{f.seasonSoFar}</span>
      </div>
      <DebtWarning save={save} t={t} />
      <div className="grid gap-3 text-sm sm:grid-cols-2">
        <div>
          <p className="mb-1 text-xs font-bold">{f.income}</p>
          <ul>{IN.map((k) => row(k, 1))}</ul>
        </div>
        <div>
          <p className="mb-1 text-xs font-bold">{f.expenses}</p>
          <ul>{OUT.map((k) => row(k, -1))}</ul>
        </div>
      </div>
      <p className="flex justify-between border-t pt-2 font-bold">
        <span>{f.net}</span>
        <span dir="ltr" className={cn("tabular-nums", net >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400")}>
          {net >= 0 ? "+" : "−"}
          {money(Math.abs(net), locale)}
        </span>
      </p>
      <WageMeter save={save} t={t} locale={locale} />
      <p className="text-xs text-muted-foreground">{f.explain}</p>
    </div>
  );
}
