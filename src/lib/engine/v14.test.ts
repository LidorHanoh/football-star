import { describe, expect, it } from "vitest";
import data from "../../data/world.json";
import { createCareer, signOffer, startOffers } from "./career";
import { awardsNight, MISS_ANSWERS, SPEECH_IDS } from "./ceremony";
import { withLowerLeagues } from "./lower-leagues";
import { OFFICE_TOPICS } from "./office";
import { canChallenge, challengeQuestions, finishChallenge, needRight, QUIZ } from "./rival";
import { SHOP } from "./shop";
import { skipHalf } from "./skip";
import type { CareerSave, World } from "./types";
import he from "../../i18n/dictionaries/he.json";
import en from "../../i18n/dictionaries/en.json";

const world = withLowerLeagues({ leagues: data.leagues as World["leagues"], clubs: data.clubs as World["clubs"] });
const start = (seed: number) => {
  const s = startOffers(createCareer({ name: "A", nationality: "Israel", position: "ST", foot: "right" }, seed), world);
  return { ...signOffer(s, s.offers[0].id, world), phase: "season" } as CareerSave;
};

describe("place test, skip by halves, awards, strings", () => {
  it("a close rival can be challenged once a half; a far one can't; winning gives the place", () => {
    const save = start(5);
    const me = save.player.rating;
    const close = { name: "Him", position: save.player.position, rating: me + 1 };
    const far = { name: "Star", position: save.player.position, rating: me + 6 };
    expect(canChallenge(save, far)).toBe("far");
    expect(canChallenge(save, close)).toBe("ok");
    expect(challengeQuestions(save)).toHaveLength(3);
    expect(needRight(save, close)).toBe(2);
    expect(needRight(save, { ...close, rating: me + 3 })).toBe(3);
    const lost = finishChallenge(save, close, 1);
    expect(lost.won).toBe(false);
    expect(canChallenge(lost.save, close)).toBe("done");
    const won = finishChallenge(save, close, 2);
    expect(won.won).toBe(true);
    expect(won.save.placeWon?.year).toBe(save.season!.year);
    expect(won.save.bars.trust).toBeGreaterThan(save.bars.trust);
  });

  it("skipping goes half by half to the end of the season", () => {
    let s = start(8);
    const a = skipHalf(s, world);
    expect(a.save.season!.halvesPlayed).toBe(1);
    s = skipHalf(a.save, world).save;
    expect(s.season!.halvesPlayed).toBe(2);
    expect(skipHalf(s, world).save).toBe(s);
  });

  it("awards night lists nominees with the winner first (the UI hides it until the envelope)", () => {
    let s = start(9);
    s = skipHalf(skipHalf(s, world).save, world).save;
    for (const x of awardsNight(s)) expect(x.nominees.length).toBeGreaterThan(0);
  });

  it("every new option has its text in Hebrew and English", () => {
    for (const d of [he, en]) {
      const c = d.career as unknown as Record<string, Record<string, unknown>>;
      for (const id of SPEECH_IDS) expect((c.show.speeches as Record<string, string>)[id]).toBeTruthy();
      for (const id of MISS_ANSWERS) expect((c.ballon.answers as Record<string, string>)[id]).toBeTruthy();
      for (const item of SHOP) expect((c.shop.items as Record<string, { name: string }>)[item.id]?.name).toBeTruthy();
      for (const line of Object.values(QUIZ)) for (const q of line) expect((c.rival.quiz as Record<string, { options: string[] }>)[q.id].options[q.answer]).toBeTruthy();
      const topics = (c.office as Record<string, Record<string, { says: string[]; reactions: Record<string, string>; replies: Record<string, string> }>>).topics;
      for (const t of OFFICE_TOPICS) {
        expect(topics[t.id].says.length).toBeGreaterThan(0);
        for (const r of t.reactions) {
          expect(topics[t.id].reactions[r.id]).toBeTruthy();
          expect(topics[t.id].replies[r.id]).toBeTruthy();
        }
      }
    }
  });
});
