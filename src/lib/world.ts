import "server-only";
import data from "@/data/world.json";
import { withLowerLeagues } from "@/lib/engine/lower-leagues";
import type { World } from "@/lib/engine/types";

/**
 * The football world a career needs: 21 leagues and their clubs (~380 rows)
 * plus Israel's amateur divisions. It ships with the site (src/data/world.json,
 * built by scripts/build-static-data.mjs), so the game never waits on a database.
 */
export async function getCareerWorld(): Promise<World> {
  return withLowerLeagues({
    leagues: [...(data.leagues as World["leagues"])].sort((a, b) => b.strength - a.strength),
    clubs: data.clubs as World["clubs"],
  });
}
