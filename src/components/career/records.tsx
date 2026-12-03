"use client";

import { Button } from "@/components/ui/button";
import { markRecordsSeen, RECORDS, recordById, unseenRecords } from "@/lib/engine/records";
import type { CareerSave } from "@/lib/engine/types";
import { type CareerDict, fill } from "./helpers";
import { Takeover } from "./situations";
import { TrophyArt } from "./trophy";

const seasonLabel = (y: number) => `${y}/${String((y + 1) % 100).padStart(2, "0")}`;

/** A real-world record just fell: the whole screen says so. */
export function RecordAlert({ save, t, onChange }: { save: CareerSave; t: CareerDict; onChange: (s: CareerSave) => void }) {
  const fresh = unseenRecords(save);
  if (!fresh.length) return null;
  const r = t.records;
  return (
    <Takeover label={r.title} tone="gold">
      <div className="relative text-center">
        <span aria-hidden className="pointer-events-none absolute inset-x-0 -top-10 mx-auto size-56 rounded-full bg-amber-400/30 blur-3xl" />
        <p className="relative text-xs font-black tracking-[0.3em] text-amber-200 uppercase">📣 {r.breaking}</p>
        <h2 className="animate-pop relative mt-2 font-heading text-4xl leading-none font-black">{r.title}</h2>
        <ul className="relative mt-6 grid gap-3">
          {fresh.map((x, i) => {
            const rec = recordById(x.id);
            if (!rec) return null;
            return (
              <li key={x.id} className="animate-rise rounded-2xl bg-white/10 p-4 text-start ring-1 ring-amber-300/40" style={{ animationDelay: `${150 + i * 150}ms` }}>
                <p className="font-heading text-lg leading-tight font-black">{r.names[rec.id]}</p>
                <div className="mt-2 flex items-end justify-between gap-3">
                  <div>
                    <p className="text-[11px] text-white/60">{r.old}</p>
                    <p className="text-sm font-semibold text-white/80">
                      {rec.holder} · <span className="tabular-nums">{rec.label ?? rec.value}</span>
                    </p>
                  </div>
                  <div className="text-end">
                    <p className="text-[11px] text-amber-200/80">{r.now}</p>
                    <p className="font-heading text-4xl leading-none font-black text-amber-300 tabular-nums">{rec.id === "youngestBallon" ? fill(r.age, { n: x.value }) : x.value}</p>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
        <p className="relative mt-4 text-sm text-white/70">🗄️ {r.saved}</p>
        <Button size="lg" className="relative mt-5 h-14 w-full bg-white text-base font-bold text-black hover:bg-white/90" onClick={() => onChange(markRecordsSeen(save))} autoFocus>
          {t.next}
        </Button>
      </div>
    </Takeover>
  );
}

/**
 * The career locker: the records you broke and your Ballon d'Or nights,
 * kept for good under the trophy cabinet.
 */
export function CareerLocker({ save, t }: { save: CareerSave; t: CareerDict }) {
  const r = t.records;
  const records = save.records ?? [];
  const ballons = save.history.filter((h) => h.ballon).map((h) => ({ year: h.year, place: h.ballon! }));
  const now = save.season?.ballon;
  if (now && now.place > 0 && now.place <= 10 && !ballons.some((b) => b.year === save.season!.year)) ballons.push({ year: save.season!.year, place: now.place });
  return (
    <div className="mt-2 grid gap-3 px-4 pb-4">
      <h3 className="flex items-center gap-2 font-heading text-lg font-bold">🗄️ {r.locker}</h3>
      {ballons.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {ballons.map((b) => (
            <li key={b.year} className={b.place === 1 ? "flex items-center gap-2 rounded-2xl bg-gradient-to-br from-amber-300 to-amber-600 py-1 ps-1 pe-3 text-amber-950 shadow" : "flex items-center gap-2 rounded-2xl bg-muted py-1 ps-1 pe-3"}>
              <TrophyArt kind="ballonDor" className="h-9" />
              <span className="text-xs leading-tight font-bold">
                {r.ballon}
                <span className="block font-heading text-sm font-black tabular-nums">
                  {b.place === 1 ? "🏆" : `#${b.place}`} · {seasonLabel(b.year)}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
      {records.length === 0 && ballons.length === 0 ? (
        <p className="text-sm text-muted-foreground">{r.empty}</p>
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2">
          {records.map((x) => {
            const rec = recordById(x.id);
            if (!rec) return null;
            return (
              <li key={x.id} className="flex items-center gap-3 rounded-2xl border border-amber-400/40 bg-amber-400/10 p-3">
                <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-amber-400 font-heading text-lg font-black text-black tabular-nums">{rec.id === "youngestBallon" ? x.value : x.value}</span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-bold">{r.names[rec.id]}</span>
                  <span className="block truncate text-[11px] text-muted-foreground">
                    {fill(r.beat, { holder: rec.holder, value: rec.label ?? rec.value })} · {seasonLabel(x.year)}
                  </span>
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {records.length < RECORDS.length && (
        <details className="rounded-2xl border p-3 text-sm">
          <summary className="cursor-pointer font-semibold">{fill(r.toBeat, { n: RECORDS.length - records.length })}</summary>
          <ul className="mt-2 grid gap-1 text-xs text-muted-foreground">
            {RECORDS.filter((x) => !records.some((y) => y.id === x.id)).map((x) => (
              <li key={x.id}>
                • {r.names[x.id]} — {x.holder} ({x.label ?? x.value})
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
