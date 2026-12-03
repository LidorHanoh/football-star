import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/get-dictionary";
import { migrateSave } from "@/lib/engine/career";
import { FLAG_CODE } from "@/lib/engine/flag-codes";
import type { CareerSave, Level, Localized, World } from "@/lib/engine/types";

export type CareerDict = Dictionary["career"];

/** How long an injury keeps you out, in words: days, weeks or months. */
export function injuryTime(days: number | undefined, matches: number, t: CareerDict) {
  // The doctors' estimate while it's fresh; after that, what's left of it.
  const d = days && Math.abs(Math.max(1, Math.round(days / 7)) - matches) <= 1 ? days : matches * 7;
  if (d < 14) return fill(t.injury.time.days, { n: d });
  if (d < 60) return fill(t.injury.time.weeks, { n: Math.round(d / 7) });
  return fill(t.injury.time.months, { n: Math.max(2, Math.round(d / 30)) });
}

/** "{name} scores" + {name: "Avi"} → "Avi scores" */
export function fill(text: string, params: Record<string, string | number> = {}) {
  return text.replace(/\{(\w+)\}/g, (_, k) => String(params[k] ?? `{${k}}`));
}

export const localized = (name: Localized, locale: Locale) => name[locale] ?? name.en;

export function clubName(world: World, id: string, locale: Locale) {
  const club = world.clubs.find((c) => c.id === id);
  return club ? localized(club.name, locale) : "?";
}

export function money(amount: number, locale: Locale) {
  return new Intl.NumberFormat(locale === "he" ? "he-IL" : locale === "ar" ? "ar" : "en-GB", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0,
    notation: amount >= 100_000 ? "compact" : "standard",
  }).format(amount);
}

/** League rating: how the player compares inside his league (derived, 1..99). */
export function leagueRating(world: World, save: CareerSave) {
  const leagueKey = save.season?.leagueKey;
  const clubs = world.clubs.filter((c) => c.leagueKey === leagueKey);
  if (!clubs.length) return save.player.rating;
  const avg = clubs.reduce((s, c) => s + c.teamRating, 0) / clubs.length;
  return Math.max(1, Math.min(99, Math.round(60 + (save.player.rating - avg) * 2.2)));
}

/**
 * What the academy side is called in that country at that age:
 * Israel נערים א' (U17) / נוער (U19), England U18/U21, Spain Juvenil A, Italy Primavera…
 */
export function youthTeamLabel(country: string | undefined, age: number, locale: Locale) {
  const young = age <= 16;
  switch (country) {
    case "Israel":
      return locale === "he" ? (young ? "נערים א'" : "נוער") : young ? "U17" : "U19";
    case "England":
    case "Scotland":
      return age <= 17 ? "U18" : "U21";
    case "Spain":
      return young ? "Cadete A" : "Juvenil A";
    case "Italy":
      return young ? "U17" : "Primavera";
    case "Portugal":
      return young ? "Sub-17" : "Sub-19";
    case "Brazil":
    case "Argentina":
      return young ? "Sub-17" : "Sub-20";
    case "Netherlands":
      return young ? "O17" : "O19";
    default:
      return young ? "U17" : "U19";
  }
}

/** Club name, plus the academy label when it's the youth side ("מכבי חיפה נוער", "Arsenal U18"). */
export function teamName(world: World, id: string, locale: Locale, level?: Level, age = 17) {
  const base = clubName(world, id, locale);
  if (level !== "youth") return base;
  const club = world.clubs.find((c) => c.id === id);
  const country = world.leagues.find((l) => l.key === club?.leagueKey)?.country;
  return `${base} ${youthTeamLabel(country, age, locale)}`;
}

// ---------------------------------------------------------------------------
// Saves on this device (guests and signed-in users alike for now).
// ---------------------------------------------------------------------------
const KEY = "fs-player-careers-v1";

export function loadSaves(): CareerSave[] {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as CareerSave[]).map(migrateSave) : [];
  } catch {
    return [];
  }
}

export function storeSaves(saves: CareerSave[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(saves));
  } catch {
    // Storage full or blocked: the career still works for this visit.
  }
}

/**
 * The one career on this device (the latest one if an old version kept
 * several: the others are put aside, not deleted).
 */
export function loadCareer(): CareerSave | null {
  const saves = loadSaves().sort((a, b) => (b.updatedAt ?? "").localeCompare(a.updatedAt ?? ""));
  if (saves.length > 1) {
    try {
      const old = JSON.parse(localStorage.getItem(`${KEY}-archive`) ?? "[]") as CareerSave[];
      localStorage.setItem(`${KEY}-archive`, JSON.stringify([...old, ...saves.slice(1)]));
    } catch {
      // ignore
    }
    storeSaves(saves.slice(0, 1));
  }
  return saves[0] ?? null;
}

/** Save the career (null = no career: start over). */
export const storeCareer = (save: CareerSave | null) => storeSaves(save ? [save] : []);

/** A name written in Hebrew letters (spaces, ' " - allowed). */
export const isHebrewName = (s: string) => /^[א-ת][א-ת׳״'"\- ]*$/.test(s.trim()) && s.trim().length >= 2;
/** A name written in English letters (spaces, ' . - allowed). */
export const isEnglishName = (s: string) => /^[A-Za-z][A-Za-z'.\- ]*$/.test(s.trim()) && s.trim().length >= 2;

export const FLAGS: Record<string, string> = {
  Israel: "🇮🇱", England: "🏴󠁧󠁢󠁥󠁮󠁧󠁿", Spain: "🇪🇸", Italy: "🇮🇹", Germany: "🇩🇪", France: "🇫🇷", Portugal: "🇵🇹",
  Netherlands: "🇳🇱", Belgium: "🇧🇪", Turkey: "🇹🇷", Scotland: "🏴󠁧󠁢󠁳󠁣󠁴󠁿", Austria: "🇦🇹", Switzerland: "🇨🇭",
  Greece: "🇬🇷", Denmark: "🇩🇰", "Saudi Arabia": "🇸🇦", "United States": "🇺🇸", Brazil: "🇧🇷", Argentina: "🇦🇷",
};

const UK: Record<string, { he: string; en: string }> = {
  England: { he: "אנגליה", en: "England" },
  Scotland: { he: "סקוטלנד", en: "Scotland" },
  Wales: { he: "ויילס", en: "Wales" },
  "Northern Ireland": { he: "צפון אירלנד", en: "Northern Ireland" },
};

/** A country's name in the page language (national teams, nationality). */
export function countryLabel(country: string, locale: Locale) {
  const known = UK[country];
  if (known) return locale === "he" ? known.he : known.en;
  const code = FLAG_CODE[country];
  if (code && code.length === 2) {
    try {
      return new Intl.DisplayNames([locale], { type: "region" }).of(code.toUpperCase()) ?? country;
    } catch {
      return country;
    }
  }
  return country;
}
