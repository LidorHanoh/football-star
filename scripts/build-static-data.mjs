// Static football world for the careers: no database needed at runtime.
//
//   node scripts/build-static-data.mjs
//
// Reads scripts/data/world.json (Transfermarkt squads, `npm run data:tm`),
// scripts/data/club-ids.json (leagues + the club ids saves already use) and
// scripts/data/rating-overrides.json (hand-set ratings for famous players), and writes:
//   src/data/world.json              leagues + clubs (bundled with the server)
//   public/data/squads/<league>.json every club's squad, loaded on demand in the browser
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { clubReputation, mapPosition, worldRating } from "./lib/ratings.mjs";

const ROOT = join(import.meta.dirname, "..");
const DATA = join(import.meta.dirname, "data");
const read = (f) => JSON.parse(readFileSync(join(DATA, f), "utf8"));
const world = read("world.json");
const ids = read("club-ids.json");
const overrides = read("rating-overrides.json");

/**
 * Market values are a good signal but not equal across leagues: Premier League
 * prices are inflated, the Saudi league and MLS buy old stars cheaply.
 */
const VALUE_FACTOR = { eng1: 0.72, eng2: 0.85, ksa: 1.35, usa: 1.3, bra: 1.15, arg: 1.2 };
/** Keepers and centre-backs cost less than attackers of the same level. */
const POS_BONUS = { GK: 2, CB: 1 };

const byTm = new Map(ids.clubs.map((c) => [c.tmId, c]));
const used = new Set();
const seenPlayers = new Set();
const clubs = [];
const squads = {};
const hits = new Set();

for (const club of world.clubs) {
  const known = byTm.get(club.tmId);
  if (!known) {
    console.log(`  no id for ${club.league} ${club.name} (${club.tmId}) — skipped`);
    continue;
  }
  used.add(known.id);
  const median = [...club.players.map((p) => p.marketValue).filter(Boolean)].sort((a, b) => a - b)[Math.floor(club.players.length / 2)] ?? 100_000;
  const players = [];
  for (const p of club.players) {
    if (seenPlayers.has(p.tmId)) continue; // listed twice (loan): stays with the first club
    seenPlayers.add(p.tmId);
    const position = mapPosition(p.position);
    let rating = worldRating({ marketValue: (p.marketValue ?? median / 3) * (VALUE_FACTOR[club.league] ?? 1), age: p.age, fallbackValue: median / 3 }) + (POS_BONUS[position] ?? 0);
    if (overrides[p.name]) {
      rating = overrides[p.name];
      hits.add(p.name);
    }
    rating = Math.max(38, Math.min(94, Math.round(rating)));
    players.push([p.name, position, p.number ?? null, rating, p.age ?? null, p.nationalities?.[0] ?? null]);
  }
  players.sort((a, b) => b[3] - a[3]);
  const ratings = players.map((p) => p[3]);
  const xi = ratings.slice(0, 11);
  const teamRating = Math.round(xi.reduce((t, r) => t + r, 0) / Math.max(xi.length, 1));
  clubs.push({ id: known.id, leagueKey: known.leagueKey, name: known.name, reputation: clubReputation(ratings), teamRating, tmId: club.tmId });
  (squads[known.leagueKey] ??= {})[known.id] = players;
}

for (const c of ids.clubs) if (!used.has(c.id)) console.log(`  club without a squad: ${c.leagueKey} ${c.name.en}`);
for (const name of Object.keys(overrides)) if (name !== "_note" && !hits.has(name)) console.log(`  override not matched: ${name}`);

const leagues = ids.leagues.map(({ key, name, country, strength, tier }) => ({ key, name, country, strength, tier }));
writeFileSync(join(ROOT, "src/data/world.json"), JSON.stringify({ season: world.season, leagues, clubs }));
rmSync(join(ROOT, "public/data/squads"), { recursive: true, force: true });
mkdirSync(join(ROOT, "public/data/squads"), { recursive: true });
for (const [key, list] of Object.entries(squads)) writeFileSync(join(ROOT, `public/data/squads/${key}.json`), JSON.stringify(list));

const top = clubs.sort((a, b) => b.teamRating - a.teamRating);
console.log(`Wrote ${leagues.length} leagues, ${clubs.length} clubs, ${seenPlayers.size} players. Overrides used: ${hits.size}.`);
console.log(`  strongest: ${top.slice(0, 5).map((c) => `${c.name.en} ${c.teamRating}`).join(", ")}`);
console.log(`  Israel: ${top.filter((c) => c.leagueKey === "isr").slice(0, 5).map((c) => `${c.name.en} ${c.teamRating}`).join(", ")}`);
