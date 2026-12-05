"use client";

import { MicIcon, SkipForwardIcon } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import type { Locale } from "@/i18n/config";
import { seasonSummary } from "@/lib/engine/season-end";
import { awardsNight, ballonMiss, ballonParts, ballonSpeech, ballonVote, type Candidate, finishAwardsNight, MISS_ANSWERS, MISS_ODDS, type MissAnswer, type Nominee, setBallon, type ShowSection, SPEECH_IDS, SPEECHES, type SpeechId } from "@/lib/engine/ceremony";
import { checkRecords } from "@/lib/engine/records";
import { hash } from "@/lib/engine/people";
import { Rng } from "@/lib/engine/rng";
import type { Bars, CareerSave, Trophy, World } from "@/lib/engine/types";
import { cn } from "@/lib/utils";
import { leagueFiles } from "../manager/common";
import { Crest } from "./crest";
import { EffectChip } from "./effect-chip";
import { Face } from "./face";
import { type CareerDict, clubName, fill, teamName } from "./helpers";
import { slotNames } from "./league-leaders";
import { TrophyArt } from "./trophy";
import { useSquads } from "./use-squad";
import { madeTeams, teamsOfYear, type XiCandidate } from "@/lib/engine/teams";
import type { Position } from "@/lib/engine/types";
import { TeamsOfYearView } from "./v16";
import { isCaptain } from "@/lib/engine/captain";

type Stage =
  | { kind: "silver" }
  | { kind: "intro" }
  | { kind: "ballonOut" }
  | { kind: "section"; i: number; open: boolean }
  | { kind: "speech"; pick?: SpeechId }
  | { kind: "ballonLoading" }
  | { kind: "invite" }
  | { kind: "ballon"; shown: number }
  | { kind: "ballonSpeech"; pick?: SpeechId }
  | { kind: "miss"; pick?: MissAnswer }
  | { kind: "teams" }
  | { kind: "end" };

const TROPHY_OF: Record<ShowSection, Trophy> = { champion: "league", goldenBoot: "goldenBoot", playmaker: "playmaker", playerOfSeason: "playerOfSeason", goldenGlove: "goldenGlove", wall: "wall" };

/**
 * The season's awards night, on stage: each award gets its nominees and an
 * envelope. Win one and you make a speech. Then, if the world's voters
 * noticed you, the Ballon d'Or — presented by a different legend every year.
 * Every part can be skipped.
 */
