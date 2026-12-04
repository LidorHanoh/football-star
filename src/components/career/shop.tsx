"use client";

import { CheckIcon, LockIcon, WalletIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { Locale } from "@/i18n/config";
import { keyAttrs } from "@/lib/engine/attrs";
import { netWage } from "@/lib/engine/career";
import { buy, canBuy, dismiss, halfPay, has, itemUpkeep, lifeCost, owns, SHOP, shopAdvice, STAFF, STAFF_LIMIT, staffCost, staffHired, staffTips, type ShopCategory, type ShopItem } from "@/lib/engine/shop";
import type { Attrs, Bars, CareerSave } from "@/lib/engine/types";
import { cn } from "@/lib/utils";
import { type Effect, EffectChip } from "./effect-chip";
import { type CareerDict, fill, money } from "./helpers";

const CATS: ShopCategory[] = ["boots", "training", "health", "life"];
const CAT_ICON: Record<ShopCategory, string> = { boots: "👟", training: "🏋️", health: "🩺", life: "🏡" };
type Section = ShopCategory | "mine";

/**
 * Spend your wages — but think first. One section at a time; every item
 * shows what it really costs (its price in weeks of your pay, and what it
 * costs you every half), what it does, and whether it's what you need now.
 * You can only have so many people working for you.
 */
export function ShopTab({ save, t, locale, onChange }: { save: CareerSave; t: CareerDict; locale: Locale; onChange: (s: CareerSave) => void }) {
  const sh = t.shop;
  const [section, setSection] = useState<Section>("boots");
  const [bought, setBought] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const balance = save.wallet?.balance ?? 0;
  const labels = save.player.position === "GK" ? t.attrs.gk : t.attrs.outfield;
  const net = save.contract ? netWage(save.contract.wage, save.agent) : 0;
  const pay = halfPay(save, net);
  const weekly = Math.max(1, Math.round(net * (1 - 0.5)));
  const effects = (item: ShopItem): Effect[] => [
    ...Object.entries(item.attrs ?? {}).map(([k, v]) => ({ label: labels[(k === "key" ? keyAttrs(save.player.position)[0] : k) as keyof Attrs], value: v, kind: "attr" as const, good: true })),
    ...Object.entries(item.bars ?? {}).map(([k, v]) => ({ label: t.bars[k as keyof Bars], value: v, good: v > 0 })),
  ];
  const ownedItems = SHOP.filter((i) => owns(save, i.id));

  const card = (item: ShopItem) => {
    const state = canBuy(save, item);
    const text = sh.items[item.id as keyof typeof sh.items];
    const advice = state === "owned" ? null : shopAdvice(save, item, pay);
    const upkeep = itemUpkeep(item);
    const weeks = Math.ceil(item.price / weekly);
    const sure = confirm === item.id;
    return (
      <li key={item.id} className={cn("grid gap-2 rounded-2xl border bg-card p-3 transition", state === "owned" && "border-emerald-500/50 bg-emerald-500/5", advice === "forYou" && state !== "owned" && "border-sky-500/50", bought === item.id && "animate-pop")}>
        <div className="flex items-start gap-3">
          <span className="relative grid size-12 shrink-0 place-items-center rounded-xl bg-muted text-2xl" aria-hidden>
            {item.icon}
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-1.5">
              <span className="font-bold">{text.name}</span>
              {advice === "forYou" && <span className="rounded-full bg-sky-500 px-1.5 py-px text-[10px] font-black text-white">{sh.forYou}</span>}
              {advice === "luxury" && <span className="rounded-full bg-fuchsia-500/15 px-1.5 py-px text-[10px] font-black text-fuchsia-700 dark:text-fuchsia-300">{sh.luxury}</span>}
            </span>
            <span className="block text-xs text-muted-foreground">{text.desc}</span>
            {item.id in sh.perks && <span className="mt-0.5 block text-xs font-semibold text-sky-700 dark:text-sky-300">✦ {sh.perks[item.id as keyof typeof sh.perks]}</span>}
            <span className="mt-1 flex flex-wrap gap-1">
              {effects(item).map((e) => (
                <EffectChip key={e.label} e={e} size="xs" />
              ))}
            </span>
          </span>
        </div>
        <div className="flex items-center gap-2 text-[11px] text-muted-foreground tabular-nums">
          <span className="min-w-0 flex-1 truncate">
            {state !== "owned" && net > 0 && <>⏳ {fill(sh.weeks, { n: weeks })}</>}
            {upkeep !== 0 && <span className={cn("ms-2 font-semibold", upkeep < 0 ? "text-emerald-600" : "text-rose-600 dark:text-rose-400")}>{upkeep < 0 ? fill(sh.earns, { cost: money(-upkeep, locale) }) : fill(sh.upkeep, { cost: money(upkeep, locale) })}</span>}
          </span>
          {state === "owned" ? (
            STAFF.includes(item.id) && !has(save, item.id) ? (
              <span className="text-xs font-bold text-muted-foreground">{sh.gone}</span>
            ) : (
              <span className="flex shrink-0 items-center gap-1 text-sm font-bold text-emerald-600">
                <CheckIcon className="size-4" aria-hidden /> {sh.owned}
              </span>
            )
          ) : state === "locked" ? (
            <span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
              <LockIcon className="size-3.5" aria-hidden />
              {fill(sh.after, { item: sh.items[item.after as keyof typeof sh.items].name })}
            </span>
          ) : state === "staffFull" ? (
            <span className="shrink-0 text-xs font-semibold text-amber-700 dark:text-amber-300">{fill(sh.staffFull, { n: STAFF_LIMIT })}</span>
          ) : (
            <Button
              size="sm"
              className={cn("h-10 min-w-24 shrink-0 tabular-nums", sure && "animate-pulse")}
              variant={state === "ok" ? (sure ? "destructive" : "default") : "outline"}
              disabled={state !== "ok"}
              onClick={() => {
                // Big buys (more than a third of your money) ask once more.
                if (!sure && item.price > balance / 3) {
                  setConfirm(item.id);
                  setTimeout(() => setConfirm((c) => (c === item.id ? null : c)), 3500);
                  return;
                }
                setConfirm(null);
                onChange(buy(save, item.id));
                setBought(item.id);
              }}
            >
              {sure ? sh.sure : money(item.price, locale)}
            </Button>
          )}
        </div>
      </li>
    );
  };

  return (
    <div className="grid gap-3">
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
          <dl className="mt-3 grid grid-cols-3 gap-2 text-xs">
            <div className="rounded-xl bg-black/20 p-2">
              <dt className="text-white/70">{sh.nextPay}</dt>
              <dd dir="ltr" className={cn("font-heading text-base font-black tabular-nums", pay < 0 && "text-rose-300")}>
                {pay < 0 ? "−" : ""}
                {money(Math.abs(pay), locale)}
              </dd>
            </div>
            <div className="rounded-xl bg-black/20 p-2">
              <dt className="text-white/70">{sh.staffCost}</dt>
              <dd className="font-heading text-base font-black tabular-nums">{staffCost(save) ? `−${money(staffCost(save), locale)}` : "–"}</dd>
            </div>
            <div className="rounded-xl bg-black/20 p-2">
              <dt className="text-white/70">{sh.lifeCost}</dt>
              <dd className="font-heading text-base font-black tabular-nums" dir="ltr">{lifeCost(save) ? `${lifeCost(save) > 0 ? "−" : "+"}${money(Math.abs(lifeCost(save)), locale)}` : "–"}</dd>
            </div>
          </dl>
        )}
        <p className="mt-2 text-xs text-white/80">{fill(sh.think, { n: staffHired(save), max: STAFF_LIMIT })}</p>
      </div>

      {/* One section at a time */}
      <nav className="sticky top-14 z-20 grid grid-cols-5 gap-1 rounded-2xl bg-muted/90 p-1 backdrop-blur" aria-label={sh.sections}>
        {[...CATS, "mine" as const].map((k) => {
          const n = k === "mine" ? ownedItems.length : SHOP.filter((i) => i.cat === k && canBuy(save, i) === "ok").length;
          return (
            <button key={k} type="button" onClick={() => setSection(k)} aria-pressed={section === k} className={cn("relative flex min-h-14 min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[11px] leading-tight font-bold transition active:scale-95", section === k ? "bg-background shadow" : "text-muted-foreground hover:text-foreground")}>
              <span aria-hidden className="text-lg leading-none">{k === "mine" ? "🎒" : CAT_ICON[k]}</span>
              <span className="w-full truncate text-center">{k === "mine" ? sh.mine : sh.cats[k]}</span>
              {n > 0 && <span className={cn("absolute end-0.5 top-0.5 grid h-4 min-w-4 place-items-center rounded-full px-1 text-[9px] font-black", k === "mine" ? "bg-emerald-500 text-white" : "bg-primary text-primary-foreground")}>{n}</span>}
            </button>
          );
        })}
      </nav>

      {section === "mine" ? (
        ownedItems.length === 0 ? (
          <p className="rounded-2xl border border-dashed p-6 text-center text-sm text-muted-foreground">{sh.nothingYet}</p>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2">
            {ownedItems.map((item) => {
              const text = sh.items[item.id as keyof typeof sh.items];
              const staff = STAFF.includes(item.id);
              const active = has(save, item.id);
              const upkeep = itemUpkeep(item);
              return (
                <li key={item.id} className={cn("flex items-center gap-3 rounded-2xl border bg-card p-3", !active && "opacity-50")}>
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-muted text-xl" aria-hidden>
                    {item.icon}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-bold">{text.name}</span>
                    {active && upkeep !== 0 && <span className={cn("block text-[11px] font-semibold tabular-nums", upkeep < 0 ? "text-emerald-600" : "text-rose-600 dark:text-rose-400")}>{upkeep < 0 ? fill(sh.earns, { cost: money(-upkeep, locale) }) : fill(sh.upkeep, { cost: money(upkeep, locale) })}</span>}
                    {!active && <span className="block text-[11px]">{sh.gone}</span>}
                  </span>
                  {staff && active && (
                    <Button size="sm" variant="outline" className="h-10 shrink-0 border-rose-400 text-rose-600" onClick={() => onChange(dismiss(save, item.id))}>
                      {sh.dismiss}
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        )
      ) : (
        <section>
          <p className="mb-2 text-sm text-muted-foreground">{sh.catHints[section]}</p>
          <ul className="grid gap-2 sm:grid-cols-2">
            {/* What you can buy first, then what's locked, then what you own */}
            {SHOP.filter((i) => i.cat === section)
              .sort((a, b) => {
                const rank = (i: ShopItem) => ({ ok: 0, money: 1, staffFull: 2, locked: 3, owned: 4 })[canBuy(save, i)];
                return rank(a) - rank(b) || a.price - b.price;
              })
              .map(card)}
          </ul>
        </section>
      )}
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
