"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { duelLevel, MOVES, moveChance, movesFor, type MoveId, type PlannedMoment, sceneBonus, sceneGroup } from "@/lib/engine/moments";
import { keeperSkill } from "@/lib/engine/season";
import type { CareerSave, WorldClub } from "@/lib/engine/types";
import { cn } from "@/lib/utils";
import { Crest } from "./crest";
import { EffectChip } from "./effect-chip";
import { type CareerDict, fill, isEnglishName } from "./helpers";
import { Takeover } from "./situations";

const MOVE_ICON: Record<MoveId, string> = { dribble: "🌀", pace: "⚡", shoot: "🚀", pass: "🎯", tackle: "🦵", chase: "🏃", shoulder: "💪", header: "🗣️", rush: "🧤", stay: "🧱" };
const SCENE_ICON: Record<string, string> = { oneOnOne: "🥅", crowded: "🧱", counter: "💨", wing: "↗️", longRange: "🎯", tightAngle: "📐", corner: "🚩", overlap: "🔁", midfield: "🧭", breakaway: "🚨", boxDuel: "⚔️", cross: "🌙", winger: "🌀", longShot: "💥", highCross: "☁️", scramble: "🌪️" };
/** Seconds to decide before you hesitate (and lose a bit of the chance). */
const DECIDE_S = 9;

/**
 * A big moment in a match. The situation (one on one, a crowded box, a
 * counter…) makes some moves better than others; your attribute against the
 * man in front of you, your form and your legs do the rest. Take too long and
 * the chance shrinks. Then you watch the move play out.
 */
