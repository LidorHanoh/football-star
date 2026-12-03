"use client";

import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { createFromPlayer } from "@/lib/engine/manager/career";
import { loadManager, storeManager } from "../manager/common";
import { trophyCabinet } from "@/lib/engine/stats";
import type { ScreenProps } from "./career-app";
import { Crest } from "./crest";
import { Face } from "./face";
import { Farewell } from "./farewell";
import { fill, money, teamName } from "./helpers";
import { TrophyRoom } from "./trophy-room";

/** The end: the whole career on one page — and what it was worth. */
export function RetiredScreen(props: ScreenProps & { onNew: () => void }) {
  // First the goodbye: a speech, and where you go from here.
  if (!props.save.farewell) return <Farewell {...props} />;
  return <Retired {...props} />;
}

function Retired({ save, world, t, locale, onNew }: ScreenProps & { onNew: () => void }) {
  const r = t.retired;
  const router = useRouter();
  const toManager = () => {
    if (loadManager() && !confirm(r.replaceManager)) return;
    storeManager(createFromPlayer(save, world, undefined, save.farewell?.thanks));
    router.push(`/${locale}/manager-career`);
  };
  const h = save.history;
  const sum = (f: (s: (typeof h)[number]) => number) => h.reduce((a, s) => a + f(s), 0);
  const apps = sum((s) => s.apps);
  const goals = sum((s) => s.goals);
  const assists = sum((s) => s.assists);
  const caps = sum((s) => s.intl?.caps ?? 0);
  const peak = Math.max(save.player.rating, ...h.map((s) => s.ratingEnd));
  // All-time earnings: the wallet counts every payday; fall back to the season summaries on old saves.
  const earned = Math.max(save.wallet?.earned ?? 0, sum((s) => s.earned ?? 0));
  const clubs = [...new Set(h.map((s) => s.clubId))];
  const trophies = trophyCabinet(h).length;
  const stats: [string, string | number][] = [
    [r.seasons, h.length],
    [r.apps, apps],
    [r.goals, goals],
    [r.assists, assists],
    [r.caps, caps],
    [r.peak, peak],
  ];

  return (
    <section className="mx-auto grid max-w-3xl gap-5 px-3 py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-4">
      <div className="relative overflow-hidden rounded-3xl bg-[radial-gradient(circle_at_50%_0%,#78350f_0%,#0b1220_75%)] p-6 text-center text-white shadow-xl">
        <Face seed={save.player.face} number={save.player.kit} className="animate-pop mx-auto size-28 rounded-3xl ring-4 ring-amber-300/70" />
        <p className="mt-3 text-xs font-bold tracking-[0.25em] text-amber-200/80 uppercase">{r.kicker}</p>
        <h1 className="font-heading text-3xl font-black">{save.player.name}</h1>
        {save.player.intlName && <p className="text-sm font-bold text-white/70" dir="ltr">{save.player.intlName}</p>}
        <p className="mt-2 text-white/80">{fill(r.text, { age: save.player.age, n: h.length, trophies })}</p>
        <div className="mt-5 rounded-2xl bg-white/10 p-4">
          <p className="text-xs font-bold tracking-wider text-amber-200 uppercase">💰 {r.earned}</p>
          <p className="animate-pop font-heading text-4xl font-black tabular-nums">{money(earned, locale)}</p>
        </div>
      </div>

      <dl className="grid grid-cols-3 gap-2">
        {stats.map(([k, v], i) => (
          <div key={k} className="animate-rise rounded-2xl border bg-card p-3 text-center" style={{ animationDelay: `${i * 80}ms` }}>
            <dd className="font-heading text-2xl font-black tabular-nums">{v}</dd>
            <dt className="text-xs text-muted-foreground">{k}</dt>
          </div>
        ))}
      </dl>

      {clubs.length > 0 && (
        <div className="rounded-3xl border bg-card p-4">
          <h2 className="mb-3 font-heading text-lg font-bold">{r.clubs}</h2>
          <ul className="flex flex-wrap gap-2">
            {clubs.map((id) => {
              const club = world.clubs.find((c) => c.id === id);
              return (
                <li key={id} className="flex items-center gap-2 rounded-full bg-muted py-1 ps-1 pe-3 text-sm font-semibold">
                  {club && <Crest club={club} className="size-7" />}
                  {teamName(world, id, locale, "first", save.player.age)}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <TrophyRoom save={save} world={world} t={t} locale={locale} />

      <div className="grid gap-2 rounded-3xl bg-gradient-to-br from-sky-600 to-sky-900 p-4 text-center text-white shadow-lg">
        <p className="text-sm text-white/85">📋 {save.farewell?.path === "leave" ? r.changedMind : r.asManagerText}</p>
        <Button size="lg" className="shine h-14 bg-white text-lg font-black text-sky-900 hover:bg-white/90" onClick={toManager}>
          {r.asManager}
        </Button>
      </div>
      <Button size="lg" variant="outline" className="h-12 font-bold" onClick={onNew}>
        {r.newCareer}
      </Button>
    </section>
  );
}
