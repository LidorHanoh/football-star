import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import data from "../../../data/world.json";
import { withLowerLeagues } from "../lower-leagues";
import type { World } from "../types";
import { createManager, endSeason, halfTime, playRound, takeJob, type SquadFiles } from "./career";
import { careerWorld } from "./leagues";
import { acceptBid, aged, askingPrice, bid, loanOut, offerContract, ownRange, potentialOf, scoutedRange, scoutPlayer, simulateWindow, squadRowsFor, toggleListed, tripsLeft, worldPlayers } from "./market";
import { addSkill, boardAsk, chairmanOf, setFocus, talkTo, trainHalf } from "./staff";
import { Rng } from "../rng";
import type { ManagerSave } from "./types";

const world: World = withLowerLeagues({ leagues: data.leagues as World["leagues"], clubs: data.clubs as World["clubs"] });
const dir = join(process.cwd(), "public/data/squads");
const all: SquadFiles = Object.assign({}, ...readdirSync(dir).map((f) => JSON.parse(readFileSync(join(dir, f), "utf8"))));

function start(seed = 11): ManagerSave {
  const m = createManager({ name: "Avi", face: 3 }, world, seed);
  return takeJob(m, m.offers[0].id, world, all[m.offers[0].clubId]);
}
function playHalf(save: ManagerSave) {
  let s = save;
  const half = s.season!.halvesPlayed;
  for (let i = 0; i < 80 && s.phase === "season" && s.season!.halvesPlayed === half; i++) s = s.season?.live ? halfTime(s, careerWorld(world, s), "steady") : playRound(s, careerWorld(world, s));
  return s;
}

describe("transfer world", () => {
  it("potential is fixed, at least the rating, and aging moves players toward it", () => {
    expect(potentialOf("x-1", 60, 18)).toBe(potentialOf("x-1", 60, 18));
    expect(potentialOf("x-1", 60, 18)).toBeGreaterThanOrEqual(60);
    expect(potentialOf("x-2", 80, 31)).toBe(80);
    const a = aged("x-3", 70, 34, 3);
    expect(a.age).toBe(37);
    expect(a.rating).toBeLessThan(70);
  });

  it("a window moves players around the world, once, and never takes yours", () => {
    const s = start();
    const w = simulateWindow(s, world, all);
    expect(w.world!.window).toBe("2026:0");
    expect(Object.keys(w.world!.moves).length).toBeGreaterThan(80);
    expect(w.world!.news.length).toBeGreaterThan(50);
    const mine = new Set(s.squad.map((p) => p.id));
    for (const m of Object.values(w.world!.moves)) expect(mine.has(m.id)).toBe(false);
    expect(simulateWindow(w, world, all)).toBe(w);
    // bought players show up at their new club
    const big = w.world!.news.find((n) => n.fee > 0 && n.to !== "free")!;
    const found = worldPlayers(w, all).find((p) => p.id === big.id)!;
    expect(found.clubId).toBe(big.to);
    // and a club's squad reflects it
    const rows = squadRowsFor(w, big.to, all[big.to] ?? [], 2026);
    expect(rows.ids).toContain(big.id);
    const left = squadRowsFor(w, big.from, all[big.from] ?? [], 2026);
    expect(left.ids).not.toContain(big.id);
  });

  it("buying: bid, then contract; money and squad move; scouting narrows with trips", () => {
    let s = simulateWindow(start(), world, all);
    s = { ...s, budget: 50_000_000 };
    const pool = worldPlayers(s, all);
    const target = pool.find((p) => p.clubId !== "free" && p.rating < 62 && p.age < 28 && (askingPrice(s, world, p) ?? 0) < 5_000_000)!;
    expect(target).toBeTruthy();
    const trips = tripsLeft(s);
    s = scoutPlayer(s, target.id);
    expect(tripsLeft(s)).toBe(trips - 1);
    const r = scoutedRange(s, target)!;
    expect(r.lo).toBeLessThanOrEqual(r.hi);
    const ask = askingPrice(s, world, target)!;
    const low = bid(s, world, target, Math.round(ask * 0.5));
    expect(low.answer).toBe("reject");
    const ok = bid(s, world, target, ask);
    expect(ok.answer).toBe("accept");
    s = ok.save;
    const before = s.budget;
    const signed = offerContract(s, world, target, 2_000_000);
    if (signed.ok) {
      expect(signed.save.squad.some((p) => p.id === target.id)).toBe(true);
      expect(signed.save.budget).toBe(before - ask);
      expect(worldPlayers(signed.save, all).some((p) => p.id === target.id)).toBe(false);
    } else expect(signed.reason).toBeTruthy();
  });

  it("selling: listed players draw bids, accepting moves him and the money", () => {
    let s = start(5);
    const p = [...s.squad].sort((a, b) => a.rating - b.rating)[0];
    s = toggleListed(s, p.id);
    s = simulateWindow(s, world, all);
    const b = s.bids!.find((x) => x.playerId === p.id);
    if (b) {
      const sold = acceptBid(s, b.id);
      expect(sold.squad.some((x) => x.id === p.id)).toBe(false);
      expect(sold.budget).toBe(s.budget + b.fee);
      expect(worldPlayers(sold, all).find((x) => x.id === p.id)?.clubId).toBe(b.clubId);
    }
    const young = s.squad.find((x) => x.age <= 21 && x.id !== p.id);
    if (young) {
      const l = loanOut(s, young.id, world.clubs.find((c) => c.leagueKey === "isr" && c.id !== s.clubId)!.id);
      if (l.ok) expect(l.save.loanedOut).toHaveLength(1);
    }
  });

  it("staff: skills, talks, training focus, board — and a full season with windows runs", () => {
    let s = start(3);
    expect(s.skills!.points).toBeGreaterThan(0);
    s = addSkill(s, "tactics");
    expect(s.skills!.tactics).toBe(1);
    const club = world.clubs.find((c) => c.id === s.clubId)!;
    expect(chairmanOf(world, club).name.length).toBeGreaterThan(3);
    const p = s.squad[0];
    s = setFocus(s, p.id, "pace");
    const t = trainHalf(s, new Rng(1));
    expect(t.improved[0].id).toBe(p.id);
    const talk = talkTo(s, p.id, "praise");
    expect(talkTo(talk.save, p.id, "praise").save).toBe(talk.save);
    expect(ownRange(s, p).lo).toBeLessThanOrEqual(ownRange(s, p).hi);
    s = { ...s, board: { year: 2026, met: false, offered: s.budget } };
    const asked = boardAsk(s, world, "small");
    expect(asked.save.board!.met).toBe(true);
    s = asked.save;
    s = simulateWindow(s, world, all);
    s = playHalf(s);
    if (s.phase !== "season") return;
    s = simulateWindow({ ...s, windowOpen: true }, world, all);
    expect(s.world!.window).toBe("2026:1");
    s = playHalf(s);
    if (s.phase !== "season-end") return;
    const pts = s.skills!.points;
    // a board that still believes, so the test reaches the summer
    const next = endSeason({ ...s, confidence: 90, season: { ...s.season!, target: 20 } }, world);
    expect(next.skills!.points).toBeGreaterThan(pts);
    expect(next.phase).toBe("season");
    expect(next.squad.some((x) => x.academy)).toBe(true);
    expect(next.board?.met).toBe(false);
  });
});
