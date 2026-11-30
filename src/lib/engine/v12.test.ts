import { describe, expect, it } from "vitest";
import data from "../../data/world.json";
import { createCareer, loanClubsFor, signOffer, startOffers, youngPay } from "./career";
import { acceptHijack, declineHijack, dinnerHijack, leverageHijack } from "./hijack";
import { withLowerLeagues } from "./lower-leagues";
import { moveChance, planMoments, resolveMoment } from "./moments";
import { playHalf } from "./season";
import { agentReport } from "./season-end";
import { Rng } from "./rng";
import type { CareerSave, World } from "./types";

const world = withLowerLeagues({ leagues: data.leagues as World["leagues"], clubs: data.clubs as World["clubs"] });
const countryOf = (id: string) => world.leagues.find((l) => l.key === world.clubs.find((c) => c.id === id)!.leagueKey)!.country;

function youthSeason(seed: number) {
  let save = startOffers(createCareer({ name: "A", nationality: "Israel", position: (["ST", "CM", "CB", "LW"] as const)[seed % 4], foot: "right" }, seed), world);
  save = signOffer(save, (save.offers.find((o) => o.level === "youth") ?? save.offers[0]).id, world);
  save = { ...save, agent: save.agentsOnOffer[1] ?? null, phase: "season" };
  save = playHalf(save, world).save;
  return playHalf(save, world).save;
}

describe("offers, loans, moments, hijack", () => {
  it("after a youth season, ordinary players hear (almost) only from home", () => {
    let total = 0;
    let abroad = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const save = agentReport(youthSeason(seed), world).save;
      for (const o of save.offers) {
        total++;
        if (countryOf(o.clubId) !== "Israel") abroad++;
      }
    }
    expect(total).toBeGreaterThan(30);
    expect(abroad / total).toBeLessThan(0.08);
  });

  it("young players earn much less than established ones", () => {
    expect(youngPay(18)).toBeLessThan(0.4);
    expect(youngPay(25)).toBe(1);
    expect(youngPay(20, true)).toBeGreaterThan(youngPay(20));
  });

  it("loan offers come from different clubs, and the wish changes them", () => {
    const owner = world.clubs.find((c) => c.name.en === "Maccabi Tel Aviv")!;
    const start = loanClubsFor(world, owner.id, 55, new Rng(1), 3, false, "start");
    const stretch = loanClubsFor(world, owner.id, 55, new Rng(1), 3, false, "stretch");
    expect(new Set(start.map((c) => c.id)).size).toBe(start.length);
    expect(start.length).toBe(3);
    const avg = (cs: typeof start) => cs.reduce((s, c) => s + c.teamRating, 0) / cs.length;
    expect(avg(stretch)).toBeGreaterThan(avg(start));
    expect(start.every((c) => countryOf(c.id) === "Israel")).toBe(true);
  });

  it("moment odds don't move after you pick, and hesitating costs", () => {
    let save = youthSeason(5);
    const planned = { index: 0, side: "attack" as const, minute: 30, seed: 1234, scene: "oneOnOne" };
    const a = moveChance(save, "shoot", 45, planned);
    expect(moveChance(save, "shoot", 45, planned, true)).toBeLessThan(a);
    // The scene matters: shooting one on one beats shooting from a tight angle.
    expect(a).toBeGreaterThan(moveChance(save, "shoot", 45, { ...planned, scene: "tightAngle" }));
    const plans = planMoments(save, save, 1);
    expect(Array.isArray(plans)).toBe(true);
    const idx = save.season!.matches.findIndex((m) => (m.minutes ?? 0) >= 25 && !m.comp);
    if (idx >= 0) {
      const r = resolveMoment(save, idx, 2, { ...planned, index: idx }, "shoot", 60);
      expect(r.clip).not.toBeNull();
      save = r.save;
    }
  });

  it("dinner hijack: seeded, and the winter window works", () => {
    let found: CareerSave | null = null;
    for (let seed = 1; seed <= 60 && !found; seed++) {
      let save = startOffers(createCareer({ name: "A", nationality: "Israel", position: "ST", foot: "right" }, seed), world);
      const first = save.offers.find((o) => o.level === "first");
      if (!first) continue;
      save = signOffer(save, first.id, world);
      save = { ...save, phase: "season", player: { ...save.player, rating: 70 } };
      const offer = dinnerHijack(save, world, 1);
      expect(dinnerHijack(save, world, 1)?.clubId).toBe(offer?.clubId);
      if (!offer) continue;
      save = playHalf(save, world).save;
      found = { ...save, hijack: { offer, half: 1 } };
    }
    expect(found).not.toBeNull();
    const moved = acceptHijack(found!, world);
    expect(moved.contract!.clubId).toBe(found!.hijack!.offer.clubId);
    expect(moved.season!.cupTied).toBe(true);
    const after = playHalf(moved, world).save;
    expect(after.season!.matches.slice(found!.season!.matches.length).some((m) => m.comp === "cup")).toBe(false);
    expect(declineHijack(found!).bars.trust).toBeGreaterThan(found!.bars.trust);
    const lev = leverageHijack(found!);
    expect(lev.save.hijack).toBeNull();
  });
});
