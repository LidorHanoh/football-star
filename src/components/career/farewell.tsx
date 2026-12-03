"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { createFromPlayer } from "@/lib/engine/manager/career";
import { clubKit } from "@/lib/engine/people";
import { trophyCabinet } from "@/lib/engine/stats";
import { loadManager, storeManager } from "../manager/common";
import type { ScreenProps } from "./career-app";
import { Face } from "./face";
import { fill, teamName } from "./helpers";

const THANKS = ["fans", "family", "club", "team"] as const;
type Thanks = (typeof THANKS)[number];

/**
 * Your last day: the stadium is full, the microphone is yours. Thank the
 * people who got you here, then tell them what comes next — the touchline,
 * or a life away from football.
 */
export function Farewell({ save, world, t, locale, onChange }: ScreenProps) {
  const f = t.farewell;
  const router = useRouter();
  const [thanks, setThanks] = useState<Thanks | null>(null);
  const lastClub = save.contract?.parent?.clubId ?? save.contract?.clubId ?? save.history.at(-1)?.clubId;
  const club = world.clubs.find((c) => c.id === lastClub);
  const kit = club ? clubKit(club) : undefined;
  const trophies = trophyCabinet(save.history).length;
  const goals = save.history.reduce((a, s) => a + s.goals, 0);

  const choose = (path: "manager" | "leave") => {
    const next = { ...save, farewell: { thanks: thanks ?? "fans", path } };
    if (path === "manager") {
      if (loadManager() && !confirm(t.retired.replaceManager)) return;
      storeManager(createFromPlayer(next, world, undefined, thanks ?? undefined));
      onChange(next);
      router.push(`/${locale}/manager-career`);
      return;
    }
    onChange(next);
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-[radial-gradient(circle_at_50%_10%,#1e3a5f_0%,#050b14_70%)] text-white">
      {/* the crowd and the floodlights */}
      <div aria-hidden className="pointer-events-none fixed inset-x-0 top-0 h-32 bg-[radial-gradient(circle,#fbbf24_1px,transparent_1.5px)] [background-size:10px_10px] opacity-20" />
      <div aria-hidden className="pointer-events-none fixed top-6 left-8 size-20 rounded-full bg-white/50 blur-2xl" />
      <div aria-hidden className="pointer-events-none fixed top-6 right-8 size-20 rounded-full bg-white/50 blur-2xl" />
      <div className="relative mx-auto flex min-h-full max-w-lg flex-col justify-center px-4 py-8 text-center">
        <Face seed={save.player.face} kit={kit} number={save.player.kit} className="animate-pop mx-auto size-28 rounded-3xl shadow-2xl ring-4 ring-white/30" />
        <p className="mt-4 text-xs font-black tracking-[0.3em] text-sky-200/80 uppercase">🎤 {f.kicker}</p>
        <h1 className="mt-1 font-heading text-3xl leading-tight font-black">{fill(f.title, { club: club ? teamName(world, club.id, locale, "first", save.player.age) : "" })}</h1>
        <p className="mt-2 text-white/75">{fill(f.text, { n: save.history.length, goals, trophies })}</p>

        {!thanks ? (
          <>
            <p className="mt-6 font-bold">{f.thanksQ}</p>
            <ul className="mt-3 grid gap-2 text-start">
              {THANKS.map((k, i) => (
                <li key={k} className="animate-rise" style={{ animationDelay: `${i * 90}ms` }}>
                  <button type="button" onClick={() => setThanks(k)} className="w-full rounded-2xl bg-white/10 p-3 text-start ring-1 ring-white/15 transition hover:bg-white/15 active:scale-[0.98]">
                    <span className="block font-semibold">“{f.thanks[k]}”</span>
                    <span className="block text-xs text-sky-200/80">{f.thanksHint[k]}</span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <div className="animate-rise mt-6">
            <p className="rounded-2xl bg-white/10 p-3 text-lg font-semibold italic">“{f.thanks[thanks]}”</p>
            <p className="mt-2 text-sm text-white/70">👏 {f.crowd}</p>
            <p className="mt-6 font-bold">{f.nextQ}</p>
            <div className="mt-3 grid gap-2">
              <Button size="lg" className="shine h-auto min-h-14 flex-col gap-0.5 bg-white py-3 text-base font-black text-sky-950 hover:bg-white/90" onClick={() => choose("manager")}>
                📋 {f.manager}
                <span className="text-xs font-semibold text-sky-900/70">{f.managerHint}</span>
              </Button>
              <Button size="lg" variant="outline" className="h-auto min-h-14 flex-col gap-0.5 border-white/40 bg-transparent py-3 text-base font-bold text-white hover:bg-white/10" onClick={() => choose("leave")}>
                👋 {f.leave}
                <span className="text-xs font-normal text-white/70">{f.leaveHint}</span>
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
