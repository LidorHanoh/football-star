import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import data from "../../../data/world.json";
import { withLowerLeagues } from "../lower-leagues";
import { sortTable } from "../season";
import type { CareerSave, World } from "../types";
import { buildMarket, buyPlayer, createFromPlayer, createManager, endSeason, halfTime, marketLeagues, nextFixture, outcomeOdds, playRound, putInSlot, sellPlayer, setFormation, takeJob, type SquadFiles } from "./career";
import { bestXi, teamLevel } from "./squad";
import { clubIncome, ledgerNet, wageBill } from "./finance";
import { leagueWorld, promoteRelegate, zones } from "./leagues";
import { Rng } from "../rng";
import type { ManagerSave } from "./types";

const world: World = withLowerLeagues({ leagues: data.leagues as World["leagues"], clubs: data.clubs as World["clubs"] });
const files = new Map<string, SquadFiles>();
const league = (key: string): SquadFiles => {
  if (!files.has(key)) files.set(key, JSON.parse(readFileSync(join(process.cwd(), "public/data/squads", `${key}.json`), "utf8")));
  return files.get(key)!;
};
const rowsFor = (clubId: string) => league(world.clubs.find((c) => c.id === clubId)!.leagueKey)[clubId];

/** Play until the season ends (or you're sacked), answering half-times with a fixed call. */
function playSeason(save: ManagerSave) {
  let s = save;
  for (let i = 0; i < 100 && s.phase === "season"; i++) {
    if (s.season?.live) s = halfTime(s, world, "steady");
    else s = playRound(s, world);
  }
  return s;
}

