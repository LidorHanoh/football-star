import { describe, expect, it } from "vitest";
import data from "../../data/world.json";
import { awardTable, type LeaderLine, teamBonus } from "./awards";
import { createCareer, signOffer, startOffers } from "./career";
import { ballonParts } from "./ceremony";
import { DERBY_ACTIONS, DERBY_KIND, DERBY_OPTIONS, derbyAction, derbyOptions } from "./derby-play";
import { RIVALRIES } from "./derby";
import { withLowerLeagues } from "./lower-leagues";
import { checkRecords, RECORDS, recordValues } from "./records";
import { playHalf } from "./season";
import { recordNumbers, transferFee } from "./season-end";
import type { CareerSave, MatchResult, World } from "./types";

const world = withLowerLeagues({ leagues: data.leagues as World["leagues"], clubs: data.clubs as World["clubs"] });

function pro(seed: number, position: "ST" | "CB" | "GK" = "ST"): CareerSave {
  let s = startOffers(createCareer({ name: "Test Player", nationality: "Israel", position, foot: "right" }, seed), world);
  const first = s.offers.find((o) => o.level === "first") ?? s.offers[0];
  s = { ...signOffer(s, first.id, world), phase: "season", agent: null };
  return { ...s, contract: { ...s.contract!, level: "first" }, player: { ...s.player, age: 24, rating: 72 } };
}
const match = (x: Partial<MatchResult>): MatchResult => ({ half: 1, round: 1, opponentId: "x", home: true, goalsFor: 1, goalsAgainst: 0, goals: 0, assists: 0, minutes: 90, rating: 7, started: true, ...x }) as MatchResult;

describe("derby calls: three at a time, from a bigger list", () => {
  it("an outfield player gets 3 different calls, never a keeper's; a keeper only keeper-friendly ones", () => {
    const st = pro(3);
    const gk = pro(3, "GK");
    const ms = Array.from({ length: 30 }, (_, i) => ({ half: 1 as const, round: i + 1, opponentId: `o${i}` }));
    const seen = new Set<string>();
    for (const m of ms) {
      const o = derbyOptions(st, m, 0);
      expect(o).toHaveLength(DERBY_OPTIONS);
      expect(new Set(o).size).toBe(3);
      expect(o).not.toContain("rushOut");
      expect(o).not.toContain("quickThrow");
      // Always something to go for goal with.
      expect(o.some((a) => DERBY_KIND[a] === "score" || DERBY_KIND[a] === "assist")).toBe(true);
      o.forEach((a) => seen.add(a));
      const k = derbyOptions({ ...gk, player: { ...gk.player, position: "GK" } }, m, 1);
      expect(k.every((a) => ["rushOut", "quickThrow", "crowd", "provoke", "slowDown", "rally"].includes(a))).toBe(true);
    }
    // Over a career's worth of derbies you meet most of the list.
    expect(seen.size).toBeGreaterThan(12);
  });

  it("every call plays without breaking the match", () => {
    const ta = RIVALRIES.find((r) => r.id === "telAviv")!;
    for (let seed = 1; seed <= 30; seed++) {
      const s = pro(seed);
      const at = { ...s, contract: { ...s.contract!, clubId: ta.a } };
      const after = playHalf({ ...at, season: { ...at.season!, leagueKey: world.clubs.find((c) => c.id === ta.a)!.leagueKey } }, world).save;
      const idx = after.season!.matches.findIndex((m) => m.derby && !m.comp && m.minutes);
      if (idx < 0) continue;
      for (const a of DERBY_ACTIONS) {
        const r = derbyAction(after, idx, 0, a, 70);
        const n = r.save.season!.matches[idx];
        expect(n.goalsFor).toBeGreaterThanOrEqual(0);
        expect(n.goalsAgainst).toBeGreaterThanOrEqual(0);
        expect(n.goals).toBeLessThanOrEqual(n.goalsFor);
        expect(n.derbyPlays?.[0]?.a).toBe(a);
      }
      return;
    }
    throw new Error("no derby found");
  });
});

