"use client";

import { CheckIcon, LockIcon, WalletIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { Locale } from "@/i18n/config";
import { keyAttrs } from "@/lib/engine/attrs";
import { buy, canBuy, SHOP, type ShopCategory, type ShopItem } from "@/lib/engine/shop";
import type { Attrs, Bars, CareerSave } from "@/lib/engine/types";
import { cn } from "@/lib/utils";
import { type CareerDict, fill, money } from "./helpers";

const CATS: ShopCategory[] = ["boots", "training", "health", "life"];

/** Spend your wages: boots, training kit, people to help you, a home. Each thing once. */
export function ShopTab({ save, t, locale, onChange }: { save: CareerSave; t: CareerDict; locale: Locale; onChange: (s: CareerSave) => void }) {
  const sh = t.shop;
  const [bought, setBought] = useState<string | null>(null);
  const balance = save.wallet?.balance ?? 0;
  const labels = save.player.position === "GK" ? t.attrs.gk : t.attrs.outfield;
  const effects = (item: ShopItem) => [
    ...Object.entries(item.attrs ?? {}).map(([k, v]) => `+${v} ${labels[(k === "key" ? keyAttrs(save.player.position)[0] : k) as keyof Attrs]}`),
    ...Object.entries(item.bars ?? {}).map(([k, v]) => `+${v} ${t.bars[k as keyof Bars]}`),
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
                <li key={item.id} className={cn("flex items-center gap-3 rounded-2xl border bg-card p-3 transition", state === "owned" && "border-emerald-500/50 bg-emerald-500/5", state === "locked" && "opacity-55", bought === item.id && "animate-pop")}>
                  <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-muted text-2xl" aria-hidden>
                    {item.icon}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-bold">{text.name}</span>
                    <span className="block truncate text-xs text-muted-foreground">{text.desc}</span>
                    <span className="mt-1 flex flex-wrap gap-1">
                      {effects(item).map((e) => (
                        <span key={e} className="rounded-md bg-emerald-500/15 px-1.5 py-px text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                          {e}
                        </span>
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
