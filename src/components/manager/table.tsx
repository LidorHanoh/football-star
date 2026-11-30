"use client";

import { useState } from "react";
import type { Locale } from "@/i18n/config";
import type { ManagerSave } from "@/lib/engine/manager/types";
import { sortTable } from "@/lib/engine/season";
import type { World } from "@/lib/engine/types";
import { cn } from "@/lib/utils";
import { Crest } from "../career/crest";
import { teamName } from "../career/helpers";
import type { ManagerDict } from "./common";

/** The league table, your club highlighted and the target line drawn. Compact (5 rows around you) until opened. */
export function LeagueTable({ save, world, locale, t, compact }: { save: ManagerSave; world: World; locale: Locale; t: ManagerDict; compact?: boolean }) {
  const [open, setOpen] = useState(!compact);
  const s = save.season;
  if (!s) return null;
  const rows = sortTable(s.table);
  const me = rows.findIndex((r) => r.clubId === save.clubId);
  const from = open ? 0 : Math.max(0, Math.min(rows.length - 5, me - 2));
  const shown = rows.slice(from, open ? rows.length : from + 5);
  return (
    <div className="rounded-3xl border bg-card p-3">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="font-heading text-lg font-bold">{t.home.table}</h2>
        {compact && (
          <button type="button" className="text-xs font-bold text-sky-600" onClick={() => setOpen((o) => !o)}>
            {t.home.fullTable}
          </button>
        )}
      </div>
      <table className="w-full text-sm tabular-nums">
        <tbody>
          {shown.map((r, i) => {
            const pos = from + i + 1;
            const mine = r.clubId === save.clubId;
            const club = world.clubs.find((c) => c.id === r.clubId)!;
            return (
              <tr key={r.clubId} className={cn("border-b border-border/50 last:border-0", mine && "bg-sky-500/15 font-bold", pos === s.target && "border-b-2 border-b-dashed border-b-sky-500")}>
                <td className="w-7 py-1.5 text-center text-muted-foreground">{pos}</td>
                <td className="py-1.5">
                  <span className="flex min-w-0 items-center gap-1.5">
                    <Crest club={club} className="size-5 shrink-0" />
                    <span className="truncate">{teamName(world, r.clubId, locale, "first", 30)}</span>
                  </span>
                </td>
                <td className="w-8 text-center text-muted-foreground">{r.p}</td>
                <td dir="ltr" className="w-10 text-center text-muted-foreground">{r.gf - r.ga > 0 ? `+${r.gf - r.ga}` : r.gf - r.ga}</td>
                <td className="w-8 text-center font-black">{r.pts}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
