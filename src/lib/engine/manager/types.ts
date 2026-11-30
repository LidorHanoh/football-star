import type { EuroComp, KnockoutStage, Position, TableRow } from "../types";

export type MComp = "league" | "cup" | EuroComp;
export type MTrophy = "league" | "cup" | EuroComp;

export type Formation = "4-4-2" | "4-3-3" | "4-2-3-1" | "3-5-2" | "5-3-2";
export type Mentality = "defensive" | "balanced" | "attacking";
/** What the board wants this season. */
export type Objective = "title" | "top3" | "topHalf" | "survive" | "promotion";
/** Half-time call in a big match. */
export type TeamTalk = "attack" | "steady" | "defend";

/** A player in your squad. */
export interface MPlayer {
  id: string;
  name: string;
  pos: Position;
  number: number | null;
  rating: number;
  age: number;
  nat: string | null;
  /** −3 (awful) … +3 (flying); moves with results and goals. */
  form: number;
  /** League matches still out injured (0 = fit). */
  injured: number;
  apps: number;
  goals: number;
  assists: number;
  /** Season he joined (bought players and academy kids). */
  joined?: number;
  /** Came up from the academy. */
  academy?: boolean;
}

export interface Tactics {
  formation: Formation;
  mentality: Mentality;
  /** 11 player ids, in the formation's slot order (GK first). */
  xi: string[];
}

/** One of your matches. */
export interface MMatch {
  round: number;
  half: 1 | 2;
  opponentId: string;
  home: boolean;
  gf: number;
  ga: number;
  /** Your scorers (player ids), one entry per goal. */
  scorers: string[];
  assists: string[];
  /** Half-time talk in a big match. */
  talk?: { pick: TeamTalk; htFor: number; htAgainst: number };
  /** Absent = league. */
  comp?: MComp;
  /** Knockout round (cup / European knockouts). */
  stage?: KnockoutStage;
  /** A knockout draw went to penalties. */
  pens?: "won" | "lost";
}

/** A match waiting at half-time for your call. */
export interface LiveMatch {
  round: number;
  opponentId: string;
  home: boolean;
  htFor: number;
  htAgainst: number;
  /** Expected goals for each side in the second half (before your call). */
  xgFor: number;
  xgAgainst: number;
  seed: number;
  comp?: MComp;
  stage?: KnockoutStage;
  /** Cup/Europe slot index. */
  slot?: number;
}

/** This season's money, by kind (all positive). */
export interface Ledger {
  tickets: number;
  tv: number;
  prizes: number;
  sales: number;
  wages: number;
  buys: number;
}

export interface MSeason {
  year: number;
  leagueKey: string;
  halvesPlayed: 0 | 1 | 2;
  /** Rounds played this season (whole league). */
  round: number;
  table: TableRow[];
  matches: MMatch[];
  objective: Objective;
  /** Finish here or higher. */
  target: number;
  /** Rounds with a half-time call this half. */
  bigRounds: number[];
  live?: LiveMatch;
  /** European campaign this season (null = not in Europe). */
  europe?: { comp: EuroComp; draw: string[] } | null;
  /** Cup and European dates: played before this league round. */
  slots?: { round: number; comp: "cup" | EuroComp }[];
  slotsDone?: number;
  ledger?: Ledger;
}

export interface MSummary {
  year: number;
  clubId: string;
  pos: number;
  of: number;
  objective: Objective;
  target: number;
  met: boolean;
  w: number;
  d: number;
  l: number;
  gf: number;
  ga: number;
  topScorer?: { name: string; goals: number };
  champion: boolean;
  sacked?: boolean;
  /** Trophies won this season. */
  trophies?: MTrophy[];
  /** European place earned for next season. */
  qualified?: EuroComp | null;
  cupRun?: { last: KnockoutStage | null; won: boolean };
  euroRun?: { comp: EuroComp; last: KnockoutStage | "league"; won: boolean } | null;
  /** Promoted or relegated at the end of it. */
  moved?: "up" | "down";
  /** Money made (or lost) over the season. */
  profit?: number;
}

export interface ExPlayer {
  seasons: number;
  peak: number;
  trophies: number;
  caps: number;
  goals: number;
  /** Where you played most (a legend there). */
  legendClubId?: string;
  clubs: string[];
}

export interface JobOffer {
  id: string;
  clubId: string;
  /** Why they called: your old club, or your name opened the door. */
  why?: "legend" | "name" | "played";
  objective: Objective;
  target: number;
  budget: number;
}

export interface MarketPlayer extends Omit<MPlayer, "form" | "injured" | "apps" | "goals" | "assists"> {
  clubId: string;
  fee: number;
  /** He'd rather not come (your club is too small for him). */
  refuses: boolean;
}

export type MPhase = "offers" | "season" | "season-end" | "sacked" | "finished";

export interface ManagerSave {
  version: 1;
  id: string;
  createdAt: string;
  updatedAt: string;
  rng: number;
  manager: { name: string; face: number; age: number; reputation: number; /** Ex-player: the face is from the player pool. */ playerFace?: boolean };
  /** Came from a player career: who you were on the pitch. */
  exPlayer?: ExPlayer;
  /** First season (an ex-player starts the year after retiring). */
  startYear?: number;
  phase: MPhase;
  clubId: string | null;
  squad: MPlayer[];
  tactics: Tactics;
  /** 0–100. Under 15 after a half (or 8 any time after round 6) and you're out. */
  confidence: number;
  budget: number;
  season: MSeason | null;
  history: MSummary[];
  offers: JobOffer[];
  /** Transfer window: open before each half. */
  market: MarketPlayer[];
  windowOpen: boolean;
  /** Players you sold (so they don't come back on the market). */
  sold: string[];
  /** Rating points added so your best XI plays at the club's real level (squad files and club ratings are built differently). */
  calib?: number;
  /** The club's normal yearly income (€): gates, TV, sponsors. */
  finance?: { income: number };
  /** Promotion and relegation so far: club id → the league it plays in now (only clubs that moved). */
  moves?: Record<string, string>;
  /** Club ids that sacked you (they won't call again). */
  sackedBy: string[];
  /** Trophies: league titles, by season. */
  titles: { year: number; clubId: string; kind?: MTrophy }[];
}
