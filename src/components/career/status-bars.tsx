"use client";

import { ActivityIcon, DumbbellIcon, FlameIcon, HandshakeIcon, HeartPulseIcon, SmileIcon, UsersIcon, type LucideIcon } from "lucide-react";
import { useState } from "react";
import type { Bars } from "@/lib/engine/types";
import { cn } from "@/lib/utils";
import type { CareerDict } from "./helpers";

/** Each bar has its own colour, so they read at a glance. */
const META: { key: keyof Bars; icon: LucideIcon; color: string; tint: string }[] = [
  { key: "morale", icon: SmileIcon, color: "text-yellow-500", tint: "from-yellow-400/15" },
  { key: "form", icon: FlameIcon, color: "text-orange-500", tint: "from-orange-500/15" },
  { key: "fitness", icon: HeartPulseIcon, color: "text-rose-500", tint: "from-rose-500/15" },
  { key: "trust", icon: HandshakeIcon, color: "text-sky-500", tint: "from-sky-500/15" },
  { key: "training", icon: DumbbellIcon, color: "text-violet-500", tint: "from-violet-500/15" },
  { key: "chemistry", icon: UsersIcon, color: "text-teal-500", tint: "from-teal-500/15" },
  { key: "fans", icon: ActivityIcon, color: "text-pink-500", tint: "from-pink-500/15" },
];

const fill = (v: number) => (v >= 70 ? "from-emerald-400 to-emerald-600" : v >= 45 ? "from-amber-300 to-amber-500" : "from-rose-400 to-rose-600");

/**
 * Seven bars as small tiles: morale, form, fitness, coach trust, training,
 * chemistry, fans. Tap one to read what it does.
 */
export function StatusBars({ bars, t }: { bars: Bars; t: CareerDict }) {
  const [open, setOpen] = useState<keyof Bars | null>(null);
  return (
    <div>
      <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-7">
        {META.map(({ key, icon: Icon, color, tint }, i) => {
          const v = Math.round(bars[key] ?? 50);
          const on = open === key;
          return (
            <li key={key} className="animate-rise" style={{ animationDelay: `${i * 40}ms` }}>
              <button
                type="button"
                onClick={() => setOpen(on ? null : key)}
                aria-expanded={on}
                className={cn("w-full rounded-2xl border bg-gradient-to-br to-transparent p-2 text-start transition hover:-translate-y-0.5 hover:shadow-md active:scale-95", tint, on && "ring-2 ring-primary", v < 35 && "border-rose-500/50")}
              >
                <span className="flex items-center gap-1">
                  <Icon className={cn("size-4 shrink-0", color)} aria-hidden />
                  <span className="min-w-0 flex-1 truncate text-[11px] font-semibold sm:text-xs">{t.bars[key]}</span>
                </span>
                <span className="mt-0.5 flex items-end justify-between gap-1">
                  <span key={v} className="animate-pop font-heading text-xl leading-none font-black tabular-nums">{v}</span>
                  {v >= 85 && <span className="text-xs" aria-hidden>✨</span>}
                  {v < 35 && <span className="text-xs" aria-hidden>⚠️</span>}
                </span>
                <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-muted" role="meter" aria-valuenow={v} aria-valuemin={0} aria-valuemax={100} aria-label={t.bars[key]}>
                  <span className={cn("block h-full rounded-full bg-gradient-to-r transition-all duration-700", fill(v))} style={{ width: `${v}%` }} />
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {open && (
        <p key={open} className="animate-rise mt-2 rounded-xl bg-muted px-3 py-2 text-xs">
          <strong>{t.bars[open]}:</strong> {t.barHints[open]}
        </p>
      )}
    </div>
  );
}
