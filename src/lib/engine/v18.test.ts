import { describe, expect, it } from "vitest";
import data from "../../data/world.json";
import { bodyClock, MAX_PLAYING_AGE } from "./body";
import { createCareer, signOffer, startOffers } from "./career";
import { canStepTo, developFactor, LOWER_CLUBS, withLowerLeagues } from "./lower-leagues";
import { checkRecords, recordValues } from "./records";
import { agentReport, bodyReport, mustRetire } from "./season-end";
import { skipSeason } from "./skip";
import type { CareerSave, MatchResult, Position, World } from "./types";

const world = withLowerLeagues({ leagues: data.leagues as World["leagues"], clubs: data.clubs as World["clubs"] });
const club = (id: string) => world.clubs.find((c) => c.id === id)!;
const bet = LOWER_CLUBS.find((c) => c.leagueKey === "isr4")!;
const alef = LOWER_CLUBS.find((c) => c.leagueKey === "isr3")!;
const leumit = world.clubs.find((c) => c.leagueKey === "isr2")!;
const haal = world.clubs.find((c) => c.leagueKey === "isr")!;
const abroad = world.clubs.find((c) => c.leagueKey === "por")!;

function career(seed: number, clubId: string, rating: number, age: number, position: Position = "ST"): CareerSave {
  let s = startOffers(createCareer({ name: "Old Timer", nationality: "Israel", position, foot: "right" }, seed), world);
  s = { ...signOffer(s, s.offers[0].id, world), phase: "season", agent: null };
  for (const a of Object.keys(s.player.attrs) as (keyof typeof s.player.attrs)[]) s.player.attrs[a] = rating;
  const c = club(clubId);
  return { ...s, player: { ...s.player, rating, age }, contract: { clubId, level: "first", wage: 1000, until: 2040 }, season: { ...s.season!, leagueKey: c.leagueKey, table: [] } };
}

describe("v18: the climb from the lower divisions", () => {
  it("moves go one division up (two after a dominant season), and abroad never scouts the amateur leagues", () => {
    expect(canStepTo(world, bet, alef)).toBe(true);
    expect(canStepTo(world, bet, leumit)).toBe(false);
    expect(canStepTo(world, bet, leumit, true)).toBe(true);
    expect(canStepTo(world, bet, haal, true)).toBe(false);
    expect(canStepTo(world, alef, haal, true)).toBe(true);
    expect(canStepTo(world, alef, abroad, true)).toBe(false);
    expect(canStepTo(world, leumit, abroad)).toBe(false);
    expect(canStepTo(world, leumit, abroad, true)).toBe(true);
    expect(canStepTo(world, haal, abroad)).toBe(true);
    expect(canStepTo(world, alef, bet)).toBe(true);
  });

  it("small clubs develop you slower", () => {
    expect(developFactor(bet)).toBeLessThan(developFactor(alef));
    expect(developFactor(alef)).toBeLessThan(developFactor(haal));
    expect(developFactor(haal)).toBe(1);
  });

  it("a Liga Alef season never brings offers from abroad or above the next steps", () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const s = skipSeason(career(seed * 101, alef.id, 60, 19), world).save;
      const { report } = agentReport(s, world);
      for (const o of report.offers) {
        const to = club(o.clubId);
        expect(world.leagues.find((l) => l.key === to.leagueKey)!.country).toBe("Israel");
        expect(canStepTo(world, alef, to, true)).toBe(true);
      }
    }
  });
});

describe("v18: the body decides when it's over (never past 45)", () => {
  const clocks = Array.from({ length: 4000 }, (_, i) => bodyClock({ face: i * 7919 + 13, position: i % 5 === 0 ? "GK" : "CM" }));
  it("most careers end between 34 and 40, a rare few go past 42, nobody past 45", () => {
    const ages = clocks.map((c) => c.lastAge);
    expect(Math.max(...ages)).toBeLessThanOrEqual(MAX_PLAYING_AGE);
    expect(ages.filter((a) => a === MAX_PLAYING_AGE).length).toBeGreaterThan(0);
    const mid = ages.filter((a) => a >= 34 && a <= 40).length / ages.length;
    expect(mid).toBeGreaterThan(0.75);
    expect(ages.filter((a) => a >= 43).length / ages.length).toBeLessThan(0.06);
  });

  it("keepers last longer; big injuries shorten it", () => {
    const avg = (pos: Position) => clocks.filter((_, i) => (i % 5 === 0) === (pos === "GK")).reduce((t, c) => t + c.lastAge, 0) / (pos === "GK" ? 800 : 3200);
    expect(avg("GK")).toBeGreaterThan(avg("CM") + 2);
    const fresh = bodyClock({ face: 99, position: "ST" });
    const worn = bodyClock({ face: 99, position: "ST", wear: 4 });
    expect(worn.lastAge).toBe(Math.max(33, fresh.lastAge - 2));
  });

  it("must retire only once the body clock runs out; the doctor warns the season before", () => {
    const s = career(77, haal.id, 60, 30);
    const last = bodyClock(s.player).lastAge;
    expect(mustRetire({ ...s, player: { ...s.player, age: last - 1 } })).toBe(false);
    expect(mustRetire({ ...s, player: { ...s.player, age: last } })).toBe(true);
    expect(bodyReport({ ...s, player: { ...s.player, age: last - 1 } })?.kind).toBe("last");
    expect(bodyReport({ ...s, player: { ...s.player, age: 25 } })).toBeNull();
  });
});

describe("v18: playing on records", () => {
  it("scoring in the Champions League at 41 beats Pepe; playing it at 44 beats Ballotta", () => {
    const s = career(5, haal.id, 70, 41);
    const m: MatchResult = { half: 1, round: 1, opponentId: abroad.id, home: true, goalsFor: 1, goalsAgainst: 0, started: true, goals: 1, assists: 0, minutes: 90, rating: 7, comp: "cl" };
    const at41: CareerSave = { ...s, season: { ...s.season!, matches: [m] } };
    expect(recordValues(at41).oldestClScorer).toBeGreaterThan(40 + 254 / 365);
    const done = checkRecords(at41);
    expect(done.records?.find((r) => r.id === "oldestClScorer")?.value).toBe(41);
    expect(done.records?.some((r) => r.id === "oldestClPlayer")).toBe(false);
    const at44 = { ...at41, player: { ...at41.player, age: 44 } };
    expect(checkRecords(at44).records?.some((r) => r.id === "oldestClPlayer")).toBe(true);
  });
});
