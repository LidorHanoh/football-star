import { useId } from "react";
import type { Trophy } from "@/lib/engine/types";
import { cn } from "@/lib/utils";

const SILVER: Trophy[] = ["youthCup", "wall", "cup", "cl", "el", "euro", "copa"];

/**
 * Trophies drawn like polished metal: every part is shaded as a cylinder
 * (dark edges, a bright band, a rim light), on a black marble plinth.
 * Each award has its own silhouette — the World Cup, the big ears, the boot…
 */
export function TrophyArt({ kind, className, title }: { kind: Trophy; className?: string; title?: string }) {
  const uid = useId().replace(/:/g, "");
  const silver = SILVER.includes(kind);
  const id = (k: string) => `${k}${uid}`;
  const m = `url(#${id("m")})`; // the trophy's own metal, shaded per part
  const g = `url(#${id("g")})`; // gold, for accents on silver trophies
  const s = `url(#${id("s")})`; // silver
  const P = { m, g, s, mal: `url(#${id("mal")})`, dark: silver ? "#334155" : "#78350f", hi: `url(#${id("hi")})` };
  return (
    <svg viewBox="0 0 100 120" className={cn("block", className)} role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      <defs>
        <linearGradient id={id("gold")} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#5c3a0a" />
          <stop offset="0.14" stopColor="#a8700f" />
          <stop offset="0.32" stopColor="#fff3c4" />
          <stop offset="0.42" stopColor="#f6c445" />
          <stop offset="0.68" stopColor="#c8891a" />
          <stop offset="0.88" stopColor="#7a4e0c" />
          <stop offset="1" stopColor="#e8b54a" />
        </linearGradient>
        <linearGradient id={id("silver")} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#3b4452" />
          <stop offset="0.14" stopColor="#8a94a3" />
          <stop offset="0.32" stopColor="#ffffff" />
          <stop offset="0.42" stopColor="#dfe5ec" />
          <stop offset="0.68" stopColor="#9aa4b2" />
          <stop offset="0.88" stopColor="#4b5563" />
          <stop offset="1" stopColor="#cbd5e1" />
        </linearGradient>
        <linearGradient id={id("m")} href={`#${id(silver ? "silver" : "gold")}`} />
        <linearGradient id={id("g")} href={`#${id("gold")}`} />
        <linearGradient id={id("s")} href={`#${id("silver")}`} />
        <linearGradient id={id("mal")} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#022c22" />
          <stop offset="0.35" stopColor="#10b981" />
          <stop offset="0.5" stopColor="#6ee7b7" />
          <stop offset="0.75" stopColor="#047857" />
          <stop offset="1" stopColor="#022c22" />
        </linearGradient>
        <linearGradient id={id("marble")} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#3f3f46" />
          <stop offset="0.45" stopColor="#18181b" />
          <stop offset="1" stopColor="#09090b" />
        </linearGradient>
        <linearGradient id={id("hi")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.85" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <radialGradient id={id("glow")} cx="0.5" cy="0.42" r="0.55">
          <stop offset="0" stopColor={silver ? "#e2e8f0" : "#fde68a"} stopOpacity="0.5" />
          <stop offset="1" stopColor={silver ? "#e2e8f0" : "#fde68a"} stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="50" cy="50" rx="48" ry="46" fill={`url(#${id("glow")})`} />
      {/* black marble plinth with a plate */}
      <ellipse cx="50" cy="117" rx="30" ry="2.5" fill="#000" opacity="0.4" />
      <path d="M24 100 H76 L79 116 H21 Z" fill={`url(#${id("marble")})`} />
      <path d="M24 100 H76 L76.6 103 H23.4 Z" fill="#fff" opacity="0.12" />
      <rect x="38" y="106" width="24" height="5.5" rx="0.8" fill={g} />

      {kind === "wc" && <WorldCup {...P} />}
      {kind === "cl" && <BigEars {...P} />}
      {kind === "el" && <EuropaVase {...P} />}
      {kind === "euro" && <Delaunay {...P} />}
      {kind === "copa" && <Copa {...P} />}
      {kind === "league" && <LeagueCup {...P} />}
      {kind === "cup" && <LidCup {...P} />}
      {kind === "youthCup" && (
        <g transform="translate(12 18) scale(0.76)">
          <LidCup {...P} />
        </g>
      )}
      {kind === "goldenBoot" && <Boot {...P} />}
      {kind === "playmaker" && <GoldBall {...P} />}
      {kind === "playerOfSeason" && <StarAward {...P} />}
      {kind === "goldenGlove" && <Glove {...P} />}
      {kind === "wall" && <Shield {...P} />}
      {kind === "ballonDor" && <BallonDor {...P} />}
    </svg>
  );
}

type Paint = { m: string; g: string; s: string; mal: string; dark: string; hi: string };

/** A stem and stepped foot under any cup. */
function Foot({ m, top = 66, w = 9 }: { m: string; top?: number; w?: number }) {
  return (
    <>
      <path d={`M${50 - w / 2} ${top} H${50 + w / 2} L${50 + w / 2 + 1} ${top + 16} H${50 - w / 2 - 1} Z`} fill={m} />
      <ellipse cx="50" cy={top + 16} rx={w / 2 + 6} ry="2.2" fill={m} />
      <path d={`M${50 - w / 2 - 8} 100 Q${50 - w / 2 - 6} ${top + 19} 50 ${top + 18} Q${50 + w / 2 + 6} ${top + 19} ${50 + w / 2 + 8} 100 Z`} fill={m} />
    </>
  );
}

/** The World Cup: two figures spiralling up to hold the globe, green bands at the base. */
function WorldCup({ g, mal, hi }: Paint) {
  return (
    <>
      <path d="M36 100 L37 90 H63 L64 100 Z" fill={g} />
      <rect x="37" y="85" width="26" height="4" fill={mal} />
      <rect x="38" y="80" width="24" height="3.5" fill={mal} />
      <path d="M38 80 L39 76 H61 L62 80 Z" fill={g} />
      {/* the spiralling figures */}
      <path d="M40 76 C36 66 46 60 44 50 C42 42 34 40 34 32 L42 30 C44 38 50 42 50 50 C50 58 44 64 48 76 Z" fill={g} />
      <path d="M60 76 C64 66 54 60 56 50 C58 42 66 40 66 32 L58 30 C56 38 50 42 50 50 C50 58 56 64 52 76 Z" fill={g} />
      <path d="M44 64 C48 58 52 58 56 64" fill="none" stroke="#7a4e0c" strokeWidth="0.8" opacity="0.6" />
      {/* the globe, with continents */}
      <circle cx="50" cy="22" r="16" fill={g} />
      <path d="M40 14 C44 12 46 16 44 19 C42 22 38 21 38 18 Z M52 10 C58 10 62 14 60 18 C58 20 54 18 53 15 Z M47 25 C52 24 56 28 54 33 C51 35 47 32 47 28 Z M60 24 C63 24 64 28 62 30 Z" fill="#7a4e0c" opacity="0.55" />
      <ellipse cx="44" cy="15" rx="6" ry="4" fill={hi} opacity="0.7" />
    </>
  );
}

/** The Champions League trophy: a tall silver body with the famous big ears. */
function BigEars({ m, hi }: Paint) {
  return (
    <>
      <path d="M31 12 C12 10 10 34 22 46 C27 51 33 53 38 54 L39 49 C34 48 29 46 26 42 C18 33 20 18 32 19 Z" fill={m} />
      <path d="M69 12 C88 10 90 34 78 46 C73 51 67 53 62 54 L61 49 C66 48 71 46 74 42 C82 33 80 18 68 19 Z" fill={m} />
      <path d="M31 8 H69 C69 36 63 56 50 60 C37 56 31 36 31 8 Z" fill={m} />
      <ellipse cx="50" cy="8" rx="19" ry="2.6" fill={m} />
      <path d="M35 12 C35 30 39 44 44 51 L41 51 C36 44 33 30 33 12 Z" fill={hi} opacity="0.6" />
      <Foot m={m} top={60} w={8} />
    </>
  );
}

/** The Europa League trophy: a wide silver vase on a narrow neck. */
function EuropaVase({ m, g, hi }: Paint) {
  return (
    <>
      <path d="M30 8 H70 L66 14 C74 22 74 40 62 50 C58 53 54 55 50 55 C46 55 42 53 38 50 C26 40 26 22 34 14 Z" fill={m} />
      <ellipse cx="50" cy="8" rx="20" ry="2.4" fill={m} />
      <path d="M32 24 Q50 30 68 24" fill="none" stroke={g} strokeWidth="2" />
      <path d="M33 38 Q50 44 67 38" fill="none" stroke={g} strokeWidth="1.5" />
      <path d="M36 16 C30 26 32 40 40 48 L37 48 C29 40 28 26 33 16 Z" fill={hi} opacity="0.55" />
      <Foot m={m} top={55} w={7} />
    </>
  );
}

/** The Euro trophy (Henri Delaunay): tall and slim, small handles at the top. */
function Delaunay({ m, hi }: Paint) {
  return (
    <>
      <path d="M36 6 H64 L60 50 C59 56 55 60 50 60 C45 60 41 56 40 50 Z" fill={m} />
      <ellipse cx="50" cy="6" rx="14" ry="2" fill={m} />
      <path d="M36 9 C29 10 28 20 37 24 L37.5 21 C32 19 32 13 36.5 12 Z" fill={m} />
      <path d="M64 9 C71 10 72 20 63 24 L62.5 21 C68 19 68 13 63.5 12 Z" fill={m} />
      <path d="M40 9 L43 50 L41 50 L38 9 Z" fill={hi} opacity="0.6" />
      <Foot m={m} top={60} w={7} />
    </>
  );
}

/** The Copa América: a silver cup with gold bands. */
function Copa({ m, g, hi }: Paint) {
  return (
    <>
      <path d="M30 14 C18 14 16 30 30 36 M70 14 C82 14 84 30 70 36" fill="none" stroke={m} strokeWidth="4" strokeLinecap="round" />
      <path d="M28 10 H72 C72 36 64 52 50 56 C36 52 28 36 28 10 Z" fill={m} />
      <ellipse cx="50" cy="10" rx="22" ry="3" fill={m} />
      <rect x="30" y="22" width="40" height="3" fill={g} />
      <path d="M33 13 C33 30 38 44 45 50 L42 50 C35 44 31 30 31 13 Z" fill={hi} opacity="0.55" />
      <Foot m={m} top={56} w={9} />
      <rect x="40" y="84" width="20" height="3" fill={g} />
    </>
  );
}

/** League trophy: a two-handled cup with a lid and finial. */
function LeagueCup({ m, hi }: Paint) {
  return (
    <>
      <path d="M30 22 C16 20 14 42 34 46 L35 42 C22 38 23 27 31 27 Z" fill={m} />
      <path d="M70 22 C84 20 86 42 66 46 L65 42 C78 38 77 27 69 27 Z" fill={m} />
      <path d="M28 18 H72 C72 42 64 56 50 59 C36 56 28 42 28 18 Z" fill={m} />
      <path d="M30 18 C32 10 40 6 50 6 C60 6 68 10 70 18 Z" fill={m} />
      <circle cx="50" cy="4" r="3" fill={m} />
      <path d="M33 20 C33 36 38 48 45 54 L42 54 C35 48 31 36 31 20 Z" fill={hi} opacity="0.55" />
      <Foot m={m} top={59} w={9} />
    </>
  );
}

/** Domestic cup (FA Cup style): lidded, ornate handles. */
function LidCup({ m, hi }: Paint) {
  return (
    <>
      <path d="M31 20 C20 14 14 26 22 34 C26 38 31 40 34 40 L34 36 C30 35 26 33 25 30 C22 25 26 21 31 24 Z" fill={m} />
      <path d="M69 20 C80 14 86 26 78 34 C74 38 69 40 66 40 L66 36 C70 35 74 33 75 30 C78 25 74 21 69 24 Z" fill={m} />
      <path d="M30 16 H70 L68 40 C66 52 58 58 50 58 C42 58 34 52 32 40 Z" fill={m} />
      <path d="M32 16 C34 9 42 6 50 6 C58 6 66 9 68 16 Z" fill={m} />
      <path d="M46 6 L50 0 L54 6 Z" fill={m} />
      <path d="M34 18 L36 42 C38 50 42 54 45 55 L42 55 C37 52 34 48 33 42 L32 18 Z" fill={hi} opacity="0.55" />
      <Foot m={m} top={58} w={8} />
    </>
  );
}

/** The Golden Boot: a gold football boot standing on its studs on a dark wooden block. */
function Boot({ m, hi, dark }: Paint) {
  return (
    <>
      {/* walnut block under the boot */}
      <path d="M22 86 H78 L80 100 H20 Z" fill="#3b2412" />
      <path d="M22 86 H78 L78.5 88 H21.5 Z" fill="#7a4a26" />
      <rect x="40" y="91" width="20" height="4" rx="0.6" fill={m} opacity="0.9" />
      {/* studs */}
      {[27, 35, 58, 66, 74].map((x) => (
        <path key={x} d={`M${x} 80 h4 l-0.6 6 h-2.8 Z`} fill={m} />
      ))}
      {/* sole */}
      <path d="M20 79 C20 76 22 75 25 75 L80 74 C84 74 86 76 85 79 L84 81 H22 Z" fill={m} />
      <path d="M22 81 H84" stroke={dark} strokeWidth="0.8" opacity="0.5" />
      {/* the upper: heel, collar, instep, toe */}
      <path d="M24 75 C21 64 22 50 26 40 C27 36 30 33 34 33 L46 34 C48 34 49 36 49 38 L50 47 C58 49 66 53 74 58 C80 62 85 67 85 72 C85 74 83 75 80 75 Z" fill={m} />
      {/* collar opening */}
      <path d="M33 33 C36 30 44 30 47 33 C46 36 37 37 33 33 Z" fill={dark} opacity="0.55" />
      {/* tongue and crossed laces */}
      <path d="M46 34 L56 31 L58 34 L50 47 Z" fill={m} />
      <path d="M48 38 L55 41 M47.5 42 L56 45 M49 46 L58 48 M54 38 L48 41.5 M55.5 42 L48.5 45 M57 46 L50 48" stroke={dark} strokeWidth="1" strokeLinecap="round" opacity="0.65" />
      {/* side stripe and toe stitching */}
      <path d="M30 62 C42 58 56 58 70 64" fill="none" stroke={dark} strokeWidth="2.2" strokeLinecap="round" opacity="0.35" />
      <path d="M66 60 C74 63 80 67 82 72" fill="none" stroke={dark} strokeWidth="0.7" strokeDasharray="1.4 1.4" opacity="0.6" />
      <path d="M26 42 C24 52 24 62 26 72 L24 72 C22 62 22 52 24 42 Z" fill={hi} opacity="0.7" />
      <path d="M52 50 C60 52 68 56 74 60" fill="none" stroke="#fff" strokeOpacity="0.55" strokeWidth="1.4" strokeLinecap="round" />
    </>
  );
}

/** A real match ball pattern (hexagons and pentagons) in metal. */
function BallPattern({ cx, cy, r, dark }: { cx: number; cy: number; r: number; dark: string }) {
  const k = r / 26;
  const at = (x: number, y: number) => `${(cx + x * k).toFixed(1)} ${(cy + y * k).toFixed(1)}`;
  return (
    <g fill="none" stroke={dark} strokeWidth={1.1 * k} strokeLinejoin="round" opacity="0.6">
      <path d={`M${at(0, -9)} L${at(8.5, -3)} L${at(5.3, 7)} L${at(-5.3, 7)} L${at(-8.5, -3)} Z`} fill={dark} fillOpacity="0.35" />
      <path d={`M${at(0, -9)} L${at(0, -19)} M${at(8.5, -3)} L${at(18, -7)} M${at(5.3, 7)} L${at(11, 16)} M${at(-5.3, 7)} L${at(-11, 16)} M${at(-8.5, -3)} L${at(-18, -7)}`} />
      <path d={`M${at(0, -19)} L${at(10, -23)} M${at(0, -19)} L${at(-10, -23)} M${at(18, -7)} L${at(24, 1)} M${at(18, -7)} L${at(19, -17)} M${at(11, 16)} L${at(20, 12)} M${at(11, 16)} L${at(6, 24)} M${at(-11, 16)} L${at(-20, 12)} M${at(-11, 16)} L${at(-6, 24)} M${at(-18, -7)} L${at(-24, 1)} M${at(-18, -7)} L${at(-19, -17)}`} />
    </g>
  );
}

/** The playmaker award: a gold ball held up by three curved arms on a column. */
function GoldBall({ m, g, hi, dark }: Paint) {
  return (
    <>
      <path d="M42 100 L44 74 H56 L58 100 Z" fill={m} />
      <ellipse cx="50" cy="74" rx="8" ry="1.8" fill={g} />
      <path d="M44 74 C36 70 30 64 28 56 L32 55 C34 62 39 67 46 70 Z M56 74 C64 70 70 64 72 56 L68 55 C66 62 61 67 54 70 Z M48 74 L48 64 H52 L52 74 Z" fill={m} />
      <circle cx="50" cy="38" r="24" fill={m} />
      <BallPattern cx={50} cy={38} r={24} dark={dark} />
      <ellipse cx="41" cy="27" rx="9" ry="6" fill={hi} opacity="0.75" />
    </>
  );
}

/** Player of the Season: a gold statuette of a player striking the ball, on a tall column. */
function StarAward({ m, g, hi, dark }: Paint) {
  return (
    <>
      {/* column */}
      <path d="M40 100 L42 70 H58 L60 100 Z" fill={m} />
      <rect x="39" y="66" width="22" height="4" rx="1" fill={g} />
      <path d="M43 72 L42 98 H44 L45 72 Z" fill={hi} opacity="0.5" />
      {/* the player: head, body, arms out, kicking leg through the ball */}
      <circle cx="47" cy="12" r="5" fill={m} />
      <path d="M44 18 C42 24 42 30 44 36 L47 44 L44 54 L41 64 L46 65 L50 54 L52 46 C54 44 55 40 54 36 L52 24 C51 20 48 17 44 18 Z" fill={m} />
      <path d="M45 22 L33 30 L35 33 L46 27 Z M52 23 L62 18 L63 21 L53 27 Z" fill={m} />
      <path d="M51 44 L60 50 L68 46 L70 49 L61 55 L50 50 Z" fill={m} />
      <circle cx="73" cy="44" r="5.5" fill={m} />
      <path d="M70.5 41.5 L75 42.5 L74 46.5 L70.5 46 Z" fill={dark} opacity="0.35" />
      <path d="M45 20 C43 26 43 32 45 38 L44 38 C42 32 42 26 44 20 Z" fill={hi} opacity="0.7" />
    </>
  );
}

/** The Golden Glove: a gold keeper's glove, fingers up, with the wrist strap, on a stand. */
function Glove({ m, g, hi, dark }: Paint) {
  return (
    <>
      <path d="M40 88 H60 L62 100 H38 Z" fill={m} />
      <rect x="36" y="84" width="28" height="4" rx="1" fill={g} />
      {/* wrist and strap */}
      <path d="M36 84 L35 64 H67 L66 84 Z" fill={m} />
      <path d="M34 66 H68 L68 74 H34 Z" fill={m} />
      <path d="M34 70 H68" stroke={dark} strokeWidth="0.8" opacity="0.5" />
      <rect x="58" y="65" width="9" height="8" rx="1.5" fill={dark} opacity="0.35" />
      {/* palm and four fingers */}
      <path d="M35 64 L35 40 C35 37 37 35 40 35 L40 20 C40 16 42 14 45 14 C48 14 49 16 49 20 L49 12 C49 8 51 6 54 6 C57 6 58 8 58 12 L58 16 C58 13 60 11 63 11 C66 11 67 13 67 17 L67 24 C67 21 69 19 71 19 C74 19 75 21 75 25 L75 52 C75 58 72 62 67 64 Z" fill={m} />
      {/* thumb */}
      <path d="M35 50 C28 47 22 42 21 36 C20 31 24 29 28 32 L35 40" fill={m} />
      <path d="M49 21 V44 M58 17 V44 M67 25 V46" stroke={dark} strokeOpacity="0.45" fill="none" strokeWidth="1.1" />
      {/* latex palm grip */}
      <path d="M40 38 C46 42 60 42 72 38" fill="none" stroke={dark} strokeOpacity="0.3" strokeWidth="1" />
      <path d="M38 42 V62 L36.5 62 V42 Z" fill={hi} opacity="0.7" />
      <path d="M42 18 V34 L41 34 V18 Z" fill={hi} opacity="0.5" />
    </>
  );
}

/** Best defender: a silver shield plaque on an easel, gold laurels around it. */
function Shield({ m, g, dark, hi }: Paint) {
  return (
    <>
      <path d="M44 84 H56 L58 100 H42 Z" fill={m} />
      {/* laurel wreath */}
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <g key={i}>
          <ellipse cx={22 + i * 1.2} cy={70 - i * 10} rx="3.2" ry="6" transform={`rotate(${-30 + i * 6} ${22 + i * 1.2} ${70 - i * 10})`} fill={g} />
          <ellipse cx={78 - i * 1.2} cy={70 - i * 10} rx="3.2" ry="6" transform={`rotate(${30 - i * 6} ${78 - i * 1.2} ${70 - i * 10})`} fill={g} />
        </g>
      ))}
      <path d="M50 10 L78 19 V44 C78 64 66 76 50 84 C34 76 22 64 22 44 V19 Z" fill={m} />
      <path d="M50 17 L71 24 V44 C71 60 61 70 50 76 C39 70 29 60 29 44 V24 Z" fill="none" stroke={g} strokeWidth="1.6" />
      {/* engraved crossed boots-and-ball? a simple bold ball and wall */}
      <circle cx="50" cy="40" r="8" fill={dark} opacity="0.25" />
      <path d="M38 56 H62 M38 51 H62 M44 51 V56 M56 51 V56 M50 56 V61 M38 61 H62" stroke={dark} strokeWidth="1.6" opacity="0.5" />
      <path d="M25 21 V44 C25 56 29 64 35 70 L32 70 C26 64 23 56 23 44 V21 Z" fill={hi} opacity="0.6" />
    </>
  );
}

