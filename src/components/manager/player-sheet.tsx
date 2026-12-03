"use client";

import { XIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { MIN_SQUAD } from "@/lib/engine/manager/career";
import { loanClubs, loanOut, ownRange, toggleListed, windowKey } from "@/lib/engine/manager/market";
import { playerValue } from "@/lib/engine/manager/squad";
import { attrsOf, lacks, setFocus, talkChance, talkTo, type TalkKind } from "@/lib/engine/manager/staff";
import { ATTRS } from "@/lib/engine/types";
import type { MPlayer } from "@/lib/engine/manager/types";
import { wageOf } from "@/lib/engine/manager/finance";
import { cn } from "@/lib/utils";
import { Crest } from "../career/crest";
import { fill, money, teamName } from "../career/helpers";
import type { MScreenProps } from "./manager-app";

const TALKS: TalkKind[] = ["praise", "push", "promise", "calm"];
const ratingTone = (r: number) => (r >= 80 ? "bg-fuchsia-600" : r >= 70 ? "bg-emerald-600" : r >= 60 ? "bg-lime-600" : r >= 50 ? "bg-amber-500" : "bg-rose-600");
export const moraleFace = (m: number) => (m >= 80 ? "😁" : m >= 62 ? "🙂" : m >= 45 ? "😐" : m >= 30 ? "😒" : "😡");

/** One of your players: what he's like, what he lacks, and what you do with him. */
export function PlayerSheet({ save, world, t, c, locale, onChange, p, onClose }: MScreenProps & { p: MPlayer; onClose: () => void }) {
  const s = t.sheet;
  const [msg, setMsg] = useState<{ text: string; good: boolean } | null>(null);
  const [loaning, setLoaning] = useState(false);
  const live = save.squad.find((x) => x.id === p.id) ?? p;
  const a = attrsOf(live);
  const weak = lacks(live);
  const range = ownRange(save, live);
  const morale = Math.round(live.morale ?? 60);
  const talked = live.talked === windowKey(save);
  const names = live.pos === "GK" ? c.attrs.gk : c.attrs.outfield;
  const last = save.lastTraining?.find((x) => x.id === live.id);
  const borrowed = !!live.loan;

  return (
    <div role="dialog" aria-modal="true" aria-label={live.name} className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center" onClick={onClose}>
      <div className="animate-rise max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-card p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-3xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start gap-3">
          <span className={cn("grid size-14 shrink-0 place-items-center rounded-2xl font-heading text-2xl font-black text-white", ratingTone(live.rating))}>{Math.round(live.rating)}</span>
          <div className="min-w-0 flex-1">
            <p className="truncate font-heading text-xl font-black">{live.name}</p>
            <p className="text-sm text-muted-foreground">
              {live.pos} · {c.positions[live.pos]} · {fill(t.transfers.age, { age: live.age })}
            </p>
            <p className="text-sm">
              {moraleFace(morale)} {s.morale}: <strong className="tabular-nums">{morale}</strong>
              {live.academy && <span className="ms-2 rounded-full bg-violet-500/15 px-2 py-0.5 text-xs font-bold text-violet-700 dark:text-violet-300">🌱 {s.academy}</span>}
              {borrowed && <span className="ms-2 rounded-full bg-sky-500/15 px-2 py-0.5 text-xs font-bold text-sky-700 dark:text-sky-300">🔁 {s.onLoanHere}</span>}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label={c.close} className="grid size-9 place-items-center rounded-full hover:bg-muted">
            <XIcon className="size-5" aria-hidden />
          </button>
        </div>

        <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-2xl bg-violet-500/10 p-2">
            <dt className="text-[11px] text-muted-foreground">{s.pot}</dt>
            <dd className="font-heading font-black tabular-nums">{range.lo === range.hi ? range.lo : `${range.lo}–${range.hi}`}</dd>
          </div>
          <div className="rounded-2xl bg-muted p-2">
            <dt className="text-[11px] text-muted-foreground">{s.value}</dt>
            <dd className="font-heading font-black tabular-nums">{money(playerValue(live.rating, live.age), locale)}</dd>
          </div>
          <div className="rounded-2xl bg-muted p-2">
            <dt className="text-[11px] text-muted-foreground">{s.wage}</dt>
            <dd className="font-heading font-black tabular-nums">{money(live.wage ?? wageOf(live), locale)}</dd>
          </div>
        </dl>
        <p className="mt-1 text-center text-[11px] text-muted-foreground">{s.potHint}</p>

        {/* attributes + training focus */}
        <h3 className="mt-4 text-sm font-bold">🏋️ {s.training}</h3>
        <p className="text-xs text-muted-foreground">{s.trainingHint}</p>
        <ul className="mt-2 grid gap-1.5">
          {ATTRS.map((k) => {
            const on = live.focus === k;
            return (
              <li key={k}>
                <button type="button" onClick={() => onChange(setFocus(save, live.id, on ? null : k))} aria-pressed={on} className={cn("flex w-full items-center gap-2 rounded-xl border px-2 py-1.5 text-xs transition", on ? "border-amber-500 bg-amber-500/10" : "hover:bg-muted")}>
                  <span className="w-20 shrink-0 truncate text-start font-semibold">
                    {names[k]}
                    {weak.includes(k) && <span className="ms-1 text-rose-500" title={s.weak}>▼</span>}
                  </span>
                  <span className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                    <span className={cn("block h-full rounded-full", weak.includes(k) ? "bg-rose-500" : "bg-sky-500")} style={{ width: `${a[k]}%` }} />
                  </span>
                  <span className="w-7 text-end font-bold tabular-nums">{Math.round(a[k])}</span>
                  <span className="w-5">{on ? "🎯" : ""}</span>
                </button>
              </li>
            );
          })}
        </ul>
        {weak.length > 0 && <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">▼ {fill(s.lacks, { what: weak.map((k) => names[k]).join(", ") })}</p>}
        {last && <p className="mt-1 text-xs font-semibold text-emerald-600">📈 {fill(s.improved, { what: names[last.attr], n: last.up })}</p>}

        {/* talk */}
        <h3 className="mt-4 text-sm font-bold">💬 {s.talk}</h3>
        {talked ? (
          <p className="text-xs text-muted-foreground">{s.talkedAlready}</p>
        ) : (
          <div className="mt-2 grid grid-cols-2 gap-2">
            {TALKS.map((k) => (
              <Button key={k} variant="outline" className="h-auto min-h-12 flex-col gap-0 py-2 whitespace-normal" disabled={k === "promise" && !!live.promised} onClick={() => {
                const r = talkTo(save, live.id, k);
                onChange(r.save);
                setMsg({ text: (r.ok ? s.talkGood : s.talkBad)[k], good: r.ok });
              }}>
                <span className="text-sm font-bold">{s.talks[k]}</span>
                <span className="text-[10px] opacity-70">{fill(s.odds, { n: Math.round(talkChance(save, live, k) * 100) })}</span>
              </Button>
            ))}
          </div>
        )}
        {msg && <p className={cn("animate-pop mt-2 rounded-2xl p-3 text-center text-sm font-bold text-white", msg.good ? "bg-emerald-600" : "bg-rose-600")}>{msg.text}</p>}

        {/* sell / loan */}
        {!borrowed && (
          <>
            <h3 className="mt-4 text-sm font-bold">🔁 {s.future}</h3>
            {!save.windowOpen ? (
              <p className="text-xs text-muted-foreground">🔒 {t.transfers.closed}</p>
            ) : (
              <div className="mt-2 grid gap-2">
                <Button variant={live.listed ? "default" : "outline"} className="h-11" onClick={() => {
                  onChange(toggleListed(save, live.id));
                  setMsg({ text: live.listed ? s.unlisted : s.listed, good: !live.listed });
                }}>
                  📋 {live.listed ? s.unlist : s.list}
                </Button>
                {!loaning ? (
                  <Button variant="outline" className="h-11" disabled={save.squad.length <= MIN_SQUAD} onClick={() => setLoaning(true)}>
                    🛫 {s.loanOut}
                  </Button>
                ) : (
                  <ul className="grid gap-1.5">
                    {loanClubs(save, world, live.id).map((club) => (
                      <li key={club.id}>
                        <button type="button" className="flex w-full items-center gap-2 rounded-xl border p-2 text-start text-sm hover:bg-muted" onClick={() => {
                          const r = loanOut(save, live.id, club.id);
                          onChange(r.save);
                          if (r.ok) onClose();
                          else {
                            setLoaning(false);
                            setMsg({ text: fill(s.loanRefused, { name: live.name }), good: false });
                          }
                        }}>
                          <Crest club={club} className="size-7" />
                          <span className="flex-1 truncate font-bold">{teamName(world, club.id, locale, "first", 30)}</span>
                          <span className="text-xs text-muted-foreground tabular-nums">{Math.round(club.teamRating)}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                {live.listed && <p className="text-xs text-muted-foreground">{s.listedHint}</p>}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
