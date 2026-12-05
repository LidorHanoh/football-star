import type { IntlBreak, IntlComp, IntlStage, Tournament } from "./international";

export type Localized = { en: string; he?: string; ar?: string };

export type Position = "GK" | "CB" | "LB" | "RB" | "DM" | "CM" | "AM" | "LW" | "RW" | "ST";
export const POSITIONS: Position[] = ["GK", "CB", "LB", "RB", "DM", "CM", "AM", "LW", "RW", "ST"];

/** The slice of the football world a career needs (loaded from Supabase). */
export interface WorldLeague {
  key: string;
  name: Localized;
  country: string;
  strength: number; // 1..100
  tier: number;
}

export interface WorldClub {
  id: string;
  leagueKey: string;
  name: Localized;
  reputation: number; // 1..100
  teamRating: number; // avg world rating of the best XI
  /** Transfermarkt id: the crest lives at /crests/{tmId}.webp */
  tmId?: number;
  /** Manager career: the league it started in, when it has since been promoted or relegated. */
  homeLeague?: string;
  /** Manager career: the rating before this career's transfers moved it. */
  baseRating?: number;
}

export interface World {
  leagues: WorldLeague[];
  clubs: WorldClub[];
}

export type Level = "youth" | "first";

/** Where you stand in the squad: decides how often you play. */
export type Role = "star" | "starter" | "rotation" | "bench";

/** Six attributes 1..99. For keepers they read as diving/handling/kicking/reflexes/positioning/physical. */
export interface Attrs {
  pace: number;
  shooting: number;
  passing: number;
  dribbling: number;
  defending: number;
  physical: number;
}
export const ATTRS: (keyof Attrs)[] = ["pace", "shooting", "passing", "dribbling", "defending", "physical"];

export interface Offer {
  id: string;
  clubId: string;
  level: Level;
  years: number;
  wage: number; // € per week
  /** Starting coach trust at that club (0..100) — drops if a negotiation is lost. */
  trust: number;
  /** "Ask for more" already used on this offer. */
  negotiated?: "won" | "lost";
  /** Times you asked for more (two at most). */
  attempts?: number;
  /** Short label key for the UI: big club / steady path / fast track. */
  tag: "big" | "steady" | "fast" | "renew" | "transfer" | "talent" | "loan" | "rival";
  /** Your expected place in that squad when you arrive (at the loan club, for a loan). */
  role: Role;
  /** Sign (or stay), then go on loan to this club first, and come back after. */
  loan?: { clubId: string; years: number };
}

export interface Agent {
  id: string;
  name: string;
  /** Seed for the generated portrait. */
  face: number;
  quality: number; // 1..5
  commission: number; // % of wage
}

export interface Bars {
  trust: number;
  form: number;
  training: number;
  fitness: number;
  fans: number;
  /** How well you click with your teammates (more assists, more starts). */
  chemistry: number;
  /** How you feel: confidence lifts your ratings and your chances in big moments. */
  morale: number;
}

export interface CareerPlayer {
  /** The season of your last breakthrough. */
  lastBreakthrough?: number;
  /** Height (cm) and weight (kg), chosen when the player was made. */
  height?: number;
  weight?: number;
  /** How you play (picked each summer for your position). */
  style?: import("./body").PlayStyle;
  /** The season you last picked your style. */
  styleYear?: number;
  /** How well you know other positions (0–100); learned by playing there. */
  familiar?: Partial<Record<Position, number>>;
  name: string;
  nationality: string;
  position: Position;
  foot: "right" | "left";
  age: number;
  rating: number; // world rating 1..99 = position-weighted average of attrs
  attrs: Attrs;
  /** Hidden potential, stored obfuscated so casual players don't see it. */
  p: string;
  /** Points earned by playing and training; spent on attributes. */
  trainingPoints: number;
  kit: number;
  /** Seed for the generated portrait (each career looks different). */
  face: number;
  /** Wear and tear: long injuries add to it, and it shortens the career (see bodyClock). */
  wear?: number;
  /** Out injured for this many more matches (`days` = how long the doctors said). */
  injury?: { matches: number; kind: InjuryKind; days?: number };
  /** Suspended for this many more matches (a red card, or too many yellows). */
  ban?: number;
  /** The name on your shirt abroad (Europe / national team), in English. Chosen once. */
  intlName?: string;
}

export type InjuryKind = "knock" | "hamstring" | "ankle" | "knee" | "calf" | "groin" | "thigh" | "concussion" | "back" | "shoulder" | "metatarsal" | "meniscus" | "acl" | "achilles";

