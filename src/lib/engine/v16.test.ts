import { describe, expect, it } from "vitest";
import data from "../../data/world.json";
import { aerial, bodyAttrs, withBody } from "./body";
import { isCaptain } from "./captain";
import { createCareer, signOffer, startOffers } from "./career";
import { celebrate, RIVALRIES, rivalryOf } from "./derby";
import { withLowerLeagues } from "./lower-leagues";
import { fit } from "./manager/squad";
import { officeTopic } from "./office";
import { hash } from "./people";
import { askToSwitch, posPenalty, settleSwitch, switchChance } from "./position";
import { positionStats } from "./pstats";
import { seasonTone } from "./recap";
import { Rng } from "./rng";
import { playHalf } from "./season";
import { XI_BODIES, teamsOfYear } from "./teams";
import type { CareerSave, MatchResult, SeasonSummary, World } from "./types";
import { valueChange } from "./value";

const world = withLowerLeagues({ leagues: data.leagues as World["leagues"], clubs: data.clubs as World["clubs"] });

function pro(seed: number, position: "ST" | "CB" | "GK" = "ST"): CareerSave {
  let s = startOffers(createCareer({ name: "Test Player", nationality: "Israel", position, foot: "right" }, seed), world);
  const first = s.offers.find((o) => o.level === "first") ?? s.offers[0];
  s = { ...signOffer(s, first.id, world), phase: "season", agent: null };
  return { ...s, contract: { ...s.contract!, level: "first" }, player: { ...s.player, age: 24, rating: 72 } };
}

const stats = (x: Partial<NonNullable<MatchResult["stats"]>>) => ({ shots: 0, onTarget: 0, keyPasses: 0, passes: 40, passesDone: 34, dribbles: 0, dribblesWon: 0, tackles: 0, interceptions: 1, saves: 0, cleanSheet: 0, ...x });
const match = (x: Partial<MatchResult>): MatchResult => ({ half: 1, round: 1, opponentId: "x", home: true, goalsFor: 1, goalsAgainst: 0, goals: 0, assists: 0, minutes: 90, rating: 7, started: true, ...x }) as MatchResult;

describe("derbies and rivalries", () => {
  it("the Tel Aviv derby and Be'er Sheva–Netanya exist, in both directions", () => {
    const ta = RIVALRIES.find((r) => r.id === "telAviv")!;
    expect(rivalryOf(ta.a, ta.b)?.id).toBe("telAviv");
    expect(rivalryOf(ta.b, ta.a)?.id).toBe("telAviv");
    const sn = RIVALRIES.find((r) => r.id === "southNet")!;
    expect(sn.fouls).toBeGreaterThan(1.5);
    expect(sn.goals).toBeGreaterThan(1.1);
  });

  it("derby matches are flagged, and winding up their fans raises the heat (once)", () => {
    const ta = RIVALRIES.find((r) => r.id === "telAviv")!;
    let found: CareerSave | null = null;
    let idx = -1;
    for (let seed = 1; seed <= 40 && !found; seed++) {
      const s = pro(seed);
      const at = { ...s, contract: { ...s.contract!, clubId: ta.a } };
      const after = playHalf({ ...at, season: { ...at.season!, leagueKey: world.clubs.find((c) => c.id === ta.a)!.leagueKey } }, world).save;
      idx = after.season!.matches.findIndex((m) => m.derby && m.goals > 0);
      if (idx >= 0) found = after;
    }
    expect(found).not.toBeNull();
    const r = celebrate(found!, idx, "provoke", hash);
    expect(r.save.season!.matches[idx].celebrated).toBe("provoke");
    expect(r.save.heat?.[rivalryOf(ta.a, found!.season!.matches[idx].opponentId)?.id ?? ""]).toBe(1);
    // A second celebration of the same goal does nothing.
    expect(celebrate(r.save, idx, "calm", hash).save).toBe(r.save);
  });
});

