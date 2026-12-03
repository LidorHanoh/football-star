"use client";

import { useEffect, useState } from "react";
import type { Dictionary } from "@/i18n/get-dictionary";
import { isLowerClub } from "@/lib/engine/lower-leagues";
import { homeLeague } from "@/lib/engine/manager/leagues";
import { simulateWindow, windowKey } from "@/lib/engine/manager/market";
import type { World } from "@/lib/engine/types";
import type { SquadFiles } from "@/lib/engine/manager/career";
import type { ManagerSave } from "@/lib/engine/manager/types";

export type ManagerDict = Dictionary["manager"];
export type CareerDict = Dictionary["career"];

const KEY = "fs-manager-careers-v1";

/** The one manager career on this device (or null). */
export function loadManager(): ManagerSave | null {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? "null") as ManagerSave | null;
    return s?.version === 1 ? s : null;
  } catch {
    return null;
  }
}
export function storeManager(save: ManagerSave | null) {
  try {
    if (save) localStorage.setItem(KEY, JSON.stringify(save));
    else localStorage.removeItem(KEY);
  } catch {
    // storage full or blocked: the game still runs, it just won't be saved
  }
}

const files = new Map<string, Promise<SquadFiles>>();
/** A league's squads (static file), fetched once. */
export function leagueFile(key: string): Promise<SquadFiles> {
  let p = files.get(key);
  if (!p) {
    p = fetch(`/data/squads/${key}.json`).then((r) => (r.ok ? (r.json() as Promise<SquadFiles>) : Promise.reject(new Error(String(r.status)))));
    p.catch(() => files.delete(key));
    files.set(key, p);
  }
  return p;
}
export async function leagueFiles(keys: string[]): Promise<SquadFiles> {
  return Object.assign({}, ...(await Promise.all(keys.map(leagueFile))));
}

/** 2026 → "2026/27" */
export const seasonLabel = (y: number) => `${y}/${String((y + 1) % 100).padStart(2, "0")}`;

/** Every league with squad files (the whole world of real players). */
export function allLeagueKeys(world: World) {
  return [...new Set(world.clubs.filter((c) => !isLowerClub(c.id)).map(homeLeague))];
}

/** All the world's squads, loaded once (about half a megabyte). */
export function useAllSquads(world: World) {
  const [files, setFiles] = useState<SquadFiles | null>(null);
  const keys = allLeagueKeys(world).join(",");
  useEffect(() => {
    let live = true;
    leagueFiles(keys.split(",")).then(
      (f) => live && setFiles(f),
      () => {},
    );
    return () => {
      live = false;
    };
  }, [keys]);
  return files;
}

/** When a window opens, the rest of the world does its deals (once per window). */
export function useWorldWindow(save: ManagerSave, world: World, onChange: (s: ManagerSave) => void) {
  const files = useAllSquads(world);
  const due = !!files && save.windowOpen && !!save.season && save.world?.window !== windowKey(save);
  useEffect(() => {
    if (due && files) onChange(simulateWindow(save, world, files));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [due]);
  return files;
}
