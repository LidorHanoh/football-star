"use client";

import { ArrowLeftIcon, ArrowRightIcon, MenuIcon, RotateCcwIcon, ShieldIcon, XIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { getDir, type Locale } from "@/i18n/config";
import { createCareer, startOffers, type NewPlayerInput } from "@/lib/engine/career";
import { clubKit } from "@/lib/engine/people";
import type { CareerSave, World } from "@/lib/engine/types";
import { cn } from "@/lib/utils";
import { AdminPanel, useAdmin } from "./admin";
import { AgentPicker } from "./agent-picker";
import { ContractScreen } from "./contract-screen";
import { CreatePlayer } from "./create-player";
import { Crest } from "./crest";
import { Dashboard } from "./dashboard";
import { Face } from "./face";
import { type CareerDict, loadCareer, storeCareer } from "./helpers";
import { OffersScreen } from "./offers";
import { RetiredScreen } from "./retired";
import { CareerErrorBoundary } from "./error-boundary";
import { careerWorld } from "@/lib/engine/manager/leagues";
import { SeasonEnd } from "./season-end";

type Screen = "intro" | "create" | "career";

const subscribe = () => () => {};

/**
 * Player Career runs full-screen without the site's menus. One career at a
 * time: if you have one, the page opens straight into it.
 */
export function CareerApp({ world, t, locale }: { world: World; t: CareerDict; locale: Locale }) {
  // localStorage only exists in the browser: render after hydration.
  const hydrated = useSyncExternalStore(subscribe, () => true, () => false);
  const [save, setSave] = useState<CareerSave | null>(null);
  const [screen, setScreen] = useState<Screen>("intro");
  const [menu, setMenu] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const admin = useAdmin();

  useEffect(() => {
    if (!hydrated) return;
    const s = loadCareer();
    /* eslint-disable react-hooks/set-state-in-effect -- one-time load from device storage */
    setSave(s);
    setScreen(s ? "career" : "intro");
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [hydrated]);

  const view = `${screen}:${save?.phase}:${!!save?.signed}`;
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [view]);

  function update(next: CareerSave) {
    const stamped = { ...next, updatedAt: new Date().toISOString() };
    storeCareer(stamped);
    setSave(stamped);
  }

  function newCareer() {
    if (save && !confirm(t.menu.newConfirm)) return;
    storeCareer(null);
    setSave(null);
    setMenu(false);
    setScreen("create");
  }

  const BackIcon = getDir(locale) === "rtl" ? ArrowRightIcon : ArrowLeftIcon;
  const active = screen === "career" ? save : null;

  let body: React.ReactNode = null;
  if (!hydrated) body = null;
  else if (screen === "create") {
    body = (
      <CreatePlayer
        t={t}
        locale={locale}
        onDone={(input: NewPlayerInput) => {
          const s = startOffers(createCareer(input), world);
          update(s);
          setScreen("career");
        }}
      />
    );
  } else if (active) {
    // Clubs get stronger or weaker with what they bought and sold.
    const props = { save: active, world: careerWorld(world, { world: active.world }), t, locale, onChange: update };
    body = active.signed ? (
      <ContractScreen save={active} world={world} t={t} locale={locale} onDone={() => update({ ...active, signed: undefined })} />
    ) : active.phase === "offers" ? (
      <OffersScreen {...props} />
    ) : active.phase === "agent" ? (
      <AgentPicker {...props} />
    ) : active.phase === "season-end" ? (
      <SeasonEnd {...props} />
    ) : active.phase === "retired" ? (
      <RetiredScreen {...props} onNew={newCareer} />
    ) : (
      <Dashboard key={active.id} {...props} />
    );
  } else {
    body = <Intro t={t} onStart={() => setScreen("create")} />;
  }

  const club = active?.contract ? world.clubs.find((c) => c.id === active.contract!.clubId) : undefined;

  return (
    <div className="flex min-h-dvh flex-col overflow-x-clip bg-[radial-gradient(120%_60%_at_50%_0%,color-mix(in_oklch,var(--primary)_14%,transparent)_0%,transparent_70%)]">
      <header className="sticky top-0 z-40 border-b bg-background/85 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-2 px-2 pt-[env(safe-area-inset-top)] sm:px-4">
          {screen === "create" ? (
            <Button variant="ghost" size="sm" onClick={() => setScreen(save ? "career" : "intro")} className="gap-1.5">
              <BackIcon aria-hidden /> {t.back}
            </Button>
          ) : (
            <Link href={`/${locale}`} className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "gap-1.5")}>
              <BackIcon aria-hidden /> {t.exit}
            </Link>
          )}
          <p className="min-w-0 flex-1 truncate text-center font-heading font-extrabold">{active ? active.player.name : t.title}</p>
          {active ? (
            <span className="flex items-center gap-1.5">
              {club && <Crest club={club} className="size-7" />}
              <Face seed={active.player.face} kit={club ? clubKit(club) : undefined} className="size-9 overflow-hidden rounded-full" />
              <Button variant="ghost" size="icon" aria-label={t.menu.title} onClick={() => setMenu(true)}>
                <MenuIcon aria-hidden />
              </Button>
            </span>
          ) : (
            <span className="w-16" />
          )}
        </div>
      </header>
      <main key={`${screen}-${save?.id}-${save?.phase}-${!!save?.signed}`} className="animate-fade flex-1">
        <CareerErrorBoundary title={t.crash.title} text={t.crash.text} again={t.crash.again} resetKey={view}>
          {body}
        </CareerErrorBoundary>
      </main>

      {menu && active && (
        <div className="fixed inset-0 z-50 flex items-start justify-end p-2 pt-[calc(env(safe-area-inset-top)+3.75rem)]" role="dialog" aria-modal="true" aria-label={t.menu.title}>
          <button type="button" aria-label={t.close} className="absolute inset-0 bg-black/40" onClick={() => setMenu(false)} />
          <div className="animate-pop relative grid w-64 gap-1 rounded-2xl border bg-card p-2 shadow-2xl">
            <div className="flex items-center justify-between px-2 py-1">
              <p className="text-sm font-bold">{t.menu.title}</p>
              <button type="button" onClick={() => setMenu(false)} aria-label={t.close} className="grid size-8 place-items-center rounded-full hover:bg-muted">
                <XIcon className="size-4" aria-hidden />
              </button>
            </div>
            <button type="button" onClick={newCareer} className="flex items-center gap-2 rounded-xl px-3 py-2.5 text-start text-sm font-semibold hover:bg-muted">
              <RotateCcwIcon className="size-4 text-rose-500" aria-hidden /> {t.menu.newCareer}
            </button>
            {admin && (
              <button
                type="button"
                onClick={() => {
                  setMenu(false);
                  setAdminOpen(true);
                }}
                className="flex items-center gap-2 rounded-xl px-3 py-2.5 text-start text-sm font-semibold hover:bg-muted"
              >
                <ShieldIcon className="size-4 text-amber-500" aria-hidden /> {t.admin.title}
              </button>
            )}
            <p className="px-3 pt-1 pb-1 text-[11px] text-muted-foreground">{t.savedOnDevice}</p>
          </div>
        </div>
      )}
      {adminOpen && active && <AdminPanel save={active} t={t} onChange={update} onClose={() => setAdminOpen(false)} />}
    </div>
  );
}

