"use client";

import { hash } from "@/lib/engine/people";
import { seasonFire } from "@/lib/engine/fire";
import { hypeLevel, hypeQuote, hypeTone, type HypeLevel } from "@/lib/engine/hype";
import type { CareerSave } from "@/lib/engine/types";
import { cn } from "@/lib/utils";
import { Face } from "./face";
import { type CareerDict, fill } from "./helpers";

const TONE: Record<HypeLevel, string> = {
  unknown: "from-slate-500/15 border-slate-400/30",
  hopeful: "from-sky-500/15 border-sky-400/30",
  talent: "from-emerald-500/15 border-emerald-400/40",
  special: "from-amber-400/20 border-amber-400/50",
  generational: "from-fuchsia-500/20 border-fuchsia-400/60",
};
const ICON: Record<HypeLevel, string> = { unknown: "🤷", hopeful: "🌱", talent: "⭐", special: "🔥", generational: "💎" };

/**
 * What people are saying about you. The only window onto your hidden
 * potential — mixed with how you're actually playing.
 */
export function HypeCard({ save, t, className }: { save: CareerSave; t: CareerDict; className?: string }) {
  const level = hypeLevel(save);
  const tone = hypeTone(save.player.age);
  const fire = seasonFire(save);
  const seed = hash(`${save.id}:${save.season?.year}:${save.season?.halvesPlayed}:who`);
  // When you're good (or on fire), the legends start talking about you too.
  const legend = (level === "talent" || level === "special" || level === "generational" || fire > 0) && seed % 100 < 45;
  const israeli = save.player.nationality === "Israel" && (seed >> 3) % 2 === 0;
  const icons = israeli ? t.hype.iconsIsrael : t.hype.icons;
  const icon = legend ? icons[(seed >> 5) % icons.length] : null;
  const lines = icon ? (fire > 0 ? t.hype.iconFire : t.hype.iconLines[level === "generational" || level === "special" ? "big" : "good"]) : t.hype.lines[tone][level];
  const line = lines[hypeQuote(save, lines.length)];
  const who = icon ?? t.hype.who[seed % t.hype.who.length];
  const surname = save.player.name.split(" ").at(-1)!;
  return (
    <figure className={cn("relative mt-3 flex items-start gap-2.5 rounded-2xl border bg-gradient-to-br to-transparent p-2.5", icon ? "border-amber-400/70 from-amber-400/25" : TONE[level], className)}>
      {icon ? (
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-gradient-to-br from-amber-300 to-amber-600 font-heading text-sm font-black text-black shadow ring-2 ring-amber-200" aria-hidden>
          {icon
            .split(" ")
            .map((w) => w[0])
            .slice(0, 2)
            .join("")}
        </span>
      ) : (
        <Face seed={hash(`hype:${who}`)} kind="manager" className="size-9 shrink-0 rounded-full" />
      )}
      <div className="min-w-0 flex-1">
        <figcaption className="flex items-center gap-1.5 text-[11px] font-bold text-muted-foreground">
          <span aria-hidden>{icon ? "🐐" : ICON[level]}</span> {t.hype.title} · {icon ? <strong className="text-amber-700 dark:text-amber-300">{who} · {t.hype.legend}</strong> : who}
        </figcaption>
        <blockquote className="text-sm leading-snug font-semibold">“{fill(line, { name: surname })}”</blockquote>
      </div>
    </figure>
  );
}
