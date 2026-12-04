import type { Attrs, EuroComp, KnockoutStage, Position, TableRow } from "../types";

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
  /** Hidden ceiling (only scouts and time at the club tell you roughly where it is). */
  pot?: number;
  /** How well he has learned other positions by playing there (0–100). */
  learned?: Partial<Record<Position, number>>;
  /** Six attributes (made from the rating the first time they're needed). */
  attrs?: Attrs;
  /** 0–100: happy players keep their form, unhappy ones lose it. */
  morale?: number;
  /** Wage a season (€) agreed when he signed (else it follows his value). */
  wage?: number;
  /** What he works on in training this half. */
  focus?: keyof Attrs;
  /** On loan here from an AI club until the end of that season. */
  loan?: { from: string; until: number };
  /** You promised him games: he expects to start. */
  promised?: boolean;
  /** Last window you spoke to him (one talk a half). */
  talked?: string;
  /** On the transfer list. */
  listed?: boolean;
}

/** Your manager skills (0–10 each) and points still to spend. */
export interface Skills {
  tactics: number;
  youth: number;
  chemistry: number;
  points: number;
}
export type SkillKey = Exclude<keyof Skills, "points">;
export type Facility = "scouts" | "training" | "academy";

/** A player move somewhere in the world (not at your club, or out of it). */
export interface WorldMove {
  id: string;
  /** name, position, number, rating, age, nationality — as at the base year. */
  row: [string, Position, number | null, number, number | null, string | null];
  from: string;
  /** Club id, or "free" (a free agent). */
  to: string;
  fee: number;
  year: number;
  half: number;
  /** A loan: goes back to `from` after this season. */
  loanUntil?: number;
}

export interface WorldState {
  /** The window this state was last simulated for ("year:half"). */
  window: string;
  /** Where every moved player is now, by player id. */
  moves: Record<string, WorldMove>;
  /** This window's deals, biggest first. */
  news: WorldMove[];
  /** Club strength shifts from what they bought and sold (rating points). */
  delta: Record<string, number>;
}

/** A club wants one of your players. */
export interface Bid {
  id: string;
  playerId: string;
  clubId: string;
  fee: number;
  /** A loan request instead of a transfer. */
  loan?: boolean;
}

/** A deal in progress with another club and the player. */
export interface Deal {
  window: string;
  /** Fee agreed with the club (0 = a free agent or a loan). */
  fee?: number;
  /** The club's counter-offer. */
  counter?: number;
  /** The club said no (won't sell this window). */
  refused?: boolean;
  /** Contract talks with the player failed this many times (2 = he walks away). */
  noes?: number;
  loan?: boolean;
}

/** This season's board meeting and what you asked them for. */
export interface Board {
  year: number;
  /** The summer meeting is done. */
  met: boolean;
  /** What they gave for transfers at the meeting. */
  offered: number;
  ask?: "small" | "big";
  answer?: "yes" | "no" | "angry";
  /** Emergency money asked this season. */
  emergency?: "yes" | "no";
  /** Facilities asked for this season (each once). */
  asked?: Facility[];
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
  /** The club you retired at, and whether it wants you on its bench. */
  lastClubId?: string;
  lastClubWants?: boolean;
  /** Who you thanked in your farewell speech. */
  thanks?: string;
}

export interface JobOffer {
  id: string;
  clubId: string;
  /** Why they called: the club you retired at, your old club, or your name opened the door. */
  why?: "legend" | "name" | "played" | "current";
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
  skills?: Skills;
  /** Facility levels 1–5. */
  staff?: Record<Facility, number>;
  /** Scout reports: player id → the scout level that watched him. */
  scouted?: Record<string, number>;
  /** Scout trips used this window. */
  scoutTrips?: { window: string; n: number };
  /** The rest of the world: transfers, free agents, loans. */
  world?: WorldState;
  /** Your players out on loan (back at the end of the season). */
  loanedOut?: { player: MPlayer; clubId: string; until: number }[];
  /** Bids from other clubs for your players (this window). */
  bids?: Bid[];
  /** Deals in progress, by player id. */
  deals?: Record<string, Deal>;
  board?: Board;
  /** What training focus did last half (shown on the team sheet). */
  lastTraining?: { id: string; attr: keyof Attrs; up: number }[];
}
