import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import data from "../../data/world.json";
import { agentScheme, answerScheme, pendingScheme, SCHEMES } from "./agent-plans";
import { answerCaptaincy, captainAfterHalf, captaincyOffer, isCaptain } from "./captain";
import { createCareer, signOffer, startOffers } from "./career";
import { withLowerLeagues } from "./lower-leagues";
import type { SquadFiles } from "./manager/career";
import { createFromPlayer } from "./manager/career";
import { movedSquad, notableDeals, playerWorldWindow } from "./manager/market";
import { OFFICE_TOPICS, officeAnswer, officeMood, officeTopic, reactInOffice } from "./office";
import { buy, canBuy, dismiss, halfPay, has, SHOP, STAFF, STAFF_LIMIT } from "./shop";
import { CAPTAIN_SITUATIONS as CAPTAIN_SITUATIONS_CHECK, halfSituations, SITUATIONS } from "./situations";
import type { CareerSave, World } from "./types";
import he from "../../i18n/dictionaries/he.json";
import en from "../../i18n/dictionaries/en.json";

const world = withLowerLeagues({ leagues: data.leagues as World["leagues"], clubs: data.clubs as World["clubs"] });
const dir = join(process.cwd(), "public/data/squads");
const files: SquadFiles = Object.assign({}, ...readdirSync(dir).map((f) => JSON.parse(readFileSync(join(dir, f), "utf8"))));
const start = (seed: number) => {
  const s = startOffers(createCareer({ name: "A", nationality: "Israel", position: "ST", foot: "right" }, seed), world);
  return { ...signOffer(s, s.offers[0].id, world), phase: "season" } as CareerSave;
};
/** A settled first-team player at his club for a few seasons. */
const veteran = (seed: number): CareerSave => {
  const s = start(seed);
  const club = world.clubs.find((c) => c.id === s.contract!.clubId)!;
  const rating = Math.round(club.teamRating + 3);
  const past = [s.season!.year - 3, s.season!.year - 2, s.season!.year - 1].map((year) => ({ year, clubId: club.id, level: "first" as const, apps: 30, goals: 8, assists: 4, avgRating: 7, ratingEnd: rating, leaguePosition: 5 }));
  return { ...s, contract: { ...s.contract!, level: "first", parent: undefined }, player: { ...s.player, age: 28, rating }, bars: { ...s.bars, trust: 85, chemistry: 70 }, history: past };
};

