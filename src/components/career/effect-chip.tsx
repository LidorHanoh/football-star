import { cn } from "@/lib/utils";

/**
 * How big a change is, as arrows instead of numbers: ↑ a little, ↑↑ more,
 * ↑↑↑ a lot (↓ the same way down). Bars move in points (0–100);
 * attributes move in fractions, so they get their own scale.
 */
export function arrowCount(v: number, kind: "bar" | "attr" = "bar") {
  const a = Math.abs(v);
  if (kind === "attr") return a >= 1 ? 3 : a >= 0.6 ? 2 : 1;
  return a >= 9 ? 3 : a >= 5 ? 2 : 1;
}

export const arrows = (v: number, kind: "bar" | "attr" = "bar") => (v >= 0 ? "↑" : "↓").repeat(arrowCount(v, kind));

export interface Effect {
  label: string;
  /** Signed size (0 = a plain note, no arrows). */
  value?: number;
  kind?: "bar" | "attr";
  good: boolean;
}

/** One effect: "↑↑ Coach trust" in green, "↓ Fans" in red. */
export function EffectChip({ e, size = "sm", dark, className, style }: { e: Effect; size?: "xs" | "sm" | "md"; dark?: boolean; className?: string; style?: React.CSSProperties }) {
  const tone = dark ? (e.good ? "bg-emerald-400/20 text-emerald-100" : "bg-rose-400/20 text-rose-100") : e.good ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" : "bg-rose-500/15 text-rose-700 dark:text-rose-300";
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full font-bold", size === "xs" ? "px-1.5 py-px text-[11px]" : size === "sm" ? "px-2 py-0.5 text-xs" : "px-3 py-1 text-sm", tone, className)} style={style}>
      {!!e.value && (
        <span aria-hidden className="font-black tracking-[-0.15em]">
          {arrows(e.value, e.kind)}
        </span>
      )}
      <span>{e.label}</span>
    </span>
  );
}