export interface Contract {
  clubId: string;
  level: Level;
  wage: number;
  /** Last season year covered (a contract signed in 2026 for 3 years ends after season 2028). */
  until: number;
  /** On loan: the club that owns you (you go back there after `until`). */
  parent?: { clubId: string; level: Level; until: number };
}

export interface MatchResult {
  /** You were hot (1) / on fire (2) going into this match. */
  fire?: 1 | 2;
  /** A youth player called up to the first team (injury crisis). */
  callUp?: boolean;
  half: 1 | 2;
  round: number;
  opponentId: string;
  home: boolean;
  goalsFor: number;
  goalsAgainst: number;
  /** null = didn't play */
  minutes: number | null;
  started: boolean;
  goals: number;
  assists: number;
  rating: number | null; // 3..10 match rating
  /** A penalty / free kick you take (or a penalty you face as a keeper), decided by you. */
  setPiece?: SetPiece;
  /** Your own numbers in the match (saves from before v5 have none). */
  stats?: MatchStats;
  /** You got injured in this match. */
  injured?: InjuryKind;
  /** You missed this match through injury. */
  out?: boolean;
  /** Days out with the injury picked up in this match. */
  injuryDays?: number;
  /** Booked in this match. */
  yellow?: boolean;
  /** Sent off: a straight red, or a second yellow. */
  red?: "straight" | "second";
  /** That booking was your fifth (or tenth) of the league season: a ban follows. */
  yellowBan?: number;
  /** Suspended: missed this match. */
  banned?: boolean;
  /** Competition (absent = league). */
  comp?: Comp;
  /** How each of your goals went in. */
  hows?: import("./body").GoalHow[];
  /** A derby or a rivalry (its id), or "traitor": against the club you left for its rival. */
  derby?: string;
  /** Your celebration after scoring in it. */
  celebrated?: "provoke" | "calm";
  /** Your calls inside a derby (one each half). */
  derbyPlays?: import("./derby-play").DerbyPlay[];
  /** Played out of your position (here). */
  playedAt?: Position;
  /** Knockout round (absent = league / European league phase). */
  stage?: KnockoutStage;
  /** A knockout draw decided on penalties. */
  pens?: "won" | "lost";
}

export type EuroComp = "cl" | "el";
export type Comp = "league" | "cup" | EuroComp;
export type KnockoutStage = "po" | "r16" | "qf" | "sf" | "final";

/** What you did in a match. Driven by your attributes. */
export interface MatchStats {
  shots: number;
  onTarget: number;
  keyPasses: number;
  passes: number;
  passesDone: number;
  dribbles: number;
  dribblesWon: number;
  tackles: number;
  interceptions: number;
  /** Keepers only. */
  saves: number;
  cleanSheet: number;
  /** Tackles tried (the won ones are `tackles`). */
  tacklesTried?: number;
  /** Headers contested / won. */
  aerials?: number;
  aerialsWon?: number;
}
export const STAT_KEYS: (keyof MatchStats)[] = ["shots", "onTarget", "keyPasses", "passes", "passesDone", "dribbles", "dribblesWon", "tackles", "interceptions", "saves", "cleanSheet"];

export type Trophy = "league" | "cup" | "cl" | "el" | IntlComp | "youthCup" | "goldenBoot" | "playmaker" | "playerOfSeason" | "goldenGlove" | "wall" | "ballonDor";

export type SetPieceKind = "penalty" | "freekick" | "penaltySave";
/** Goal target zones, seen from the shooter: 0 top-left, 1 top-centre, 2 top-right, 3 bottom-left, 4 bottom-centre, 5 bottom-right. */
export type Zone = 0 | 1 | 2 | 3 | 4 | 5;
export interface SetPiece {
  kind: SetPieceKind;
  minute: number;
  seed: number;
  /** Filled once played. */
  result?: { outcome: "goal" | "saved" | "miss"; zone: Zone; keeper: Zone };
}

export interface Highlight {
  id: string;
  half: 1 | 2;
  round: number;
  opponentId: string;
  minute: number;
  kind: "goal" | "assist" | "save" | "chance";
  /** The move that made it (a big moment): the clip shows that move. */
  move?: string;
  /** A keeper clip where the ball goes in (you got it wrong). */
  conceded?: boolean;
  /** Seed for the 2D animation so the same highlight always plays the same way. */
  seed: number;
  /** Score after the moment, from our side: [for, against] */
  score: [number, number];
}

export interface TableRow {
  clubId: string;
  p: number;
  w: number;
  d: number;
  l: number;
  gf: number;
  ga: number;
  pts: number;
}

