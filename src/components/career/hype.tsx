"use client";

import { hash } from "@/lib/engine/people";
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
  const lines = t.hype.lines[tone][level];
  const line = lines[hypeQuote(save, lines.length)];
  const who = t.hype.who[hash(`${save.id}:${save.season?.year}:${save.season?.halvesPlayed}:who`) % t.hype.who.length];
  const surname = save.player.name.split(" ").at(-1)!;
  return (
    <figure className={cn("mt-3 flex items-start gap-2.5 rounded-2xl border bg-gradient-to-br to-transparent p-2.5", TONE[level], className)}>
      <Face seed={hash(`hype:${who}`)} kind="manager" className="size-9 shrink-0 rounded-full" />
      <div className="min-w-0 flex-1">
        <figcaption className="flex items-center gap-1.5 text-[11px] font-bold text-muted-foreground">
          <span aria-hidden>{ICON[level]}</span> {t.hype.title} · {who}
        </figcaption>
        <blockquote className="text-sm leading-snug font-semibold">“{fill(line, { name: surname })}”</blockquote>
      </div>
    </figure>
  );
}
