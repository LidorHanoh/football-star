import { captainAfterHalf } from "./captain";
import { withStreakOffer } from "./fire";
import { hash } from "./people";
import { checkRecords } from "./records";
import { Rng } from "./rng";
import { playHalf, type HalfEvent } from "./season";
import { resolveSetPiece } from "./set-piece";
import type { CareerSave, World, Zone } from "./types";

/** What happens after every half, watched or skipped: a hot streak may bring a club, records may fall. */
export function afterHalf(save: CareerSave, world: World): CareerSave {
  return checkRecords(withStreakOffer(captainAfterHalf(save, world), world), world);
}

/**
 * Skip one half: every match is simulated, your penalties are taken for you
 * (a normal strike), the winter window passes you by.
 */
export function skipHalf(save: CareerSave, world: World, opts: { keepWinter?: boolean } = {}): { save: CareerSave; events: HalfEvent[] } {
  if (save.phase !== "season" || !save.season || save.season.halvesPlayed >= 2) return { save, events: [] };
  const before = save.season.matches.length;
  const r = playHalf(save, world);
  let s = r.save;
  // Set pieces you'd have taken: aimed at a random corner, an average strike.
  s.season!.matches.forEach((m, i) => {
    if (i < before || !m.setPiece || m.setPiece.result) return;
    const rng = new Rng(hash(`${s.id}:${m.setPiece.seed}:auto`));
    s = resolveSetPiece(s, i, rng.pick<Zone>([0, 2, 3, 5, 3, 5]), 0.7);
  });
  s = afterHalf(s, world);
  // A winter offer can't wait for you: it's gone.
  // (Unless the skip stops to ask you about it.)
  if (s.hijack?.half === 1 && !opts.keepWinter) s = { ...s, hijack: null };
  return { save: s, events: r.events };
}

/** Skip the rest of the season in one go (no questions asked). */
export function skipSeason(save: CareerSave, world: World): { save: CareerSave; events: HalfEvent[] } {
  let s = save;
  const events: HalfEvent[] = [];
  for (let guard = 0; guard < 2 && s.phase === "season" && s.season && s.season.halvesPlayed < 2; guard++) {
    const r = skipHalf(s, world);
    s = r.save;
    events.push(...r.events);
  }
  return { save: s, events };
}