export interface SeasonState {
  year: number; // 2026 = the 2026/27 season
  leagueKey: string;
  /** 0 = not started, 1 = first half played, 2 = finished */
  halvesPlayed: 0 | 1 | 2;
  matches: MatchResult[];
  table: TableRow[];
  highlights: Highlight[];
  /** In-season situations answered: "half:id" -> option id. */
  choices?: Record<string, string>;
  /** 50/50 choices: "half:id" -> it worked out? */
  gambles?: Record<string, boolean>;
  /** Extra injury risk this half (from choices like extra gym work). */
  risk?: number;
  /** This season's European campaign (null = not in Europe, absent = not decided yet). */
  europe?: { comp: EuroComp; draw: string[] } | null;
  /** Where the league finish takes the club next season (set after the last half). */
  qualified?: EuroComp | null;
  /** International breaks so far this season. */
  intl?: IntlBreak[];
  /** The summer tournament after the season (set with the last half; null = none this summer). */
  tournament?: Tournament | null;
  /** A breakthrough already happened this season. */
  breakthrough?: boolean;
  /** Clubs (one division up) that sent a scout to watch you this season. */
  scouts?: string[];
  /** Trivia answered this season: "half:index" -> right? */
  trivia?: Record<string, boolean>;
  /** You moved clubs in the winter window: no more cup or Europe this season. */
  cupTied?: boolean;
  /** The club you left in the winter window. */
  movedFrom?: string;
  /** Big moments in your matches: "half:round" -> the move you picked and whether it came off. */
  moments?: Record<string, { move: string; ok: boolean }>;
  /** The league's awards night is over (and what you said if you won something). */
  ceremony?: { done: boolean; speech?: string };
  /** The Ballon d'Or night after this season (null = not nominated). */
  ballon?: BallonResult | null;
  /** UEFA, FIFPro and Ballon d'Or teams of the year. */
  xis?: import("./teams").TeamsOfYear | null;
}

/** Where you finished in the Ballon d'Or vote. */
export interface BallonResult {
  /** Your place (1 = you won it); 0 = not in the top 30. */
  place: number;
  winner: string;
  /** The top 10 in order, you included ("you" as the name). */
  top: { name: string; clubId: string; you?: boolean }[];
  /** The legend who hands it over this year. */
  presenter: string;
  /** Your speech (won) or how you took it (missed out). */
  answer?: string;
  /** How the near miss changed you. */
  drive?: "motivated" | "lost" | "calm";
}

/** A real-world record you beat. */
export interface RecordBroken {
  id: string;
  year: number;
  value: number;
  age: number;
  /** Shown to you already. */
  seen?: boolean;
}

export interface SeasonSummary {
  year: number;
  clubId: string;
  level: Level;
  apps: number;
  goals: number;
  assists: number;
  avgRating: number | null;
  ratingEnd: number;
  leaguePosition: number | null;
  /** Totals of the season's match stats (apps with stats only) — absent on old saves. */
  stats?: MatchStats;
  /** Apps that have stats (for per-match averages). */
  statApps?: number;
  trophies?: Trophy[];
  /** European place earned for next season. */
  qualified?: EuroComp | null;
  /** Furthest round in the cup / Europe. */
  cup?: KnockoutStage | null;
  europe?: { comp: EuroComp; last: KnockoutStage | "league" } | null;
  /** National team this season (including the summer tournament). */
  intl?: { caps: number; goals: number };
  /** Played the season on loan from this club. */
  loanFrom?: string;
  tournament?: { comp: IntlComp; last: IntlStage; won: boolean; picked: boolean } | null;
  /** What you earned this season (after the agent's cut). */
  earned?: number;
  /** Your position that season. */
  position?: Position;
  /** Moved here in the winter window from this club. */
  movedFrom?: string;
  /** Champions League goals this season. */
  clGoals?: number;
  /** Yellow / red cards this season. */
  cards?: { yellow: number; red: number };
  /** Ballon d'Or place (top 10 only). */
  ballon?: number;
  /** Your market value at the end of the season (€). */
  value?: number;
  /** The teams of the year you made. */
  teams?: import("./teams").XiBody[];
  /** For the records: hat-tricks, derby goals, longest league scoring run, most CL goals in one match, CL apps/assists, World Cup goals. */
  hatTricks?: number;
  derbyGoals?: number;
  streak?: number;
  clBest?: number;
  clApps?: number;
  clAssists?: number;
  wcGoals?: number;
}

