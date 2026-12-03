"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { addSkill, baseBudget, boardAsk, boardOdds, chairmanOf, emergencyAsk, FACILITIES, FACILITY_MAX, facilityAsk, SKILL_MAX, SKILLS, skillsOf, staffOf, upgrade, upgradeCost } from "@/lib/engine/manager/staff";
import type { MPlayer } from "@/lib/engine/manager/types";
import { ownRange } from "@/lib/engine/manager/market";
import { cn } from "@/lib/utils";
import { hash } from "@/lib/engine/people";
import { Face } from "../career/face";
import { fill, money } from "../career/helpers";
import type { MScreenProps } from "./manager-app";
import { moraleFace, PlayerSheet } from "./player-sheet";

const pct = (x: number) => Math.round(x * 100);

/** The summer meeting upstairs: the budget on the table, and whether you push for more. */
export function BoardMeeting({ save, world, t, locale, onChange }: MScreenProps) {
  const b = t.board;
  const [answer, setAnswer] = useState<{ text: string; tone: "good" | "bad" | "angry" } | null>(null);
  const club = world.clubs.find((c) => c.id === save.clubId);
  if (!club || !save.board || (save.board.met && !answer)) return null;
  const chair = chairmanOf(world, club);
  const base = baseBudget(world, club);
  const ask = (kind: "none" | "small" | "big") => {
    const r = boardAsk(save, world, kind);
    onChange(r.save);
    if (kind === "none") return;
    setAnswer(r.answer === "yes" ? { text: fill(b.yes, { name: chair.name, amount: money(r.amount, locale) }), tone: "good" } : r.answer === "angry" ? { text: fill(b.angry, { name: chair.name }), tone: "angry" } : { text: fill(b.no, { name: chair.name }), tone: "bad" });
  };
  return (
    <div className="animate-pop grid gap-2 rounded-3xl border-2 border-amber-500/60 bg-gradient-to-br from-amber-500/10 to-transparent p-3 lg:col-span-2">
      <div className="flex items-center gap-3">
        <Face seed={hash(`chair-${club.id}`)} kind="manager" className="size-12 rounded-2xl" />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold text-amber-700 uppercase dark:text-amber-300">🏢 {b.kicker}</p>
          <p className="truncate font-heading text-lg font-black">{chair.name}</p>
          <p className="text-xs text-muted-foreground">{chair.real ? b.chairman : b.chairmanMade}</p>
        </div>
      </div>
      {answer ? (
        <>
          <p className={cn("rounded-2xl p-3 text-sm font-bold text-white", answer.tone === "good" ? "bg-emerald-600" : answer.tone === "angry" ? "bg-rose-700" : "bg-slate-600")}>
            {answer.tone === "good" ? "🤝" : answer.tone === "angry" ? "😠" : "🙅"} {answer.text}
          </p>
          <Button variant="outline" className="h-11" onClick={() => setAnswer(null)}>
            {b.ok}
          </Button>
        </>
      ) : (
        <>
          <p className="text-sm">“{fill(b.offer, { amount: money(save.board.offered, locale) })}”</p>
          <div className="grid gap-2 sm:grid-cols-3">
            <Button className="h-auto min-h-12 flex-col gap-0 py-2" onClick={() => ask("none")}>
              <span className="font-bold">👍 {b.accept}</span>
            </Button>
            <Button variant="outline" className="h-auto min-h-12 flex-col gap-0 py-2" onClick={() => ask("small")}>
              <span className="font-bold">🙏 {fill(b.askSmall, { amount: money(Math.round((base * 0.25) / 10_000) * 10_000, locale) })}</span>
              <span className="text-[10px] opacity-70">{fill(b.odds, { n: pct(boardOdds(save, "small")) })}</span>
            </Button>
            <Button variant="outline" className="h-auto min-h-12 flex-col gap-0 border-rose-400 py-2" onClick={() => ask("big")}>
              <span className="font-bold">💥 {fill(b.askBig, { amount: money(Math.round((base * 0.6) / 10_000) * 10_000, locale) })}</span>
              <span className="text-[10px] opacity-70">{fill(b.oddsRisky, { n: pct(boardOdds(save, "big")) })}</span>
            </Button>
          </div>
        </>
      )}
    </div>
  );
}

