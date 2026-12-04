"use client";

import { Button } from "@/components/ui/button";
import type { Locale } from "@/i18n/config";
import { keyAttrs } from "@/lib/engine/attrs";
import { FIRE_BOOST, seasonFire } from "@/lib/engine/fire";
import { attrTier } from "@/lib/engine/hype";
import { staffTips } from "@/lib/engine/shop";
import { canChallenge, challengeQuestions, claimPlace, finishChallenge, findRival, type Mate, needRight, rivalKey } from "@/lib/engine/rival";
import { useState } from "react";
import { Takeover } from "./situations";
import type { Attrs, CareerSave, MatchResult, World } from "@/lib/engine/types";
import { cn } from "@/lib/utils";
import { type CareerDict, fill } from "./helpers";
import { useSquad } from "./use-squad";

/** Hot streak: the card bursts into flames while you're on fire. */
export function FireBanner({ save, t }: { save: CareerSave; t: CareerDict }) {
  const level = seasonFire(save);
  if (!level) return null;
  const last = (save.season?.matches ?? []).filter((m) => m.minutes && !m.out).slice(-4);
  const goals = last.reduce((s, m) => s + m.goals, 0);
  const assists = last.reduce((s, m) => s + m.assists, 0);
  return (
    <div className={cn("animate-pop relative mt-3 overflow-hidden rounded-2xl p-3 text-white shadow-lg", level === 2 ? "bg-gradient-to-r from-red-600 via-orange-500 to-amber-400" : "bg-gradient-to-r from-orange-600 to-amber-500")}>
      <span aria-hidden className="animate-float pointer-events-none absolute -end-2 -bottom-4 text-7xl opacity-30">
        🔥
      </span>
      <div className="relative flex items-center gap-3">
        <span className="animate-heart text-3xl" aria-hidden>
          🔥
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-heading text-lg leading-tight font-black uppercase">{level === 2 ? t.fire.onFire : t.fire.hot}</p>
          <p className="text-xs font-semibold text-white/90">{fill(t.fire.text, { n: FIRE_BOOST[level] })}</p>
        </div>
        <div className="flex shrink-0 gap-1 text-xs font-black">
          <span className="rounded-full bg-black/25 px-2 py-0.5">⚽ {goals}</span>
          <span className="rounded-full bg-black/25 px-2 py-0.5">🅰 {assists}</span>
        </div>
      </div>
    </div>
  );
}

/** This season in four big numbers, each with its own colour, plus per-game rates. */
export function SeasonNumbers({ matches, t }: { matches: MatchResult[]; t: CareerDict }) {
  const d = t.dashboard;
  const played = matches.filter((m) => m.minutes);
  const goals = matches.reduce((s, m) => s + m.goals, 0);
  const assists = matches.reduce((s, m) => s + m.assists, 0);
  const rated = played.filter((m) => m.rating);
  const avg = rated.length ? rated.reduce((s, m) => s + m.rating!, 0) / rated.length : null;
  const per = (n: number) => (played.length ? (n / played.length).toFixed(2) : "0.00");
  const tiles = [
    { icon: "👟", label: d.apps, value: String(played.length), sub: fill(t.season.started, { n: played.filter((m) => m.started).length }), tone: "from-slate-500/20 to-slate-500/5 ring-slate-400/30" },
    { icon: "⚽", label: d.goals, value: String(goals), sub: fill(t.season.perGame, { n: per(goals) }), tone: "from-amber-400/30 to-amber-400/5 ring-amber-400/50", hot: goals > 0 },
    { icon: "🅰", label: d.assists, value: String(assists), sub: fill(t.season.perGame, { n: per(assists) }), tone: "from-sky-400/30 to-sky-400/5 ring-sky-400/50", hot: assists > 0 },
    { icon: "★", label: d.avg, value: avg === null ? "–" : avg.toFixed(2), sub: avg === null ? "" : avg >= 7.2 ? t.season.great : avg >= 6.7 ? t.season.solid : t.season.poor, tone: avg === null ? "from-muted to-muted ring-border" : avg >= 7.2 ? "from-emerald-500/30 to-emerald-500/5 ring-emerald-500/50" : avg >= 6.7 ? "from-lime-500/25 to-lime-500/5 ring-lime-500/40" : "from-rose-500/25 to-rose-500/5 ring-rose-500/40" },
  ];
  return (
    <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {tiles.map((x, i) => (
        <div key={x.label} className={cn("animate-rise relative overflow-hidden rounded-2xl bg-gradient-to-br p-2.5 ring-1", x.tone)} style={{ animationDelay: `${i * 70}ms` }}>
          <span aria-hidden className="pointer-events-none absolute -end-1 -top-1 text-3xl opacity-25">
            {x.icon}
          </span>
          <dd key={x.value} className={cn("animate-pop font-heading text-3xl leading-none font-black tabular-nums", x.hot && "drop-shadow-[0_0_10px_rgba(251,191,36,0.45)]")}>
            {x.value}
          </dd>
          <dt className="mt-1 truncate text-xs font-bold">{x.label}</dt>
          {x.sub && <p className="truncate text-[11px] text-muted-foreground tabular-nums">{x.sub}</p>}
        </div>
      ))}
    </dl>
  );
}

