"use client";

import { PlayIcon } from "lucide-react";
import { useSyncExternalStore } from "react";

const KEY = "fs-player-careers-v1";

/** "Name · 21" of the career saved on this device, or "" (read straight from storage). */
function snapshot() {
  try {
    const saves = JSON.parse(localStorage.getItem(KEY) ?? "[]") as { player?: { name?: string; age?: number }; updatedAt?: string }[];
    const last = saves.sort((a, b) => (b.updatedAt ?? "").localeCompare(a.updatedAt ?? ""))[0];
    return last?.player?.name ? `${last.player.name} · ${last.player.age ?? ""}` : "";
  } catch {
    return "";
  }
}
const subscribe = (fn: () => void) => {
  window.addEventListener("storage", fn);
  return () => window.removeEventListener("storage", fn);
};

/** On the player-career card: shows who you're playing as, when there is a career to continue. */
export function ContinueChip({ label }: { label: string }) {
  const who = useSyncExternalStore(subscribe, snapshot, () => "");
  if (!who) return null;
  return (
    <span className="animate-pop inline-flex max-w-full items-center gap-1.5 rounded-full bg-white/95 px-3 py-1 text-xs font-bold text-emerald-900 shadow">
      <PlayIcon className="size-3 shrink-0 fill-current rtl:-scale-x-100" aria-hidden />
      <span className="truncate">
        {label}: {who}
      </span>
    </span>
  );
}
