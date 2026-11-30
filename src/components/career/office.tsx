"use client";

import { BriefcaseIcon, UserIcon, UsersIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { hash } from "@/lib/engine/people";
import { AGENT_DEAL, agentDealChance, agentShouldCome, officeAnswer, officeEffects, officeMood, officeReactions, officeTip, officeTopic, type OfficeReaction } from "@/lib/engine/office";
import type { LoanPref } from "@/lib/engine/types";
import type { Kit } from "@/lib/engine/people";
import type { CareerSave, WorldClub } from "@/lib/engine/types";
import { cn } from "@/lib/utils";
import { Crest } from "./crest";
import { type Effect, EffectChip } from "./effect-chip";
import { Face } from "./face";
import { type CareerDict, fill } from "./helpers";

/** Your words go in quotes; an action like "(slams the door)" doesn't. */
const quote = (s: string) => (s.startsWith("(") ? s : `“${s}”`);

type TopicText = { says: string | string[]; reactions: Record<string, string>; replies: Record<string, string> };

const MOOD = { happy: "😊", neutral: "😐", unhappy: "😠" } as const;

function Typing() {
  return (
    <span className="flex h-6 items-center gap-1" aria-label="…">
      {[0, 1, 2].map((d) => (
        <span key={d} className="size-2 rounded-full bg-slate-400 motion-safe:animate-[dots_1s_ease-in-out_infinite]" style={{ animationDelay: `${d * 0.15}s` }} />
      ))}
    </span>
  );
}

/** A line in the meeting, from someone at the table. */
function Line({ face, name, role, tone = "plain", side = "start", children }: { face: React.ReactNode; name: string; role?: string; tone?: "plain" | "good" | "bad" | "agent" | "me"; side?: "start" | "end"; children: React.ReactNode }) {
  const box = {
    plain: "border bg-card",
    good: "border-2 border-emerald-500/60 bg-emerald-500/10",
    bad: "border-2 border-rose-500/60 bg-rose-500/10",
    agent: "border border-amber-400/60 bg-amber-400/10",
    me: "bg-primary text-primary-foreground",
  }[tone];
  return (
    <div className={cn("animate-rise flex items-end gap-2.5", side === "end" && "flex-row-reverse")}>
      <span className="shrink-0">{face}</span>
      <div className={cn("max-w-[85%] min-w-0 rounded-2xl px-3.5 py-2.5 shadow-sm", side === "end" ? "rounded-ee-sm" : "rounded-es-sm", box)}>
        <p className={cn("text-[11px] font-semibold", tone === "me" ? "opacity-80" : "text-muted-foreground")}>
          {name}
          {role && <span className="font-normal"> · {role}</span>}
        </p>
        <div className="leading-snug font-semibold">{children}</div>
      </div>
    </div>
  );
}

/**
 * End-of-season meeting with the manager. First (if you have an agent) you
 * decide whether he comes; then the manager says his piece and you answer.
 * With your agent in the room you get his tip — how good it is depends on him.
 */
export function OfficeTalk({ save, coach, kit, club, t, onReact, onLoanPref, onNext }: { save: CareerSave; coach: { name: string; face: number }; kit: Kit; club: WorldClub; t: CareerDict; onReact: (reactionId: string, withAgent: boolean) => void; onLoanPref: (p: LoanPref) => void; onNext: () => void }) {
  const o = t.office;
  const topic = officeTopic(save);
  const mood = officeMood(save);
  const text = (o.topics as Record<string, TopicText>)[topic.id];
  const answered = officeAnswer(save);
  const agent = save.agent;
  // null = not decided yet (only asked when you have an agent).
  const [withAgent, setWithAgent] = useState<boolean | null>(answered ? answered.withAgent : agent ? null : false);
  const [intro, setIntro] = useState(!answered);
  const [replyTyping, setReplyTyping] = useState(!answered);
  const picked: OfficeReaction | null = answered?.reaction ?? null;
  const inRoom = !!withAgent && !!agent;
  const reactions = withAgent === null ? [] : officeReactions(save, inRoom);
  const tip = withAgent === null ? null : officeTip(save, inRoom);
  const come = agentShouldCome(save);

  useEffect(() => {
    if (!intro || withAgent === null) return;
    const timer = setTimeout(() => setIntro(false), 1000);
    return () => clearTimeout(timer);
  }, [intro, withAgent]);
  useEffect(() => {
    if (!picked || !replyTyping) return;
    const timer = setTimeout(() => setReplyTyping(false), 1200);
    return () => clearTimeout(timer);
  }, [picked, replyTyping]);

  const coachFace = <Face seed={coach.face} kind="manager" kit={kit} className="size-11 rounded-full ring-2 ring-white/70" title={coach.name} />;
  const agentFace = agent ? <Face seed={agent.face} kind="agent" className="size-11 overflow-hidden rounded-full ring-2 ring-amber-400/70" title={agent.name} /> : null;
  const meFace = <Face seed={save.player.face} kind="player" kit={kit} className="size-11 overflow-hidden rounded-full ring-2 ring-primary/60" title={save.player.name} />;

  const say = (id: string) => (id === AGENT_DEAL ? o.agentDeal.say : text.reactions[id]);
  const reply = (r: OfficeReaction) => (r.id === AGENT_DEAL ? (r.good ? o.agentDeal.won : o.agentDeal.lost) : r.won ? (text.replies[`${r.id}Won`] ?? o.gambleWon) : text.replies[r.id]);
  // He doesn't open the same way every year.
  const says = Array.isArray(text.says) ? text.says[hash(`${save.id}:${save.season?.year}:says`) % text.says.length] : text.says;

  const fx = picked ? officeEffects(save, picked, inRoom) : null;
  const chips: Effect[] = fx
    ? [
        { label: o.trust, value: fx.trust, good: fx.trust >= 0 },
        ...Object.entries(fx.bars).map(([k, v]) => ({ label: t.bars[k as keyof typeof t.bars], value: v, good: v > 0 })),
        ...(fx.raise ? [{ label: o.raise, good: true }] : []),
        ...(fx.leave ? [{ label: o.leave, good: false }] : []),
      ].filter((c) => c.value !== 0)
    : [];

  return (
    <div className="grid grid-cols-1 gap-3">
      {/* Across the desk: the manager */}
      <div className="relative overflow-hidden rounded-3xl p-4 text-white shadow-xl" style={{ background: `linear-gradient(135deg, color-mix(in oklab, ${kit.primary} 80%, #0b1220) 0%, #0b1220 100%)` }}>
        <Crest club={club} className="pointer-events-none absolute -end-6 -top-6 size-36 opacity-15" />
        <p className="relative text-[11px] font-bold tracking-[0.2em] text-white/60 uppercase">{o.where}</p>
        <div className="relative mt-2 flex items-center gap-3">
          <Face seed={coach.face} kind="manager" kit={kit} className="size-20 shrink-0 rounded-2xl shadow-lg ring-2 ring-white/40" title={coach.name} />
          <div className="min-w-0">
            <p className="truncate font-heading text-xl font-black">{coach.name}</p>
            <p className="truncate text-sm text-white/75">{t.seasonEnd.manager}</p>
            <p className="mt-1 inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-bold">
              <span aria-hidden>{MOOD[mood]}</span> {o.mood[mood]}
            </p>
          </div>
        </div>
        {/* Your side of the table */}
        <div className="relative mt-3 flex items-center gap-2 border-t border-white/15 pt-3 text-xs text-white/80">
          <span className="font-semibold">{o.atTable}</span>
          <span className="flex -space-x-2 rtl:space-x-reverse">
            <Face seed={save.player.face} kind="player" kit={kit} className="size-8 overflow-hidden rounded-full ring-2 ring-[#0b1220]" />
            {inRoom && <Face seed={agent!.face} kind="agent" className="animate-pop size-8 overflow-hidden rounded-full ring-2 ring-amber-400" />}
          </span>
          <span className="truncate">{inRoom ? fill(o.youAndAgent, { name: agent!.name }) : o.justYou}</span>
        </div>
      </div>

      {/* Before going in: does the agent come? */}
      {withAgent === null && agent && come && (
        <div className="grid gap-3">
          <Line face={agentFace} name={agent.name} role={o.agentRole} tone="agent">
            {come.come ? o.come.yes : o.come.no}
            <span className="mt-1 block text-xs font-normal text-muted-foreground">{o.come.hint}</span>
          </Line>
          <div className="grid grid-cols-2 gap-2">
            <Button size="lg" variant="outline" className="h-14" onClick={() => setWithAgent(false)}>
              <UserIcon aria-hidden /> {o.goAlone}
            </Button>
            <Button size="lg" className="h-14" onClick={() => setWithAgent(true)}>
              <UsersIcon aria-hidden /> {fill(o.bringAgent, { name: agent.name.split(" ")[0] })}
            </Button>
          </div>
        </div>
      )}

      {withAgent !== null && (
        <>
          {inRoom && !intro && <Line face={coachFace} name={coach.name} tone={topic.money ? "plain" : "bad"}>{topic.money ? o.agentWelcome : o.agentUnwanted}</Line>}
          <Line face={coachFace} name={coach.name}>
            {intro ? <Typing /> : <span className="animate-rise block text-lg">{says}</span>}
          </Line>

          {/* The agent leans over */}
          {!intro && !picked && tip && agent && (
            <Line face={agentFace} name={agent.name} role={o.whispers} tone="agent">
              {tip.pick === AGENT_DEAL ? o.tipDeal[tip.sure] : fill(o.tip[tip.sure], { answer: say(tip.pick).replace(/^\(|\)$/g, "") })}
              {tip.avoid && <span className="mt-1 block text-sm text-rose-700 dark:text-rose-300">{fill(o.tipAvoid, { answer: say(tip.avoid).replace(/^\(|\)$/g, "") })}</span>}
            </Line>
          )}

          {/* Your answer */}
          {!intro && !picked && (
            <div className="grid gap-2">
              <p className="text-sm font-semibold text-muted-foreground">{o.howReact}</p>
              {reactions.map((r, i) => {
                const rec = tip?.pick === r.id;
                const deal = r.id === AGENT_DEAL;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => {
                      setReplyTyping(true);
                      onReact(r.id, inRoom);
                    }}
                    className={cn("animate-rise relative min-h-14 rounded-2xl border-2 bg-card px-4 py-3 text-start text-base font-bold transition hover:border-primary active:scale-[0.98]", rec && "border-amber-400", deal && "bg-amber-400/10")}
                    style={{ animationDelay: `${i * 90}ms` }}
                  >
                    {deal && <span className="mb-0.5 block text-xs font-semibold text-amber-700 dark:text-amber-300">💼 {fill(o.agentDeal.chip, { pct: Math.round(agentDealChance(agent!) * 100) })}</span>}
                    {quote(say(r.id))}
                    {r.odds !== undefined && (
                      <span className="mt-1 flex items-center gap-1.5 text-xs font-bold text-amber-700 dark:text-amber-300">
                        🎲 {fill(o.gamble, { pct: Math.round(r.odds * 100) })}
                        <span className="h-1.5 w-16 overflow-hidden rounded-full bg-muted">
                          <span className="block h-full rounded-full bg-amber-500" style={{ width: `${Math.round(r.odds * 100)}%` }} />
                        </span>
                      </span>
                    )}
                    {rec && (
                      <span className="absolute -top-2.5 end-3 rounded-full bg-amber-400 px-2 py-px text-[11px] font-black text-black shadow">
                        💼 {o.recommended}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {picked && (
            <>
              <Line face={picked.id === AGENT_DEAL && agentFace ? agentFace : meFace} name={picked.id === AGENT_DEAL && agent ? agent.name : save.player.name} role={picked.id === AGENT_DEAL ? o.agentRole : undefined} tone={picked.id === AGENT_DEAL ? "agent" : "me"} side="end">
                {quote(say(picked.id))}
              </Line>
              <Line face={coachFace} name={coach.name} tone={replyTyping ? "plain" : picked.good ? "good" : "bad"}>
                {replyTyping ? <Typing /> : <span className="animate-rise block text-lg">{reply(picked)}</span>}
              </Line>
              {/* Asked for a loan: the manager wants to know what kind */}
              {!replyTyping && picked.id === "loanMe" && (
                <>
                  <Line face={coachFace} name={coach.name} tone="plain">
                    <span className="animate-rise block text-lg">{o.loanAsk}</span>
                  </Line>
                  {save.talks.loanPref ? (
                    <Line face={meFace} name={save.player.name} tone="me" side="end">
                      {quote(o.loanPrefs[save.talks.loanPref])}
                    </Line>
                  ) : (
                    <div className="grid gap-2">
                      {(["start", "stretch", "abroad"] as const).map((p, i) => (
                        <button key={p} type="button" onClick={() => onLoanPref(p)} className="animate-rise rounded-2xl border bg-card p-3 text-start transition hover:border-primary hover:bg-primary/5 active:scale-[0.98]" style={{ animationDelay: `${i * 90}ms` }}>
                          <span className="block font-bold">
                            {["⏱️", "📈", "✈️"][i]} {o.loanPrefs[p]}
                          </span>
                          <span className="block text-xs text-muted-foreground">{o.loanPrefHints[p]}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}
              {!replyTyping && (picked.id !== "loanMe" || save.talks.loanPref) && (
                <>
                  <p className={cn("animate-pop mt-1 text-center font-heading text-xl font-black", picked.good ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400")}>{picked.odds !== undefined ? (picked.won ? `🎲 ${o.gamblePaid}` : `🎲 ${o.gambleLost}`) : picked.good ? o.wentWell : o.wentBadly}</p>
                  {fx?.unwanted && <p className="text-center text-xs text-muted-foreground">{o.unwantedNote}</p>}
                  <div className="flex flex-wrap justify-center gap-1.5">
                    {chips.map((c, i) => (
                      <EffectChip key={c.label} e={c} size="md" className="animate-pop" style={{ animationDelay: `${i * 90}ms` }} />
                    ))}
                  </div>
                  <Button size="lg" className="mt-1 h-14 w-full sm:w-auto sm:justify-self-end" onClick={onNext}>
                    <BriefcaseIcon aria-hidden /> {t.seasonEnd.toAgent}
                  </Button>
                </>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