/**
 * What you're best at, and — if you hired staff — what they say: keep the
 * strength going and fix the weak spot.
 */
export function BestSkill({ save, t }: { save: CareerSave; t: CareerDict }) {
  const p = save.player;
  const labels = p.position === "GK" ? t.attrs.gk : t.attrs.outfield;
  const order = keyAttrs(p.position) as (keyof Attrs)[];
  const best = [...order].sort((a, b) => p.attrs[b] - p.attrs[a])[0];
  const tier = attrTier(p.attrs[best]);
  const coach = staffTips(save).find((x) => x.who === "skillsCoach");
  const fire = seasonFire(save);
  return (
    <div className="flex items-center gap-3 rounded-2xl border bg-gradient-to-br from-primary/10 to-transparent p-3">
      <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 font-heading text-2xl font-black text-white shadow-md tabular-nums">
        {Math.floor(p.attrs[best])}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-bold tracking-wider text-muted-foreground uppercase">{t.season.bestAt}</p>
        <p className="flex flex-wrap items-center gap-1.5 font-heading text-lg leading-tight font-black">
          {labels[best]}
          <span className="rounded-full bg-amber-400/20 px-2 py-px text-[11px] font-bold text-amber-700 dark:text-amber-300">{t.training.tiers[tier]}</span>
          {fire > 0 && <span className="rounded-full bg-orange-500 px-2 py-px text-[11px] font-black text-white">🔥 +{FIRE_BOOST[fire]}</span>}
        </p>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {coach?.who === "skillsCoach" ? (
            <>
              🎯 {fill(t.season.coachSays, { best: labels[best], weak: labels[coach.attr] })}
            </>
          ) : (
            t.season.hireCoach
          )}
        </p>
      </div>
    </div>
  );
}

/**
 * The teammate ahead of you for your place. Get better than him and the
 * place is yours — claim it and the manager and fans notice.
 */
export function RivalCard({ save, world, t, locale, onChange }: { save: CareerSave; world: World; t: CareerDict; locale: Locale; onChange: (s: CareerSave) => void }) {
  const r = t.rival;
  const [quiz, setQuiz] = useState<Mate | null>(null);
  const test = quiz && <PlaceQuiz save={save} rival={quiz} t={t} onDone={(s) => { onChange(s); setQuiz(null); }} />;
  const club = world.clubs.find((c) => c.id === save.contract?.clubId);
  const israeli = !!club && world.leagues.find((l) => l.key === club.leagueKey)?.country === "Israel";
  const { players } = useSquad(club ?? world.clubs[0], locale, israeli, false, { moves: save.world?.moves, year: save.season?.year });
  if (!club || !players || save.contract?.level !== "first") return test || null;
  const me = save.player.rating;
  const beaten = new Set(save.rivalsBeaten ?? []);
  // Someone you've just passed and not yet claimed the place from.
  const passed = players.filter((p) => p.position === save.player.position && p.rating < me && p.rating >= me - 3 && !beaten.has(rivalKey(save, p))).sort((a, b) => b.rating - a.rating)[0];
  const { rival } = findRival(save, players);
  if (passed)
    return (
      <div className="animate-pop flex items-center gap-3 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 p-3 text-white shadow-lg">
        <span className="text-3xl" aria-hidden>
          🚀
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-heading text-lg leading-tight font-black">{fill(r.passedTitle, { name: passed.name })}</p>
          <p className="text-xs text-white/90">{fill(r.passedText, { me, him: passed.rating })}</p>
        </div>
        <Button size="sm" className="shrink-0 bg-white font-black text-emerald-700 hover:bg-white/90" onClick={() => onChange(claimPlace(save, passed))}>
          {r.claim}
        </Button>
      </div>
    );
  if (!rival) return test || null;
  const gap = rival.rating - me;
  const pct = Math.max(8, Math.min(100, 100 - gap * 9));
  return (
    <div className="rounded-2xl border bg-gradient-to-br from-rose-500/10 to-transparent p-3">
      <p className="text-[11px] font-bold tracking-wider text-muted-foreground uppercase">⚔️ {r.title}</p>
      <div className="mt-1.5 flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate font-heading text-lg leading-tight font-black">{rival.name}</p>
          <p className="text-xs text-muted-foreground">{gap > 0 ? fill(r.ahead, { n: gap }) : r.level}</p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5 font-heading font-black tabular-nums">
          <span className="grid size-10 place-items-center rounded-xl bg-primary text-primary-foreground">{me}</span>
          <span className="text-xs text-muted-foreground">vs</span>
          <span className="grid size-10 place-items-center rounded-xl bg-rose-500 text-white">{rival.rating}</span>
        </div>
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted" role="meter" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={r.title}>
        <div className="h-full rounded-full bg-gradient-to-r from-rose-400 to-emerald-500 transition-all duration-700" style={{ width: `${pct}%` }} />
      </div>
      <p className="mt-1.5 text-xs text-muted-foreground">{r.hint}</p>
      {save.phase === "season" && (save.season?.halvesPlayed ?? 2) < 2 && (() => {
        const can = canChallenge(save, rival);
        return (
          <div className="mt-2">
            <Button size="sm" variant={can === "ok" ? "default" : "outline"} className="h-10 w-full font-bold" disabled={can !== "ok"} onClick={() => setQuiz(rival)}>
              ⚔️ {can === "ok" ? r.challenge : can === "far" ? r.tooFar : r.challenged}
            </Button>
            {can === "ok" && <p className="mt-1 text-[11px] text-muted-foreground">{fill(r.challengeHint, { n: needRight(save, rival) })}</p>}
          </div>
        );
      })()}
      {test}
    </div>
  );
}

