"use client";

import { leagueWorld } from "@/lib/engine/manager/leagues";
import { ArrowLeftIcon, ArrowRightIcon, MenuIcon, RotateCcwIcon, XIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import type { Locale } from "@/i18n/config";
import { getDir } from "@/i18n/config";
import type { ManagerSave } from "@/lib/engine/manager/types";
import type { World } from "@/lib/engine/types";
import { cn } from "@/lib/utils";
import { Crest } from "../career/crest";
import { Face } from "../career/face";
import { type CareerDict, loadManager, type ManagerDict, storeManager } from "./common";
import { CreateManager } from "./create-manager";
import { ManagerDashboard } from "./dashboard";
import { CareerOver, JobOffers } from "./job-offers";
import { SeasonReview } from "./season-review";

export interface MScreenProps {
  save: ManagerSave;
  world: World;
  t: ManagerDict;
  c: CareerDict;
  locale: Locale;
  onChange: (s: ManagerSave) => void;
}

const subscribe = () => () => {};

/** The manager career: one save, straight in. */
export function ManagerApp({ world: baseWorld, t, c, locale }: { world: World; t: ManagerDict; c: CareerDict; locale: Locale }) {
  const hydrated = useSyncExternalStore(subscribe, () => true, () => false);
  const [save, setSave] = useState<ManagerSave | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [creating, setCreating] = useState(false);
  const [menu, setMenu] = useState(false);
  useEffect(() => {
    if (!hydrated || loaded) return;
    // Read the device save once, after hydration (localStorage is browser-only).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSave(loadManager());
    setLoaded(true);
  }, [hydrated, loaded]);

  const update = (s: ManagerSave | null) => {
    setSave(s);
    storeManager(s);
  };
  const newCareer = () => {
    if (save && !confirm(t.menu.newConfirm)) return;
    update(null);
    setMenu(false);
    setCreating(true);
  };
  // This career's leagues (clubs promoted and relegated along the way).
  const world = leagueWorld(baseWorld, save?.moves);
  const BackIcon = getDir(locale) === "rtl" ? ArrowRightIcon : ArrowLeftIcon;
  const club = save?.clubId ? world.clubs.find((x) => x.id === save.clubId) : undefined;
  const props = save ? { save, world, t, c, locale, onChange: update } : null;

  let body: React.ReactNode = null;
  if (!loaded) body = null;
  else if (creating || !save) {
    body = creating ? (
      <CreateManager
        t={t}
        world={world}
        onDone={(s) => {
          update(s);
          setCreating(false);
        }}
      />
    ) : (
      <Intro t={t} onStart={() => setCreating(true)} />
    );
  } else if (props) {
    body =
      save.phase === "offers" || save.phase === "sacked" ? (
        <JobOffers {...props} />
      ) : save.phase === "finished" ? (
        <CareerOver {...props} onNew={newCareer} />
      ) : save.phase === "season-end" ? (
        <SeasonReview {...props} />
      ) : (
        <ManagerDashboard key={save.clubId} {...props} />
      );
  }

  return (
    <div className="flex min-h-dvh flex-col overflow-x-clip bg-[radial-gradient(120%_60%_at_50%_0%,color-mix(in_oklch,#0ea5e9_14%,transparent)_0%,transparent_70%)]">
      <header className="sticky top-0 z-40 border-b bg-background/85 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-2 px-2 pt-[env(safe-area-inset-top)] sm:px-4">
          {creating && save === null ? (
            <Button variant="ghost" size="sm" onClick={() => setCreating(false)} className="gap-1.5">
              <BackIcon aria-hidden /> {c.back}
            </Button>
          ) : (
            <Link href={`/${locale}`} className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "gap-1.5")}>
              <BackIcon aria-hidden /> {c.exit}
            </Link>
          )}
          <p className="min-w-0 flex-1 truncate text-center font-heading font-extrabold">{save && !creating ? save.manager.name : t.title}</p>
          {save && !creating ? (
            <span className="flex items-center gap-1.5">
              {club && <Crest club={club} className="size-7" />}
              <Face seed={save.manager.face} kind={save.manager.playerFace ? "player" : "manager"} className="size-9 overflow-hidden rounded-full" />
              <Button variant="ghost" size="icon" aria-label={c.menu.title} onClick={() => setMenu(true)}>
                <MenuIcon aria-hidden />
              </Button>
            </span>
          ) : (
            <span className="w-16" />
          )}
        </div>
      </header>
      <main key={`${save?.id}-${save?.phase}-${save?.clubId}-${creating}`} className="animate-fade flex-1">
        {body}
      </main>
      {menu && (
        <div className="fixed inset-0 z-50 flex items-start justify-end p-2 pt-[calc(env(safe-area-inset-top)+3.75rem)]" role="dialog" aria-modal="true" aria-label={c.menu.title}>
          <button type="button" aria-label={c.close} className="absolute inset-0 bg-black/40" onClick={() => setMenu(false)} />
          <div className="animate-pop relative grid w-64 gap-1 rounded-2xl border bg-card p-2 shadow-2xl">
            <div className="flex items-center justify-between px-2 py-1">
              <p className="text-sm font-bold">{c.menu.title}</p>
              <button type="button" onClick={() => setMenu(false)} aria-label={c.close} className="grid size-8 place-items-center rounded-full hover:bg-muted">
                <XIcon className="size-4" aria-hidden />
              </button>
            </div>
            <button type="button" onClick={newCareer} className="flex items-center gap-2 rounded-xl px-3 py-2.5 text-start text-sm font-semibold hover:bg-muted">
              <RotateCcwIcon className="size-4 text-rose-500" aria-hidden /> {c.menu.newCareer}
            </button>
            <p className="px-3 pt-1 pb-1 text-[11px] text-muted-foreground">{c.savedOnDevice}</p>
          </div>
        </div>
      )}
    </div>
  );
}

function Intro({ t, onStart }: { t: ManagerDict; onStart: () => void }) {
  const it = t.intro;
  return (
    <section className="mx-auto flex min-h-[calc(100dvh-3.5rem)] max-w-lg flex-col justify-center gap-6 px-4 py-6 text-center">
      <div className="animate-float mx-auto text-7xl" aria-hidden>
        📋
      </div>
      <div>
        <h1 className="font-heading text-4xl leading-tight font-black">{it.title}</h1>
        <p className="mt-2 text-muted-foreground">{it.text}</p>
      </div>
      <ol className="grid gap-2 text-start">
        {[it.step1, it.step2, it.step3].map((s, i) => (
          <li key={s} className="animate-rise flex items-center gap-3 rounded-2xl border bg-card p-3" style={{ animationDelay: `${i * 90}ms` }}>
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-sky-600 font-heading font-black text-white">{i + 1}</span>
            <span className="font-bold">{s}</span>
          </li>
        ))}
      </ol>
      <Button size="lg" className="shine h-14 bg-sky-600 text-lg font-black text-white hover:bg-sky-700" onClick={onStart}>
        {it.go}
      </Button>
    </section>
  );
}
