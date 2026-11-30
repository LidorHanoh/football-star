"use client";

import type { Dictionary } from "@/i18n/get-dictionary";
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
