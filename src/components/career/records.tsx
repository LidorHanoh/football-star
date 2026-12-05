"use client";

import { Button } from "@/components/ui/button";
import { markRecordsSeen, RECORD_GROUPS, recordChase, RECORDS, type RealRecord, recordById, unseenRecords } from "@/lib/engine/records";
import type { CareerSave, World } from "@/lib/engine/types";
import { type CareerDict, fill } from "./helpers";
import { Takeover } from "./situations";
import { TrophyArt } from "./trophy";

const seasonLabel = (y: number) => `${y}/${String((y + 1) % 100).padStart(2, "0")}`;

/** €1.2M / €850K / €900 */
const euros = (v: number) => (v >= 1e6 ? `€${(v / 1e6).toFixed(v >= 1e8 ? 0 : 1)}M` : v >= 1e3 ? `€${Math.round(v / 1e3)}K` : `€${v}`);
/** A number for a record, as it reads (money, an age, a count). */
export function recordNumber(rec: RealRecord, v: number, t: CareerDict) {
  return rec.unit === "money" ? euros(v) : rec.unit === "age" ? (v % 1 ? fill(t.records.ageDays, { n: Math.floor(v), d: Math.round((v % 1) * 365) }) : fill(t.records.age, { n: v })) : String(v);
}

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
                <p className="font-heading text-lg leading-tight font-black">{r.names[rec.id as keyof typeof r.names]}</p>
                <div className="mt-2 flex items-end justify-between gap-3">
                  <div>
                    <p className="text-[11px] text-white/60">{r.old}</p>
                    <p className="text-sm font-semibold text-white/80">
                      {rec.holder} · <span className="tabular-nums">{rec.label ?? recordNumber(rec, rec.value, t)}</span>
                    </p>
                  </div>
                  <div className="text-end">
                    <p className="text-[11px] text-amber-200/80">{r.now}</p>
                    <p className="font-heading text-4xl leading-none font-black text-amber-300 tabular-nums">{recordNumber(rec, x.value, t)}</p>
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
export function CareerLocker({ save, t, world }: { save: CareerSave; t: CareerDict; world?: World }) {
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
                <span className="grid h-11 min-w-11 shrink-0 place-items-center rounded-xl bg-amber-400 px-1.5 font-heading text-base font-black text-black tabular-nums">{rec.unit === "money" ? recordNumber(rec, x.value, t) : Math.floor(x.value)}</span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-bold">{r.names[rec.id as keyof typeof r.names]}</span>
                  <span className="block truncate text-[11px] text-muted-foreground">
                    {fill(r.beat, { holder: rec.holder, value: rec.label ?? recordNumber(rec, rec.value, t) })} · {seasonLabel(x.year)}
                  </span>
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {records.length < RECORDS.length && <RecordChase save={save} t={t} world={world} />}
    </div>
  );
}

/** The records still standing, by group, each with how close you are. */
function RecordChase({ save, t, world }: { save: CareerSave; t: CareerDict; world?: World }) {
  const r = t.records;
  const chase = recordChase(save, world);
  const pctOf = new Map(chase.map((c) => [c.r.id, c]));
  const left = RECORDS.filter((x) => !(save.records ?? []).some((y) => y.id === x.id));
  return (
    <details className="rounded-2xl border p-3 text-sm">
      <summary className="cursor-pointer font-semibold">{fill(r.toBeat, { n: left.length })}</summary>
      {chase[0] && chase[0].pct > 0.25 && (
        <p className="mt-2 rounded-xl bg-amber-400/15 p-2 text-xs font-semibold">
          🎯 {fill(r.closest, { name: r.names[chase[0].r.id as keyof typeof r.names], pct: Math.round(chase[0].pct * 100) })}
        </p>
      )}
      {RECORD_GROUPS.map((g) => {
        const list = left.filter((x) => x.group === g);
        if (!list.length) return null;
        return (
          <div key={g} className="mt-3">
            <p className="text-[11px] font-black tracking-wider text-muted-foreground uppercase">{r.groups[g]}</p>
            <ul className="mt-1 grid gap-1.5">
              {list.map((x) => {
                const c = pctOf.get(x.id);
                return (
                  <li key={x.id} className="text-xs">
                    <span className="flex justify-between gap-2">
                      <span className="truncate font-semibold">{r.names[x.id as keyof typeof r.names]}</span>
                      <span className="shrink-0 text-muted-foreground tabular-nums">
                        {c ? `${recordNumber(x, c.mine, t)} / ` : ""}
                        {x.label ?? recordNumber(x, x.value, t)}
                      </span>
                    </span>
                    <span className="block truncate text-[11px] text-muted-foreground">{x.holder}</span>
                    {c && (
                      <span className="mt-0.5 block h-1 overflow-hidden rounded-full bg-muted">
                        <span className="block h-full rounded-full bg-amber-500" style={{ width: `${Math.round(c.pct * 100)}%` }} />
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </details>
  );
}