describe("team trophies count in the individual awards", () => {
  const line = (x: Partial<LeaderLine>): LeaderLine => ({ id: "a", clubId: "a", slot: 0, position: "CM", apps: 30, goals: 3, assists: 3, rating: 7.2, cleanSheets: 0, games: 34, ...x });
  it("the champions' man beats a slightly better rating from a mid-table side", () => {
    const champ = line({ id: "c", clubId: "c", rating: 7.2, place: 1 });
    const mid = line({ id: "m", clubId: "m", rating: 7.3, place: 9 });
    expect(teamBonus(champ)).toBeGreaterThan(0);
    expect(awardTable([mid, champ], "playerOfSeason")[0].id).toBe("c");
    // A far better season still wins it.
    expect(awardTable([line({ id: "m", clubId: "m", rating: 7.6, place: 9 }), champ], "playerOfSeason")[0].id).toBe("m");
  });

  it("the Ballon d'Or voters reward trophies, a treble most of all, and punish an empty season", () => {
    const s = pro(5);
    const played = { ...s, season: { ...s.season!, matches: Array.from({ length: 30 }, (_, i) => match({ round: i + 1, goals: 1, rating: 7.6 })) } };
    const none = ballonParts(played, world, [])!;
    const league = ballonParts(played, world, ["league"])!;
    const treble = ballonParts(played, world, ["league", "cup", "cl"])!;
    expect(none.team).toBeLessThan(0);
    expect(league.team).toBeGreaterThan(0);
    expect(treble.team).toBeGreaterThan(league.team + 40);
    expect(treble.total).toBeGreaterThan(none.total);
  });
});

describe("records", () => {
  it("every record has a number to compare", () => {
    const v = recordValues(pro(1), world);
    for (const r of RECORDS) expect(typeof v[r.id], r.id).toBe("number");
    expect(RECORDS.length).toBeGreaterThan(35);
  });

  it("season numbers: hat-tricks, a scoring run, derby goals, CL best", () => {
    const ms = [match({ goals: 3 }), match({ goals: 1, derby: "x" }), match({ goals: 0 }), match({ goals: 2 }), match({ goals: 1 }), match({ comp: "cl", goals: 4, assists: 2 })];
    const n = recordNumbers(ms, null);
    expect(n.hatTricks).toBe(2);
    expect(n.derbyGoals).toBe(1);
    expect(n.streak).toBe(2);
    expect(n.clBest).toBe(4);
    expect(n.clAssists).toBe(2);
  });

  it("a transfer under contract costs a fee, a free agent costs nothing, and a record fee is noticed", () => {
    const s = pro(4);
    const other = world.clubs.find((c) => c.id !== s.contract!.clubId && c.leagueKey === world.clubs.find((x) => x.id === s.contract!.clubId)!.leagueKey)!;
    const year = s.season!.year;
    expect(transferFee({ ...s, contract: { ...s.contract!, until: year + 2 } }, world, other.id)).toBeGreaterThan(0);
    expect(transferFee({ ...s, contract: { ...s.contract!, until: year } }, world, other.id)).toBe(0);
    const rich = checkRecords({ ...s, transfers: [{ year, from: s.contract!.clubId, to: other.id, fee: 250_000_000 }] }, world);
    expect(rich.records?.some((r) => r.id === "recordFee")).toBe(true);
  });

  it("trophy counts include this season's once it's over (no double counting)", () => {
    const s = pro(6);
    const h = Array.from({ length: 13 }, (_, i) => ({ year: 2000 + i, trophies: ["league" as const] })) as unknown as CareerSave["history"];
    const withHist = { ...s, history: h };
    expect(recordValues(withHist, world).leagueTitles).toBe(13);
    expect(checkRecords(withHist, world).records ?? []).not.toContainEqual(expect.objectContaining({ id: "leagueTitles" }));
    expect(checkRecords(withHist, world, ["league"]).records?.some((r) => r.id === "leagueTitles")).toBe(true);
  });
});