describe("position numbers and the season grade", () => {
  it("a keeper's line is clean sheets and saves; a defender's has tackles and cards", () => {
    const ms = [match({ goalsAgainst: 0, stats: stats({ saves: 4, tackles: 3, tacklesTried: 4 }) }), match({ goalsAgainst: 2, stats: stats({ saves: 2, tackles: 1, tacklesTried: 3 }) })];
    const gk = positionStats(ms, "GK").map((l) => l.id);
    expect(gk).toContain("cleanSheets");
    expect(gk).toContain("savePct");
    const cb = positionStats(ms, "CB").map((l) => l.id);
    expect(cb).toContain("tacklePct");
    expect(cb).toContain("cards");
  });

  it("a defender with no goals but many clean sheets still gets a good grade", () => {
    const s = { apps: 30, goals: 0, assists: 1, avgRating: 6.85 } as SeasonSummary;
    const clean = Array.from({ length: 30 }, (_, i) => match({ goalsAgainst: i % 3 === 0 ? 1 : 0, stats: stats({ tackles: 4, tacklesTried: 5, aerials: 5, aerialsWon: 4, interceptions: 2 }) }));
    const leaky = Array.from({ length: 30 }, () => match({ goalsAgainst: 3, goalsFor: 1, yellow: true, stats: stats({ tackles: 1, tacklesTried: 4, aerials: 5, aerialsWon: 1, interceptions: 0 }) }));
    const order = ["poor", "ok", "good", "great", "legend"];
    expect(order.indexOf(seasonTone(s, { pos: "CB", matches: clean }))).toBeGreaterThan(order.indexOf(seasonTone(s, { pos: "CB", matches: leaky })));
  });
});

describe("switching position", () => {
  it("shows a chance, and when it works the rating mostly stays or drops a little", () => {
    const s = pro(3);
    const chance = switchChance(s, "LW");
    expect(chance).toBeGreaterThan(0);
    expect(chance).toBeLessThan(1);
    expect(askToSwitch(s, "LW").trial?.asked).toBe(true);
    let up = 0;
    let notUp = 0;
    for (let i = 0; i < 300; i++) {
      const r = settleSwitch(s, "LW", new Rng(i + 1));
      if (r.delta > 0) up++;
      else notUp++;
      expect(Math.abs(r.potDelta)).toBeLessThanOrEqual(4);
    }
    expect(notUp).toBeGreaterThan(up);
    expect(up).toBeGreaterThan(0);
  });

  it("playing out of position costs rating, and learning it closes the gap", () => {
    expect(posPenalty("ST", "CB", 0)).toBeGreaterThan(posPenalty("ST", "CB", 80));
    expect(posPenalty("ST", "ST", 0)).toBe(0);
    expect(fit("ST", "CB", 100)).toBeGreaterThan(fit("ST", "CB", 0));
    expect(fit("ST", "ST")).toBe(1);
  });
});

describe("body, value, teams, captaincy", () => {
  it("a tall player wins more in the air and is stronger; a small one is quicker", () => {
    expect(aerial(195)).toBeGreaterThan(aerial(170));
    expect(bodyAttrs("ST", 195, 90).physical!).toBeGreaterThan(bodyAttrs("ST", 168, 62).physical!);
    expect(bodyAttrs("ST", 168, 62).dribbling!).toBeGreaterThan(bodyAttrs("ST", 195, 90).dribbling!);
    const a = { pace: 60, shooting: 60, passing: 60, dribbling: 60, defending: 60, physical: 60 };
    expect(withBody(a, "GK", 198, 92).pace).toBeGreaterThan(withBody(a, "GK", 176, 70).pace);
  });

  it("market value change is a percentage", () => {
    expect(valueChange(1_500_000, 1_000_000)).toBe(50);
    expect(valueChange(800_000, 1_000_000)).toBe(-20);
    expect(valueChange(1, undefined)).toBeNull();
  });

  it("UEFA, FIFA and the Ballon d'Or pick different XIs", () => {
    const s = pro(5);
    const pool = world.clubs.slice(0, 120).flatMap((c, i) => (["GK", "RB", "CB", "CB", "LB", "CM", "DM", "AM", "RW", "LW", "ST"] as const).map((pos, k) => ({ name: `P${i}-${k}`, clubId: c.id, pos, rating: 80 + ((i * 7 + k * 3) % 12) })));
    const xis = teamsOfYear(s, world, pool, [])!;
    for (const b of XI_BODIES) expect(xis[b]).toHaveLength(11);
    const names = XI_BODIES.map((b) => xis[b].map((p) => p.name).join());
    expect(new Set(names).size).toBeGreaterThan(1);
  });

  it("a captain is never offered the armband again", () => {
    for (let seed = 1; seed <= 30; seed++) {
      const s = pro(seed);
      const cap: CareerSave = { ...s, captain: { clubId: s.contract!.clubId, since: s.season!.year } } as CareerSave;
      if (!isCaptain(cap)) continue;
      const topic = officeTopic(cap);
      expect(["captaincy", "leader"]).not.toContain(topic?.id);
    }
  });
});