describe("manager career", () => {
  it("starts in Israel with three offers and a real squad", () => {
    const m = createManager({ name: "אבי כהן", face: 3 }, world, 42);
    expect(m.offers).toHaveLength(3);
    for (const o of m.offers) expect(["isr", "isr2"]).toContain(world.clubs.find((c) => c.id === o.clubId)!.leagueKey);
    const s = takeJob(m, m.offers[0].id, world, rowsFor(m.offers[0].clubId));
    expect(s.phase).toBe("season");
    expect(s.squad.length).toBeGreaterThan(15);
    expect(s.tactics.xi).toHaveLength(11);
    expect(new Set(s.tactics.xi).size).toBe(11);
    expect(s.windowOpen).toBe(true);
    expect(nextFixture(s, world)).not.toBeNull();
  });

  it("plays a full season: every club plays every round, table adds up", () => {
    const m = createManager({ name: "אבי כהן", face: 3 }, world, 7);
    let s = takeJob(m, m.offers[1].id, world, rowsFor(m.offers[1].clubId));
    s = playSeason(s);
    expect(["season-end", "sacked", "finished"]).toContain(s.phase);
    const t = s.season!.table;
    const gf = t.reduce((a, r) => a + r.gf, 0);
    const ga = t.reduce((a, r) => a + r.ga, 0);
    expect(gf).toBe(ga);
    if (s.phase === "season-end") {
      const n = t.length;
      for (const r of t) expect(r.p).toBe((n - 1) * 2);
      const league = s.season!.matches.filter((x) => !x.comp || x.comp === "league");
      expect(league).toHaveLength((n - 1) * 2);
      expect(league.filter((x) => x.talk)).toHaveLength(6);
      // The cup: at least one round, and it ends when you lose (or after the final).
      const cup = s.season!.matches.filter((x) => x.comp === "cup");
      expect(cup.length).toBeGreaterThan(0);
      expect(cup.slice(0, -1).every((x) => x.gf > x.ga || x.pens === "won")).toBe(true);
    }
  });

  it("a top Israeli club plays in Europe: six league-phase games, knockouts only if it got the points", () => {
    const top = world.clubs.filter((c) => c.leagueKey === "isr").sort((a, b) => b.teamRating - a.teamRating || b.reputation - a.reputation)[0];
    const m = createManager({ name: "אבי כהן", face: 3 }, world, 11);
    const withOffer: ManagerSave = { ...m, offers: [{ id: "top", clubId: top.id, objective: "title", target: 1, budget: 1_000_000 }] };
    let s = takeJob(withOffer, "top", world, rowsFor(top.id));
    expect(s.season!.europe?.comp).toBe("cl");
    expect(s.season!.europe!.draw).toHaveLength(6);
    s = playSeason(s);
    if (s.phase !== "season-end") return;
    const eu = s.season!.matches.filter((x) => x.comp === "cl");
    expect(eu.filter((x) => !x.stage)).toHaveLength(6);
    const pts = eu.filter((x) => !x.stage).reduce((a, x) => a + (x.gf > x.ga ? 3 : x.gf === x.ga ? 1 : 0), 0);
    expect(eu.some((x) => x.stage)).toBe(pts >= 7);
    // League table untouched by cup/European games.
    for (const row of s.season!.table) expect(row.p).toBe((s.season!.table.length - 1) * 2);
    const next = endSeason(s, world);
    expect(next.history.at(-1)!.qualified === undefined).toBe(false);
  });

  it("promotion and relegation: clubs swap divisions, league sizes stay the same", () => {
    expect(zones("isr")).toEqual({ up: 0, down: 2 });
    expect(zones("isr2")).toEqual({ up: 2, down: 2 });
    expect(zones("esp")).toEqual({ up: 0, down: 0 });
    const order = world.clubs.filter((c) => c.leagueKey === "isr2").map((c) => c.id);
    const moves = promoteRelegate(world, {}, "isr2", order, new Rng(5));
    expect(moves[order[0]]).toBe("isr");
    expect(moves[order[1]]).toBe("isr");
    expect(moves[order.at(-1)!]).toBe("isr3");
    const moved = leagueWorld(world, moves);
    for (const k of ["isr", "isr2", "isr3", "isr4"]) expect(moved.clubs.filter((c) => c.leagueKey === k).length).toBe(world.clubs.filter((c) => c.leagueKey === k).length);
    // Same moves again on the moved world: nothing changes; going home clears the move.
    expect(leagueWorld(moved, moves).clubs.map((c) => c.leagueKey)).toEqual(moved.clubs.map((c) => c.leagueKey));
    const back = leagueWorld(moved, {});
    expect(back.clubs.map((c) => c.leagueKey)).toEqual(world.clubs.map((c) => c.leagueKey));
    expect(back.clubs.some((c) => c.homeLeague)).toBe(false);
  });

  it("a strong Liga Leumit club aims for promotion and, when it goes up, plays next season in Ligat Ha'Al", () => {
    const top = world.clubs.filter((c) => c.leagueKey === "isr2").sort((a, b) => b.teamRating - a.teamRating)[0];
    let ups = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const m = createManager({ name: "אבי כהן", face: 3 }, world, seed);
      let s = takeJob({ ...m, offers: [{ id: "o", clubId: top.id, objective: "promotion", target: 2, budget: 500_000 }] }, "o", world, rowsFor(top.id));
      expect(s.season!.objective).toBe("promotion");
      s = playSeason(s);
      if (s.phase !== "season-end") continue;
      const pos = sortTable(s.season!.table).findIndex((r) => r.clubId === top.id) + 1;
      const next = endSeason(s, world);
      expect(next.history.at(-1)!.moved).toBe(pos <= 2 ? "up" : pos > 14 ? "down" : undefined);
      if (pos <= 2 && next.phase === "season") {
        ups++;
        expect(next.season!.leagueKey).toBe("isr");
        expect(next.season!.table).toHaveLength(14);
        expect(next.moves![top.id]).toBe("isr");
        // and the season plays on in the new league
        const after = playSeason(next);
        expect(["season-end", "sacked", "finished"]).toContain(after.phase);
      }
    }
    expect(ups).toBeGreaterThan(0);
  });

  it("an ex-player: same world next season, offers from his legend club and by reputation, a respected first job", () => {
    const legend = world.clubs.filter((c) => c.leagueKey === "isr").sort((a, b) => b.reputation - a.reputation)[1];
    const other = world.clubs.find((c) => c.leagueKey === "isr2")!;
    const season = (year: number, clubId: string, trophies: string[] = []) => ({ year, clubId, level: "first", ratingEnd: 74, goals: 8, assists: 3, apps: 30, trophies, intl: { caps: 4, goals: 1 } });
    const history = [season(2026, other.id), ...[2027, 2028, 2029, 2030, 2031, 2032].map((y, i) => season(y, legend.id, i === 2 ? ["league"] : []))];
    const player = { player: { name: "יוסי מזרחי", face: 412, age: 36, rating: 70 }, history } as unknown as CareerSave;
    const m = createFromPlayer(player, world, 77);
    expect(m.manager.name).toBe("יוסי מזרחי");
    expect(m.manager.playerFace).toBe(true);
    expect(m.startYear).toBe(2033);
    expect(m.exPlayer!.legendClubId).toBe(legend.id);
    expect(m.offers.length).toBeGreaterThanOrEqual(2);
    expect(m.offers[0]).toMatchObject({ clubId: legend.id, why: "legend" });
    expect(new Set(m.offers.map((o) => o.clubId)).size).toBe(m.offers.length);
    expect(m.manager.reputation).toBeGreaterThan(22);
    const s = takeJob(m, m.offers[0].id, world, rowsFor(legend.id));
    expect(s.season!.year).toBe(2033);
    expect(s.squad.every((p) => p.form > 1)).toBe(true);
    const plain = takeJob({ ...m, exPlayer: undefined }, m.offers[0].id, world, rowsFor(legend.id));
    expect(s.confidence).toBeGreaterThan(plain.confidence);
  });

  it("finances: the bank moves exactly by the season ledger; wages paid each half; a signing costs fee and wages", () => {
    const m = createManager({ name: "אבי כהן", face: 3 }, world, 21);
    let s = takeJob(m, m.offers[0].id, world, rowsFor(m.offers[0].clubId));
    const start = s.budget;
    // the squad you inherit costs about 70% of income
    expect(wageBill(s.squad) / clubIncome(s)).toBeGreaterThan(0.6);
    expect(wageBill(s.squad) / clubIncome(s)).toBeLessThan(0.8);
    s = playSeason(s);
    if (s.phase !== "season-end") return;
    const l = s.season!.ledger!;
    expect(s.budget - start).toBe(ledgerNet(l));
    expect(l.wages).toBeGreaterThan(wageBill(s.squad) * 0.9);
    expect(l.tickets).toBeGreaterThan(0);
    expect(l.tv).toBeGreaterThan(0);
    expect(endSeason(s, world).history.at(-1)!.profit).toBe(ledgerNet(l));
  });

  it("half-time odds add up and attacking changes them", () => {
    const steady = outcomeOdds(0, 1, 0.8, 0.8);
    expect(steady.win + steady.draw + steady.loss).toBeCloseTo(1, 5);
    const all = outcomeOdds(0, 1, 0.8 * 1.4, 0.8 * 1.35);
    expect(all.win).toBeGreaterThan(steady.win);
  });

  it("tactics: formation change keeps 11 different players; swapping works", () => {
    const m = createManager({ name: "אבי כהן", face: 3 }, world, 9);
    let s = takeJob(m, m.offers[0].id, world, rowsFor(m.offers[0].clubId));
    s = setFormation(s, "3-5-2");
    expect(new Set(s.tactics.xi).size).toBe(11);
    const bench = s.squad.find((p) => !s.tactics.xi.includes(p.id))!;
    s = putInSlot(s, 5, bench.id);
    expect(s.tactics.xi[5]).toBe(bench.id);
    expect(new Set(s.tactics.xi).size).toBe(11);
    expect(teamLevel(s.squad, s.tactics).avg).toBeGreaterThan(30);
  });

  it("transfers: market, buy and sell move money and players", () => {
    const m = createManager({ name: "אבי כהן", face: 3 }, world, 11);
    let s = takeJob(m, m.offers[0].id, world, rowsFor(m.offers[0].clubId));
    const leagues = marketLeagues(s, world);
    expect(leagues[0]).toBe(s.season!.leagueKey);
    s = buildMarket(s, world, Object.assign({}, ...leagues.map(league)));
    expect(s.market.length).toBeGreaterThan(3);
    const target = { ...s.market.find((p) => !p.refuses)!, fee: 1 };
    s = { ...s, market: [target, ...s.market.slice(1)], budget: 5 };
    const before = s.squad.length;
    s = buyPlayer(s, target.id);
    expect(s.squad.length).toBe(before + 1);
    expect(s.budget).toBe(4);
    const seller = s.squad.find((p) => !s.tactics.xi.includes(p.id))!;
    s = sellPlayer(s, seller.id);
    expect(s.squad.length).toBe(before);
    expect(s.budget).toBeGreaterThan(4);
  });

  it("a long career: seasons roll on, players age, the board judges you", () => {
    let sacked = 0;
    let met = 0;
    let seasons = 0;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const m = createManager({ name: "אבי כהן", face: 3 }, world, seed);
      let s = takeJob(m, m.offers[seed % 3].id, world, rowsFor(m.offers[seed % 3].clubId));
      for (let y = 0; y < 5 && s.phase !== "finished"; y++) {
        s = playSeason(s);
        if (s.phase === "season-end") {
          const ages = s.squad.map((p) => p.age);
          s = endSeason(s, world);
          if (s.phase === "season") expect(Math.max(...s.squad.map((p) => p.age))).toBeLessThanOrEqual(Math.max(...ages) + 1);
        }
        if (s.phase === "sacked") {
          sacked++;
          s = takeJob(s, s.offers[0].id, world, rowsFor(s.offers[0].clubId));
        }
      }
      seasons += s.history.length;
      met += s.history.filter((h) => h.met).length;
      expect(s.history.length).toBeGreaterThan(0);
      for (const h of s.history) expect(h.pos).toBeGreaterThan(0);
    }
    // Neither always fired nor always successful.
    expect(met).toBeGreaterThan(0);
    expect(met).toBeLessThan(seasons);
    expect(sacked).toBeLessThan(seasons);
  });

  it("goals per game look like football", () => {
    const m = createManager({ name: "אבי כהן", face: 3 }, world, 21);
    const s = playSeason(takeJob(m, m.offers[0].id, world, rowsFor(m.offers[0].clubId)));
    const t = sortTable(s.season!.table);
    const games = t.reduce((a, r) => a + r.p, 0) / 2;
    const goals = t.reduce((a, r) => a + r.gf, 0);
    expect(goals / games).toBeGreaterThan(1.8);
    expect(goals / games).toBeLessThan(4);
    expect(bestXi(s.squad, "4-3-3")).toHaveLength(11);
  });
});
