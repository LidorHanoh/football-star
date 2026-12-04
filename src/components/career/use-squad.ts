"use client";

import { useEffect, useState } from "react";
import type { Locale } from "@/i18n/config";
import { isLowerClub } from "@/lib/engine/lower-leagues";
import { hash, personName } from "@/lib/engine/people";
import { Rng } from "@/lib/engine/rng";
import type { Position, WorldClub } from "@/lib/engine/types";
import { aged, clubSquadRows, movedSquad } from "@/lib/engine/manager/market";
import type { WorldMove } from "@/lib/engine/manager/types";

/** The transfer world's moves, and the season year (to age the players who arrived). */
export interface SquadMoves {
  moves?: Record<string, WorldMove>;
  year?: number;
}

/** A squad after this career's transfers: sold players gone, signings in. */
export function applyMoves(clubId: string, players: SquadPlayer[], m?: SquadMoves): SquadPlayer[] {
  // A season given: the squad as it is that year (aged, the retired replaced, never short of players).
  if (m?.year) {
    const { rows, ids } = clubSquadRows(clubId, players.map((p) => [p.name, p.position, p.number, p.rating, p.age, p.nationality] as Row), m.year, m.moves);
    return rows.map(([name, position, number, rating, age, nationality], i) => ({ id: ids[i], name, position, number, rating, age, nationality, ...(m.moves?.[ids[i]]?.to === clubId ? { arrived: true } : {}) })).sort((a, b) => b.rating - a.rating);
  }
  if (!m?.moves) return players;
  return movedSquad(clubId, players, m.moves, (mv) => {
    const a = aged(mv.id, mv.row[3], mv.row[4] ?? 26, Math.max(0, (m.year ?? mv.year) - mv.year));
    return { id: mv.id, name: mv.row[0], position: mv.row[1], number: mv.row[2], rating: a.rating, age: a.age, nationality: mv.row[5], arrived: true };
  }).sort((a, b) => b.rating - a.rating);
}

export interface SquadPlayer {
  id: string;
  name: string;
  position: Position;
  number: number | null;
  rating: number;
  age: number | null;
  nationality: string | null;
  you?: boolean;
  /** Signed this career (from another club). */
  arrived?: boolean;
}

const SHAPE: Position[] = ["GK", "GK", "CB", "CB", "CB", "LB", "RB", "DM", "CM", "CM", "CM", "AM", "LW", "RW", "ST", "ST", "CB", "RB", "CM", "LW", "ST", "GK"];

/** A made-up squad for clubs with no database squad (the amateur divisions). Same club, same players. */
export function generatedSquad(club: WorldClub, israeli: boolean): SquadPlayer[] {
  const rng = new Rng(hash(`squad:${club.id}`));
  return SHAPE.map((position, i) => ({
    id: `${club.id}-g${i}`,
    name: personName(hash(`${club.id}:p${i}`), israeli),
    position,
    number: i < 11 ? [1, 4, 5, 3, 2, 6, 8, 10, 7, 11, 9][i] : 12 + i,
    rating: Math.round(club.teamRating + (i < 11 ? 1 : -4) + rng.normal() * 2.5),
    age: rng.int(18, 34),
    nationality: israeli ? "Israel" : null,
  })).sort((a, b) => b.rating - a.rating);
}

const cache = new Map<string, SquadPlayer[]>();
const leagueFiles = new Map<string, Promise<void>>();
type Row = [name: string, position: Position, number: number | null, rating: number, age: number | null, nationality: string | null];

/** One league's squads (a static file from scripts/build-static-data.mjs), fetched once. */
function loadLeague(leagueKey: string) {
  let p = leagueFiles.get(leagueKey);
  if (!p) {
    p = fetch(`/data/squads/${leagueKey}.json`)
      .then((r) => (r.ok ? (r.json() as Promise<Record<string, Row[]>>) : Promise.reject(new Error(String(r.status)))))
      .then((data) => {
        for (const [clubId, rows] of Object.entries(data)) cache.set(clubId, rows.map(([name, position, number, rating, age, nationality], i) => ({ id: `${clubId}-${i}`, name, position, number, rating, age, nationality })));
      })
      .catch((e) => {
        leagueFiles.delete(leagueKey); // try again next time
        throw e;
      });
    leagueFiles.set(leagueKey, p);
  }
  return p;
}

/** The club's real squad, or a generated one (amateur clubs; `made` = a youth side). */
export function useSquad(club: WorldClub, locale: Locale, israeli: boolean, made = false, moves?: SquadMoves) {
  const clubId = club.id;
  const lower = made || isLowerClub(clubId);
  const [, setTick] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (lower || cache.has(clubId)) return;
    let live = true;
    loadLeague(club.leagueKey).then(
      () => live && setTick((n) => n + 1),
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, [clubId, club.leagueKey, lower]);

  void locale;
  const file = cache.get(clubId);
  return { players: lower ? generatedSquad(club, israeli) : file ? applyMoves(clubId, file, moves) : null, failed: failed && !cache.has(clubId) };
}

/**
 * Many clubs' squads at once (each league file is fetched once).
 * `made` = youth sides, always generated.
 */
export function useSquads(clubs: WorldClub[], locale: Locale, israeli: boolean, made = false, moves?: SquadMoves) {
  const key = clubs.map((c) => c.id).join(",");
  const [, setTick] = useState(0);
  useEffect(() => {
    const leagues = [...new Set(clubs.filter((c) => !made && !isLowerClub(c.id) && !cache.has(c.id)).map((c) => c.leagueKey))];
    if (!leagues.length) return;
    let live = true;
    Promise.allSettled(leagues.map(loadLeague)).then(() => live && setTick((n) => n + 1));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, made]);
  void locale;
  const out: Record<string, SquadPlayer[]> = {};
  for (const c of clubs) {
    if (made) out[c.id] = generatedSquad({ ...c, id: `${c.id}-youth`, teamRating: c.teamRating - 12 }, israeli);
    else if (isLowerClub(c.id)) out[c.id] = generatedSquad(c, israeli);
    else if (cache.has(c.id)) out[c.id] = applyMoves(c.id, cache.get(c.id)!, moves);
  }
  return out;
}