export function MomentTakeover({
  save,
  planned,
  opp,
  oppLevel,
  oppName,
  surname,
  t,
  onPick,
  onDone,
}: {
  save: CareerSave;
  planned: PlannedMoment;
  opp: WorldClub;
  oppLevel: number;
  oppName: string;
  surname: string;
  t: CareerDict;
  onPick: (move: MoveId, hesitated: boolean) => { ok: boolean; roll: number; chance: number };
  onDone: () => void;
}) {
  const mt = t.moments;
  const pos = save.player.position;
  const moves = movesFor(pos, planned.side);
  const group = sceneGroup(pos, planned.side);
  const spot = (mt.spots[group] as Record<string, { title: string; text: string }>)[planned.scene] ?? { title: mt.title, text: "" };
  const labels = pos === "GK" ? t.attrs.gk : t.attrs.outfield;
  const rival = duelLevel(planned, oppLevel);
  // Odds are worked out once, when the moment opens: picking a move changes
  // your morale, and the numbers on screen must not move after the click.
  const [odds] = useState(() => Object.fromEntries(moves.map((m) => [m, [moveChance(save, m, oppLevel, planned), moveChance(save, m, oppLevel, planned, true)]])) as Record<MoveId, [number, number]>);
  const [picked, setPicked] = useState<MoveId | null>(null);
  const [hesitated, setHesitated] = useState(false);
  const [res, setRes] = useState<{ ok: boolean; roll: number; chance: number } | null>(null);
  const [phase, setPhase] = useState<"choose" | "play" | "result">("choose");
  const [left, setLeft] = useState(DECIDE_S);

  // The decision clock.
  useEffect(() => {
    if (phase !== "choose" || hesitated) return;
    const timer = setTimeout(() => (left <= 1 ? setHesitated(true) : setLeft(left - 1)), 1000);
    return () => clearTimeout(timer);
  }, [left, phase, hesitated]);


  const value = (m: MoveId) => {
    const attr = MOVES[m].attr;
    return Math.round(attr === "keeper" ? keeperSkill(save.player.attrs) : save.player.attrs[attr]);
  };
  const attrLabel = (m: MoveId) => {
    const attr = MOVES[m].attr;
    return attr === "keeper" ? mt.keeper : labels[attr];
  };
  const pick = (m: MoveId) => {
    if (picked) return;
    setPicked(m);
    setRes(onPick(m, hesitated));
    setPhase("play");
  };

  const ok = res?.ok ?? false;
  const resultKey = picked ? (`${MOVES[picked].reward}${ok ? "Ok" : "Fail"}` as keyof typeof mt.results) : "goalOk";
  const urgent = left <= 3 && !hesitated;

  return (
    <Takeover tone={phase !== "result" ? (planned.side === "defend" ? "bad" : "blue") : ok ? "good" : "bad"} label={mt.title}>
      <div className="mb-3 flex items-center justify-center gap-2 text-sm font-bold text-white/80">
        <span className="rounded-full bg-rose-600 px-2.5 py-0.5 text-white tabular-nums">{planned.minute}&apos;</span>
        <span>{fill(mt.vs, { club: oppName })}</span>
        <Crest club={opp} className="size-6" />
      </div>

      {phase === "choose" && (
        <>
          {/* The situation */}
          <div className="animate-pop rounded-2xl border border-white/15 bg-white/5 p-3 text-center">
            <p className="text-xs font-black tracking-[0.2em] text-white/60 uppercase">{planned.side === "defend" ? mt.defendTitle : mt.attackTitle}</p>
            <p className="mt-1 font-heading text-2xl leading-tight font-black">
              <span aria-hidden>{SCENE_ICON[planned.scene] ?? "⚽"}</span> {spot.title}
            </p>
            <p className="mt-1 text-sm text-white/80">{spot.text}</p>
          </div>

          {/* You against him */}
          <div className="mt-3 flex items-center justify-center gap-3 text-xs font-bold">
            <span className="rounded-full bg-sky-500/30 px-2.5 py-1">{mt.you}</span>
            <span className="text-white/50">VS</span>
            <span className="rounded-full bg-rose-500/30 px-2.5 py-1 tabular-nums">
              {mt.him} · {rival}
            </span>
          </div>

          {/* The clock */}
          <div className="mt-3 flex items-center gap-2">
            <span className={cn("h-2 flex-1 overflow-hidden rounded-full bg-white/15", urgent && "animate-heart")}>
              <span className={cn("block h-full rounded-full transition-all duration-1000 ease-linear", hesitated ? "bg-rose-500" : urgent ? "bg-amber-400" : "bg-white")} style={{ width: `${hesitated ? 100 : ((left - 1) / DECIDE_S) * 100}%` }} />
            </span>
            <span className={cn("w-24 text-end text-xs font-bold tabular-nums", hesitated ? "text-rose-300" : urgent ? "text-amber-300" : "text-white/70")}>{hesitated ? mt.hesitated : fill(mt.seconds, { n: left })}</span>
          </div>

          <div className="mt-3 grid gap-2.5">
            {moves.map((m, i) => {
              const pct = Math.round(odds[m][hesitated ? 1 : 0] * 100);
              const bonus = sceneBonus(save, planned, m);
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => pick(m)}
                  className="animate-rise flex items-center gap-3 rounded-2xl border border-white/15 bg-white/5 p-3 text-start backdrop-blur transition hover:-translate-y-0.5 hover:border-white/50 hover:bg-white/10 active:scale-[0.98]"
                  style={{ animationDelay: `${120 + i * 100}ms` }}
                >
                  <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-white/10 text-2xl" aria-hidden>
                    {MOVE_ICON[m]}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="text-lg leading-tight font-bold">{mt.moves[m]}</span>
                      {Math.abs(bonus) >= 0.04 && (
                        <span className={cn("rounded-full px-1.5 py-0.5 text-[10px] font-black", bonus > 0 ? "bg-emerald-400/25 text-emerald-200" : "bg-rose-400/25 text-rose-200")}>
                          {bonus > 0 ? (bonus >= 0.09 ? "▲▲" : "▲") : bonus <= -0.09 ? "▼▼" : "▼"} {bonus > 0 ? mt.suits : mt.risky}
                        </span>
                      )}
                    </span>
                    <span className="block text-xs text-white/70 tabular-nums">
                      {attrLabel(m)} {value(m)} · {mt.rewards[MOVES[m].reward]}
                    </span>
                    <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-white/15">
                      <span className={cn("block h-full rounded-full transition-all duration-500", pct >= 60 ? "bg-emerald-400" : pct >= 40 ? "bg-amber-400" : "bg-rose-400")} style={{ width: `${pct}%` }} />
                    </span>
                  </span>
                  <span className={cn("shrink-0 font-heading text-2xl font-black tabular-nums transition-colors", hesitated && "text-rose-300")}>{pct}%</span>
                </button>
              );
            })}
          </div>
        </>
      )}

      {/* The move, as a quick text line and the dice running across your chance */}
      {phase !== "choose" && picked && res && <Roll key={picked} line={fill(mt.doing[picked], { name: surname })} chance={res.chance} roll={res.roll} ok={res.ok} okText={mt.results[resultKey]} onDone={() => setPhase("result")} />}

      {phase === "result" && picked && res && (
        <div className="animate-rise mt-4 text-center" aria-live="polite">
          <p className="mt-1 text-sm text-white/70">{(ok ? mt.okLines : mt.failLines)[planned.seed % (ok ? mt.okLines : mt.failLines).length]}</p>
          <div className="mt-3 flex flex-wrap justify-center gap-1.5">
            <EffectChip e={{ label: t.bars.morale, value: ok ? 5 : -4, good: ok }} dark />
            <EffectChip e={{ label: t.bars.trust, value: ok ? 2 : -1, good: ok }} dark />
            {ok && <EffectChip e={{ label: t.bars.fans, value: 3, good: true }} dark />}
          </div>
          <Button size="lg" className="mt-5 h-14 w-full bg-white text-base font-bold text-black hover:bg-white/90" onClick={onDone} autoFocus>
            {t.next}
          </Button>
        </div>
      )}
    </Takeover>
  );
}

