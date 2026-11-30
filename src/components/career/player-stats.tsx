"use client";

import { DumbbellIcon, PlusIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { keyAttrs } from "@/lib/engine/attrs";
import { attrWeight, canTrain, train, trainingGain } from "@/lib/engine/career";
import { FIRE_BOOST, seasonFire } from "@/lib/engine/fire";
import { attrTier, type AttrTier } from "@/lib/engine/hype";
import { staffTips } from "@/lib/engine/shop";
import { type Attrs, type CareerSave } from "@/lib/engine/types";
import { cn } from "@/lib/utils";
import { type CareerDict, fill } from "./helpers";
import { PerMatch } from "./per-match";

const tone = (v: number) => (v >= 85 ? "from-fuchsia-500 to-amber-400" : v >= 78 ? "from-emerald-500 to-lime-400" : v >= 65 ? "from-lime-500 to-amber-300" : v >= 50 ? "from-amber-400 to-orange-400" : "from-rose-500 to-orange-400");
const TIER_COLOR: Record<AttrTier, string> = {
  worldBest: "bg-fuchsia-600 text-white",
  worldClass: "bg-amber-500 text-black",
  elite: "bg-emerald-600 text-white",
  veryGood: "bg-lime-600 text-white",
  good: "bg-sky-600 text-white",
  average: "bg-muted text-muted-foreground",
  weak: "bg-rose-500/15 text-rose-600 dark:text-rose-300",
};

/**
 * Your attributes as cards: the number, how good that is in the world, what
 * it does on the pitch, and a + to spend a training point on it.
 */
export function TrainingList({ save, t, onChange }: { save: CareerSave; t: CareerDict; onChange: (s: CareerSave) => void }) {
  const [flash, setFlash] = useState<{ k: keyof Attrs; n: number; from: number } | null>(null);
  const p = save.player;
  const gk = p.position === "GK";
  const labels = gk ? t.attrs.gk : t.attrs.outfield;
  const uses = gk ? t.training.usesGk : t.training.uses;
  const order = keyAttrs(p.position);
  const best = new Set(order.slice(0, 3));
  const gain = trainingGain(save);
  // Your personal coach (if you hired one) points at what to train next.
  const coachPick = staffTips(save).find((x) => x.who === "skillsCoach");
  const pick = coachPick?.who === "skillsCoach" ? coachPick.attr : null;
  const fire = seasonFire(save);
  return (
    <>
      {fire > 0 && (
        <p className="animate-pop mb-2 flex items-center gap-2 rounded-2xl bg-gradient-to-r from-red-600 via-orange-500 to-amber-400 px-3 py-2 text-sm font-bold text-white">
          <span className="animate-heart" aria-hidden>
            🔥
          </span>
          {fill(t.fire.text, { n: FIRE_BOOST[fire] })}
        </p>
      )}
      <ul className="grid gap-2 sm:grid-cols-2">
        {order.map((k) => {
          const raw = p.attrs[k];
          const v = Math.floor(raw);
          const frac = Math.round((raw - v) * 10);
          const allowed = canTrain(save, k);
          const tier = attrTier(raw);
          const weight = attrWeight(p.position, k);
          const lit = flash?.k === k;
          return (
            <li key={k} className={cn("relative overflow-hidden rounded-2xl border bg-card p-3 transition", best.has(k) && "border-primary/40", pick === k && "border-sky-500 ring-1 ring-sky-500/50", lit && "ring-2 ring-emerald-400")}>
              <div className="flex items-center gap-3">
                <span key={`${k}${v}`} className={cn("relative grid size-14 shrink-0 place-items-center rounded-2xl bg-gradient-to-br font-heading text-2xl font-black text-white shadow-md tabular-nums", tone(raw), lit && "animate-pop", fire > 0 && "ring-2 ring-orange-400")}>
                  {fire > 0 && <span className="absolute -end-2 -top-2 rounded-full bg-orange-500 px-1 text-[10px] leading-4 font-black shadow">+{FIRE_BOOST[fire]}</span>}
                  <span>
                    {v}
                    {frac > 0 && <sup className="text-[0.55rem] opacity-80">.{frac}</sup>}
                  </span>
                </span>
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 font-bold">
                    <span className="min-w-0 break-words">{labels[k]}</span>
                    {best.has(k) && <span className="max-w-full truncate rounded bg-primary/15 px-1 text-[10px] font-black text-primary">{t.training.key}</span>}
                    {pick === k && <span className="max-w-full truncate rounded bg-sky-500 px-1.5 text-[10px] font-black text-white">🎯 {t.shop.tips.coachPick}</span>}
                  </p>
                  <span className={cn("mt-0.5 inline-block rounded-full px-2 py-px text-[11px] font-bold", TIER_COLOR[tier])}>{t.training.tiers[tier]}</span>
                  <p className="mt-1 line-clamp-2 text-[11px] text-muted-foreground">{uses[k]}</p>
                </div>
                <Button
                  size="icon"
                  className={cn("size-11 shrink-0 rounded-xl", allowed && "shadow-md")}
                  variant={allowed ? "default" : "outline"}
                  disabled={!allowed}
                  aria-label={fill(t.training.improve, { attr: labels[k] })}
                  onClick={() => {
                    onChange(train(save, k));
                    setFlash({ k, n: Date.now(), from: p.rating });
                  }}
                >
                  <PlusIcon aria-hidden />
                </Button>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
                <div className={cn("h-full rounded-full bg-gradient-to-r transition-all duration-700", tone(raw))} style={{ width: `${v}%` }} />
              </div>
              <p className="mt-1 text-[10px] text-muted-foreground tabular-nums">{fill(t.training.weight, { pct: Math.round(weight * 100) })}</p>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-xs text-muted-foreground">
        {fill(t.training.perPoint, { n: gain })} {flash && p.rating > flash.from && <strong className="text-emerald-600">{fill(t.training.overallUp, { from: flash.from, to: p.rating })}</strong>}
      </p>
    </>
  );
}

/** Points badge: big and glowing while there are points to spend. */
export function PointsBadge({ n, t, className }: { n: number; t: CareerDict; className?: string }) {
  return (
    <span key={n} className={cn("animate-pop inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-black tabular-nums", n ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground", className)}>
      <DumbbellIcon className="size-4" aria-hidden /> {fill(t.training.points, { n })}
    </span>
  );
}

/** Training as a sheet over the dashboard. */
export function TrainingSheet({ save, t, onChange, onClose }: { save: CareerSave; t: CareerDict; onChange: (s: CareerSave) => void; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label={t.training.title}>
      <button type="button" aria-label={t.close} className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div className="animate-sheet-up relative max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-card p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-3xl">
        <span aria-hidden className="mx-auto mb-3 block h-1 w-10 rounded-full bg-muted-foreground/30 sm:hidden" />
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 font-heading text-xl font-bold">
            <DumbbellIcon className="size-5 text-primary" aria-hidden /> {t.training.title}
          </h2>
          <PointsBadge n={save.player.trainingPoints} t={t} />
        </div>
        {save.player.trainingPoints > 0 && <p className="mb-3 rounded-xl bg-primary/10 px-3 py-2 text-sm font-semibold text-primary">{fill(t.training.spend, { n: save.player.trainingPoints })}</p>}
        <TrainingList save={save} t={t} onChange={onChange} />
        <Button size="lg" variant={save.player.trainingPoints ? "outline" : "default"} className="mt-4 h-12 w-full" onClick={onClose}>
          {save.player.trainingPoints ? t.training.later : t.training.done}
        </Button>
      </div>
    </div>
  );
}

/** Attributes + training: spend points earned on the pitch to improve. */
export function PlayerStats({ save, t, onChange }: { save: CareerSave; t: CareerDict; onChange: (s: CareerSave) => void }) {
  const p = save.player;
  const totals = save.history.reduce((s, h) => ({ apps: s.apps + h.apps, goals: s.goals + h.goals, assists: s.assists + h.assists }), { apps: 0, goals: 0, assists: 0 });
  const cur = save.season?.matches ?? [];
  totals.apps += cur.filter((m) => m.minutes).length;
  totals.goals += cur.reduce((s, m) => s + m.goals, 0);
  totals.assists += cur.reduce((s, m) => s + m.assists, 0);

  return (
    <div className="grid gap-5 lg:grid-cols-[1.2fr_1fr]">
      <div className={cn("rounded-2xl border bg-card p-4 sm:p-5", p.trainingPoints > 0 && "border-primary/60 ring-2 ring-primary/20")}>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 font-heading text-xl font-bold">
            <DumbbellIcon className="size-5 text-primary" aria-hidden /> {t.training.title}
          </h2>
          <PointsBadge n={p.trainingPoints} t={t} />
        </div>
        <TrainingList save={save} t={t} onChange={onChange} />
      </div>

      <div className="grid content-start gap-3">
        <PerMatch save={save} t={t} />
        <div className="rounded-2xl border bg-card p-5">
          <h3 className="mb-3 font-bold">{t.training.careerTotals}</h3>
          <dl className="grid grid-cols-3 gap-2 text-center">
            {[
              [t.dashboard.apps, totals.apps],
              [t.dashboard.goals, totals.goals],
              [t.dashboard.assists, totals.assists],
            ].map(([label, value]) => (
              <div key={String(label)} className="rounded-xl bg-muted/60 p-2">
                <dd className="font-heading text-2xl font-black tabular-nums">{value}</dd>
                <dt className="text-xs text-muted-foreground">{label}</dt>
              </div>
            ))}
          </dl>
        </div>
        <div className="rounded-2xl border bg-card p-5 text-sm">
          <dl className="grid grid-cols-2 gap-y-1.5">
            <dt className="text-muted-foreground">{t.create.position}</dt>
            <dd className="font-medium">{t.positions[p.position]}</dd>
            <dt className="text-muted-foreground">{t.create.foot}</dt>
            <dd className="font-medium">{t.create[p.foot]}</dd>
            <dt className="text-muted-foreground">{t.create.kit}</dt>
            <dd className="font-medium tabular-nums">#{p.kit}</dd>
          </dl>
        </div>
      </div>
    </div>
  );
}