describe("v15: office talk stays put after you answer", () => {
  it("answering moves trust, but the topic, mood and outcome stay the same", () => {
    let checked = 0;
    for (let seed = 1; seed < 60 && checked < 12; seed++) {
      const s = start(seed);
      const save: CareerSave = { ...s, bars: { ...s.bars, trust: 66 } };
      const topic = officeTopic(save);
      const mood = officeMood(save);
      for (const r of topic.reactions) {
        const after = reactInOffice(save, r.id);
        expect(officeTopic(after).id).toBe(topic.id);
        expect(officeMood(after)).toBe(mood);
        const ans = officeAnswer(after);
        expect(ans?.reaction.id).toBe(r.id);
        // A second answer does nothing.
        expect(reactInOffice(after, topic.reactions.find((x) => x.id !== r.id)!.id)).toBe(after);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(0);
    expect(OFFICE_TOPICS.length).toBeGreaterThan(10);
  });
});

describe("v15: the armband", () => {
  it("a trusted veteran gets offered it in some seasons, takes it with a raise and loses it when trust collapses", () => {
    let offered: CareerSave | null = null;
    for (let seed = 1; seed < 40 && !offered; seed++) {
      const v = veteran(seed);
      if (captaincyOffer(v, world)) offered = v;
    }
    expect(offered).not.toBeNull();
    const yes = answerCaptaincy(offered!, true);
    expect(isCaptain(yes)).toBe(true);
    expect(yes.contract!.wage).toBeGreaterThan(offered!.contract!.wage);
    expect(captaincyOffer(yes, world)).toBe(false);
    // Captain's calls come every half.
    const sits = halfSituations(yes, 1).map((x) => x.situation.id);
    expect(sits.some((id) => CAPTAIN_SITUATIONS_CHECK.has(id))).toBe(true);
    const kept = captainAfterHalf(yes, world);
    expect(isCaptain(kept)).toBe(true);
    const lost = captainAfterHalf({ ...yes, bars: { ...yes.bars, trust: 20 } }, world);
    expect(isCaptain(lost)).toBe(false);
    expect(lost.captainLost).toBeTruthy();
    const no = answerCaptaincy(offered!, false);
    expect(isCaptain(no)).toBe(false);
    expect(captaincyOffer(no, world)).toBe(false);
  });
  it("a youngster without history is never captain; non-captains never get captain calls", () => {
    const s = start(3);
    expect(captaincyOffer(s, world)).toBe(false);
    for (let seed = 1; seed < 30; seed++) expect(halfSituations(start(seed), 1).some((x) => CAPTAIN_SITUATIONS_CHECK.has(x.situation.id))).toBe(false);
  });
});

describe("v15: agent schemes", () => {
  it("an agent comes with ideas, and an answer is final for the half", () => {
    let hits = 0;
    for (let seed = 1; seed < 40; seed++) {
      const base = veteran(seed);
      const s: CareerSave = { ...base, agent: { id: `ag${seed}`, name: "Moshe", face: 1, quality: 4, commission: 8 }, wallet: { balance: 1_000_000, earned: 0 } };
      const sc = agentScheme(s, world);
      if (!sc) continue;
      hits++;
      const r = answerScheme(s, world, true);
      expect(r.won).not.toBeNull();
      expect(pendingScheme(r.save, world)).toBeNull();
      expect(r.save.agentPlan?.id).toBe(sc.id);
      const no = answerScheme(s, world, false);
      expect(no.won).toBeNull();
      expect(pendingScheme(no.save, world)).toBeNull();
    }
    expect(hits).toBeGreaterThan(10);
    expect(agentScheme({ ...start(1), agent: null }, world)).toBeNull();
  });
});

describe("v15: shop with thought", () => {
  it("staff are limited, cost money each half, and can be let go", () => {
    const s0 = start(2);
    let s: CareerSave = { ...s0, wallet: { balance: 50_000_000, earned: 0 } };
    const staff = STAFF.filter((id) => !SHOP.find((i) => i.id === id)!.after).slice(0, STAFF_LIMIT + 1);
    for (const id of staff.slice(0, STAFF_LIMIT)) s = buy(s, id);
    const extra = SHOP.find((i) => i.id === staff[STAFF_LIMIT])!;
    expect(canBuy(s, extra)).toBe("staffFull");
    const pay = halfPay(s, 10_000);
    const freed = dismiss(s, staff[0]);
    expect(has(freed, staff[0])).toBe(false);
    expect(halfPay(freed, 10_000)).toBeGreaterThan(pay);
    expect(canBuy(freed, extra)).toBe("ok");
  });
  it("a restaurant earns money; a yacht costs money every half", () => {
    const s: CareerSave = { ...start(2), wallet: { balance: 900_000_000, earned: 0 } };
    const base = halfPay(s, 10_000);
    expect(halfPay(buy(s, "restaurant"), 10_000)).toBeGreaterThan(base);
    let rich = s;
    for (const id of ["flat", "house", "villa", "yacht"]) rich = buy(rich, id);
    expect(halfPay(rich, 10_000)).toBeLessThan(base);
  });
});

describe("v15: transfers in the player career", () => {
  it("a window moves players, shows headline deals, changes squads, and carries into a manager career", () => {
    const s = start(4);
    const w = playerWorldWindow({ id: s.id, year: s.season!.year, half: 0 }, world, files);
    expect(Object.keys(w.moves).length).toBeGreaterThan(50);
    expect(notableDeals(w).length).toBeGreaterThan(0);
    const again = playerWorldWindow({ id: s.id, year: s.season!.year, half: 0 }, world, files);
    expect(Object.keys(again.moves)).toEqual(Object.keys(w.moves));
    // A buying club's squad has the new man in it.
    const deal = w.news.find((m) => m.loanUntil === undefined && m.to !== "free")!;
    const rows = (files[deal.to] ?? []).map((_, i) => ({ id: `${deal.to}-${i}` }));
    expect(movedSquad(deal.to, rows, w.moves, (m) => ({ id: m.id })).some((p) => p.id === deal.id)).toBe(true);
    const sellerRows = (files[deal.from] ?? []).map((_, i) => ({ id: `${deal.from}-${i}` }));
    expect(movedSquad(deal.from, sellerRows, w.moves, (m) => ({ id: m.id })).some((p) => p.id === deal.id)).toBe(false);
    const m = createFromPlayer({ ...s, world: w, phase: "retired" }, world, 9);
    expect(m.world?.moves[deal.id]?.to).toBe(deal.to);
  });
});

describe("v15: strings", () => {
  it("every captain situation, agent scheme and shop hint has Hebrew and English text", () => {
    for (const d of [he, en]) {
      const items = d.career.situations.items as Record<string, { text: string; options: Record<string, string>; reactions: Record<string, string> }>;
      for (const sit of SITUATIONS.filter((x) => CAPTAIN_SITUATIONS_CHECK.has(x.id))) {
        expect(items[sit.id]?.text, sit.id).toBeTruthy();
        for (const o of sit.options) {
          expect(items[sit.id].options[o.id], `${sit.id}.${o.id}`).toBeTruthy();
          if (o.gamble) for (const k of ["Win", "Lose"]) expect(items[sit.id].reactions[`${o.id}${k}`], `${sit.id}.${o.id}${k}`).toBeTruthy();
          else expect(items[sit.id].reactions[o.id], `${sit.id}.${o.id}`).toBeTruthy();
        }
      }
      const schemes = d.career.agentPlan.schemes as Record<string, { title: string; pitch: string; won: string; lost: string }>;
      for (const sc of SCHEMES) for (const k of ["title", "pitch", "won", "lost"] as const) expect(schemes[sc.id]?.[k], `${sc.id}.${k}`).toBeTruthy();
    }
  });
});

describe("v15: skipping misses nothing", () => {
  it("a winter offer survives a skipped half when the skip asks about it; the pitched scheme is the one answered", async () => {
    const { skipHalf } = await import("./skip");
    const { dinnerHijack } = await import("./hijack");
    let s = veteran(7);
    const offer = dinnerHijack({ ...s, bars: { ...s.bars, fans: 100 } }, world, 1) ?? dinnerHijack({ ...s, bars: { ...s.bars, fans: 100 } }, world, 2);
    if (offer) {
      s = { ...s, hijack: { offer, half: 1 } };
      expect(skipHalf(s, world, { keepWinter: true }).save.hijack?.half).toBe(1);
      expect(skipHalf(s, world).save.hijack).toBeNull();
    }
    for (let seed = 1; seed < 30; seed++) {
      const v: CareerSave = { ...veteran(seed), agent: { id: `ag${seed}`, name: "M", face: 1, quality: 5, commission: 8 } };
      const sc = agentScheme(v, world);
      if (!sc) continue;
      const r = answerScheme(v, world, true, sc);
      expect(r.save.agentPlan?.id).toBe(sc.id);
      // Answered once: a second answer changes nothing.
      expect(answerScheme(r.save, world, true, sc).won).toBeNull();
    }
  });
});

describe("v15: squads never die out", () => {
  it("a manager career starting 20+ years later still gets full squads, every position covered, and the job works", async () => {
    const { takeJob } = await import("./manager/career");
    const { squadRowsFor, worldPlayers } = await import("./manager/market");
    const s = start(6);
    const lastYear = 2046;
    const retired: CareerSave = { ...s, phase: "retired", player: { ...s.player, age: 36 }, history: Array.from({ length: 20 }, (_, k) => ({ year: lastYear - 19 + k, clubId: s.contract!.clubId, level: "first" as const, apps: 30, goals: 5, assists: 3, avgRating: 7, ratingEnd: 70, leaguePosition: 4 })) };
    const m = createFromPlayer(retired, world, 3);
    expect(m.startYear).toBe(lastYear + 1);
    expect(m.offers.length).toBeGreaterThan(0);
    for (const offer of m.offers) {
      const { rows, ids } = squadRowsFor(m, offer.clubId, files[offer.clubId], m.startYear!);
      expect(rows.length).toBeGreaterThanOrEqual(23);
      expect(new Set(ids).size).toBe(ids.length);
      for (const p of ["GK", "CB", "ST"] as const) expect(rows.filter((r) => r[1] === p).length).toBeGreaterThanOrEqual(2);
      expect(rows.every((r) => (r[4] ?? 0) <= 37)).toBe(true);
      const job = takeJob(m, offer.id, world, rows, ids);
      expect(job.phase).toBe("season");
      expect(job.squad.length).toBe(rows.length);
    }
    // The world is still full of players decades on.
    const later = { ...m, season: { year: 2070 } } as unknown as Parameters<typeof worldPlayers>[0];
    expect(worldPlayers(later, files).length).toBeGreaterThan(Object.values(files).reduce((a, r) => a + r.length, 0) * 0.8);
  });
});
