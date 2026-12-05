"use client";

import { XIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { Locale } from "@/i18n/config";
import { trophyCabinet } from "@/lib/engine/stats";
import type { CareerSave, Trophy, World } from "@/lib/engine/types";
import { cn } from "@/lib/utils";
import { Crest } from "./crest";
import { type CareerDict, fill, localized } from "./helpers";
import { CountryFlag } from "./region-picker";
import { CareerLocker } from "./records";
import { TrophyArt } from "./trophy";

const seasonLabel = (y: number) => `${y}/${String((y + 1) % 100).padStart(2, "0")}`;

/** Plate colours: every competition has its own, so trophies read at a glance. */
const PLATE: Partial<Record<Trophy, string>> = {
  league: "from-emerald-600 to-emerald-800",
  cup: "from-amber-500 to-amber-700",
  cl: "from-blue-700 to-indigo-900",
  el: "from-orange-500 to-orange-700",
  wc: "from-yellow-500 to-amber-700",
  euro: "from-sky-600 to-blue-800",
  copa: "from-cyan-600 to-teal-800",
  youthCup: "from-lime-600 to-green-800",
  goldenBoot: "from-yellow-400 to-amber-600",
  playmaker: "from-violet-600 to-purple-800",
  playerOfSeason: "from-fuchsia-600 to-pink-800",
  goldenGlove: "from-teal-500 to-teal-700",
  wall: "from-slate-600 to-slate-800",
  ballonDor: "from-yellow-500 to-amber-800",
};

interface Won {
  trophy: Trophy;
  year: number;
  clubId: string;
}

/** The exact name of what you won: "ליגת העל", "גביע המדינה", "Champions League", "Euro 2028"… */
function useTrophyName(world: World, t: CareerDict, locale: Locale) {
  return (w: Won) => {
    const club = world.clubs.find((c) => c.id === w.clubId);
    const league = world.leagues.find((l) => l.key === club?.leagueKey);
    if (w.trophy === "league" && league) return localized(league.name, locale);
    if (w.trophy === "cup" && league) return (t.cupNames as Record<string, string>)[league.country] ?? t.trophies.cup;
    return t.trophies[w.trophy];
  };
}

function Plate({ w, save, world, name, years, count }: { w: Won; save: CareerSave; world: World; name: string; years: string; count?: number }) {
  const club = world.clubs.find((c) => c.id === w.clubId);
  const country = ["wc", "euro", "copa"].includes(w.trophy) ? save.player.nationality : world.leagues.find((l) => l.key === club?.leagueKey)?.country;
  return (
    <span className={cn("relative mt-1 flex w-full flex-col items-center rounded-md bg-gradient-to-b px-1.5 py-1 text-center text-white shadow-md ring-1 ring-black/20", PLATE[w.trophy] ?? "from-stone-600 to-stone-800")}>
      <span className="flex max-w-full items-center gap-1">
        {w.trophy === "cl" ? <span aria-hidden>⭐</span> : w.trophy === "el" ? <span aria-hidden>🟠</span> : country ? <CountryFlag country={country} className="h-2.5 w-3.5 rounded-[2px]" /> : null}
        <span className="truncate text-[11px] leading-tight font-black">{name}</span>
      </span>
      <span className="text-[9px] text-white/75 tabular-nums">{years}</span>
      {count && count > 1 ? <span className="absolute -end-2 -top-3 rounded-full bg-amber-400 px-1.5 text-xs font-black text-black shadow ring-2 ring-[#2a180c]">×{count}</span> : null}
    </span>
  );
}

/**
 * Your trophy cabinet: closed wooden doors with a gold plaque. Open it and the
 * doors swing out, the shelves light up and the trophies appear one by one.
 * With a big collection you can bring them all out onto the pitch.
 */
export function TrophyRoom({ save, world, t, locale }: { save: CareerSave; world: World; t: CareerDict; locale: Locale }) {
  const h = t.history;
  const all: Won[] = trophyCabinet(save.history);
  const nameOf = useTrophyName(world, t, locale);
  const [open, setOpen] = useState(false);
  const [pitch, setPitch] = useState(false);
  const [detail, setDetail] = useState<{ w: Won; years: number[] } | null>(null);

  // One slot per competition (×N when won again), in the order first won.
  const groups = new Map<string, { w: Won; years: number[] }>();
  for (const w of all) {
    const key = `${w.trophy}:${nameOf(w)}`;
    const g = groups.get(key);
    if (g) g.years.push(w.year);
    else groups.set(key, { w, years: [w.year] });
  }
  const slots = [...groups.values()];
  const shelves: (typeof slots)[] = [];
  for (let i = 0; i < Math.max(slots.length, 1); i += 4) shelves.push(slots.slice(i, i + 4));

  return (
    <section className="overflow-hidden rounded-3xl border bg-card">
      <div className="flex items-center justify-between gap-2 px-4 pt-4">
        <h2 className="font-heading text-xl font-bold">🏆 {h.cabinet}</h2>
        {all.length > 0 && <span className="rounded-full bg-amber-400/20 px-2.5 py-0.5 text-sm font-bold text-amber-600 tabular-nums dark:text-amber-300">{fill(h.count, { n: all.length })}</span>}
      </div>

      <div className="p-4">
        {/* The cabinet */}
        <div className="relative mx-auto max-w-md rounded-t-2xl bg-gradient-to-b from-[#5b3519] to-[#2a180c] p-2.5 pb-0 shadow-[inset_0_0_30px_rgba(0,0,0,0.6)]">
          <span aria-hidden className="absolute inset-x-6 -top-2 h-3 rounded-t-lg bg-gradient-to-b from-[#7a4a26] to-[#5b3519]" />
          {/* inside: glass shelves, warm light */}
          <div className="relative min-h-56 overflow-hidden rounded-t-lg bg-[radial-gradient(120%_70%_at_50%_0%,#7c5a2c_0%,#2b1a0b_70%)]">
            <span aria-hidden className={cn("absolute inset-x-10 top-0 h-24 rounded-full bg-amber-200/30 blur-2xl transition-opacity duration-1000", open ? "opacity-100" : "opacity-0")} />
            {all.length === 0 ? (
              <div className="grid min-h-56 place-items-center p-6 text-center">
                <div>
                  <TrophyArt kind="league" className="mx-auto h-20 opacity-25 grayscale" />
                  <p className="mt-2 text-sm text-amber-100/70">{h.emptyCabinet}</p>
                </div>
              </div>
            ) : (
              <div className="grid gap-0 px-2 pt-4">
                {shelves.map((row, r) => (
                  <div key={r}>
                    <ul className="grid grid-cols-4 items-end gap-2 px-1">
                      {row.map((g, i) => (
                        <li key={`${g.w.trophy}${g.w.year}`} className={cn("flex flex-col items-center", open ? "animate-trophy-in" : "opacity-0")} style={{ animationDelay: `${900 + (r * 4 + i) * 140}ms` }}>
                          <button type="button" disabled={!open} onClick={() => setDetail(g)} className="flex w-full flex-col items-center rounded-lg transition hover:scale-105 focus-visible:ring-2 focus-visible:ring-amber-300 active:scale-95" aria-label={`${nameOf(g.w)} · ${g.years.map(seasonLabel).join(", ")}`}>
                          <TrophyArt kind={g.w.trophy} className="h-16 drop-shadow-[0_8px_10px_rgba(0,0,0,0.6)] sm:h-20" title={nameOf(g.w)} />
                          <Plate w={g.w} save={save} world={world} name={nameOf(g.w)} years={g.years.length > 2 ? `${seasonLabel(g.years[0])} – ${seasonLabel(g.years.at(-1)!)}` : g.years.map(seasonLabel).join(" · ")} count={g.years.length} />
                          </button>
                        </li>
                      ))}
                    </ul>
                    {/* glass shelf */}
                    <div aria-hidden className="mt-2 mb-4 h-2 rounded-sm bg-gradient-to-b from-white/35 to-white/5 shadow-[0_6px_10px_rgba(0,0,0,0.5)]" />
                  </div>
                ))}
              </div>
            )}
            {/* doors */}
            <div aria-hidden className={cn("pointer-events-none absolute inset-0 grid grid-cols-2", !open && "z-10")}>
              <span className={cn("relative border-e border-black/40 [backface-visibility:hidden] bg-[repeating-linear-gradient(90deg,#6b3f1f_0_14px,#5e3619_14px_28px)] shadow-[inset_0_0_20px_rgba(0,0,0,0.5)]", open && "animate-door-l")}>
                <span className="absolute inset-3 rounded-md border-2 border-[#8a5a2e]/60" />
                <span className="absolute end-2 top-1/2 h-10 w-1.5 -translate-y-1/2 rounded-full bg-gradient-to-b from-amber-200 to-amber-600 shadow" />
              </span>
              <span className={cn("relative border-s border-black/40 [backface-visibility:hidden] bg-[repeating-linear-gradient(90deg,#6b3f1f_0_14px,#5e3619_14px_28px)] shadow-[inset_0_0_20px_rgba(0,0,0,0.5)]", open && "animate-door-r")}>
                <span className="absolute inset-3 rounded-md border-2 border-[#8a5a2e]/60" />
                <span className="absolute start-2 top-1/2 h-10 w-1.5 -translate-y-1/2 rounded-full bg-gradient-to-b from-amber-200 to-amber-600 shadow" />
              </span>
            </div>
            {!open && (
              <button type="button" onClick={() => setOpen(true)} className="absolute inset-0 z-20 grid place-items-center">
                <span className="rounded-lg border-2 border-amber-300/80 bg-gradient-to-b from-amber-300 to-amber-600 px-4 py-2 font-heading text-sm font-black text-amber-950 shadow-xl">
                  🔑 {all.length ? fill(h.openCabinet, { n: all.length }) : h.openEmpty}
                </span>
              </button>
            )}
          </div>
          <div aria-hidden className="mx-[-0.625rem] h-4 rounded-b-md bg-gradient-to-b from-[#7a4a26] to-[#3b2414]" />
        </div>
        {open && all.length >= 5 && (
          <Button size="lg" className="mx-auto mt-4 flex h-12 bg-emerald-600 text-white hover:bg-emerald-700" onClick={() => setPitch(true)}>
            🏟️ {h.toPitch}
          </Button>
        )}
      </div>
      <CareerLocker save={save} t={t} world={world} />
      {pitch && <TrophyPitch all={all} save={save} world={world} t={t} nameOf={nameOf} onClose={() => setPitch(false)} />}
      {detail && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur-sm" onClick={() => setDetail(null)}>
          <div className="animate-pop relative w-full max-w-sm overflow-hidden rounded-3xl bg-gradient-to-b from-[#3b2412] to-[#140b04] p-5 text-center text-white shadow-2xl ring-1 ring-amber-300/30" onClick={(e) => e.stopPropagation()}>
            <span aria-hidden className="absolute inset-x-16 top-4 h-28 rounded-full bg-amber-300/25 blur-2xl" />
            <TrophyArt kind={detail.w.trophy} className="relative mx-auto h-32 drop-shadow-[0_12px_14px_rgba(0,0,0,0.7)]" />
            <p className="mt-3 text-xs font-bold tracking-[0.2em] text-amber-200/80 uppercase">{t.trophies[detail.w.trophy]}</p>
            <p className="font-heading text-2xl font-black">{nameOf(detail.w)}</p>
            {detail.years.length > 1 && <p className="mt-1 text-sm font-bold text-amber-300">×{detail.years.length}</p>}
            <ul className="mt-4 grid gap-1.5 text-start">
              {all
                .filter((x) => x.trophy === detail.w.trophy && nameOf(x) === nameOf(detail.w))
                .map((x) => {
                  const club = world.clubs.find((c) => c.id === x.clubId);
                  return (
                    <li key={`${x.year}${x.clubId}`} className="flex items-center gap-2 rounded-xl bg-white/10 px-3 py-2">
                      <span className="font-heading font-black tabular-nums">{seasonLabel(x.year)}</span>
                      <span className="ms-auto flex min-w-0 items-center gap-1.5 text-sm">
                        <span className="truncate">{club ? localized(club.name, locale) : save.player.nationality}</span>
                        {club && <Crest club={club} className="size-5 shrink-0" />}
                      </span>
                    </li>
                  );
                })}
            </ul>
            <Button className="relative mt-4 h-11 w-full bg-white text-black hover:bg-white/90" onClick={() => setDetail(null)} autoFocus>
              {t.close}
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}

/** Every trophy laid out on the pitch under the floodlights, one after another. */
function TrophyPitch({ all, save, world, t, nameOf, onClose }: { all: Won[]; save: CareerSave; world: World; t: CareerDict; nameOf: (w: Won) => string; onClose: () => void }) {
  const cols = all.length > 16 ? 5 : all.length > 9 ? 4 : 3;
  return (
    <div role="dialog" aria-modal="true" aria-label={t.history.toPitch} className="fixed inset-0 z-50 overflow-y-auto bg-[#04140a] text-white">
      {/* stands, floodlights, grass */}
      <div aria-hidden className="pointer-events-none fixed inset-x-0 top-0 h-28 bg-[repeating-linear-gradient(90deg,#0f172a_0_6px,#1e293b_6px_12px)] opacity-80" />
      <div aria-hidden className="pointer-events-none fixed top-4 left-6 size-24 rounded-full bg-white/40 blur-2xl" />
      <div aria-hidden className="pointer-events-none fixed top-4 right-6 size-24 rounded-full bg-white/40 blur-2xl" />
      <div className="relative mx-auto mt-24 min-h-[calc(100dvh-6rem)] max-w-3xl rounded-t-[2rem] bg-[repeating-linear-gradient(0deg,#15803d_0_48px,#166534_48px_96px)] px-3 pt-6 pb-24 shadow-[0_-20px_60px_rgba(0,0,0,0.6)]">
        <div aria-hidden className="pointer-events-none absolute inset-x-6 top-6 bottom-6 rounded-xl border-2 border-white/30" />
        <div aria-hidden className="pointer-events-none absolute top-1/2 left-1/2 size-40 -translate-1/2 rounded-full border-2 border-white/30" />
        <p className="relative mb-4 text-center font-heading text-2xl font-black drop-shadow">{fill(t.history.pitchTitle, { n: all.length, name: save.player.name })}</p>
        <ul className="relative grid gap-x-2 gap-y-5" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
          {all.map((w, i) => (
            <li key={`${w.trophy}${w.year}${i}`} className="animate-trophy-in flex flex-col items-center" style={{ animationDelay: `${200 + i * 160}ms` }}>
              <span aria-hidden className="absolute h-3 w-14 translate-y-16 rounded-full bg-black/40 blur-sm" />
              <TrophyArt kind={w.trophy} className="h-20 drop-shadow-[0_10px_12px_rgba(0,0,0,0.7)] sm:h-24" title={nameOf(w)} />
              <Plate w={w} save={save} world={world} name={nameOf(w)} years={seasonLabel(w.year)} />
            </li>
          ))}
        </ul>
      </div>
      <div className="fixed inset-x-0 bottom-0 flex justify-center bg-gradient-to-t from-black/80 to-transparent p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <Button size="lg" className="h-12 bg-white px-8 text-black hover:bg-white/90" onClick={onClose}>
          <XIcon aria-hidden /> {t.close}
        </Button>
      </div>
    </div>
  );
}