/** No career yet: one screen, one button. */
function Intro({ t, onStart }: { t: CareerDict; onStart: () => void }) {
  const it = t.intro;
  return (
    <section className="relative mx-auto flex min-h-[calc(100dvh-3.5rem)] max-w-lg flex-col items-center justify-center gap-6 overflow-hidden px-5 py-8 text-center">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-10 mx-auto size-72 rounded-full bg-primary/25 blur-3xl" />
      <div className="relative">
        <span className="animate-float block text-7xl" aria-hidden>
          ⚽
        </span>
      </div>
      <div className="relative grid gap-2">
        <h1 className="font-heading text-4xl leading-tight font-black text-balance">{it.title}</h1>
        <p className="text-lg text-muted-foreground text-pretty">{it.text}</p>
      </div>
      <ul className="relative grid w-full grid-cols-3 gap-2 text-xs font-semibold">
        {[
          ["🇮🇱", it.step1],
          ["✍️", it.step2],
          ["🏆", it.step3],
        ].map(([icon, label], i) => (
          <li key={label} className="animate-rise flex flex-col items-center gap-1 rounded-2xl border bg-card/80 p-3 backdrop-blur" style={{ animationDelay: `${100 + i * 90}ms` }}>
            <span className="text-2xl" aria-hidden>
              {icon}
            </span>
            {label}
          </li>
        ))}
      </ul>
      <Button size="lg" className="shine relative h-14 w-full text-lg font-black" onClick={onStart}>
        {t.newCareer}
      </Button>
    </section>
  );
}

export interface ScreenProps {
  save: CareerSave;
  world: World;
  t: CareerDict;
  locale: Locale;
  onChange: (save: CareerSave) => void;
}
