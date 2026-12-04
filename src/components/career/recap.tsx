"use client";

import type { Locale } from "@/i18n/config";
import { type RecapFact, seasonRecap } from "@/lib/engine/recap";
import type { CareerSave, SeasonSummary, World } from "@/lib/engine/types";
import { cn } from "@/lib/utils";
import { type CareerDict, clubName, fill } from "./helpers";
import { PositionStats, ValueVerdict } from "./v16";

const GRADE_TONE: Record<string, string> = {
  S: "from-amber-300 to-amber-600 text-black",
  A: "from-emerald-400 to-emerald-700 text-white",
  B: "from-sky-400 to-sky-700 text-white",
  C: "from-slate-400 to-slate-600 text-white",
  D: "from-rose-400 to-rose-700 text-white",
};

/**
 * The season in one card: your grade, what you did (big and clear), and what
 * people say — a newspaper headline, the fans, a TV pundit.
 */
export function SeasonReport({ save, summary, world, t, locale }: { save: CareerSave; summary: SeasonSummary; world: World; t: CareerDict; locale: Locale }) {
  const r = t.recap;
  const rec = seasonRecap(save, summary);
  const name = save.player.name.split(" ").at(-1) ?? save.player.name;
  const club = clubName(world, summary.clubId, locale);
  const params = { name, club, goals: summary.goals, assists: summary.assists };
  const fact = (f: RecapFact): [string, string] => {
    switch (f.k) {
      case "trophy":
        return ["🏆", t.trophies[f.trophy]];
      case "goals":
        return ["⚽", fill(r.facts.goals, { n: f.n })];
      case "assists":
        return ["🅰", fill(r.facts.assists, { n: f.n })];
      case "hatTricks":
        return ["🎩", fill(r.facts.hatTricks, { n: f.n })];
      case "best":
        return ["⭐", fill(r.facts.best, { rating: f.rating, club: clubName(world, f.opponentId, locale) })];
      case "rating":
        return [f.to > f.from ? "📈" : "📉", fill(r.facts.rating, { from: f.from, to: f.to })];
      case "caps":
        return ["🌍", fill(r.facts.caps, { n: f.n })];
      case "debut":
        return ["🌟", r.facts.debut];
      case "apps":
        return ["👕", fill(r.facts.apps, { n: f.n })];
      case "stat":
        return ["📊", `${t.pstats.labels[f.id]}: ${f.value}${f.pct ? "%" : ""}`];
    }
  };
  return (
    <section className="animate-rise grid gap-3 overflow-hidden rounded-3xl border bg-card p-4 shadow-sm">
      <div className="flex items-center gap-4">
        <span className={cn("animate-stamp-now grid size-20 shrink-0 place-items-center rounded-2xl bg-gradient-to-br font-heading text-5xl font-black shadow-lg", GRADE_TONE[rec.grade])} aria-label={`${r.grade} ${rec.grade}`}>
          {rec.grade}
        </span>
        <div className="min-w-0">
          <p className="text-xs font-bold tracking-[0.2em] text-muted-foreground uppercase">{r.title}</p>
          <p className="font-heading text-2xl leading-tight font-black">{r.tones[rec.tone]}</p>
        </div>
      </div>

      {/* What you did */}
      <ul className="flex flex-wrap gap-1.5">
        {rec.facts.map((f, i) => {
          const [icon, label] = fact(f);
          return (
            <li key={`${f.k}${i}`} className={cn("animate-pop flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-bold", f.k === "trophy" ? "bg-amber-400 text-black" : "bg-muted")} style={{ animationDelay: `${200 + i * 90}ms` }}>
              <span aria-hidden>{icon}</span> {label}
            </li>
          );
        })}
      </ul>

      {/* Your position's numbers, and what you're worth now */}
      <PositionStats matches={(save.season?.matches ?? []).filter((m) => m.minutes)} pos={save.player.position} t={t} />
      <ValueVerdict save={save} world={world} t={t} locale={locale} />

      {/* What people say */}
      <div className="grid gap-2">
        <figure className="animate-rise rounded-2xl border bg-[#f6f1e7] p-3 text-[#1c1917] dark:bg-[#26221c] dark:text-[#f5efe3]" style={{ animationDelay: "500ms" }}>
          <figcaption className="mb-1 flex items-center justify-between text-[10px] font-bold tracking-[0.2em] uppercase opacity-60">
            <span>📰 {r.paper}</span>
            <span className="tabular-nums">{summary.year + 1}</span>
          </figcaption>
          <blockquote className="font-serif text-xl leading-tight font-black">{fill(r.press[rec.tone][rec.pick.press], params)}</blockquote>
        </figure>
        <figure className="animate-rise flex gap-2.5 rounded-2xl bg-muted/60 p-3" style={{ animationDelay: "650ms" }}>
          <span className="text-2xl" aria-hidden>
            📣
          </span>
          <div>
            <figcaption className="text-xs font-semibold text-muted-foreground">{r.fans}</figcaption>
            <blockquote className="font-semibold">“{fill(r.fanLines[rec.tone][rec.pick.fans], params)}”</blockquote>
          </div>
        </figure>
        <figure className="animate-rise flex gap-2.5 rounded-2xl bg-muted/60 p-3" style={{ animationDelay: "800ms" }}>
          <span className="text-2xl" aria-hidden>
            🎙️
          </span>
          <div>
            <figcaption className="text-xs font-semibold text-muted-foreground">{r.pundit}</figcaption>
            <blockquote className="font-semibold">“{fill(r.punditLines[rec.tone][rec.pick.pundit], params)}”</blockquote>
          </div>
        </figure>
      </div>
    </section>
  );
}