/** First time abroad (Europe or the national team): pick the name for your shirt, in English. */
export function NameTakeover({ save, t, reason, onDone }: { save: CareerSave; t: CareerDict; reason: "europe" | "national"; onDone: (name: string) => void }) {
  const n = t.intlName;
  const [name, setName] = useState("");
  const valid = isEnglishName(name);
  return (
    <Takeover tone="blue" label={n.title}>
      <div className="text-center">
        <div className="animate-pop mx-auto mb-4 text-6xl" aria-hidden>
          {reason === "national" ? "🇮🇱" : "⭐"}
        </div>
        <p className="font-heading text-3xl font-black">{n.title}</p>
        <p className="mx-auto mt-2 max-w-sm text-white/80">{fill(reason === "national" ? n.national : n.europe, { name: save.player.name })}</p>
        <form
          className="mt-6 grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (valid) onDone(name.trim().replace(/\s+/g, " ").slice(0, 22));
          }}
        >
          <input
            dir="ltr"
            lang="en"
            autoFocus
            autoComplete="off"
            maxLength={22}
            value={name}
            onChange={(e) => setName(e.target.value)}
            aria-label={n.label}
            className="h-14 rounded-2xl border border-white/30 bg-white/10 px-4 text-center font-heading text-2xl font-black tracking-wide text-white uppercase outline-none placeholder:text-white/30 focus:border-white"
          />
          <p className={cn("text-xs", name && !valid ? "font-semibold text-rose-300" : "text-white/60")}>{name && !valid ? n.englishOnly : n.hint}</p>
          <Button type="submit" size="lg" disabled={!valid} className="h-14 w-full bg-white text-base font-bold text-black hover:bg-white/90">
            {n.confirm}
          </Button>
        </form>
      </div>
    </Takeover>
  );
}

