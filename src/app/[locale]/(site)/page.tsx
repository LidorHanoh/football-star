import { ArrowLeftIcon, CalendarCheckIcon, ClipboardListIcon } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import heroLogo from "../../../../public/logo.webp";
import { ContinueChip } from "@/components/continue-chip";
import { getDictionary, getLocale } from "@/i18n/get-dictionary";

/**
 * The front door: one screen, no scrolling. A big player-career card (it shows
 * your saved career when there is one), the manager career and the daily
 * challenge underneath as smaller "coming soon" tiles.
 */
export default async function HomePage() {
  const [dict, locale] = await Promise.all([getDictionary(), getLocale()]);
  const t = dict.home;

  return (
    <section data-home className="hero-glow mx-auto flex h-[calc(100dvh-3.5rem-4rem-env(safe-area-inset-bottom))] max-w-xl flex-col justify-center gap-4 overflow-hidden px-4 py-4 md:h-[calc(100dvh-3.5rem)]">
      <div className="flex items-center gap-3">
        <Image src={heroLogo} alt={dict.meta.siteName} priority sizes="96px" className="size-16 shrink-0 drop-shadow-[0_0_24px_color-mix(in_oklch,var(--primary)_45%,transparent)] sm:size-24" />
        <div className="min-w-0">
          <h1 className="text-silver font-heading text-2xl leading-tight font-black text-balance sm:text-4xl">{t.heroTitle}</h1>
          <p className="text-sm text-muted-foreground">{t.tagline}</p>
        </div>
      </div>

      <Link
        href={`/${locale}/player-career`}
        className="group relative flex min-h-0 flex-1 flex-col justify-end overflow-hidden rounded-3xl bg-[radial-gradient(120%_90%_at_80%_0%,#22c55e_0%,#15803d_35%,#052e16_100%)] p-5 text-white shadow-xl transition active:scale-[0.99] md:hover:-translate-y-0.5 md:hover:shadow-2xl"
      >
        {/* pitch lines */}
        <span aria-hidden className="absolute inset-4 rounded-2xl border-2 border-white/15" />
        <span aria-hidden className="absolute top-1/2 left-1/2 size-32 -translate-1/2 rounded-full border-2 border-white/15" />
        <span aria-hidden className="absolute inset-y-4 left-1/2 w-0.5 -translate-x-1/2 bg-white/15" />
        <span aria-hidden className="animate-sweep pointer-events-none absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/15 to-transparent" />
        <span aria-hidden className="animate-float absolute end-6 top-5 text-6xl drop-shadow-lg sm:text-7xl">
          ⚽
        </span>
        <span className="relative grid gap-2">
          <ContinueChip label={t.continueAs} />
          <span className="font-heading text-3xl leading-none font-black sm:text-4xl">{t.playerTitle}</span>
          <span className="max-w-sm text-sm text-white/85">{t.playerShort}</span>
          <span className="mt-1 inline-flex w-fit items-center gap-2 rounded-full bg-white px-5 py-2.5 font-heading text-base font-black text-emerald-900 shadow-lg transition group-hover:gap-3">
            {t.playNow}
            <ArrowLeftIcon className="size-4 ltr:-scale-x-100" aria-hidden />
          </span>
        </span>
      </Link>

      <div className="grid shrink-0 grid-cols-2 gap-3">
        <Link href={`/${locale}/manager-career`} className="flex items-center gap-3 rounded-2xl border bg-card p-3 transition hover:border-primary/50">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-sky-500/15">
            <ClipboardListIcon className="size-5 text-sky-500" aria-hidden />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-sm font-bold">{t.managerTitle}</span>
            <span className="block truncate text-xs font-semibold text-sky-500">{dict.manager.intro.title}</span>
          </span>
        </Link>
        <div className="flex items-center gap-3 rounded-2xl border border-dashed p-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-amber-500/15">
            <CalendarCheckIcon className="size-5 text-amber-500" aria-hidden />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-sm font-bold">{t.dailyTitle}</span>
            <span className="block text-xs text-muted-foreground">{t.comingSoon}</span>
          </span>
        </div>
      </div>
    </section>
  );
}
