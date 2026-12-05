"use client";

import { FastForwardIcon } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Locale } from "@/i18n/config";
import { afterLeaguePhase, CUP_STAGES, EURO_KO, euroPoints, wonTie } from "@/lib/engine/competitions";
import { clubKit, clubManager, hash } from "@/lib/engine/people";
import { Rng } from "@/lib/engine/rng";
import type { HalfEvent } from "@/lib/engine/season";
import { resolveSetPiece } from "@/lib/engine/set-piece";
import { chooseTourMoment, type IntlBreak, type Tournament } from "@/lib/engine/international";
import { chooseSituation, gambleWon, halfSituations, type Situation } from "@/lib/engine/situations";
import { makeQuestion, triviaSlots, type TriviaQuestion } from "@/lib/engine/trivia";
import type { CareerSave, EuroComp, Highlight, InjuryKind, KnockoutStage, MatchResult, Role, Trophy, World, WorldClub, Zone } from "@/lib/engine/types";
import { cn } from "@/lib/utils";
import { Celebration } from "./celebration";
import { Crest } from "./crest";
import { Face } from "./face";
import { type CareerDict, clubName, fill, injuryTime, teamName } from "./helpers";
import { SetPieceGame } from "./set-piece";
import { DrawTakeover, FAN_MOMENTS, type FanMoment, FanTakeover, NewsTakeover, SituationTakeover, type Toast, Toasts } from "./situations";
import { IntlTakeover, TournamentTakeover } from "./international";
import { TriviaTakeover, useTriviaData } from "./trivia";
import { MomentTakeover, NameTakeover } from "./moment";
import { planMoments, resolveMoment } from "@/lib/engine/moments";
import { useSquad } from "./use-squad";
import { celebrate } from "@/lib/engine/derby";
import type { GoalHow } from "@/lib/engine/body";
import type { Kit } from "@/lib/engine/people";
import { CelebrateTakeover, derbyBanners, DerbyPlayTakeover, DerbyTakeover, goalLine, PyroStrip, Tifo, type TifoLook } from "./v16";
import { canPlayRound, DERBY_ROUNDS, derbyAction } from "@/lib/engine/derby-play";

type Step = "pre" | "moment" | "score" | "post" | "setpiece" | "end";

/** Something that takes over the screen between matches. */
type Moment =
  | { kind: "decision"; situation: Situation }
  | { kind: "draw"; comp: EuroComp; clubs: string[] }
  | { kind: "trivia"; q: TriviaQuestion; slot: number }
  | { kind: "injury"; injury: InjuryKind; n: number; days?: number }
  | { kind: "recovered" }
  | { kind: "fans"; moment: FanMoment }
  | { kind: "trophy"; trophy: Trophy; subtitle: string }
  | { kind: "news"; icon: string; title: string; text: string; good: boolean }
  | { kind: "role"; up: boolean; to: Role }
  | { kind: "intl"; brk: IntlBreak }
  | { kind: "tournament"; tour: Tournament }
  | { kind: "name"; reason: "europe" | "national" }
  | { kind: "derby"; index: number }
  | { kind: "derbyPlay"; index: number; round: number }
  | { kind: "celebrate"; index: number };

const STAGE_ICON: Record<KnockoutStage, string> = { po: "🎟️", r16: "🎯", qf: "🔥", sf: "⚡", final: "🏆" };

/**
 * Plays the half season match by match — a live ticker for every game, your
 * goals, highlights and penalties — and everything in between: decisions,
 * trivia, injuries, the fans, cup runs and European nights, the manager.
 * One button speeds it up; decisions and trivia always wait for you.
 */