/**
 * The reveal: "Avi shoots…" types out, then a needle races across a bar whose
 * green part is your chance. It slows down and stops on the dice: inside the
 * green, it lights up; outside, everything greys out.
 */
function Roll({ line, chance, roll, ok, okText, onDone }: { line: string; chance: number; roll: number; ok: boolean; okText: string; onDone: () => void }) {
  const [typed, setTyped] = useState(0);
  const [at, setAt] = useState(0);
  const [stopped, setStopped] = useState(false);
  const raf = useRef(0);
  const doneRef = useRef(onDone);
  useEffect(() => {
    doneRef.current = onDone;
  });
  // Type the line.
  useEffect(() => {
    if (typed >= line.length) return;
    const timer = setTimeout(() => setTyped((n) => n + 1), 28);
    return () => clearTimeout(timer);
  }, [typed, line]);
  // Then run the needle: fast sweeps that slow down and land on the roll.
  const ready = typed >= line.length;
  useEffect(() => {
    if (!ready) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const D = reduced ? 1 : 2300;
    const start = performance.now();
    const tick = (now: number) => {
      const k = Math.min(1, (now - start) / D);
      const ease = 1 - Math.pow(1 - k, 3);
      // A wobble around the landing spot that dies out.
      const wobble = Math.sin(k * Math.PI * 7) * (1 - ease) * 0.5;
      setAt(Math.min(0.999, Math.max(0, roll + wobble)));
      if (k < 1) raf.current = requestAnimationFrame(tick);
      else {
        setAt(roll);
        setStopped(true);
        setTimeout(() => doneRef.current(), 900);
      }
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [ready, roll]);

  const pct = Math.round(chance * 100);
  const inside = at < chance;
  return (
    <div className={cn("mt-2 transition-all duration-700", stopped && !ok && "opacity-80 grayscale")}>
      <p className="min-h-16 text-center font-heading text-2xl leading-tight font-black">
        {line.slice(0, typed)}
        {!ready && <span className="animate-pulse">▍</span>}
      </p>
      <div dir="ltr" className={cn("relative mt-4 h-12 overflow-hidden rounded-2xl bg-white/10 ring-2 transition-all", stopped ? (ok ? "ring-emerald-300 shadow-[0_0_40px_rgba(52,211,153,0.7)]" : "ring-rose-400/60") : "ring-white/20")}>
        <div className={cn("absolute inset-y-0 left-0 transition-colors duration-500", stopped && ok ? "bg-emerald-400" : "bg-emerald-500/45")} style={{ width: `${pct}%` }} />
        <div className="absolute inset-y-0 border-l-2 border-dashed border-white/70" style={{ left: `${pct}%` }} />
        <span className="absolute inset-y-0 left-2 flex items-center text-xs font-black text-white/90">{pct}%</span>
        {ready && (
          <div className={cn("absolute inset-y-0 w-1.5 -translate-x-1/2 rounded-full shadow-[0_0_12px_white]", stopped ? (ok ? "bg-white" : "bg-rose-400") : inside ? "bg-white" : "bg-rose-200")} style={{ left: `${at * 100}%` }} />
        )}
      </div>
      <div dir="ltr" className="mt-2 flex justify-between text-xs font-bold tabular-nums text-white/60">
        <span>0</span>
        <span className={cn("font-heading text-3xl font-black transition-colors", stopped ? (ok ? "text-emerald-300" : "text-rose-300") : "text-white")}>{ready ? Math.round(at * 100) : "–"}</span>
        <span>100</span>
      </div>
      {stopped && (
        <p className={cn("mt-2 text-center font-heading text-5xl font-black", ok ? "animate-pop text-emerald-300 drop-shadow-[0_0_20px_rgba(52,211,153,0.8)]" : "animate-[shake_0.4s_ease-in-out] text-rose-300")}>{okText}</p>
      )}
    </div>
  );
}
