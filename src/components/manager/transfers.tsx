"use client";

import { LockIcon, WalletIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { buildMarket, buyPlayer, canBuy, marketLeagues, MIN_SQUAD, saleFee, sellPlayer } from "@/lib/engine/manager/career";
import { cn } from "@/lib/utils";
import { Crest } from "../career/crest";
import { fill, money, teamName } from "../career/helpers";
import { wageOf } from "@/lib/engine/manager/finance";
import { leagueFiles } from "./common";
import { DebtWarning, WageMeter } from "./finance";
import type { MScreenProps } from "./manager-app";
import { PlayerRow } from "./team";

/** The window: scouts' list to buy from, your squad to sell from. */
export function TransfersTab({ save, world, t, c, locale, onChange }: MScreenProps) {
  const tr = t.transfers;
  const [toast, setToast] = useState<string | null>(null);
  const needMarket = save.windowOpen && save.market.length === 0;
  useEffect(() => {
    if (!needMarket) return;
    let live = true;
    leagueFiles(marketLeagues(save, world)).then(
      (files) => live && onChange(buildMarket(save, world, files)),
      () => {},
    );
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [needMarket]);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(id);
  }, [toast]);

  return (
    <div className="grid gap-4">
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-sky-600 to-sky-900 p-4 text-white shadow-lg">
        <p className="flex items-center gap-1.5 text-xs font-bold tracking-wider text-white/70 uppercase">
          <WalletIcon className="size-4" aria-hidden /> {tr.budget}
        </p>
        <p key={save.budget} className="animate-pop font-heading text-4xl font-black tabular-nums">
          {money(save.budget, locale)}
        </p>
        {!save.windowOpen && (
          <p className="mt-2 flex items-center gap-1.5 text-sm text-white/85">
            <LockIcon className="size-4" aria-hidden /> {tr.closed}
          </p>
        )}
      </div>
      <DebtWarning save={save} t={t} />
      <WageMeter save={save} t={t} locale={locale} />
      {toast && <p className="animate-pop rounded-2xl bg-emerald-600 p-3 text-center font-bold text-white">{toast}</p>}

      {save.windowOpen && (
        <section>
          <h3 className="mb-2 font-heading text-lg font-bold">{tr.market}</h3>
          {save.market.length === 0 ? (
            <p className="animate-pulse text-sm text-muted-foreground">🔎 {tr.loading}</p>
          ) : (
            <ul className="grid gap-2 sm:grid-cols-2">
              {save.market.map((p) => {
                const state = canBuy(save, p);
                const from = world.clubs.find((x) => x.id === p.clubId);
                return (
                  <li key={p.id} className={cn("rounded-2xl border bg-card p-2", state === "refuses" && "opacity-60")}>
                    <PlayerRow
                      p={{ ...p, form: 0, injured: 0, apps: 0, goals: 0, assists: 0 }}
                      c={c}
                      t={t}
                      right={
                        <Button size="sm" className="h-10 shrink-0 tabular-nums" disabled={state !== "ok"} variant={state === "ok" ? "default" : "outline"} onClick={() => {
                          onChange(buyPlayer(save, p.id));
                          setToast(fill(tr.bought, { name: p.name }));
                        }}>
                          {state === "refuses" ? tr.refuses : state === "full" ? tr.full : money(p.fee, locale)}
                        </Button>
                      }
                    />
                    {from && (
                      <p className="mt-1 flex items-center gap-1 ps-1 text-[11px] text-muted-foreground">
                        <span className="me-auto order-last font-semibold text-amber-700 dark:text-amber-300">💶 {fill(t.finance.wage, { wage: money(wageOf(p), locale) })}</span>
                        <Crest club={from} className="size-4" /> {fill(tr.from, { club: teamName(world, from.id, locale, "first", 30) })}
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      <section>
        <h3 className="mb-2 flex items-baseline justify-between font-heading text-lg font-bold">
          {tr.yourSquad} <span className="text-xs font-normal text-muted-foreground">{fill(tr.min, { n: MIN_SQUAD })}</span>
        </h3>
        <ul className="grid gap-2 sm:grid-cols-2">
          {[...save.squad].sort((a, b) => b.rating - a.rating).map((p) => (
            <li key={p.id}>
              <PlayerRow
                p={p}
                c={c}
                t={t}
                right={
                  save.windowOpen ? (
                    <Button size="sm" variant="outline" className="h-10 shrink-0 tabular-nums" disabled={save.squad.length <= MIN_SQUAD} onClick={() => {
                      onChange(sellPlayer(save, p.id));
                      setToast(fill(tr.sold, { name: p.name, fee: money(saleFee(p), locale) }));
                    }}>
                      {tr.sell} · {money(saleFee(p), locale)}
                    </Button>
                  ) : null
                }
              />
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
