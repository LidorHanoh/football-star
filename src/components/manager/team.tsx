"use client";

import { WandSparklesIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { autoPick, putInSlot, setFormation, setMentality } from "@/lib/engine/manager/career";
import { FORMATION_KEYS, FORMATIONS, fit, teamLevel } from "@/lib/engine/manager/squad";
import type { Mentality, MPlayer } from "@/lib/engine/manager/types";
import { cn } from "@/lib/utils";
import { fill } from "../career/helpers";
import type { MScreenProps } from "./manager-app";
import { PlayerSheet } from "./player-sheet";

const MENTALITIES: Mentality[] = ["defensive", "balanced", "attacking"];
const ratingTone = (r: number) => (r >= 80 ? "bg-fuchsia-600" : r >= 70 ? "bg-emerald-600" : r >= 60 ? "bg-lime-600" : r >= 50 ? "bg-amber-500" : "bg-rose-600");

/**
 * The team sheet: tap a shirt on the pitch, then a player from the bench to
 * bring him in. Formation and mentality chips on top.
 */
export function TeamTab(props: MScreenProps) {
  const { save, t, c, onChange } = props;
  const tt = t.team;
  const [slot, setSlot] = useState<number | null>(null);
  const [sheet, setSheet] = useState<MPlayer | null>(null);
  const slots = FORMATIONS[save.tactics.formation];
  const byId = new Map(save.squad.map((p) => [p.id, p]));
  const xi = save.tactics.xi.map((id) => byId.get(id)!).filter(Boolean);
  const bench = save.squad.filter((p) => !save.tactics.xi.includes(p.id)).sort((a, b) => (slot !== null ? b.rating * fit(b.pos, slots[slot].pos) - a.rating * fit(a.pos, slots[slot].pos) : b.rating - a.rating));
  const lvl = teamLevel(save.squad, save.tactics);
  const picking = slot !== null ? byId.get(save.tactics.xi[slot]) : undefined;

  return (
    <div className="grid gap-3 lg:grid-cols-[1fr_20rem]">
      <div className="grid gap-3">
        <div className="flex gap-1.5 overflow-x-auto pb-1" role="radiogroup" aria-label={tt.formation}>
          {FORMATION_KEYS.map((f) => (
            <button key={f} type="button" role="radio" aria-checked={save.tactics.formation === f} onClick={() => onChange(setFormation(save, f))} className={cn("shrink-0 rounded-full border px-3 py-1.5 font-heading text-sm font-black tabular-nums transition", save.tactics.formation === f ? "border-sky-600 bg-sky-600 text-white" : "bg-card")}>
              {f}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-3 gap-1 rounded-2xl bg-muted p-1" role="radiogroup" aria-label={tt.mentality}>
          {MENTALITIES.map((m) => (
            <button key={m} type="button" role="radio" aria-checked={save.tactics.mentality === m} onClick={() => onChange(setMentality(save, m))} className={cn("rounded-xl py-2 text-sm font-bold transition", save.tactics.mentality === m ? "bg-card shadow" : "text-muted-foreground")}>
              {tt.mentalities[m]}
            </button>
          ))}
        </div>

        {/* The pitch */}
        <div dir="ltr" className="relative mx-auto aspect-[3/4] w-full max-w-md overflow-hidden rounded-3xl border-2 border-white/20 bg-[repeating-linear-gradient(0deg,#15803d_0_10%,#166534_10%_20%)] shadow-inner">
          <div className="absolute inset-3 rounded-xl border-2 border-white/25" />
          <div className="absolute inset-x-3 top-1/2 h-0.5 bg-white/25" />
          <div className="absolute top-1/2 left-1/2 size-20 -translate-1/2 rounded-full border-2 border-white/25" />
          <div className="absolute bottom-3 left-1/2 h-[14%] w-1/2 -translate-x-1/2 border-2 border-b-0 border-white/25" />
          {slots.map((s, i) => {
            const p = xi[i];
            if (!p) return null;
            const off = fit(p.pos, s.pos) < 1;
            return (
              <button key={i} type="button" onClick={() => setSlot(slot === i ? null : i)} aria-pressed={slot === i} style={{ left: `${s.x}%`, top: `${s.y}%` }} className={cn("absolute flex w-[4.6rem] -translate-1/2 flex-col items-center transition", slot === i && "scale-110")}>
                <span className={cn("grid size-10 place-items-center rounded-full border-2 font-heading text-sm font-black text-white shadow-lg", ratingTone(p.rating), slot === i ? "border-amber-300 ring-4 ring-amber-300/50" : "border-white/80", p.injured && "opacity-50")}>
                  {p.rating}
                </span>
                <span className="mt-0.5 max-w-full truncate rounded bg-black/60 px-1 text-[10px] leading-tight font-bold text-white">{p.name.split(" ").at(-1)}</span>
                <span className={cn("text-[9px] font-black", off ? "text-amber-300" : "text-white/70")}>{s.pos}{off ? ` (${p.pos})` : ""}</span>
              </button>
            );
          })}
        </div>
        <div className="flex items-center gap-2">
          <Stat label={tt.attack} v={lvl.att + (save.calib ?? 0)} />
          <Stat label={tt.defence} v={lvl.def + (save.calib ?? 0)} />
          <Button variant="outline" className="h-12 shrink-0" onClick={() => onChange(autoPick(save))}>
            <WandSparklesIcon aria-hidden /> {tt.auto}
          </Button>
        </div>
      </div>

      <div className="rounded-3xl border bg-card p-3">
        <p className="mb-2 text-sm font-bold">{picking ? fill(tt.picking, { name: picking.name }) : tt.bench}</p>
        {!picking && <p className="mb-2 text-xs text-muted-foreground">{tt.tapSlot}</p>}
        <ul className="grid gap-1.5">
          {bench.map((p) => (
            <li key={p.id}>
              <PlayerRow p={p} c={c} t={t} slotPos={slot !== null ? slots[slot].pos : undefined} onClick={slot !== null ? () => {
                onChange(putInSlot(save, slot, p.id));
                setSlot(null);
              } : () => setSheet(p)} />
            </li>
          ))}
        </ul>
      </div>
      {sheet && <PlayerSheet {...props} p={sheet} onClose={() => setSheet(null)} />}
    </div>
  );
}

function Stat({ label, v }: { label: string; v: number }) {
  return (
    <div className="flex-1 rounded-2xl border bg-card p-2 text-center">
      <p className="font-heading text-2xl font-black tabular-nums">{Math.round(v)}</p>
      <p className="text-xs text-muted-foreground">{label}</p>
    </div>
  );
}

export function PlayerRow({ p, c, t, slotPos, onClick, right }: { p: MPlayer; c: MScreenProps["c"]; t: MScreenProps["t"]; slotPos?: MPlayer["pos"]; onClick?: () => void; right?: React.ReactNode }) {
  const off = slotPos && fit(p.pos, slotPos) < 1;
  const body = (
    <>
      <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl font-heading font-black text-white", ratingTone(p.rating))}>{p.rating}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-bold">{p.name}</span>
        <span className="block truncate text-xs text-muted-foreground">
          <strong className="text-foreground">{p.pos}</strong> · {c.positions[p.pos]} · {p.age}
          {p.injured ? <span className="text-rose-500"> · 🤕 {fill(t.team.injured, { n: p.injured })}</span> : null}
          {off ? <span className="text-amber-600"> · {t.team.outOfPosition}</span> : null}
        </span>
      </span>
      {p.goals > 0 && <span className="shrink-0 text-xs font-bold tabular-nums">⚽{p.goals}</span>}
      {right}
    </>
  );
  return onClick ? (
    <button type="button" onClick={onClick} className="flex w-full items-center gap-2.5 rounded-2xl border p-2 text-start transition hover:border-sky-500 active:scale-[0.99]">
      {body}
    </button>
  ) : (
    <div className="flex w-full items-center gap-2.5 rounded-2xl border p-2">{body}</div>
  );
}