describe("the place quiz", () => {
  it("asks the same three questions every time (the shared pool is never shuffled in place)", async () => {
    const { challengeQuestions, QUIZ } = await import("./rival");
    const s = pro(9);
    const before = JSON.stringify(QUIZ);
    const a = challengeQuestions(s).map((q) => q.id);
    for (let k = 0; k < 5; k++) expect(challengeQuestions(s).map((q) => q.id)).toEqual(a);
    expect(JSON.stringify(QUIZ)).toBe(before);
  });
});

describe("derby calls inside the match", () => {
  it("a call changes the score, the table and is played only once", async () => {
    const { derbyAction, derbyChance, canPlayRound } = await import("./derby-play");
    const ta = RIVALRIES.find((r) => r.id === "telAviv")!;
    let tried = 0;
    let scored = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const s = pro(seed);
      const at = { ...s, contract: { ...s.contract!, clubId: ta.a } };
      const after = playHalf({ ...at, season: { ...at.season!, leagueKey: world.clubs.find((c) => c.id === ta.a)!.leagueKey } }, world).save;
      const idx = after.season!.matches.findIndex((m) => m.derby && canPlayRound(m, 0) && !m.comp);
      if (idx < 0) continue;
      tried++;
      const m = after.season!.matches[idx];
      const chance = derbyChance(after, m, "longShot", 70);
      expect(chance).toBeGreaterThan(0.05);
      expect(chance).toBeLessThan(0.9);
      const r = derbyAction(after, idx, 0, "longShot", 70);
      const n = r.save.season!.matches[idx];
      expect(n.derbyPlays?.[0]?.a).toBe("longShot");
      const pts = (x: CareerSave) => x.season!.table.find((row) => row.clubId === ta.a)!;
      if (r.play.ok) {
        scored++;
        expect(n.goalsFor).toBe(m.goalsFor + 1);
        expect(n.goals).toBe(m.goals + 1);
        expect(pts(r.save).gf).toBe(pts(after).gf + 1);
      } else expect(n.goalsFor).toBe(m.goalsFor);
      // A second try at the same call changes nothing.
      expect(derbyAction(r.save, idx, 0, "solo", 70).save).toBe(r.save);
    }
    expect(tried).toBeGreaterThan(0);
    expect(scored).toBeLessThan(tried);
  });
});

describe("derby moments vary", () => {
  it("three calls from the bigger list, at a different minute each derby", async () => {
    const { derbyMinute, derbyOptions, DERBY_OPTIONS } = await import("./derby-play");
    const s = pro(2);
    const ms = Array.from({ length: 12 }, (_, i) => ({ half: 1 as const, round: i + 1, opponentId: `o${i}` }));
    const first = new Set(ms.map((m) => derbyMinute(m, 0)));
    expect(first.size).toBeGreaterThan(4);
    for (const m of ms) {
      expect(derbyMinute(m, 0)).toBeLessThan(45);
      expect(derbyMinute(m, 1)).toBeGreaterThan(45);
      const o = derbyOptions(s, m, 0);
      expect(o).toHaveLength(DERBY_OPTIONS);
      expect(new Set(o).size).toBe(DERBY_OPTIONS);
    }
    expect(new Set(ms.map((m) => derbyOptions(s, m, 0).join())).size).toBeGreaterThan(3);
  });
});