export function AwardsNight({ save, world, t, locale, trophies, onDone }: { save: CareerSave; world: World; t: CareerDict; locale: Locale; trophies: Trophy[]; onDone: (s: CareerSave) => void }) {
  const sh = t.show;
  const b = t.ballon;
  // Only the awards you're up for: the rest of the night happens without you.
  const sections = useMemo(() => awardsNight(save).filter((x) => x.nominees.some((n) => n.you)), [save]);
  const [stage, setStage] = useState<Stage>({ kind: save.contract?.level === "first" ? "silver" : "intro" });
  // The save as the night goes on (speech, the vote): stored when the show ends.
  const [cur, setCur] = useState(save);
  const won = sections.filter((x) => x.nominees[0]?.you);
  const league = world.leagues.find((l) => l.key === save.season?.leagueKey);
  const israeli = league?.country === "Israel";
  const youth = save.contract?.level === "youth";
  const clubs = useMemo(() => [...new Set(sections.flatMap((x) => x.nominees.map((n) => n.clubId)))].map((id) => world.clubs.find((c) => c.id === id)).filter((c) => !!c), [sections, world]);
  const squads = useSquads(clubs, locale, israeli, youth, { moves: save.world?.moves, year: save.season?.year });
  const nameOf = (n: Nominee) => (n.you && n.line ? save.player.name : n.line ? (slotNames(squads[n.clubId], n.clubId, israeli)[n.line.slot] ?? "") : teamName(world, n.clubId, locale, save.contract?.level ?? "first", save.player.age));
  const ballon = cur.season?.ballon;
  const firstTeam = save.contract?.level === "first";
  const seasonLabel = `${save.season!.year}/${String((save.season!.year + 1) % 100).padStart(2, "0")}`;

  /** After the league's awards: the Ballon d'Or (first-team players only), or the end. */
  const toBallon = (s: CareerSave) => {
    setCur(s);
    if (!firstTeam) return setStage({ kind: "end" });
    setStage(s.season?.ballon !== undefined && s.season.xis !== undefined ? afterVote(s) : { kind: "ballonLoading" });
  };
  const afterVote = (s: CareerSave): Stage => {
    const v = s.season?.ballon;
    return v && v.place >= 1 && v.place <= 10 ? { kind: "invite" } : v && v.place > 10 ? { kind: "ballonOut" } : endOr(s);
  };
  /** The teams of the year come last — when you made at least one of them. */
  const endOr = (s: CareerSave): Stage => (madeTeams(s.season?.xis).length ? { kind: "teams" } : { kind: "end" });
  const afterAwards = (s: CareerSave) => (won.length ? setStage({ kind: "speech" }) : toBallon(s));

  // The vote needs the world's best players: every league's squads.
  useEffect(() => {
    if (stage.kind !== "ballonLoading") return;
    let live = true;
    leagueFiles(world.leagues.filter((l) => l.tier === 1 || l.strength >= 60).map((l) => l.key)).then(
      (files) => {
        if (!live) return;
        const cands: Candidate[] = Object.entries(files).flatMap(([clubId, rows]) => rows.filter((r) => r[3] >= 82).map((r) => ({ name: r[0], clubId, rating: r[3] })));
        const voted = cur.season?.ballon !== undefined ? cur : setBallon(cur, ballonVote(cur, world, cands, trophies));
        // UEFA, FIFA and the Ballon d'Or each name their XI (they don't agree).
        const pool: XiCandidate[] = Object.entries(files).flatMap(([clubId, rows]) => rows.filter((r) => r[3] >= 79).map((r) => ({ name: r[0], clubId, pos: r[1] as Position, rating: r[3] })));
        const next = { ...voted, season: { ...voted.season!, xis: teamsOfYear(voted, world, pool, trophies) } };
        setCur(next);
        setStage(afterVote(next));
      },
      () => {
        if (!live) return;
        setStage({ kind: "end" });
      },
    );
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage.kind]);

  // Done: store the night (records like a Ballon d'Or can fall here too).
  useEffect(() => {
    if (stage.kind !== "end") return;
    const final = checkRecords(cur.season?.ceremony?.done ? cur : finishAwardsNight(cur), world, trophies);
    onDone(final);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage.kind]);

  const skipAll = () => {
    if (stage.kind === "silver") return setStage({ kind: "intro" });
    if (stage.kind === "intro" || stage.kind === "section") return afterAwards(cur);
    if (stage.kind === "invite" || stage.kind === "ballon") return setStage(ballon?.place === 1 ? { kind: "ballonSpeech" } : ballon && ballon.place <= 5 ? { kind: "miss" } : endOr(cur));
  };
  const skippable = stage.kind === "silver" || stage.kind === "intro" || stage.kind === "section" || stage.kind === "invite" || stage.kind === "ballon";
  const ballonStage = ["invite", "ballon", "ballonSpeech", "miss", "ballonOut"].includes(stage.kind);

  return (
    <div role="dialog" aria-modal="true" aria-label={ballonStage ? b.title : sh.title} className={cn("fixed inset-0 z-50 overflow-y-auto overscroll-contain text-white", ballonStage ? "bg-[radial-gradient(circle_at_50%_0%,#5b4210_0%,#120c02_55%,#000_100%)]" : "bg-[radial-gradient(circle_at_50%_0%,#312e81_0%,#0b0a1f_55%,#000_100%)]")}>
      {/* stage lights */}
      <span aria-hidden className="pointer-events-none fixed -top-24 left-[12%] h-[70vh] w-24 rotate-[18deg] bg-gradient-to-b from-white/25 to-transparent blur-xl" />
      <span aria-hidden className="pointer-events-none fixed -top-24 right-[12%] h-[70vh] w-24 -rotate-[18deg] bg-gradient-to-b from-white/25 to-transparent blur-xl" />
      <div className="relative mx-auto flex min-h-full w-full max-w-lg flex-col px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <div className="flex h-10 items-center justify-between">
          <p className="text-[11px] font-black tracking-[0.25em] text-white/60 uppercase">{ballonStage ? `Ballon d'Or · ${seasonLabel}` : fill(sh.kicker, { year: seasonLabel })}</p>
          {skippable && (
            <button type="button" onClick={skipAll} className="flex items-center gap-1 rounded-full bg-white/10 px-3 py-1.5 text-xs font-bold hover:bg-white/20">
              <SkipForwardIcon className="size-3.5 rtl:-scale-x-100" aria-hidden /> {sh.skipAll}
            </button>
          )}
        </div>

        <div className="flex flex-1 flex-col justify-center py-4">
          {stage.kind === "silver" && <Silverware save={save} world={world} t={t} locale={locale} trophies={trophies} onNext={() => setStage({ kind: "intro" })} />}

          {stage.kind === "ballonOut" && ballon && (
            <div className="animate-rise text-center">
              <TrophyArt kind="ballonDor" className="mx-auto h-24 opacity-60 grayscale" />
              <h2 className="mt-2 font-heading text-3xl font-black">{fill(b.outPlace, { n: ballon.place })}</h2>
              <p className="mt-1 text-white/70">{fill(b.outText, { name: ballon.winner })}</p>
              <BallonWhy save={cur} world={world} t={t} trophies={trophies} />
              <Button size="lg" className="mt-5 h-14 w-full bg-white text-base font-black text-black hover:bg-white/90" onClick={() => setStage(endOr(cur))} autoFocus>
                {t.next}
              </Button>
            </div>
          )}

          {stage.kind === "intro" && (
            <div className="animate-rise text-center">
              <p className="text-6xl" aria-hidden>
                🎤
              </p>
              <h2 className="mt-3 font-heading text-4xl leading-tight font-black">{fill(sh.title, { league: league ? (league.name[locale] ?? league.name.en) : "" })}</h2>
              <p className="mt-2 text-white/70">{sh.intro}</p>
              {sections.length === 0 && <p className="mt-4 rounded-2xl bg-white/10 p-3 text-sm text-white/80">{sh.notNominated}</p>}
              {sections.length > 0 && <p className="mt-4 text-sm font-bold text-amber-300">{fill(sh.nominatedFor, { n: sections.length })}</p>}
              <ul className="mt-3 flex flex-wrap justify-center gap-2">
                {sections.map((x) => (
                  <li key={x.key} className="flex items-center gap-1.5 rounded-full bg-white/10 py-1 ps-1 pe-3 text-xs font-bold">
                    <TrophyArt kind={TROPHY_OF[x.key]} className="h-6" /> {sh.sections[x.key]}
                  </li>
                ))}
              </ul>
              <Button size="lg" className="shine mt-6 h-14 w-full bg-white text-base font-black text-black hover:bg-white/90" onClick={() => (sections.length ? setStage({ kind: "section", i: 0, open: false }) : afterAwards(cur))} autoFocus>
                {sh.start}
              </Button>
            </div>
          )}

          {stage.kind === "section" &&
            (() => {
              const x = sections[stage.i];
              const winner = x.nominees[0];
              const next = () => (stage.i + 1 < sections.length ? setStage({ kind: "section", i: stage.i + 1, open: false }) : afterAwards(cur));
              const value = (n: Nominee) => (x.key === "champion" ? fill(sh.points, { n: n.value }) : x.key === "playerOfSeason" || x.key === "wall" ? n.value.toFixed(2) : String(n.value));
              return (
                <div key={stage.i} className="animate-rise text-center">
                  <p className="text-xs font-bold text-white/60 tabular-nums">
                    {stage.i + 1}/{sections.length}
                  </p>
                  <TrophyArt kind={TROPHY_OF[x.key]} className={cn("mx-auto h-36 drop-shadow-[0_14px_18px_rgba(0,0,0,0.7)]", stage.open && "animate-pop")} />
                  <h2 className="mt-2 font-heading text-3xl font-black">{sh.sections[x.key]}</h2>
                  <p className="text-sm text-white/60">{stage.open ? sh.winnerIs : sh.nominees}</p>
                  {x.nominees.some((n) => n.bonus) && <p className="mt-1 text-xs text-amber-200/80">🏆 {sh.teamBonusNote}</p>}
                  <ul className="mt-4 grid gap-2">
                    {(stage.open ? [winner, ...x.nominees.slice(1)] : new Rng(hash(`${save.id}:${save.season?.year}:${x.key}:order`)).shuffle([...x.nominees])).map((n, k) => {
                      const club = world.clubs.find((c) => c.id === n.clubId);
                      const isWinner = stage.open && n === winner;
                      return (
                        <li key={`${n.clubId}${n.line?.slot ?? ""}${k}`} className={cn("flex items-center gap-3 rounded-2xl px-3 py-2.5 text-start transition", isWinner ? "animate-pop bg-gradient-to-r from-amber-300 to-amber-500 text-black shadow-[0_0_40px_rgba(251,191,36,0.45)]" : stage.open ? "bg-white/5 text-white/60" : "bg-white/10")}>
                          {n.you && n.line ? <Face seed={save.player.face} className="size-10 shrink-0 overflow-hidden rounded-full" /> : club ? <span className="grid size-10 shrink-0 place-items-center rounded-full bg-white"><Crest club={club} className="size-8" /></span> : null}
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-bold">
                              {nameOf(n)}
                              {n.you && <span className="ms-1.5 rounded bg-primary px-1 text-[10px] text-primary-foreground">{t.leaders.you}</span>}
                            </span>
                            {n.line && <span className={cn("block truncate text-xs", isWinner ? "text-black/70" : "text-white/60")}>{clubName(world, n.clubId, locale)}</span>}
                          </span>
                          {n.bonus ? <span className={cn("rounded-full px-1.5 py-0.5 text-[10px] font-black", isWinner ? "bg-black/15" : "bg-amber-400/20 text-amber-200")} title={sh.teamBonus} dir="ltr">🏆 +{n.bonus.toFixed(2)}</span> : null}
                          {stage.open && <span className="font-heading text-lg font-black tabular-nums">{value(n)}</span>}
                          {isWinner && <span aria-hidden>🏆</span>}
                        </li>
                      );
                    })}
                  </ul>
                  {stage.open && winner.you && <p className="animate-pop mt-4 font-heading text-2xl font-black text-amber-300">🎉 {sh.youWon}</p>}
                  {!stage.open ? (
                    <Button size="lg" className="shine mt-6 h-14 w-full bg-amber-400 text-base font-black text-black hover:bg-amber-300" onClick={() => setStage({ ...stage, open: true })} autoFocus>
                      ✉️ {sh.open}
                    </Button>
                  ) : (
                    <Button size="lg" className="mt-6 h-14 w-full bg-white text-base font-black text-black hover:bg-white/90" onClick={next} autoFocus>
                      {stage.i + 1 < sections.length ? sh.nextAward : t.next}
                    </Button>
                  )}
                  {!stage.open && (
                    <button type="button" onClick={next} className="mt-2 text-sm text-white/60 underline-offset-4 hover:underline">
                      {sh.skipAward}
                    </button>
                  )}
                </div>
              );
            })()}

          {stage.kind === "speech" && (
            <Speech
              t={t}
              captain={isCaptain(cur)}
              title={sh.speechTitle}
              text={fill(sh.speechText, { awards: won.map((x) => sh.sections[x.key]).join(" · ") })}
              pick={stage.pick}
              scale={1}
              onPick={(id) => setStage({ kind: "speech", pick: id })}
              onNext={() => {
                const next = finishAwardsNight(cur, stage.pick);
                toBallon(next);
              }}
            />
          )}

          {stage.kind === "ballonLoading" && (
            <div className="text-center">
              <p className="animate-pulse text-5xl" aria-hidden>
                🗳️
              </p>
              <p className="mt-3 font-bold text-white/80">{b.counting}</p>
            </div>
          )}

          {stage.kind === "invite" && ballon && (
            <div className="animate-rise text-center">
              <div className="mx-auto max-w-sm rotate-[-1deg] rounded-2xl border border-amber-300/60 bg-gradient-to-b from-[#1c1404] to-[#0a0701] p-6 shadow-[0_0_60px_rgba(251,191,36,0.25)]">
                <p className="text-[11px] font-black tracking-[0.3em] text-amber-300 uppercase">{b.invitation}</p>
                <TrophyArt kind="ballonDor" className="mx-auto mt-3 h-32 drop-shadow-[0_10px_20px_rgba(251,191,36,0.4)]" />
                <p className="mt-3 font-heading text-2xl font-black">{fill(b.dear, { name: save.player.name })}</p>
                <p className="mt-2 text-sm text-white/75">{fill(b.inviteText, { year: seasonLabel })}</p>
                <p className="mt-4 text-xs text-amber-200/80">{fill(b.presentedBy, { name: ballon.presenter })}</p>
              </div>
              <Button size="lg" className="shine mt-6 h-14 w-full bg-amber-400 text-base font-black text-black hover:bg-amber-300" onClick={() => setStage({ kind: "ballon", shown: 0 })} autoFocus>
                🎩 {b.go}
              </Button>
            </div>
          )}

          {stage.kind === "ballon" && ballon && <BallonReveal save={cur} world={world} t={t} locale={locale} trophies={trophies} shown={stage.shown} onShow={(n) => setStage({ kind: "ballon", shown: n })} onDone={() => setStage(ballon.place === 1 ? { kind: "ballonSpeech" } : ballon.place <= 5 ? { kind: "miss" } : endOr(cur))} />}

          {stage.kind === "ballonSpeech" && (
            <Speech
              t={t}
              captain={isCaptain(cur)}
              title={b.speechTitle}
              text={fill(b.speechText, { name: ballon?.presenter ?? "" })}
              pick={stage.pick}
              scale={1.6}
              trophy="ballonDor"
              onPick={(id) => setStage({ kind: "ballonSpeech", pick: id })}
              onNext={() => {
                const s = ballonSpeech(cur, stage.pick!);
                setCur(s);
                setStage(endOr(s));
              }}
            />
          )}

          {stage.kind === "miss" && ballon && <MissScreen save={cur} t={t} pick={stage.pick} onPick={(a) => {
            setCur(ballonMiss(cur, a));
            setStage({ kind: "miss", pick: a });
          }} onNext={() => setStage(endOr(cur))} />}
          {stage.kind === "teams" && cur.season?.xis && (
            <div className="animate-rise">
              <p className="mb-3 text-center text-xs font-black tracking-[0.25em] text-white/60 uppercase">🌍 {t.teams.title}</p>
              <TeamsOfYearView teams={cur.season.xis} world={world} t={t} you={save.player.name.split(" ").at(-1) ?? save.player.name} />
              <Button size="lg" className="shine mt-6 h-14 w-full bg-white text-base font-black text-black hover:bg-white/90" onClick={() => setStage({ kind: "end" })} autoFocus>
                {t.next}
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/** Bars a speech moves, as arrow chips. */
function speechEffects(t: CareerDict, d: Partial<Bars>, scale: number) {
  return (Object.entries(d) as [keyof Bars, number][]).map(([k, v]) => ({ label: t.bars[k], value: v * scale, good: v > 0 }));
}

function Speech({ t, title, text, pick, scale, trophy, captain, onPick, onNext }: { captain?: boolean; t: CareerDict; title: string; text: string; pick?: SpeechId; scale: number; trophy?: Trophy; onPick: (id: SpeechId) => void; onNext: () => void }) {
  const sh = t.show;
  return (
    <div className="animate-rise text-center">
      {trophy ? <TrophyArt kind={trophy} className="animate-pop mx-auto h-36 drop-shadow-[0_10px_30px_rgba(251,191,36,0.5)]" /> : <MicIcon className="mx-auto size-14 text-amber-300" aria-hidden />}
      <h2 className="mt-2 font-heading text-3xl font-black">{title}</h2>
      <p className="mt-1 text-white/70">{text}</p>
      {!pick ? (
        <ul className="mt-5 grid gap-2 text-start">
          {SPEECH_IDS.map((id, i) => (
            <li key={id} className="animate-rise" style={{ animationDelay: `${i * 80}ms` }}>
              <button type="button" onClick={() => onPick(id)} className="w-full rounded-2xl bg-white/10 p-3 text-start ring-1 ring-white/15 transition hover:bg-white/15 active:scale-[0.98]">
                <span className="block font-semibold">“{sh.speeches[id]}”</span>
                <span className="mt-1.5 flex flex-wrap gap-1">
                  {speechEffects(t, SPEECHES[id], scale).map((e) => (
                    <EffectChip key={e.label} e={e} size="xs" dark />
                  ))}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <div className="animate-pop mt-5 rounded-2xl bg-white/10 p-4">
          <p className="text-lg font-semibold italic">“{sh.speeches[pick]}”</p>
          <p className="mt-3 text-sm text-white/70">{captain && pick === "team" ? sh.teamAsCaptain : sh.reactions[pick]}</p>
          <p className="mt-3 flex flex-wrap justify-center gap-1.5">
            {speechEffects(t, SPEECHES[pick], scale).map((e) => (
              <EffectChip key={e.label} e={e} dark />
            ))}
          </p>
          <Button size="lg" className="mt-5 h-14 w-full bg-white text-base font-black text-black hover:bg-white/90" onClick={onNext} autoFocus>
            {t.next}
          </Button>
        </div>
      )}
    </div>
  );
}

/** Tenth to fourth, then third, second… and the winner. */
function BallonReveal({ save, world, t, locale, trophies, shown, onShow, onDone }: { save: CareerSave; world: World; t: CareerDict; locale: Locale; trophies: Trophy[]; shown: number; onShow: (n: number) => void; onDone: () => void }) {
  const b = t.ballon;
  const v = save.season!.ballon!;
  const top = v.top;
  // shown = how many places are out, counting from 10th.
  const all = shown >= top.length;
  useEffect(() => {
    // Tenth to fourth roll in on their own.
    if (shown < top.length - 3) {
      const id = setTimeout(() => onShow(shown + 1), 650);
      return () => clearTimeout(id);
    }
  }, [shown, top.length, onShow]);
  const placeOf = (k: number) => k + 1;
  const visible = top.map((x, k) => ({ x, place: placeOf(k) })).filter(({ place }) => place > top.length - shown);
  const nextPlace = top.length - shown;
  const winner = top[0];
  return (
    <div className="animate-rise text-center">
      <p className="text-sm text-amber-200/80">{fill(b.presentedBy, { name: v.presenter })}</p>
      <h2 className="font-heading text-3xl font-black">Ballon d&apos;Or</h2>
      {all && (
        <div className="animate-pop mt-3">
          <TrophyArt kind="ballonDor" className="mx-auto h-28 drop-shadow-[0_10px_30px_rgba(251,191,36,0.6)]" />
          <p className="mt-1 text-sm text-white/70">{fill(b.winnerIs, { name: v.presenter })}</p>
          <p className="font-heading text-4xl font-black text-amber-300">{winner.you ? save.player.name : winner.name}</p>
          {winner.you && <p className="mt-1 text-lg font-bold">🎉 {b.youWon}</p>}
        </div>
      )}
      <ol className="mt-4 grid gap-1.5 text-start">
        {[...visible].map(({ x, place }) => {
          const club = world.clubs.find((c) => c.id === x.clubId);
          return (
            <li key={place} className={cn("animate-rise flex items-center gap-3 rounded-xl px-3 py-2", x.you ? "bg-amber-400 text-black" : place === 1 ? "bg-gradient-to-r from-amber-300/90 to-amber-500/90 text-black" : "bg-white/10")}>
              <span className="w-8 font-heading text-xl font-black tabular-nums">{place}</span>
              {club && (
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-white">
                  <Crest club={club} className="size-6" />
                </span>
              )}
              <span className="min-w-0 flex-1 truncate font-bold">{x.you ? save.player.name : x.name}</span>
              <span className={cn("max-w-28 truncate text-xs", x.you || place === 1 ? "text-black/60" : "text-white/50")}>{club ? clubName(world, club.id, locale) : ""}</span>
            </li>
          );
        })}
      </ol>
      {!all ? (
        shown >= top.length - 3 && (
          <Button size="lg" className="shine mt-5 h-14 w-full bg-amber-400 text-base font-black text-black hover:bg-amber-300" onClick={() => onShow(shown + 1)} autoFocus>
            {nextPlace === 1 ? `🥇 ${b.revealWinner}` : fill(b.reveal, { n: nextPlace })}
          </Button>
        )
      ) : (
        <>
          {!winner.you && <p className="mt-4 rounded-2xl bg-white/10 p-3 font-bold">{fill(b.yourPlace, { n: v.place })}</p>}
          <BallonWhy save={save} world={world} t={t} trophies={trophies} />
          <Button size="lg" className="mt-5 h-14 w-full bg-white text-base font-black text-black hover:bg-white/90" onClick={onDone} autoFocus>
            {t.next}
          </Button>
        </>
      )}
      {!all && (
        <button type="button" onClick={() => onShow(top.length)} className="mt-2 text-sm text-white/60 underline-offset-4 hover:underline">
          {t.show.skipAward}
        </button>
      )}
    </div>
  );
}

/** So close: does it fire you up, or do you lose yourself? */
function MissScreen({ save, t, pick, onPick, onNext }: { save: CareerSave; t: CareerDict; pick?: MissAnswer; onPick: (a: MissAnswer) => void; onNext: () => void }) {
  const b = t.ballon;
  const v = save.season!.ballon!;
  const answers: MissAnswer[] = MISS_ANSWERS;
  return (
    <div className="animate-rise text-center">
      <p className="text-6xl" aria-hidden>
        {v.place === 2 ? "🥈" : v.place === 3 ? "🥉" : "🎖️"}
      </p>
      <h2 className="mt-2 font-heading text-3xl font-black">{fill(b.missTitle, { n: v.place })}</h2>
      <p className="mt-1 text-white/70">{fill(b.missText, { name: v.winner })}</p>
      {!pick ? (
        <ul className="mt-5 grid gap-2 text-start">
          {answers.map((a) => (
            <li key={a}>
              <button type="button" onClick={() => onPick(a)} className="w-full rounded-2xl bg-white/10 p-3 text-start ring-1 ring-white/15 transition hover:bg-white/15 active:scale-[0.98]">
                <span className="block font-semibold">{b.answers[a]}</span>
                <span className="mt-1 flex gap-2 text-xs font-bold">
                  <span className="rounded-full bg-emerald-400/20 px-2 py-0.5 text-emerald-200">🔥 {Math.round(MISS_ODDS[a].motivated * 100)}%</span>
                  <span className="rounded-full bg-rose-400/20 px-2 py-0.5 text-rose-200">🌀 {Math.round(MISS_ODDS[a].lost * 100)}%</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <div className="animate-pop mt-5 rounded-2xl bg-white/10 p-4">
          <p className="text-5xl" aria-hidden>
            {v.drive === "motivated" ? "🔥" : v.drive === "lost" ? "🌀" : "🙂"}
          </p>
          <p className="mt-2 font-heading text-2xl font-black">{b.drives[v.drive ?? "calm"].title}</p>
          <p className="mt-1 text-sm text-white/75">{b.drives[v.drive ?? "calm"].text}</p>
          <Button size="lg" className="mt-5 h-14 w-full bg-white text-base font-black text-black hover:bg-white/90" onClick={onNext} autoFocus>
            {t.next}
          </Button>
        </div>
      )}
    </div>
  );
}


const TEAM_KEYS: Trophy[] = ["league", "cup", "cl", "el", "wc", "euro", "copa"];

/**
 * Before the awards: what the team won this season — the league, the cup,
 * Europe, the national team's summer. Trophies count with every jury.
 */
function Silverware({ save, world, t, locale, trophies, onNext }: { save: CareerSave; world: World; t: CareerDict; locale: Locale; trophies: Trophy[]; onNext: () => void }) {
  const sh = t.show;
  const summary = seasonSummary(save);
  const club = world.clubs.find((c) => c.id === save.contract?.clubId);
  const league = world.leagues.find((l) => l.key === save.season?.leagueKey);
  const won = trophies.filter((k) => TEAM_KEYS.includes(k));
  const parts = ballonParts(save, world, trophies);
  type Row = { key: string; icon: string; name: string; result: string; trophy?: Trophy; won: boolean };
  const rows: Row[] = [];
  if (summary.leaguePosition) rows.push({ key: "league", icon: "🏟️", name: league ? (league.name[locale] ?? league.name.en) : t.comps.league, result: summary.leaguePosition === 1 ? sh.champions : fill(sh.place, { n: summary.leaguePosition }), trophy: "league", won: trophies.includes("league") });
  if (summary.cup) rows.push({ key: "cup", icon: "🏆", name: t.comps.cup, result: trophies.includes("cup") ? sh.winners : fill(sh.outIn, { stage: t.stages[summary.cup] }), trophy: "cup", won: trophies.includes("cup") });
  if (summary.europe) rows.push({ key: "europe", icon: summary.europe.comp === "cl" ? "⭐" : "🟠", name: t.comps[summary.europe.comp], result: trophies.includes(summary.europe.comp) ? sh.winners : fill(sh.outIn, { stage: t.stages[summary.europe.last] }), trophy: summary.europe.comp, won: trophies.includes(summary.europe.comp) });
  if (summary.tournament?.picked) rows.push({ key: "intl", icon: "🌍", name: t.intl.comps[summary.tournament.comp], result: summary.tournament.won ? sh.winners : fill(sh.outIn, { stage: t.intl.stages[summary.tournament.last] }), trophy: summary.tournament.comp, won: summary.tournament.won });
  const double = won.includes("league") && won.includes("cup");
  const treble = double && won.includes("cl");
  return (
    <div className="animate-rise text-center">
      {club && (
        <span className="mx-auto grid size-16 place-items-center rounded-2xl bg-white">
          <Crest club={club} className="size-12" />
        </span>
      )}
      <h2 className="mt-3 font-heading text-3xl leading-tight font-black">{sh.silverTitle}</h2>
      <p className="mt-1 text-white/70">{won.length === 1 ? sh.silverWonOne : won.length ? fill(sh.silverWon, { n: won.length }) : sh.silverNone}</p>
      {(treble || double) && <p className="animate-pop mt-2 inline-block rounded-full bg-amber-400 px-3 py-1 text-sm font-black text-black">✨ {treble ? sh.treble : sh.double}</p>}
      <ul className="mt-4 grid gap-2 text-start">
        {rows.map((r, i) => (
          <li key={r.key} className={cn("animate-rise flex items-center gap-3 rounded-2xl px-3 py-2.5", r.won ? "bg-gradient-to-r from-amber-300 to-amber-500 text-black shadow-[0_0_30px_rgba(251,191,36,0.35)]" : "bg-white/10")} style={{ animationDelay: `${i * 140}ms` }}>
            {r.won && r.trophy ? <TrophyArt kind={r.trophy} className="h-10 w-8 shrink-0" /> : <span className="grid w-8 shrink-0 place-items-center text-2xl" aria-hidden>{r.icon}</span>}
            <span className="min-w-0 flex-1 truncate font-bold">{r.name}</span>
            <span className={cn("shrink-0 text-sm font-black", r.won ? "" : "text-white/70")}>{r.won ? `🏆 ${r.result}` : r.result}</span>
          </li>
        ))}
      </ul>
      {parts && (
        <p className="mt-4 rounded-2xl bg-white/10 p-3 text-sm text-white/85">
          🗳️ {won.length ? fill(sh.silverCounts, { n: Math.round(parts.team) }) : sh.silverNothing}
        </p>
      )}
      <Button size="lg" className="shine mt-5 h-14 w-full bg-white text-base font-black text-black hover:bg-white/90" onClick={onNext} autoFocus>
        {sh.toAwards}
      </Button>
    </div>
  );
}

/** Why the voters put you where they did: each part of your season. */
function BallonWhy({ save, world, t, trophies }: { save: CareerSave; world: World; t: CareerDict; trophies: Trophy[] }) {
  const b = t.ballon;
  const p = ballonParts(save, world, trophies);
  if (!p) return null;
  const rows = ([["form", p.form], ["numbers", p.numbers], ["team", p.team], ["awards", p.awards], ["name", p.name], ["missed", p.missed]] as const).filter(([, v]) => Math.round(v) !== 0);
  const max = Math.max(10, ...rows.map(([, v]) => Math.abs(v)));
  return (
    <div className="mt-4 rounded-2xl bg-white/10 p-3 text-start">
      <p className="text-xs font-black tracking-wider text-amber-200 uppercase">🗳️ {b.whyTitle}</p>
      <ul className="mt-2 grid gap-1.5">
        {rows.map(([k, v]) => (
          <li key={k} className="grid grid-cols-[7.5rem_1fr_2.5rem] items-center gap-2 text-xs">
            <span className={cn("truncate font-semibold", k === "team" && "text-amber-300")}>{b.why[k]}</span>
            <span className="h-2 overflow-hidden rounded-full bg-white/10">
              <span className={cn("block h-full rounded-full", v < 0 ? "bg-rose-500" : k === "team" ? "bg-amber-400" : "bg-sky-400")} style={{ width: `${(Math.abs(v) / max) * 100}%` }} />
            </span>
            <span className={cn("text-end font-bold tabular-nums", v < 0 && "text-rose-300")} dir="ltr">
              {v > 0 ? "+" : ""}
              {Math.round(v)}
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-[11px] text-white/60">{fill(b.whyStage, { pct: Math.round(p.stage * 100) })}</p>
    </div>
  );
}
