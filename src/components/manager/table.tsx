"use client";

import { useState } from "react";
import type { Locale } from "@/i18n/config";
import { europeSlot } from "@/lib/engine/competitions";
import { zones } from "@/lib/engine/manager/leagues";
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
  const z = zones(s.leagueKey);
  const zone = (pos: number) => (pos <= z.up ? "up" : pos > rows.length - z.down ? "down" : europeSlot(world, s.leagueKey, pos) ? "europe" : null);
  const ZONE = { up: "bg-emerald-500 text-white", down: "bg-rose-600 text-white", europe: "bg-sky-600 text-white" } as const;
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
                <td className="w-7 py-1.5 text-center">
                  <span className={cn("inline-grid size-5 place-items-center rounded text-[11px]", zone(pos) ? ZONE[zone(pos)!] : "text-muted-foreground")}>{pos}</span>
                </td>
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
      {(z.up > 0 || z.down > 0 || europeSlot(world, s.leagueKey, 1)) && (
        <p className="mt-2 flex flex-wrap gap-3 text-[11px] text-muted-foreground">
          {z.up > 0 && <span className="flex items-center gap-1"><span className="size-2.5 rounded-sm bg-emerald-500" />{t.home.zoneUp}</span>}
          {europeSlot(world, s.leagueKey, 1) && <span className="flex items-center gap-1"><span className="size-2.5 rounded-sm bg-sky-600" />{t.home.zoneEurope}</span>}
          {z.down > 0 && <span className="flex items-center gap-1"><span className="size-2.5 rounded-sm bg-rose-600" />{t.home.zoneDown}</span>}
        </p>
      )}
    </div>
  );
}
