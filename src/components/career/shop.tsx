"use client";

import { CheckIcon, LockIcon, WalletIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { Locale } from "@/i18n/config";
import { keyAttrs } from "@/lib/engine/attrs";
import { netWage } from "@/lib/engine/career";
import { buy, canBuy, halfPay, SHOP, STAFF, STAFF_UPKEEP, staffCost, staffTips, type ShopCategory, type ShopItem } from "@/lib/engine/shop";
import type { Attrs, Bars, CareerSave } from "@/lib/engine/types";
import { cn } from "@/lib/utils";
import { type Effect, EffectChip } from "./effect-chip";
import { type CareerDict, fill, money } from "./helpers";

const CATS: ShopCategory[] = ["boots", "training", "health", "life"];

/** Spend your wages: boots, training kit, people to help you, a home. Each thing once. */
export function ShopTab({ save, t, locale, onChange }: { save: CareerSave; t: CareerDict; locale: Locale; onChange: (s: CareerSave) => void }) {
  const sh = t.shop;
  const [bought, setBought] = useState<string | null>(null);
  const balance = save.wallet?.balance ?? 0;
  const labels = save.player.position === "GK" ? t.attrs.gk : t.attrs.outfield;
  const effects = (item: ShopItem): Effect[] => [
    ...Object.entries(item.attrs ?? {}).map(([k, v]) => ({ label: labels[(k === "key" ? keyAttrs(save.player.position)[0] : k) as keyof Attrs], value: v, kind: "attr" as const, good: true })),
    ...Object.entries(item.bars ?? {}).map(([k, v]) => ({ label: t.bars[k as keyof Bars], value: v, good: true })),
  ];

  return (
    <div className="grid gap-4">
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-600 to-emerald-900 p-4 text-white shadow-lg">
        <span aria-hidden className="absolute -end-6 -top-6 text-8xl opacity-20">
          💶
        </span>
        <p className="flex items-center gap-1.5 text-xs font-bold tracking-wider text-white/70 uppercase">
          <WalletIcon className="size-4" aria-hidden /> {sh.balance}
        </p>
        <p key={balance} className="animate-pop font-heading text-4xl font-black tabular-nums">
          {money(balance, locale)}
        </p>
        <p className="mt-1 text-xs text-white/75 tabular-nums">{fill(sh.earned, { total: money(save.wallet?.earned ?? 0, locale) })}</p>
        {save.contract && (
          <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-xl bg-black/20 p-2">
              <dt className="text-white/70">{sh.nextPay}</dt>
              {(() => {
                const pay = halfPay(save, netWage(save.contract.wage, save.agent));
                return (
                  <dd dir="ltr" className={cn("font-heading text-lg font-black tabular-nums", pay < 0 && "text-rose-300")}>
                    {pay < 0 ? "−" : ""}
                    {money(Math.abs(pay), locale)}
                  </dd>
                );
              })()}
            </div>
            <div className="rounded-xl bg-black/20 p-2">
              <dt className="text-white/70">{sh.staffCost}</dt>
              <dd className="font-heading text-lg font-black tabular-nums">{staffCost(save) ? `−${money(staffCost(save), locale)}` : "–"}</dd>
            </div>
          </dl>
        )}
        <p className="mt-2 text-xs text-white/80">{sh.hint}</p>
      </div>

      {CATS.map((cat) => (
        <section key={cat}>
          <h3 className="mb-2 font-heading text-lg font-bold">{sh.cats[cat]}</h3>
          <ul className="grid gap-2 sm:grid-cols-2">
            {SHOP.filter((i) => i.cat === cat).map((item) => {
              const state = canBuy(save, item);
              const text = sh.items[item.id as keyof typeof sh.items];
              return (
                <li key={item.id} className={cn("flex items-start gap-3 rounded-2xl border bg-card p-3 transition", state === "owned" && "border-emerald-500/50 bg-emerald-500/5", state === "locked" && "opacity-55", bought === item.id && "animate-pop")}>
                  <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-muted text-2xl" aria-hidden>
                    {item.icon}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-bold">{text.name}</span>
                    <span className="block truncate text-xs text-muted-foreground">{text.desc}</span>
                    {item.id in sh.perks && <span className="mt-0.5 block text-xs font-semibold text-sky-700 dark:text-sky-300">✦ {sh.perks[item.id as keyof typeof sh.perks]}</span>}
                    {STAFF.includes(item.id) && <span className="block text-[11px] text-muted-foreground tabular-nums">{fill(sh.upkeep, { cost: money(Math.round(item.price * STAFF_UPKEEP), locale) })}</span>}
                    <span className="mt-1 flex flex-wrap gap-1">
                      {effects(item).map((e) => (
                        <EffectChip key={e.label} e={e} size="xs" />
                      ))}
                    </span>
                  </span>
                  {state === "owned" ? (
                    <span className="flex shrink-0 items-center gap-1 text-sm font-bold text-emerald-600">
                      <CheckIcon className="size-4" aria-hidden /> {sh.owned}
                    </span>
                  ) : state === "locked" ? (
                    <span className="flex shrink-0 flex-col items-end text-xs text-muted-foreground">
                      <LockIcon className="size-4" aria-hidden />
                      {fill(sh.after, { item: sh.items[item.after as keyof typeof sh.items].name })}
                    </span>
                  ) : (
                    <Button
                      size="sm"
                      className="h-10 shrink-0 tabular-nums"
                      variant={state === "ok" ? "default" : "outline"}
                      disabled={state !== "ok"}
                      onClick={() => {
                        onChange(buy(save, item.id));
                        setBought(item.id);
                      }}
                    >
                      {money(item.price, locale)}
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** Advice from the people you hired (shown only once you own them). */
export function StaffTips({ save, t }: { save: CareerSave; t: CareerDict }) {
  const tips = staffTips(save);
  if (!tips.length) return null;
  const s = t.shop.tips;
  const labels = save.player.position === "GK" ? t.attrs.gk : t.attrs.outfield;
  const icon = { skillsCoach: "🎯", analyst: "📊", physio: "🩺", chef: "🥗" } as const;
  return (
    <section className="rounded-3xl border border-sky-500/40 bg-sky-500/5 p-3">
      <h3 className="mb-2 text-sm font-bold">{s.title}</h3>
      <ul className="grid gap-2">
        {tips.map((tip) => (
          <li key={tip.who} className="flex items-start gap-2.5 rounded-2xl bg-card p-2.5 text-sm shadow-sm">
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-muted text-lg" aria-hidden>
              {icon[tip.who]}
            </span>
            <span className="min-w-0">
              <span className="block text-xs font-semibold text-muted-foreground">{t.shop.items[tip.who].name}</span>
              {tip.who === "skillsCoach" && fill(s.train, { attr: labels[tip.attr] })}
              {tip.who === "analyst" && s.bars[tip.bar]}
              {(tip.who === "physio" || tip.who === "chef") && fill(tip.ok ? s.fitOk : s.fitLow, { n: tip.fitness })}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