/** The Ballon d'Or: a big gold ball on a short gold collar and a round base. */
function BallonDor({ m, g, hi, dark }: Paint) {
  return (
    <>
      <path d="M34 100 C34 92 40 88 50 88 C60 88 66 92 66 100 Z" fill={m} />
      <ellipse cx="50" cy="88" rx="12" ry="2.6" fill={g} />
      <path d="M43 88 C43 80 46 76 50 76 C54 76 57 80 57 88 Z" fill={m} />
      <circle cx="50" cy="44" r="33" fill={m} />
      {/* curved panel seams of the ball */}
      <g fill="none" stroke={dark} strokeWidth="1.2" opacity="0.55">
        <path d="M17 44 C30 34 70 34 83 44" />
        <path d="M17 44 C30 54 70 54 83 44" opacity="0.6" />
        <path d="M50 11 C40 24 40 64 50 77" />
        <path d="M50 11 C60 24 60 64 50 77" opacity="0.6" />
        <path d="M27 21 C38 30 38 58 27 67" opacity="0.5" />
        <path d="M73 21 C62 30 62 58 73 67" opacity="0.5" />
      </g>
      <ellipse cx="38" cy="27" rx="13" ry="8" fill={hi} opacity="0.8" />
      <circle cx="50" cy="44" r="33" fill="none" stroke="#fff7d6" strokeOpacity="0.35" strokeWidth="1" />
    </>
  );
}