export function SeasonPlay({ before, after, events, world, t, locale, onFinish }: { before: CareerSave; after: CareerSave; events: HalfEvent[]; world: World; t: CareerDict; locale: Locale; onFinish: (save: CareerSave) => void }) {
  const [save, setSaveState] = useState(after);
  const saveRef = useRef(after);
  const toastSeq = useRef(0);
  const setSave = (s: CareerSave) => {
    saveRef.current = s;
    setSaveState(s);
  };
  const [pos, setPos] = useState<{ i: number; step: Step; qi: number }>({ i: 0, step: "pre", qi: 0 });
  // Fast forward: the clock runs much quicker (remembered on this device).
  const [fast, setFastState] = useState(() => {
    try {
      return localStorage.getItem("fs-fast") === "1";
    } catch {
      return false;
    }
  });
  const setFast = (v: boolean) => {
    setFastState(v);
    try {
      localStorage.setItem("fs-fast", v ? "1" : "0");
    } catch {}
  };
  const { i, step, qi } = pos;
  const [toasts, setToasts] = useState<Toast[]>([]);
  const offset = before.season!.matches.length;
  const half = after.season!.halvesPlayed as 1 | 2;
  const year = after.season!.year;
  const myClub = world.clubs.find((c) => c.id === after.contract!.clubId)!;
  const myKit = clubKit(myClub);
  const country = world.leagues.find((l) => l.key === myClub.leagueKey)?.country ?? "";
  const matches = save.season!.matches.slice(offset);
  const prior = before.season!.matches;
  const m = matches[i];
  const done = matches.slice(0, i);
  const opp = m ? world.clubs.find((c) => c.id === m.opponentId) : undefined;
  const oppKit = opp ? clubKit(opp) : myKit;
  const name = before.player.name;
  const surname = name.split(" ").at(-1)!;
  const coach = clubManager(myClub, country === "Israel");
  const level = before.contract!.level;
  const age = before.player.age;
  const myName = teamName(world, myClub.id, locale, level, age);
  const nameOf = (id: string) => teamName(world, id, locale, level, age);
  const cupName = (t.cupNames as Record<string, string>)[country] ?? t.comps.cup;
  const compName = (x: MatchResult) => (x.comp === "cup" ? cupName : x.comp === "cl" || x.comp === "el" ? t.comps[x.comp] : null);
  const israeli = country === "Israel";
  // Real names for the people around you (the youth side's are made up).
  const { players: squad } = useSquad(level === "youth" ? { ...myClub, id: `${myClub.id}-youth`, teamRating: myClub.teamRating - 12 } : myClub, locale, israeli, level === "youth", { moves: before.world?.moves, year: before.season?.year });
  const cast = { squad, coach: coach.name, agent: before.agent?.name, israeli, clubId: myClub.id };
  const nation = before.player.nationality;
  const triviaOn = true;
  const trivia = useTriviaData(triviaOn);

  // What happens in between matches is fixed for the half (seeded, so a reload is the same).
  const [plan] = useState(() => {
    const ms = after.season!.matches.slice(offset);
    const at = (f: number) => Math.min(ms.length - 1, Math.floor(f * ms.length));
    const decisions = halfSituations(before, half, { clubCountry: country }).map((d) => ({ ...d, index: at(d.at) }));
    // The fans only go all out after a huge game (one moment a half at most).
    const fanAfter = new Map<number, FanMoment>();
    ms.forEach((x, k) => {
      if (fanAfter.size >= 1 || !x.minutes || !x.rating) return;
      const h = hash(`${after.id}:${half}:${k}`);
      if ((x.rating >= 8.6 || x.goals >= 3 || (x.goals >= 2 && x.rating >= 8.2)) && h % 100 < 80) fanAfter.set(k, FAN_MOMENTS[h % FAN_MOMENTS.length]);
    });
    // Trivia: two a half, not on the same stop as a decision.
    const taken = new Set(decisions.map((d) => d.index));
    const triviaAt = triviaSlots(after.id, year, half).map((f) => {
      let k = at(f);
      while (taken.has(k) && k < ms.length - 1) k++;
      taken.add(k);
      return k;
    });
    // The European draw comes before your first European night.
    const firstEuro = ms.findIndex((x) => x.comp === "cl" || x.comp === "el");
    const draw = after.season!.europe && !prior.some((x) => x.comp === "cl" || x.comp === "el") && firstEuro >= 0 ? { index: firstEuro, comp: after.season!.europe.comp, clubs: after.season!.europe.draw } : null;
    // International breaks (shown when you're called up, or only just missed out).
    const intlAt = (after.season!.intl ?? []).filter((b) => b.half === half && (b.picked || b.close)).map((brk) => ({ brk, index: at(brk.at) }));
    // Big moments in a few of your league matches.
    const moments = new Map(planMoments(before, after, half).map((p) => [p.index, p]));
    // First time on the big stage abroad: choose your name in English (before the draw / the call-up).
    const firstStage = !before.player.intlName ? [...(draw ? [{ index: draw.index, reason: "europe" as const }] : []), ...intlAt.filter((b) => b.brk.picked).map((b) => ({ index: b.index, reason: "national" as const }))].sort((a, b) => a.index - b.index)[0] : undefined;
    return { decisions, fanAfter, triviaAt, draw, intlAt, moments, nameAt: firstStage ?? null };
  });
  const { decisions, fanAfter, triviaAt, draw, intlAt, moments, nameAt } = plan;
  const momentsDone = useRef(new Set<number>());

  const questions = useMemo(() => {
    if (!trivia || !before.trivia) return [];
    const seen = [...before.trivia.seen];
    return triviaAt.map((_, j) => {
      const q = makeQuestion(trivia, before.trivia!.topics, `${before.id}:${year}:${half}:${j}`, seen);
      if (q) seen.push(q.id);
      return q;
    });
  }, [trivia, before, triviaAt, year, half]);

  /** How many of the next matches you sat out suspended (for the red card news). */
  const banLength = (k: number) => {
    let n = 0;
    for (let j = k + 1; j < matches.length && matches[j].banned; j++) n++;
    return k + 1 + n >= matches.length ? n + (after.player.ban ?? 0) : n;
  };

  /** All competition matches up to and including match k of this half. */
  const upTo = (k: number) => [...prior, ...matches.slice(0, k + 1)];

  /** News after a cup / European match: through, out, a trophy. */
  function compMoments(k: number): Moment[] {
    const x = matches[k];
    if (!x.comp || x.comp === "league") return [];
    const comp = compName(x)!;
    if (x.stage) {
      const won = wonTie(x);
      if (won && x.stage === "final") return [{ kind: "trophy", trophy: x.comp as Trophy, subtitle: `${comp} ${year}/${String((year + 1) % 100).padStart(2, "0")}` }];
      if (!won) return [{ kind: "news", icon: "💔", good: false, title: fill(t.compNews.outTitle, { comp }), text: fill(t.compNews.outText, { comp, stage: t.stages[x.stage], club: nameOf(x.opponentId) }) }];
      return [];
    }
    // The last league-phase night: through or out?
    if ((x.comp === "cl" || x.comp === "el") && upTo(k).filter((y) => y.comp === x.comp && !y.stage).length === 6) {
      const pts = euroPoints(upTo(k));
      const next = afterLeaguePhase(pts);
      return [next ? { kind: "news", icon: next === "r16" ? "🌟" : "🎟️", good: true, title: fill(t.compNews.throughTitle, { comp }), text: fill(next === "r16" ? t.compNews.toR16 : t.compNews.toPo, { pts }) } : { kind: "news", icon: "💔", good: false, title: fill(t.compNews.outTitle, { comp }), text: fill(t.compNews.leagueOut, { pts }) }];
    }
    return [];
  }

  const queue = (k: number, which: "pre" | "post"): Moment[] => {
    const x = matches[k];
    if (!x) return [];
    const q: Moment[] = [];
    if (which === "pre") {
      for (const d of decisions) if (d.index === k) q.push({ kind: "decision", situation: d.situation });
      triviaAt.forEach((at, j) => {
        if (at === k && questions[j]) q.push({ kind: "trivia", q: questions[j]!, slot: j });
      });
      if (nameAt && nameAt.index === k) q.push({ kind: "name", reason: nameAt.reason });
      if (draw && draw.index === k) q.push({ kind: "draw", comp: draw.comp, clubs: draw.clubs });
      for (const b of intlAt) if (b.index === k) q.push({ kind: "intl", brk: b.brk });
      if (k > 0 && matches[k - 1].out && !x.out) q.push({ kind: "recovered" });
      // Derby day: the stands, the banners, the hate.
      if (x.derby) {
        q.push({ kind: "derby", index: k });
        // Your calls in the derby (one each half, when you're on the pitch then) — from the match as planned, so a booking doesn't reshuffle the queue.
        const planned = after.season!.matches[offset + k];
        for (let r = 0; r < DERBY_ROUNDS; r++) if (planned && canPlayRound(planned, r)) q.push({ kind: "derbyPlay", index: k, round: r });
      }
      // Called up to the first team (injury crisis)
      if (x.callUp && !matches[k - 1]?.callUp) q.push({ kind: "news", icon: "🚨", good: true, title: t.callUp.title, text: fill(t.callUp.text, { club: clubName(world, myClub.id, locale) }) });
      if (!x.callUp && matches[k - 1]?.callUp) q.push({ kind: "news", icon: "↩️", good: false, title: t.callUp.backTitle, text: t.callUp.backText });
    } else {
      if (x.injured) {
        let n = 0;
        for (let j = k + 1; j < matches.length && matches[j].out; j++) n++;
        if (k + 1 + n >= matches.length) n += after.player.injury?.matches ?? 0;
        q.push({ kind: "injury", injury: x.injured, n: Math.max(1, n), days: x.injuryDays });
      }
      // Cards: sent off, or one booking too many.
      if (x.red) q.push({ kind: "news", icon: "🟥", good: false, title: x.red === "second" ? t.cards.secondTitle : t.cards.redTitle, text: fill(t.cards.banText, { n: x.red === "second" ? 1 : Math.max(1, banLength(k)) }) });
      else if (x.yellowBan) q.push({ kind: "news", icon: "🟨", good: false, title: fill(t.cards.yellowTitle, { n: x.yellowBan }), text: fill(t.cards.banText, { n: x.yellowBan === 5 ? 1 : 2 }) });
      // You scored in the derby: celebrate in their faces, or with class? (from the half as played, so the choice doesn't reshuffle the queue)
      const played = after.season!.matches[offset + k];
      if (played?.derby && played.goals > 0) q.push({ kind: "celebrate", index: k });
      q.push(...compMoments(k));
      const fan = fanAfter.get(k);
      if (fan) q.push({ kind: "fans", moment: fan });
    }
    return q;
  };
  // The summer tournament: shown if your country qualified, or if you've been playing for them.
  const tour = half === 2 ? save.season!.tournament : null;
  const intlThisSeason = (after.season!.intl ?? []).some((b) => b.picked);
  const tourMoments: Moment[] = tour && (tour.qualified || intlThisSeason) ? [{ kind: "tournament", tour }, ...(tour.won && tour.picked ? [{ kind: "trophy", trophy: tour.comp, subtitle: `${t.intl.comps[tour.comp]} ${tour.year}` } as Moment] : [])] : [];
  const endQueue: Moment[] = [
    ...events.filter((e) => e.key === "callUpStay").map((): Moment => ({ kind: "news", icon: "🌟", good: true, title: t.callUp.stayTitle, text: fill(t.callUp.stayText, { club: clubName(world, myClub.id, locale) }) })),
    ...events.filter((e) => e.key === "scouted").map((e): Moment => ({ kind: "news", icon: "🔭", good: true, title: t.scout.title, text: fill(t.scout.text, { club: clubName(world, String(e.params!.club), locale) }) })),
    ...events.filter((e) => e.key === "breakthrough").map((e): Moment => ({ kind: "news", icon: "🚀", good: true, title: t.breakthrough.title, text: fill(t.breakthrough.text, { from: e.params!.from, to: e.params!.to }) })),
    ...events.filter((e) => e.key === "roleDown" || e.key === "roleUp").map((e): Moment => ({ kind: "role", up: e.key === "roleUp", to: e.params!.to as Role })),
    ...events.filter((e) => e.key === "positionChanged" || e.key === "positionKept").map((e): Moment => ({ kind: "news", icon: e.key === "positionChanged" ? "🔄" : "↩️", good: e.key === "positionChanged", title: e.key === "positionChanged" ? t.trial.changedTitle : t.trial.keptTitle, text: fill(e.key === "positionChanged" ? t.trial.changedText : t.trial.keptText, { pos: t.positions[e.params!.pos as keyof typeof t.positions] }) })),
    ...events.filter((e) => e.key === "qualifiedCl" || e.key === "qualifiedEl").map((e): Moment => ({ kind: "news", icon: e.key === "qualifiedCl" ? "⭐" : "🟠", good: true, title: t.compNews.qualifiedTitle, text: fill(t.compNews.qualifiedText, { comp: t.comps[e.key === "qualifiedCl" ? "cl" : "el"] }) })),
    ...tourMoments,
  ];
  /** The banner their (or our) end holds up mid-match in a derby. */
  const tifoFor = (x: MatchResult): LiveTifo => {
    const b = derbyBanners(save, x, world, t, locale);
    return { ...b.theirs, ours: b.ours };
  };
  const clipsOf = (k: number) => {
    const x = matches[k];
    return x ? save.season!.highlights.filter((h) => h.half === half && h.round === x.round && h.opponentId === x.opponentId) : [];
  };

  function toast(items: Omit<Toast, "id">[]) {
    if (!items.length) return;
    const withIds = items.map((x) => ({ ...x, id: `t${++toastSeq.current}` }));
    setToasts((all) => [...all, ...withIds].slice(-3));
    setTimeout(() => setToasts((all) => all.filter((x) => !withIds.includes(x))), 3600);
  }

  /** Little notifications at kick-off: a knockout draw, a European night. */
  function kickoffToasts(k: number) {
    const x = matches[k];
    if (!x?.comp || x.comp === "league") return;
    const comp = compName(x)!;
    if (x.stage) toast([{ icon: STAGE_ICON[x.stage], tone: x.comp === "cl" ? "blue" : "gold", text: fill(t.toasts.koDraw, { comp, stage: t.stages[x.stage], club: nameOf(x.opponentId) }) }]);
    else toast([{ icon: x.comp === "cl" ? "⭐" : "🟠", tone: "blue", text: fill(t.toasts.euroNight, { comp, club: nameOf(x.opponentId) }) }]);
  }

  /** After the final whistle: first goal of the season, a brace, a milestone, through to the next round… */
  function fullTimeToasts(k: number) {
    const x = matches[k];
    const out: Omit<Toast, "id">[] = [];
    const seasonBefore = [...prior, ...matches.slice(0, k)].reduce((s, y) => s + y.goals, 0);
    const careerBefore = before.history.reduce((s, h) => s + h.goals, 0) + seasonBefore;
    if (x.goals >= 3) out.push({ icon: "🎩", text: fill(t.toasts.hatTrick, { name: surname }) });
    else if (x.goals === 2) out.push({ icon: "✌️", text: fill(t.toasts.brace, { name: surname }) });
    if (x.goals && seasonBefore === 0) out.push({ icon: "⚽", tone: "green", text: t.toasts.firstGoal });
    for (const n of [10, 20, 30]) if (seasonBefore < n && seasonBefore + x.goals >= n) out.push({ icon: "🔥", text: fill(t.toasts.seasonGoals, { n }) });
    for (const n of [25, 50, 100, 150, 200, 300]) if (careerBefore < n && careerBefore + x.goals >= n) out.push({ icon: "🐐", text: fill(t.toasts.careerGoals, { n }) });
    if (x.minutes && !before.history.length && !prior.some((y) => y.minutes) && !matches.slice(0, k).some((y) => y.minutes) && level === "first") out.push({ icon: "🌟", tone: "green", text: t.toasts.debut });
    if (x.stage && wonTie(x) && x.stage !== "final") {
      const list = x.comp === "cup" ? CUP_STAGES : EURO_KO;
      const nextStage = list[list.indexOf(x.stage) + 1];
      if (nextStage) out.push({ icon: "✅", tone: "green", text: fill(x.pens === "won" ? t.toasts.throughPens : t.toasts.through, { comp: compName(x)!, stage: t.stages[nextStage] }) });
    }
    toast(out);
  }

  /** Move to a point in the flow, skipping past anything with nothing to show. */
  function go(k: number, st: Step, q = 0) {
    for (;;) {
      if (st === "pre" && !queue(k, "pre")[q]) {
        if (moments.has(k) && !momentsDone.current.has(k)) st = "moment";
        else {
          st = "score";
          kickoffToasts(k);
        }
        if (st === "moment") break;
      } else if (st === "post" && !queue(k, "post")[q]) {
        q = 0;
        const x = matches[k];
        if (x.setPiece && !x.setPiece.result) st = "setpiece";
        else if (k + 1 < matches.length) {
          k++;
          st = "pre";
        } else st = "end";
      } else if (st === "end" && !endQueue[q]) {
        onFinish(saveRef.current);
        return;
      } else break;
    }
    setPos({ i: k, step: st, qi: q });
  }

  const current: Moment | undefined = step === "pre" || step === "post" ? queue(i, step)[qi] : step === "end" ? endQueue[qi] : undefined;
  const next = () => (i + 1 < matches.length ? go(i + 1, "pre") : go(i, "end"));

  /** Close the moment on screen and move on. */
  const closeMoment = () => go(i, step, qi + 1);

  // The first match may have nothing before it.
  useEffect(() => {
    if (step === "pre" && !current) {
      const timer = setTimeout(() => go(i, "pre"), 0);
      return () => clearTimeout(timer);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only on mount / position change
  }, [i, step, qi]);

  const shownMatches = matches.slice(0, i + (step === "pre" || step === "score" ? 0 : 1));
  const goals = shownMatches.reduce((s, x) => s + x.goals, 0);
  const assists = shownMatches.reduce((s, x) => s + x.assists, 0);
  const rated = shownMatches.filter((x) => x.rating);
  const avg = rated.length ? (rated.reduce((s, x) => s + x.rating!, 0) / rated.length).toFixed(2) : "–";

  return (
    <section className="mx-auto max-w-3xl pb-[max(1.5rem,env(safe-area-inset-bottom))]">

      {/* Full-screen moments between matches */}
      {current?.kind === "decision" && (
        <SituationTakeover
          key={current.situation.id}
          save={save}
          world={world}
          locale={locale}
          situation={current.situation}
          t={t}
          cast={cast}
          won={gambleWon(before, half, current.situation.id)}
          half={half}
          onChoose={(opt) => {
            setSave(chooseSituation(saveRef.current, half, current.situation.id, opt, world));
            closeMoment();
          }}
        />
      )}
      {current?.kind === "trivia" && trivia && (
        <TriviaTakeover
          key={current.q.id}
          data={trivia}
          q={current.q}
          t={t}
          locale={locale}
          onDone={(right) => {
            const s = saveRef.current;
            const tv = s.trivia ?? { topics: [], seen: [], right: 0, asked: 0 };
            setSave({
              ...s,
              trivia: { ...tv, seen: [...tv.seen, current.q.id].slice(-400), asked: tv.asked + 1, right: tv.right + (right ? 1 : 0) },
              player: right ? { ...s.player, trainingPoints: s.player.trainingPoints + 1 } : s.player,
              season: { ...s.season!, trivia: { ...s.season!.trivia, [`${half}:${current.slot}`]: right } },
            });
            closeMoment();
          }}
        />
      )}
      {current?.kind === "name" && (
        <NameTakeover
          save={save}
          t={t}
          reason={current.reason}
          onDone={(n) => {
            const s = saveRef.current;
            setSave({ ...s, player: { ...s.player, intlName: n } });
            closeMoment();
          }}
        />
      )}
      {step === "moment" && m && opp && moments.get(i) && (
        <MomentTakeover
          key={`mo${i}`}
          save={save}
          planned={moments.get(i)!}
          opp={opp}
          oppLevel={level === "youth" ? opp.teamRating - 12 : opp.teamRating}
          oppName={nameOf(opp.id)}
          surname={surname}
          t={t}
          onPick={(mv, hesitated) => {
            momentsDone.current.add(i);
            const r = resolveMoment(saveRef.current, offset + i, half, moments.get(i)!, mv, level === "youth" ? opp.teamRating - 12 : opp.teamRating, hesitated);
            setSave(r.save);
            return { ok: r.ok, roll: r.roll, chance: r.chance };
          }}
          onDone={() => {
            momentsDone.current.add(i);
            kickoffToasts(i);
            setPos({ i, step: "score", qi: 0 });
          }}
        />
      )}
      {current?.kind === "derby" && matches[current.index] && <DerbyTakeover key={`d${current.index}`} save={save} m={matches[current.index]} world={world} t={t} locale={locale} onClose={closeMoment} />}
      {current?.kind === "derbyPlay" && matches[current.index] && (
        <DerbyPlayTakeover
          key={`dp${current.index}:${current.round}`}
          save={save}
          m={matches[current.index]}
          round={current.round}
          oppLevel={world.clubs.find((c) => c.id === matches[current.index].opponentId)?.teamRating ?? 70}
          t={t}
          onPick={(a) => {
            const r = derbyAction(saveRef.current, offset + current.index, current.round, a, world.clubs.find((c) => c.id === matches[current.index].opponentId)?.teamRating ?? 70);
            setSave(r.save);
            return { play: r.play };
          }}
          onClose={closeMoment}
        />
      )}
      {current?.kind === "celebrate" && matches[current.index] && (
        <CelebrateTakeover
          key={`c${current.index}`}
          save={save}
          m={matches[current.index]}
          t={t}
          onPick={(c) => {
            const r = celebrate(saveRef.current, offset + current.index, c, hash);
            setSave(r.save);
            return { booked: r.booked };
          }}
          onClose={closeMoment}
        />
      )}
      {current?.kind === "draw" && <DrawTakeover comp={current.comp} clubs={current.clubs.map((id) => world.clubs.find((c) => c.id === id)!).filter(Boolean)} names={current.clubs.map((id) => clubName(world, id, locale))} t={t} onClose={closeMoment} />}
      {current?.kind === "intl" && <IntlTakeover key={`intl${current.brk.at}`} brk={current.brk} country={nation} locale={locale} t={t} onClose={closeMoment} />}
      {current?.kind === "tournament" && tour && <TournamentTakeover tour={tour} save={save} country={nation} locale={locale} t={t} onMove={(idx, move) => setSave(chooseTourMoment(saveRef.current, idx, move))} onClose={closeMoment} />}
      {current?.kind === "injury" && <NewsTakeover icon="🩹" tone="bad" title={fill(t.injury.title, { kind: t.injury.kinds[current.injury] })} text={fill(t.injury.text, { n: current.n, time: injuryTime(current.days, current.n, t) })} t={t} onClose={closeMoment} />}
      {current?.kind === "recovered" && <NewsTakeover icon="💪" tone="good" title={t.injury.backTitle} text={t.injury.backText} t={t} onClose={closeMoment} />}
      {current?.kind === "news" && <NewsTakeover icon={current.icon} tone={current.good ? "good" : "bad"} title={current.title} text={current.text} t={t} onClose={closeMoment} />}
      {current?.kind === "trophy" && <Celebration trophies={[current.trophy]} t={t} subtitle={current.subtitle} onClose={closeMoment} />}
      {current?.kind === "fans" && (
        <FanTakeover
          moment={current.moment}
          name={name}
          number={before.player.kit}
          kit={myKit}
          club={clubName(world, myClub.id, locale)}
          t={t}
          onClose={() => {
            const s = saveRef.current;
            setSave({ ...s, bars: { ...s.bars, fans: Math.min(100, s.bars.fans + 4) } });
            closeMoment();
          }}
        />
      )}
      {current?.kind === "role" && (
        <NewsTakeover
          tone={current.up ? "good" : "bad"}
          face={<Face seed={coach.face} kind="manager" kit={myKit} className="size-full" />}
          title={`${t.seasonEnd.manager} · ${coach.name}`}
          text={fill(current.up ? t.roleNews.up : t.roleNews.down, { role: t.roles[current.to] })}
          t={t}
          onClose={closeMoment}
        />
      )}

      {/* Top bar: progress, your numbers, the speed button — always in reach */}
      <div className="sticky top-14 z-30 border-b bg-background/90 px-4 py-2 backdrop-blur">
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between text-xs font-semibold">
              <span>{fill(t.play.matchOf, { n: Math.min(i + 1, matches.length), total: matches.length })}</span>
              <span className="flex gap-2.5 tabular-nums">
                <span key={`g${goals}`} className={cn("animate-pop", goals > 0 && "rounded-full bg-amber-400 px-1.5 text-black")}>
                  ⚽ {goals}
                </span>
                <span key={`a${assists}`} className="animate-pop">
                  🅰 {assists}
                </span>
                <span>★ {avg}</span>
              </span>
            </div>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted">
              <div className="h-full rounded-full bg-primary transition-all duration-500" style={{ width: `${((i + (step === "score" || step === "pre" ? 0.5 : 1)) / matches.length) * 100}%` }} />
            </div>
          </div>
          <button
            type="button"
            onClick={() => setFast(!fast)}
            aria-pressed={fast}
            className={cn("flex h-10 shrink-0 items-center gap-1 rounded-full border px-3 text-sm font-black transition active:scale-95", fast ? "border-amber-400 bg-amber-400 text-black shadow-[0_0_16px_rgba(251,191,36,0.5)]" : "bg-card hover:bg-muted")}
          >
            <FastForwardIcon className="size-4" aria-hidden /> {fast ? "×4" : t.play.fast}
          </button>
        </div>
        <Toasts items={toasts} />
      </div>

      <div className="grid gap-4 px-4 pt-4">
        {m && step === "setpiece" && m.setPiece && (
          <div className="-mx-4 sm:mx-0">
            <SetPieceGame
              key={`sp${i}`}
              sp={m.setPiece}
              t={t}
              myKit={myKit}
              oppKit={oppKit}
              minute={m.setPiece.minute}
              playerNumber={before.player.kit}
              playerName={before.player.name}
              onShoot={(zone: Zone, quality: number) => {
                const resolved = resolveSetPiece(saveRef.current, offset + i, zone, quality);
                setSave(resolved);
                return resolved.season!.matches[offset + i].setPiece!.result!;
              }}
              onDone={next}
            />
          </div>
        )}

        {m && opp && (step === "score" || step === "pre") && (
          <LiveMatch
            key={`live${i}`}
            m={m}
            myClub={myClub}
            opp={opp}
            myName={m.callUp ? clubName(world, myClub.id, locale) : myName}
            oppName={m.callUp ? clubName(world, opp.id, locale) : nameOf(opp.id)}
            comp={m.callUp ? `🚨 ${t.callUp.badge}` : compName(m)}
            stage={m.stage ? t.stages[m.stage] : null}
            surname={surname}
            seed={hash(`${after.id}:${half}:${i}`)}
            goalMinutes={save.season!.highlights.filter((h) => h.half === half && h.round === m.round && h.opponentId === m.opponentId && h.kind === "goal").map((h) => h.minute)}
            clips={clipsOf(i).filter((h) => !h.id.startsWith("hm"))}
            hows={m.hows}
            tifo={m.derby ? tifoFor(m) : null}
            isKeeper={before.player.position === "GK"}
            speed={fast ? 4 : 1}
            running={step === "score"}
            t={t}
            onDone={() => {
              fullTimeToasts(i);
              go(i, "post");
            }}
          />
        )}
        {m && opp && step === "post" && <MatchCard m={m} myName={myName} oppName={nameOf(opp.id)} myClub={myClub} opp={opp} comp={compName(m)} t={t} big />}

        {/* Results so far */}
        {done.length > 0 && (
          <ol className="grid gap-1.5">
            {[...done].reverse().map((x, k) => {
              const o = world.clubs.find((c) => c.id === x.opponentId)!;
              return <MatchCard key={done.length - k} m={x} myName={myName} oppName={nameOf(o.id)} myClub={myClub} opp={o} comp={compName(x)} t={t} />;
            })}
          </ol>
        )}
      </div>
    </section>
  );
}

/**
 * The match, live: the clock runs to 90' at one steady pace. Goals go in at
 * their minute; yours stop the clock — the whole card celebrates, with your
 * name. A ticker under the score tells the story (your chances, saves, your
 * assists), and a timeline marks every goal. Then the final whistle and your rating.
 */
type LiveEvent = { min: number; kind: "goal" | "against" | "chanceMe" | "chance" | "oppChance" | "saveMe"; me?: boolean; assist?: boolean; how?: GoalHow };
const TICK_MS = 22;
const HOLD_MS: Record<LiveEvent["kind"], number> = { goal: 700, against: 650, chanceMe: 350, chance: 0, oppChance: 0, saveMe: 350 };

type LiveTifo = { kit: Kit; text: string; look?: TifoLook; ours?: { kit: Kit; text: string; look?: TifoLook } };

function LiveMatch({ m, myClub, opp, myName, oppName, comp, stage, surname, seed, goalMinutes, clips, hows, tifo, isKeeper, speed, running, t, onDone }: { m: MatchResult; myClub: WorldClub; opp: WorldClub; myName: string; oppName: string; comp: string | null; stage: string | null; surname: string; seed: number; goalMinutes: number[]; clips: Highlight[]; hows?: GoalHow[]; tifo?: LiveTifo | null; isKeeper: boolean; speed: number; running: boolean; t: CareerDict; onDone: () => void }) {
  const [minute, setMinute] = useState(0);
  const [finished, setFinished] = useState(false);
  const assistMinutes = useMemo(() => clips.filter((h) => h.kind === "assist").map((h) => h.minute), [clips]);
  // When things happen (seeded): your goals at your highlight minutes, the rest spread out.
  // When you're on the pitch (a sub comes on late, a starter may go off).
  const onMin = m.minutes ? (m.started ? 1 : Math.max(1, 90 - m.minutes)) : 91;
  const offMin = m.minutes && m.started ? Math.min(90, m.minutes) : 90;
  const events = useMemo(() => {
    const rng = new Rng(seed);
    const r = () => rng.next();
    const on = m.minutes ? (m.started ? 1 : Math.max(1, 90 - m.minutes)) : 91;
    const off = m.minutes && m.started ? Math.min(90, m.minutes) : 90;
    const inPlay = () => on + Math.floor(r() * Math.max(1, off - on));
    const mine = [...goalMinutes].slice(0, m.goals);
    while (mine.length < m.goals) mine.push(inPlay());
    const out: LiveEvent[] = mine.sort((a, b) => a - b).map((min, k) => ({ min, kind: "goal", me: true, how: hows?.[k] }));
    let assists = m.assists;
    while (out.length < m.goalsFor) {
      const assist = assists > 0;
      if (assist) assists--;
      out.push({ min: assist ? (assistMinutes[m.assists - assists - 1] ?? inPlay()) : 1 + Math.floor(r() * 89), kind: "goal", assist });
    }
    for (let k = 0; k < m.goalsAgainst; k++) out.push({ min: 1 + Math.floor(r() * 89), kind: "against" });
    // A bit of story: your near misses (or saves, in goal), a chance each way.
    if (m.minutes) for (let k = 0; k < 1 + Math.floor(r() * 2); k++) out.push({ min: inPlay(), kind: isKeeper ? "saveMe" : "chanceMe" });
    out.push({ min: 1 + Math.floor(r() * 89), kind: "chance" }, { min: 1 + Math.floor(r() * 89), kind: "oppChance" });
    const taken = new Set<number>();
    return out
      .sort((a, b) => a.min - b.min)
      .map((e) => {
        let min = Math.min(90, Math.max(1, e.min));
        while (taken.has(min) && min < 90) min++;
        taken.add(min);
        return { ...e, min };
      });
  }, [seed, goalMinutes, assistMinutes, hows, isKeeper, m.goals, m.goalsFor, m.goalsAgainst, m.assists, m.minutes, m.started]);

  useEffect(() => {
    if (!running) return;
    if (finished) {
      const timer = setTimeout(onDone, m.out ? 350 : 1000 / speed);
      return () => clearTimeout(timer);
    }
    // The clock stops for a moment when something happens — longest for your goal.
    const now = events.find((e) => e.min === minute);
    // Fast forward still stops a little on your goals, so you see them.
    const hold = (now ? (now.me ? Math.max(700, 1600 / speed) : HOLD_MS[now.kind] / speed) : 0 + (m.minutes && !m.started && minute === onMin ? 1200 / speed : 0)) + (tifo && (minute === 30 || minute === 64) ? Math.max(900, 2600 / speed) : 0);
    const timer = setTimeout(() => {
      if (minute >= 90) return setFinished(true);
      setMinute((x) => x + 1);
      // Off the pitch the match runs by quicker: you're watching, not playing.
    }, m.out ? 4 : (TICK_MS / speed) * (minute < onMin || minute > offMin ? 0.35 : 1) + hold);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a clock: re-run on every tick
  }, [minute, running, finished, events, speed]);


  const happened = events.filter((e) => e.min <= minute);
  const goals = happened.filter((e) => e.kind === "goal" || e.kind === "against");
  const gf = goals.filter((g) => g.kind === "goal").length;
  const ga = goals.length - gf;
  const latest = happened.at(-1);
  const fresh = latest && minute - latest.min < 8 ? latest : null;
  const myGoalNow = !!fresh?.me && minute - fresh.min < 5 && !finished;
  const [hName, aName, hClub, aClub, hG, aG] = m.home ? [myName, oppName, myClub, opp, gf, ga] : [oppName, myName, opp, myClub, ga, gf];
  const res = m.goalsFor > m.goalsAgainst ? "w" : m.goalsFor === m.goalsAgainst ? "d" : "l";
  const tk = t.play.ticker;
  const line = (e: LiveEvent) =>
    e.kind === "goal" ? (e.me ? goalLine(t, e.how, surname) : e.assist ? fill(tk.assist, { name: surname }) : tk.goal) : e.kind === "against" ? fill(tk.against, { club: oppName }) : e.kind === "chanceMe" ? fill(tk.chanceMe, { name: surname }) : e.kind === "saveMe" ? fill(tk.saveMe, { name: surname }) : e.kind === "chance" ? tk.chance : fill(tk.oppChance, { club: oppName });

  return (
    <div
      className={cn(
        "animate-rise relative overflow-hidden rounded-3xl p-5 text-white shadow-xl transition-shadow",
        m.comp === "cl" ? "bg-gradient-to-br from-blue-900 via-indigo-950 to-slate-950" : m.comp === "el" ? "bg-gradient-to-br from-orange-800 via-stone-900 to-stone-950" : m.comp === "cup" ? "bg-gradient-to-br from-amber-700 via-stone-900 to-stone-950" : "bg-gradient-to-br from-emerald-800 via-slate-900 to-slate-950",
        myGoalNow && "shadow-[0_0_0_4px_rgba(251,191,36,0.9),0_0_60px_rgba(251,191,36,0.6)]",
      )}
    >
      {/* A derby: flares burn all match long */}
      {tifo && !finished && <PyroStrip />}
      {/* pitch stripes */}
      <div aria-hidden className="pointer-events-none absolute inset-0 opacity-[0.07]" style={{ background: "repeating-linear-gradient(90deg, #fff 0 24px, transparent 24px 48px)" }} />
      {/* Your goal: the card goes gold */}
      {myGoalNow && (
        <div key={`me${fresh!.min}`} aria-live="assertive" className="pointer-events-none absolute inset-0 z-20 grid place-items-center animate-pop bg-gradient-to-br from-amber-300 via-amber-500 to-orange-600 text-black">
          <div className="text-center">
            <p className="text-5xl" aria-hidden>
              ⚽🔥
            </p>
            <p className="font-heading text-5xl font-black tracking-tight uppercase">{t.play.goal}!</p>
            <p className="font-heading text-2xl font-black">{surname}</p>
            {fresh!.how && <p className="mx-auto max-w-[16rem] text-sm font-bold">{goalLine(t, fresh!.how, surname)}</p>}
            <p className="text-sm font-bold tabular-nums">
              {fresh!.min}&apos; · {hG}–{aG}
            </p>
          </div>
        </div>
      )}
      <div className="relative">
        {/* Where you are right now */}
        {!finished && (minute < onMin || minute > offMin || m.out || m.banned) && (
          <div className="animate-rise mb-3 flex items-center justify-center gap-2 rounded-xl bg-black/40 px-3 py-1.5 text-sm font-bold ring-1 ring-white/15">
            <span aria-hidden>{m.out ? "🩹" : m.banned ? "🟥" : minute > offMin ? (m.red ? "🟥" : "🔁") : "🪑"}</span>
            <span>{m.out ? t.injury.injured : m.banned ? t.cards.suspended : minute > offMin ? (m.red ? t.cards.sentOff : t.play.subbedOff) : !m.minutes ? t.play.benchAll : t.play.benchNow}</span>
            {!m.out && !m.banned && (m.minutes ?? 0) > 0 && minute < onMin && <span className="rounded-full bg-amber-400 px-2 py-px text-xs text-black tabular-nums">{fill(t.play.warmingUp, { min: onMin })}</span>}
            <span className="ms-1 rounded-full bg-white/15 px-1.5 py-px text-[10px] font-black">⏩</span>
          </div>
        )}
        {!finished && (m.minutes ?? 0) > 0 && !m.started && minute === onMin && (
          <div className="animate-pop mb-3 rounded-xl bg-emerald-500 px-3 py-1.5 text-center text-sm font-black">🔼 {fill(t.play.subOnNow, { name: surname })}</div>
        )}
        <div className="mb-3 flex items-center justify-between gap-2 text-xs font-bold text-white/70">
          <span className="flex min-w-0 items-center gap-1.5">
            <span className="truncate">{comp ? `${comp}${stage ? ` · ${stage}` : ""}` : t.comps.league}</span>
            {m.fire && <span className="animate-heart shrink-0 rounded-full bg-orange-500 px-2 py-px text-[10px] font-black text-white">🔥 {m.fire === 2 ? t.fire.onFire : t.fire.hot}</span>}
          </span>
          <span className={cn("shrink-0 rounded-full px-2 py-0.5 tabular-nums", finished ? "bg-white/15" : "bg-rose-600 text-white")}>{finished ? t.play.fullTime : `${minute}'`}</span>
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
          <div className="flex min-w-0 flex-col items-center gap-1.5 text-center">
            <Crest club={hClub} className="size-14 sm:size-16" />
            <span className={cn("line-clamp-2 text-sm leading-tight", m.home && "font-bold")}>{hName}</span>
          </div>
          <div className="flex flex-col items-center">
            {/* Follows the page direction, so each number sits next to its team. */}
            <span key={`${hG}-${aG}`} className="animate-pop flex gap-1.5 font-heading text-5xl font-black tabular-nums">
              <span>{hG}</span>
              <span>–</span>
              <span>{aG}</span>
            </span>
            {finished && m.pens && <span className="mt-1 rounded-full bg-white/15 px-2 py-0.5 text-xs font-bold">{m.pens === "won" ? t.play.pensWon : t.play.pensLost}</span>}
          </div>
          <div className="flex min-w-0 flex-col items-center gap-1.5 text-center">
            <Crest club={aClub} className="size-14 sm:size-16" />
            <span className={cn("line-clamp-2 text-sm leading-tight", !m.home && "font-bold")}>{aName}</span>
          </div>
        </div>

        {/* Timeline: the clock and every goal on it (yours in gold) */}
        <div dir="ltr" className="relative mt-4 h-2 rounded-full bg-white/10" aria-hidden>
          <div className="absolute inset-y-0 left-0 rounded-full bg-white/35" style={{ width: `${(minute / 90) * 100}%` }} />
          {goals.map((g) => (
            <span key={`${g.kind}${g.min}`} className={cn("animate-pop absolute top-1/2 grid -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full text-[9px]", g.me ? "size-5 bg-amber-400 ring-2 ring-white" : g.kind === "goal" ? "size-3.5 bg-emerald-400" : "size-3.5 bg-rose-500")} style={{ left: `${(g.min / 90) * 100}%` }}>
              {g.me ? "⚽" : ""}
            </span>
          ))}
        </div>

        {/* Derby: their end holds up the banner around the half hour */}
        {tifo && !finished && minute >= 30 && minute <= 42 && (
          <div className="animate-rise mt-3">
            <Tifo kit={tifo.kit} text={tifo.text} look={tifo.look} fire label={`😡 ${t.derby.theirEnd}`} />
          </div>
        )}
        {/* …and around the hour our end answers */}
        {tifo?.ours && !finished && minute >= 64 && minute <= 76 && (
          <div className="animate-rise mt-3">
            <Tifo kit={tifo.ours.kit} text={tifo.ours.text} look={tifo.ours.look} fire label={`💪 ${t.derby.ourEnd}`} />
          </div>
        )}
        {/* Ticker, then the final whistle and your rating */}
        <div className="mt-3 flex min-h-10 items-center justify-center text-center">
          {!finished && fresh && !myGoalNow && (
            <span key={`${fresh.kind}${fresh.min}`} className={cn("animate-rise rounded-full px-3 py-1 text-sm font-bold", fresh.kind === "goal" ? (fresh.assist ? "bg-amber-400 text-black" : "bg-emerald-500") : fresh.kind === "against" ? "bg-rose-600" : fresh.kind === "chanceMe" || fresh.kind === "saveMe" ? "bg-white/20" : "bg-white/10 text-white/80")}>
              <span className="tabular-nums opacity-80">{fresh.min}&apos;</span> {line(fresh)}
            </span>
          )}
          {finished && (
            <span className="animate-pop flex flex-wrap items-center justify-center gap-2 text-sm font-bold">
              {m.out ? (
                <span className="rounded-full bg-rose-500/30 px-3 py-1">🩹 {t.injury.injured}</span>
              ) : m.banned ? (
                <span className="rounded-full bg-rose-500/30 px-3 py-1">🟥 {t.cards.suspended}</span>
              ) : m.minutes ? (
                <>
                  {m.red ? <span className="rounded-md bg-rose-600 px-1.5 py-0.5 text-xs">🟥 {t.cards.sentOff}</span> : m.yellow ? <span aria-label={t.cards.yellow}>🟨</span> : null}
                  <span className={cn("rounded-lg px-2 py-0.5 text-base text-white tabular-nums", m.rating! >= 7.5 ? "bg-emerald-500" : m.rating! >= 6.5 ? "bg-amber-500" : "bg-rose-600")}>{m.rating}</span>
                  <span className="text-white/80">{m.started ? t.play.started : fill(t.play.subOn, { min: m.minutes })}</span>
                  {m.goals > 0 && <span className="rounded-full bg-amber-400 px-2 py-0.5 text-black">⚽×{m.goals}</span>}
                  {m.assists > 0 && <span className="rounded-full bg-sky-400 px-2 py-0.5 text-black">🅰×{m.assists}</span>}
                </>
              ) : (
                <span className="text-white/70">{t.dashboard.didNotPlay}</span>
              )}
              <span className={cn("rounded px-1.5 text-xs", res === "w" ? "bg-emerald-500" : res === "d" ? "bg-slate-500" : "bg-rose-600")}>{t.play.result[res]}</span>
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

function MatchCard({ m, myName, oppName, myClub, opp, comp, t, big }: { m: MatchResult; myName: string; oppName: string; myClub: WorldClub; opp: WorldClub; comp: string | null; t: CareerDict; big?: boolean }) {
  const res = m.goalsFor > m.goalsAgainst ? "w" : m.goalsFor === m.goalsAgainst ? "d" : "l";
  const [hName, aName, hClub, aClub, hG, aG] = m.home ? [myName, oppName, myClub, opp, m.goalsFor, m.goalsAgainst] : [oppName, myName, opp, myClub, m.goalsAgainst, m.goalsFor];
  const sp = m.setPiece?.result;
  return (
    <li
      className={cn(
        "flex min-w-0 list-none flex-col gap-1 rounded-xl border bg-card",
        big ? "animate-rise gap-3 p-5 shadow-lg" : "px-3 py-2 text-sm",
        !big && (res === "w" ? "border-s-4 border-s-emerald-500" : res === "d" ? "border-s-4 border-s-slate-400" : "border-s-4 border-s-rose-500"),
        m.out && "opacity-80",
      )}
    >
      {comp && <span className={cn("self-start rounded px-1.5 py-0.5 text-[10px] font-bold uppercase", m.comp === "cl" ? "bg-blue-600 text-white" : m.comp === "el" ? "bg-orange-600 text-white" : "bg-amber-500 text-black")}>{comp}</span>}
      <div className={cn("flex w-full items-center gap-2", big && "justify-center gap-4")}>
        <span className={cn("flex min-w-0 flex-1 items-center justify-end gap-2 text-end", m.home && "font-bold")}>
          <span className="min-w-0 truncate">{hName}</span>
          <Crest club={hClub} className={big ? "size-12" : "size-5"} />
        </span>
        <span className={cn("flex shrink-0 gap-1 rounded-lg bg-foreground px-2 font-heading font-black text-background tabular-nums", big ? "px-4 py-1 text-4xl" : "text-base")}>
          <span>{hG}</span>
          <span>–</span>
          <span>{aG}</span>
        </span>
        <span className={cn("flex min-w-0 flex-1 items-center gap-2", !m.home && "font-bold")}>
          <Crest club={aClub} className={big ? "size-12" : "size-5"} />
          <span className="min-w-0 truncate">{aName}</span>
        </span>
      </div>
      <div className={cn("flex flex-wrap items-center gap-2 text-xs", big ? "justify-center text-sm" : "justify-end")}>
        {m.pens && <span className="text-muted-foreground">{m.pens === "won" ? t.play.pensWon : t.play.pensLost}</span>}
        {m.minutes ? (
          <>
            <span className={cn("rounded px-1.5 py-0.5 font-bold text-white tabular-nums", m.rating! >= 7.5 ? "bg-emerald-600" : m.rating! >= 6.5 ? "bg-amber-500" : "bg-rose-600")}>{m.rating}</span>
            {m.goals > 0 && <span className="rounded bg-amber-400 px-1.5 py-0.5 font-bold text-black">⚽×{m.goals}</span>}
            {m.assists > 0 && <span>🅰×{m.assists}</span>}
            {m.injured && <span className="font-semibold text-rose-600">🩹 {t.injury.kinds[m.injured]}</span>}
            {m.red ? <span title={t.cards.sentOff}>🟥</span> : m.yellow ? <span title={t.cards.yellow}>🟨</span> : null}
            {sp && <span>{sp.outcome === "goal" ? (m.setPiece!.kind === "penaltySave" ? "🥅✗" : "🎯✓") : m.setPiece!.kind === "penaltySave" ? "🧤✓" : "🎯✗"}</span>}
          </>
        ) : m.out ? (
          <span className={cn("rounded-full bg-rose-500/15 px-2 py-0.5 font-semibold text-rose-700 dark:text-rose-300", big && "px-3 py-1 text-base")}>🩹 {t.injury.injured}</span>
        ) : m.banned ? (
          <span className={cn("rounded-full bg-rose-500/15 px-2 py-0.5 font-semibold text-rose-700 dark:text-rose-300", big && "px-3 py-1 text-base")}>🟥 {t.cards.suspended}</span>
        ) : (
          <span className="text-muted-foreground">{t.dashboard.didNotPlay}</span>
        )}
      </div>
    </li>
  );
}