/** Manager skills, facilities, board requests and the academy (on the club tab). */
export function ClubGrowth(props: MScreenProps) {
  const { save, world, t, locale, onChange } = props;
  const g = t.growth;
  const [msg, setMsg] = useState<{ text: string; good: boolean } | null>(null);
  const [open, setOpen] = useState<MPlayer | null>(null);
  const sk = skillsOf(save);
  const st = staffOf(save);
  const club = world.clubs.find((c) => c.id === save.clubId);
  const chair = club ? chairmanOf(world, club).name : "";
  const kids = save.squad.filter((p) => p.academy).sort((a, b) => ownRange(save, b).hi - ownRange(save, a).hi);
  return (
    <>
      {msg && <p className={cn("animate-pop rounded-2xl p-3 text-center text-sm font-bold text-white", msg.good ? "bg-emerald-600" : "bg-rose-600")}>{msg.text}</p>}
      <section className="rounded-3xl border bg-card p-3">
        <div className="flex items-baseline justify-between">
          <h3 className="font-heading text-lg font-bold">🧠 {g.skills}</h3>
          <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-black", sk.points > 0 ? "animate-pulse bg-amber-400 text-amber-950" : "bg-muted")}>{fill(g.points, { n: sk.points })}</span>
        </div>
        <ul className="mt-2 grid gap-2">
          {SKILLS.map((k) => (
            <li key={k} className="flex items-center gap-2 rounded-2xl border p-2">
              <span className="text-2xl" aria-hidden>{k === "tactics" ? "📋" : k === "youth" ? "🌱" : "🤝"}</span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold">{g.skill[k]}</p>
                <p className="text-[11px] text-muted-foreground">{g.skillHint[k]}</p>
                <div className="mt-1 flex gap-0.5">
                  {Array.from({ length: SKILL_MAX }, (_, i) => (
                    <span key={i} className={cn("h-1.5 flex-1 rounded-full", i < sk[k] ? "bg-amber-500" : "bg-muted")} />
                  ))}
                </div>
              </div>
              <Button size="sm" className="h-10 w-10 shrink-0 text-lg" disabled={sk.points <= 0 || sk[k] >= SKILL_MAX} onClick={() => onChange(addSkill(save, k))} aria-label={fill(g.add, { what: g.skill[k] })}>
                +
              </Button>
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-3xl border bg-card p-3">
        <h3 className="font-heading text-lg font-bold">🏗️ {g.facilities}</h3>
        <p className="text-xs text-muted-foreground">{fill(g.facilitiesHint, { name: chair })}</p>
        <ul className="mt-2 grid gap-2">
          {FACILITIES.map((f) => {
            const lvl = st[f];
            const cost = upgradeCost(save, world, f);
            const maxed = lvl >= FACILITY_MAX;
            const asked = save.board?.asked?.includes(f);
            return (
              <li key={f} className="grid gap-2 rounded-2xl border p-2">
                <div className="flex items-center gap-2">
                  <span className="text-2xl" aria-hidden>{f === "scouts" ? "🔭" : f === "training" ? "🏋️" : "🏫"}</span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold">
                      {g.facility[f]} <span className="text-amber-500">{"★".repeat(lvl)}<span className="text-muted-foreground/40">{"★".repeat(FACILITY_MAX - lvl)}</span></span>
                    </p>
                    <p className="text-[11px] text-muted-foreground">{g.facilityHint[f]}</p>
                  </div>
                </div>
                {!maxed && (
                  <div className="grid grid-cols-2 gap-2">
                    <Button size="sm" variant="outline" className="h-10 tabular-nums" disabled={cost > save.budget} onClick={() => {
                      onChange(upgrade(save, world, f));
                      setMsg({ text: fill(g.upgraded, { what: g.facility[f] }), good: true });
                    }}>
                      💶 {money(cost, locale)}
                    </Button>
                    <Button size="sm" variant="outline" className="h-10" disabled={!save.board || asked} onClick={() => {
                      const r = facilityAsk(save, world, f);
                      onChange(r.save);
                      setMsg({ text: fill(r.yes ? g.boardPays : g.boardNo, { name: chair, what: g.facility[f] }), good: r.yes });
                    }}>
                      🏢 {asked ? g.asked : g.askBoard}
                    </Button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        {save.board && !save.board.emergency && save.season && save.season.halvesPlayed > 0 && (
          <Button variant="outline" className="mt-2 h-11 w-full border-rose-400" onClick={() => {
            const r = emergencyAsk(save, world);
            onChange(r.save);
            setMsg({ text: r.yes ? fill(g.emergencyYes, { amount: money(r.amount, locale) }) : g.emergencyNo, good: r.yes });
          }}>
            🚨 {fill(g.emergency, { n: pct(boardOdds(save, "emergency")) })}
          </Button>
        )}
      </section>

      <section className="rounded-3xl border bg-card p-3">
        <h3 className="font-heading text-lg font-bold">🌱 {g.academy}</h3>
        <p className="text-xs text-muted-foreground">{g.academyHint}</p>
        {kids.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">{g.noKids}</p>
        ) : (
          <ul className="mt-2 grid gap-1.5">
            {kids.map((p) => {
              const r = ownRange(save, p);
              return (
                <li key={p.id}>
                  <button type="button" onClick={() => setOpen(p)} className="flex w-full items-center gap-2 rounded-2xl border p-2 text-start hover:bg-muted">
                    <span className="grid size-9 place-items-center rounded-xl bg-slate-700 font-heading font-black text-white">{Math.round(p.rating)}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-bold">{p.name}</span>
                      <span className="block text-xs text-muted-foreground">
                        {p.pos} · {p.age} · {moraleFace(p.morale ?? 60)}
                      </span>
                    </span>
                    <span className="rounded-lg bg-violet-500/15 px-2 py-1 text-center text-[11px] leading-tight font-bold text-violet-700 dark:text-violet-300">
                      {g.pot}
                      <span className="block font-heading text-sm font-black tabular-nums">{r.lo === r.hi ? r.lo : `${r.lo}–${r.hi}`}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
      {open && <PlayerSheet {...props} p={open} onClose={() => setOpen(null)} />}
    </>
  );
}
