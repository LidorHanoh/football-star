import { describe, expect, it } from "vitest";
import data from "../../data/world.json";
import { createCareer, signOffer, startOffers } from "./career";
import { fireLevel } from "./fire";
import { internationalBreaks } from "./international";
import { claimPlace, findRival } from "./rival";
import { withLowerLeagues } from "./lower-leagues";
import { gambleChance, OFFICE_TOPICS, officeReactions, officeTopic } from "./office";
import { playHalf } from "./season";
import type { CareerSave, MatchResult, World } from "./types";

const world = withLowerLeagues({ leagues: data.leagues as World["leagues"], clubs: data.clubs as World["clubs"] });
const m = (goals: number, assists: number, rating: number): MatchResult => ({ half: 1, round: 1, opponentId: "x", home: true, goalsFor: goals, goalsAgainst: 0, goals, assists, minutes: 90, rating, started: true }) as MatchResult;

describe("fire, call-ups, take-over, office gambles", () => {
  it("a run of goals sets you on fire", () => {
    expect(fireLevel([m(0, 0, 6.5), m(0, 0, 6.4), m(0, 0, 6.6)])).toBe(0);
    expect(fireLevel([m(1, 0, 7), m(1, 0, 7), m(1, 0, 7)])).toBe(1);
    expect(fireLevel([m(2, 0, 8.5), m(1, 1, 8), m(1, 0, 7.6)])).toBe(2);
  });

  it("youth players sometimes get called up, and the matches are first-team ones", () => {
    let calls = 0;
    let promoted = 0;
    for (let seed = 1; seed <= 140; seed++) {
      let save = startOffers(createCareer({ name: "A", nationality: "Israel", position: "ST", foot: "right" }, seed), world);
      const youth = save.offers.find((o) => o.level === "youth");
      if (!youth) continue;
      save = { ...signOffer(save, youth.id, world), phase: "season", agent: null };
      save = { ...save, player: { ...save.player, age: 18, rating: 56 } };
      const after = playHalf(save, world).save;
      if (after.season!.matches.some((x) => x.callUp)) calls++;
      if (after.contract!.level === "first") promoted++;
    }
    expect(calls).toBeGreaterThan(3);
    expect(promoted).toBeGreaterThan(0);
  });

  it("office: gambles show odds; new topics exist", () => {
    expect(OFFICE_TOPICS.some((x) => x.id === "discipline")).toBe(true);
    let save = startOffers(createCareer({ name: "A", nationality: "Israel", position: "ST", foot: "right" }, 3), world);
    save = { ...signOffer(save, save.offers[0].id, world), phase: "season" };
    save = playHalf(playHalf(save, world).save, world).save as CareerSave;
    const rs = officeReactions(save, false);
    for (const r of rs.filter((x) => x.gamble)) expect(r.odds).toBeGreaterThan(0);
    expect(gambleChance({ ...save, bars: { ...save.bars, trust: 90 } }, 0.35)).toBeGreaterThan(gambleChance({ ...save, bars: { ...save.bars, trust: 20 } }, 0.35));
    expect(officeTopic(save).id).toBeTruthy();
  });

  it("the rival is the teammate just above you; passing him claims the place once", () => {
    let save = startOffers(createCareer({ name: "Me", nationality: "Israel", position: "ST", foot: "right" }, 4), world);
    save = signOffer(save, save.offers[0].id, world);
    save = { ...save, player: { ...save.player, rating: 60 } };
    const squad = [
      { name: "A", position: "ST" as const, rating: 58 },
      { name: "B", position: "ST" as const, rating: 63 },
      { name: "C", position: "ST" as const, rating: 70 },
      { name: "D", position: "CB" as const, rating: 61 },
    ];
    expect(findRival(save, squad).rival?.name).toBe("B");
    const up = { ...save, player: { ...save.player, rating: 64 } };
    const claimed = claimPlace(up, squad[1]);
    expect(claimed.bars.trust).toBeGreaterThan(up.bars.trust);
    expect(claimPlace(claimed, squad[1])).toBe(claimed);
    expect(findRival(claimed, squad).rival?.name).toBe("C");
  });

  it("injured players aren't called up to the national team", () => {
    let save = startOffers(createCareer({ name: "A", nationality: "Israel", position: "ST", foot: "right" }, 9), world);
    save = { ...signOffer(save, save.offers[0].id, world), phase: "season" };
    save = { ...save, player: { ...save.player, rating: 85 }, bars: { ...save.bars, form: 90, trust: 90 } };
    const fit = internationalBreaks(save, 1);
    const hurt = internationalBreaks(save, 1, true, () => true);
    expect(fit.every((b) => !b.injured)).toBe(true);
    expect(hurt.every((b) => !b.picked && b.injured)).toBe(true);
  });
});
