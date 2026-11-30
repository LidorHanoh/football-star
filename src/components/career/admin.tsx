"use client";

import { ShieldIcon, XIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { overall } from "@/lib/engine/attrs";
import { hidePotential, readPotential } from "@/lib/engine/career";
import { clamp } from "@/lib/engine/rng";
import { ATTRS, type Attrs, type Bars, type CareerSave } from "@/lib/engine/types";
import type { CareerDict } from "./helpers";

const FLAG = "fs-admin";
/** SHA-256 of the owner's passphrase (the passphrase itself is not in the code). */
const PASS = "127f06044dc2b363b4879da4d15dda620bd172c09757aa5f86ac4a0f6fa08435";

async function sha256(text: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * The owner's admin mode. Unlock once on a device by opening the career page
 * with ?admin=<passphrase>; ?admin=off locks it again.
 */
export function useAdmin() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let live = true;
    const url = new URL(window.location.href);
    const code = url.searchParams.get("admin");
    const stored = (() => {
      try {
        return localStorage.getItem(FLAG) === "1";
      } catch {
        return false;
      }
    })();
    if (code === null) {
      setOn(stored); // eslint-disable-line react-hooks/set-state-in-effect -- read once from device storage
      return;
    }
    url.searchParams.delete("admin");
    window.history.replaceState(null, "", url);
    if (code === "off") {
      try {
        localStorage.removeItem(FLAG);
      } catch {}
      setOn(false);
      return;
    }
    sha256(code).then((h) => {
      if (!live) return;
      const ok = h === PASS;
      if (ok) {
        try {
          localStorage.setItem(FLAG, "1");
        } catch {}
      }
      setOn(ok || stored);
    });
    return () => {
      live = false;
    };
  }, []);
  return on;
}

function NumberRow({ label, value, min, max, step = 1, onChange }: { label: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void }) {
  return (
    <label className="grid grid-cols-[7rem_1fr_3.5rem] items-center gap-2 text-sm">
      <span className="truncate font-medium">{label}</span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="accent-amber-500" />
      <input type="number" min={min} max={max} step={step} value={Math.round(value * 10) / 10} onChange={(e) => onChange(clamp(Number(e.target.value) || 0, min, max))} className="h-8 rounded-md border bg-background px-1 text-center tabular-nums" />
    </label>
  );
}

/** See and change the hidden numbers: potential, overall, attributes, bars, money, training points. */
export function AdminPanel({ save, t, onChange, onClose }: { save: CareerSave; t: CareerDict; onChange: (s: CareerSave) => void; onClose: () => void }) {
  const a = t.admin;
  const p = save.player;
  const pot = Math.round(readPotential(p.p) * 10) / 10;
  const labels = p.position === "GK" ? t.attrs.gk : t.attrs.outfield;
  const setAttrs = (attrs: Attrs) => onChange({ ...save, player: { ...p, attrs, rating: overall(attrs, p.position) } });
  /** Move every attribute together so the overall lands on `target`. */
  const setOverall = (target: number) => {
    const d = target - overall(p.attrs, p.position);
    const attrs = { ...p.attrs };
    for (const k of ATTRS) attrs[k] = Math.round(clamp(attrs[k] + d, 1, 99) * 10) / 10;
    setAttrs(attrs);
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label={a.title}>
      <button type="button" aria-label={t.close} className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div className="animate-sheet-up relative max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl border-t-4 border-amber-500 bg-card p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-3xl">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="flex items-center gap-2 font-heading text-xl font-black">
            <ShieldIcon className="size-5 text-amber-500" aria-hidden /> {a.title}
          </h2>
          <button type="button" onClick={onClose} aria-label={t.close} className="grid size-9 place-items-center rounded-full hover:bg-muted">
            <XIcon className="size-4" aria-hidden />
          </button>
        </div>
        <div className="mb-4 grid grid-cols-2 gap-2 text-center">
          <div className="rounded-xl bg-amber-500/15 p-2">
            <p className="text-xs text-muted-foreground">{a.potential}</p>
            <p className="font-heading text-3xl font-black text-amber-600 tabular-nums dark:text-amber-400">{pot}</p>
          </div>
          <div className="rounded-xl bg-primary/10 p-2">
            <p className="text-xs text-muted-foreground">{a.rating}</p>
            <p className="font-heading text-3xl font-black tabular-nums">{p.rating}</p>
          </div>
        </div>
        <div className="grid gap-2.5">
          <NumberRow label={a.potential} value={pot} min={30} max={99} onChange={(v) => onChange({ ...save, player: { ...p, p: hidePotential(v) } })} />
          <NumberRow label={a.rating} value={p.rating} min={20} max={99} onChange={setOverall} />
          <h3 className="mt-2 text-xs font-bold tracking-wider text-muted-foreground uppercase">{a.attrs}</h3>
          {ATTRS.map((k) => (
            <NumberRow key={k} label={labels[k]} value={p.attrs[k]} min={1} max={99} step={0.5} onChange={(v) => setAttrs({ ...p.attrs, [k]: v })} />
          ))}
          <h3 className="mt-2 text-xs font-bold tracking-wider text-muted-foreground uppercase">{a.bars}</h3>
          {(Object.keys(save.bars) as (keyof Bars)[]).map((k) => (
            <NumberRow key={k} label={t.bars[k]} value={save.bars[k]} min={0} max={100} onChange={(v) => onChange({ ...save, bars: { ...save.bars, [k]: v } })} />
          ))}
          <h3 className="mt-2 text-xs font-bold tracking-wider text-muted-foreground uppercase">{a.other}</h3>
          <NumberRow label={a.points} value={p.trainingPoints} min={0} max={50} onChange={(v) => onChange({ ...save, player: { ...p, trainingPoints: v } })} />
          <NumberRow label={a.age} value={p.age} min={15} max={42} onChange={(v) => onChange({ ...save, player: { ...p, age: v } })} />
          <div className="flex flex-wrap gap-2">
            {[10_000, 100_000, 1_000_000].map((n) => (
              <Button key={n} variant="outline" size="sm" onClick={() => onChange({ ...save, wallet: { balance: (save.wallet?.balance ?? 0) + n, earned: save.wallet?.earned ?? 0 } })}>
                +€{n.toLocaleString("en")}
              </Button>
            ))}
          </div>
        </div>
        <Button size="lg" className="mt-4 h-12 w-full" onClick={onClose}>
          {t.training.done}
        </Button>
      </div>
    </div>
  );
}