/** A move between clubs, with the fee paid for you (0 = free). */
export interface TransferFee {
  year: number;
  from: string;
  to: string;
  fee: number;
}

export type TriviaTopic = "general" | "cl" | "top5" | "israel";

/** A contract just signed: shown once on the contract screen with the press reactions. */
export interface Signing {
  clubId: string;
  level: Level;
  wage: number;
  years: number;
  role: Role;
  tag: Offer["tag"];
  fromClubId?: string;
  year: number;
  /** Signed and sent straight out on loan to this club. */
  loanClubId?: string;
  /** The fee paid for you (a transfer while under contract). */
  fee?: number;
}

export type Phase = "offers" | "agent" | "season" | "season-end" | "retired";

export interface CareerSave {
  version: 2;
  id: string;
  createdAt: string;
  updatedAt: string;
  rng: number;
  phase: Phase;
  player: CareerPlayer;
  bars: Bars;
  contract: Contract | null;
  agent: Agent | null;
  offers: Offer[];
  agentsOnOffer: Agent[];
  season: SeasonState | null;
  history: SeasonSummary[];
  /** End-of-season conversation choices made this season (manager / agent) */
  talks: { manager?: string; agent?: string; newAgent?: string; /** Your agent came to the end-of-season talk. */ agentIn?: boolean; /** Asked for a loan: what kind. */ loanPref?: LoanPref };
  /** Trivia topics picked at the start (empty = no trivia), plus the questions already asked. */
  trivia?: { topics: TriviaTopic[]; seen: string[]; right: number; asked: number };
  /** Situations faced recently (so they don't repeat too soon). */
  seenSituations?: string[];
  /** A club tried to steal you at dinner: their offer, waiting for the next window. */
  hijack?: { /** Came from a hot streak, not a dinner. */ streak?: boolean; offer: Offer; half: 1 | 2 } | null;
  /** The contract screen to show next. */
  signed?: Signing;
  /** Money: what's in the bank now and everything earned in the career (€). */
  wallet?: { balance: number; earned: number };
  /** Things you bought (shop item ids); each can be bought once. */
  items?: string[];
  /** Teammates you overtook for a place (by club and name). */
  rivalsBeaten?: string[];
  /** Last half you asked the manager for a chance at the place ("club:year:half"). */
  challenge?: string;
  /** You won the manager's test: a starter's edge all season. */
  placeWon?: { year: number; clubId: string };
  /** The manager is trying you in a new position: decided at the end of the next half. */
  trial?: { to: Position; from: Position; /** You asked for it (not his idea). */ asked?: boolean };
  /** The manager plays you out of position this season (and whether you complained). */
  deployed?: { year: number; pos: Position; complained?: boolean };
  /** How hot each derby has got (your provocative celebrations), 0–3. */
  heat?: Record<string, number>;
  /** You moved to your old club's arch-rival: a traitor to their fans. */
  betrayal?: { from: string; to: string; year: number; seen?: boolean };
  /** The last position change, told once between matches. */
  positionNews?: { to: Position; from: Position; ok: boolean; delta?: number; potDelta?: number; asked?: boolean };
  /** Real-world records you beat. */
  records?: RecordBroken[];
  /** Every transfer of your career and its fee. */
  transfers?: TransferFee[];
  /** After a Ballon d'Or near miss: fired up, or lost, for the next season. */
  drive?: { year: number; kind: "motivated" | "lost" };
  /** Your farewell after retiring: what you said and where you go next. */
  farewell?: { thanks: string; path: "manager" | "leave" };
  /** The transfer world around you (the same one a manager career carries on with). */
  world?: import("./manager/types").WorldState;
  /** You wear the armband at this club. */
  captain?: { clubId: string; since: number };
  /** You lost the armband ("club:year"): told on the home screen that season. */
  captainLost?: string;
  /** The armband question was asked ("club:year"). */
  captaincyAsked?: string;
  /** Your agent's scheme for this half ("year:half") and how it went. */
  agentPlan?: { key: string; id: string; accepted: boolean; won?: boolean };
  /** An agent scheme that pays off at the end of the season (an extra offer, a release clause). */
  agentPerk?: { year: number; kind: "extraOffer" | "releaseClause" | "renewal" };
  /** The manager promised you the armband for this season. */
  armbandPromised?: { clubId: string; year: number };
  /** Staff you let go (no more upkeep, no more help). */
  dismissed?: string[];
}

/** Asked the manager for a loan: a club where you start, a step up, or abroad. */
export type LoanPref = "start" | "stretch" | "abroad";