/** The manager tests how you read the game. Pass and the place is yours. */
export function PlaceQuiz({ save, rival, t, onDone }: { save: CareerSave; rival: Mate; t: CareerDict; onDone: (s: CareerSave) => void }) {
  const r = t.rival;
  // The questions are fixed when the test opens (nothing can swap them mid-answer).
  const [qs] = useState(() => challengeQuestions(save));
  const [i, setI] = useState(0);
  // Your answer to each question, by index: the score is counted from these.
  const [answers, setAnswers] = useState<number[]>([]);
  const pick = answers[i] ?? null;
  const right = answers.filter((a, k) => a === qs[k]?.answer).length;
  const [result, setResult] = useState<{ save: CareerSave; won: boolean } | null>(null);
  const need = needRight(save, rival);
  const q = qs[i];
  const text = q ? (r.quiz as Record<string, { q: string; options: string[] }>)[q.id] : null;
  if (result)
    return (
      <Takeover tone={result.won ? "good" : "bad"} label={r.title}>
        <div className="text-center">
          <p className="text-6xl" aria-hidden>{result.won ? "🔥" : "😤"}</p>
          <h2 className="mt-3 font-heading text-3xl font-black">{result.won ? r.wonTitle : r.lostTitle}</h2>
          <p className="mt-2 text-white/80">{fill(result.won ? r.wonText : r.lostText, { name: rival.name, n: right, need })}</p>
          <Button size="lg" className="mt-6 h-14 w-full bg-white text-base font-black text-black hover:bg-white/90" onClick={() => onDone(result.save)}>
            {t.next}
          </Button>
        </div>
      </Takeover>
    );
  if (!q || !text) return null;
  return (
    <Takeover tone="blue" label={r.title}>
      <p className="text-center text-xs font-black tracking-[0.25em] text-sky-200/80 uppercase">⚔️ {fill(r.quizKicker, { i: i + 1, n: qs.length })}</p>
      <p className="mt-1 text-center text-sm text-white/70">{fill(r.quizIntro, { name: rival.name, need })}</p>
      <h2 className="mt-4 text-center font-heading text-xl leading-snug font-black">{text.q}</h2>
      <ul className="mt-5 grid gap-2">
        {text.options.map((o, k) => {
          const shown = pick !== null;
          const ok = k === q.answer;
          return (
            <li key={k}>
              <button type="button" disabled={shown} onClick={() => setAnswers((a) => (a[i] !== undefined ? a : Object.assign([...a], { [i]: k })))} className={cn("w-full rounded-2xl p-3 text-start font-semibold ring-1 transition", !shown ? "bg-white/10 ring-white/15 hover:bg-white/15 active:scale-[0.98]" : ok ? "bg-emerald-500 ring-emerald-300" : k === pick ? "bg-rose-600 ring-rose-300" : "bg-white/5 opacity-60 ring-white/10")}>
                {o}
              </button>
            </li>
          );
        })}
      </ul>
      {pick !== null && (
        <Button size="lg" className="animate-pop mt-5 h-14 w-full bg-white text-base font-black text-black hover:bg-white/90" onClick={() => {
          if (i + 1 < qs.length) setI(i + 1);
          else setResult(finishChallenge(save, rival, right));
        }}>
          {pick === q.answer ? "✅ " : "❌ "}{i + 1 < qs.length ? r.nextQ : r.verdict}
        </Button>
      )}
    </Takeover>
  );
}
