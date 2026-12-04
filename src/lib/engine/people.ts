import { Rng } from "./rng";
import type { WorldClub } from "./types";

/** Stable number from a string (FNV-1a). */
export function hash(s: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

// ---------------------------------------------------------------------------
// Fictional people: every club's head coach is made up (name + face), so the
// game never puts words in a real person's mouth.
// ---------------------------------------------------------------------------
const FIRST: Record<string, string[]> = {
  he: ["אבי", "משה", "דני", "אלי", "יוסי", "רוני", "ניר", "גיא", "עמית", "שלומי", "ברק", "אורן", "יניב", "רן", "עידו"],
  en: ["Marco", "Carlos", "Jorge", "Luca", "Pierre", "Tom", "Max", "Ibrahim", "Nikos", "Sven", "Diego", "Henrik", "Paulo", "Stefan", "Andrés"],
};
const LAST: Record<string, string[]> = {
  he: ["לוי", "כהן", "מזרחי", "פרץ", "ביטון", "אברהם", "דהן", "אזולאי", "שושן", "חדד", "גבאי", "אוחיון", "קפלן", "רוזן", "שגיא"],
  en: ["Rossi", "Silva", "Mendes", "Dupont", "Becker", "Novak", "Khalil", "Andersen", "Ferreira", "Bauer", "Haddad", "Moreno", "Kovač", "Lindqvist", "Varga"],
};

/** Israeli clubs get Israeli coaches; everyone else gets an international name. */
export function personName(seed: number, israeli: boolean) {
  const r = new Rng(seed);
  const lang = israeli ? "he" : "en";
  return `${r.pick(FIRST[lang])} ${r.pick(LAST[lang])}`;
}

export function clubManager(club: WorldClub, israeli: boolean) {
  const seed = hash(`mgr:${club.id}`);
  return { name: personName(seed, israeli), face: seed };
}

// ---------------------------------------------------------------------------
// Club colours (made-up crests use them). Known clubs by name, the rest hashed.
// ---------------------------------------------------------------------------
export type Kit = { primary: string; secondary: string; text: string };

const COLORS: [RegExp, Kit][] = [
  [/maccabi haifa/i, { primary: "#15803d", secondary: "#ffffff", text: "#ffffff" }],
  [/maccabi/i, { primary: "#facc15", secondary: "#1d4ed8", text: "#1e3a8a" }],
  [/beitar|bétar/i, { primary: "#facc15", secondary: "#111111", text: "#111111" }],
  [/hapoel|sakhnin|bnei/i, { primary: "#dc2626", secondary: "#ffffff", text: "#ffffff" }],
  [/real madrid|tottenham|fulham|swansea/i, { primary: "#f8fafc", secondary: "#1e293b", text: "#1e293b" }],
  [/barcelona/i, { primary: "#a50044", secondary: "#004d98", text: "#facc15" }],
  [/atlético|atletico/i, { primary: "#cb3524", secondary: "#ffffff", text: "#ffffff" }],
  [/liverpool|manchester united|man utd|bayern|benfica|nottingham|southampton|monaco|brentford|sevilla/i, { primary: "#c8102e", secondary: "#ffffff", text: "#ffffff" }],
  [/arsenal/i, { primary: "#ef0107", secondary: "#ffffff", text: "#ffffff" }],
  [/chelsea|everton|leicester|ipswich|schalke|porto|napoli|lazio|brighton/i, { primary: "#034694", secondary: "#ffffff", text: "#ffffff" }],
  [/manchester city|man city|coventry|racing|malmö/i, { primary: "#6cabdd", secondary: "#ffffff", text: "#0b2545" }],
  [/juventus|newcastle|udinese|botafogo|corinthians|santos/i, { primary: "#111111", secondary: "#ffffff", text: "#ffffff" }],
  [/inter|club brugge/i, { primary: "#0b4ea2", secondary: "#111111", text: "#ffffff" }],
  [/milan|flamengo|nice/i, { primary: "#c8102e", secondary: "#111111", text: "#ffffff" }],
  [/dortmund|wolves|wolverhampton|watford|villarreal|fenerbah|boca|al nassr|al-nassr|ittihad|ajax/i, { primary: "#fde047", secondary: "#111111", text: "#111111" }],
  [/paris|psg/i, { primary: "#004170", secondary: "#da291c", text: "#ffffff" }],
  [/celtic|sporting|werder|wolfsburg|panathinaikos|palmeiras|saint-étienne|al ahli/i, { primary: "#15803d", secondary: "#ffffff", text: "#ffffff" }],
  [/rangers|al hilal|olympique de marseille|marseille/i, { primary: "#1d4ed8", secondary: "#ffffff", text: "#ffffff" }],
  [/aston villa|west ham|burnley|torino|roma/i, { primary: "#7a263a", secondary: "#95bfe5", text: "#ffffff" }],
  [/galatasaray/i, { primary: "#a90432", secondary: "#fdb912", text: "#fdb912" }],
  [/feyenoord|psv|olympiacos|olympiakos/i, { primary: "#dc2626", secondary: "#ffffff", text: "#ffffff" }],
  [/river plate/i, { primary: "#ffffff", secondary: "#dc2626", text: "#dc2626" }],
];

const FALLBACK: Kit[] = [
  { primary: "#dc2626", secondary: "#ffffff", text: "#ffffff" },
  { primary: "#1d4ed8", secondary: "#ffffff", text: "#ffffff" },
  { primary: "#15803d", secondary: "#ffffff", text: "#ffffff" },
  { primary: "#facc15", secondary: "#111111", text: "#111111" },
  { primary: "#111111", secondary: "#ffffff", text: "#ffffff" },
  { primary: "#7c3aed", secondary: "#ffffff", text: "#ffffff" },
  { primary: "#ea580c", secondary: "#111111", text: "#ffffff" },
  { primary: "#0ea5e9", secondary: "#0b2545", text: "#0b2545" },
  { primary: "#7a263a", secondary: "#95bfe5", text: "#ffffff" },
  { primary: "#f8fafc", secondary: "#dc2626", text: "#dc2626" },
];

export function clubKit(club: Pick<WorldClub, "id" | "name">): Kit {
  const name = club.name.en;
  for (const [re, kit] of COLORS) if (re.test(name)) return kit;
  return FALLBACK[hash(club.id) % FALLBACK.length];
}

/** Away kit when both teams would wear similar colours. */
export function awayKit(home: Kit, away: Kit): Kit {
  const close = (a: string, b: string) => {
    const n = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
    const [x, y] = [n(a), n(b)];
    return Math.abs(x[0] - y[0]) + Math.abs(x[1] - y[1]) + Math.abs(x[2] - y[2]) < 160;
  };
  return close(home.primary, away.primary) ? { primary: away.secondary, secondary: away.primary, text: away.primary === "#ffffff" ? "#111111" : away.primary } : away;
}

// ---------------------------------------------------------------------------
// Names that fit a country (academy kids, made-up youngsters).
// ---------------------------------------------------------------------------
const NATIONAL: Record<string, [string[], string[]]> = {
  Israel: [
    ["נועם", "איתי", "עומר", "יונתן", "אורי", "רועי", "דניאל", "אריאל", "אלון", "תומר", "עידן", "שחר", "מוחמד", "אחמד", "יוסף", "בן", "ליאור", "אוהד", "סהר", "מתן"],
    ["כהן", "לוי", "מזרחי", "פרץ", "ביטון", "דהן", "אגבריה", "חלאילה", "אבו סאלח", "עזרא", "אוחנה", "גבאי", "שמואלי", "בן חיים", "טורגמן", "נחום", "סבן", "אלמוג", "זכאי", "קרסנטי"],
  ],
  England: [["Jack", "Harry", "Oliver", "Charlie", "George", "Alfie", "Leo", "Archie", "Callum", "Mason", "Tyler", "Reece", "Jayden", "Kai", "Ethan"], ["Smith", "Taylor", "Walker", "Wright", "Hughes", "Clarke", "Cole", "Bennett", "Ward", "Barnes", "Mitchell", "Palmer", "Hall", "Shaw", "Gibbs"]],
  Spain: [["Pablo", "Álvaro", "Hugo", "Sergio", "Javi", "Iker", "Unai", "Marc", "Adrián", "Rubén", "Dani", "Pau", "Raúl", "Nico", "Gonzalo"], ["García", "Martínez", "López", "Sánchez", "Gómez", "Ruiz", "Navarro", "Torres", "Romero", "Alonso", "Ortega", "Iglesias", "Vidal", "Castro", "Moreno"]],
  Italy: [["Lorenzo", "Matteo", "Andrea", "Francesco", "Alessandro", "Riccardo", "Federico", "Gabriele", "Davide", "Simone", "Nicolò", "Tommaso", "Giorgio", "Luca", "Pietro"], ["Rossi", "Russo", "Ferrari", "Esposito", "Bianchi", "Romano", "Ricci", "Marino", "Greco", "Bruno", "Gallo", "Conti", "Costa", "Fontana", "Moretti"]],
  Germany: [["Lukas", "Leon", "Finn", "Jonas", "Felix", "Niklas", "Tim", "Moritz", "Paul", "Jan", "Florian", "Kevin", "Julian", "Malte", "Yannik"], ["Müller", "Schmidt", "Schneider", "Fischer", "Weber", "Wagner", "Becker", "Hoffmann", "Koch", "Richter", "Klein", "Wolf", "Neumann", "Krüger", "Braun"]],
  France: [["Lucas", "Hugo", "Théo", "Enzo", "Mathis", "Nathan", "Yanis", "Kylian", "Rayan", "Clément", "Maxime", "Adam", "Moussa", "Ousmane", "Bastien"], ["Martin", "Bernard", "Dubois", "Moreau", "Laurent", "Lefebvre", "Girard", "Fontaine", "Diallo", "Traoré", "Camara", "Mercier", "Blanc", "Garnier", "Faure"]],
  Portugal: [["João", "Tiago", "Rui", "Diogo", "Gonçalo", "Rafael", "Bruno", "Nuno", "André", "Pedro", "Vitinha", "Francisco", "Miguel", "Rodrigo", "Duarte"], ["Silva", "Santos", "Ferreira", "Pereira", "Oliveira", "Costa", "Rodrigues", "Martins", "Sousa", "Gomes", "Lopes", "Marques", "Carvalho", "Almeida", "Neves"]],
  Netherlands: [["Daan", "Sem", "Luuk", "Bram", "Jesse", "Thijs", "Milan", "Ruben", "Stijn", "Jurriën", "Xavi", "Noa", "Tijjani", "Cody", "Joey"], ["de Jong", "Jansen", "de Vries", "van Dijk", "Bakker", "Visser", "Smit", "Mulder", "de Boer", "Bos", "Vos", "Peters", "Hendriks", "van Leeuwen", "Kok"]],
  Brazil: [["Gabriel", "Lucas", "Matheus", "Vinícius", "Rodrygo", "Endrick", "Pedro", "Igor", "Thiago", "Caio", "Davi", "Rafael", "Bruno", "Gustavo", "Wesley"], ["Silva", "Santos", "Oliveira", "Souza", "Lima", "Pereira", "Costa", "Ribeiro", "Alves", "Barbosa", "Rocha", "Nascimento", "Araújo", "Cardoso", "Teixeira"]],
  Argentina: [["Santiago", "Mateo", "Thiago", "Facundo", "Lautaro", "Julián", "Enzo", "Franco", "Nahuel", "Valentín", "Agustín", "Gonzalo", "Tomás", "Lucas", "Ezequiel"], ["González", "Rodríguez", "Fernández", "López", "Martínez", "Díaz", "Pérez", "Romero", "Sosa", "Álvarez", "Acosta", "Benítez", "Medina", "Herrera", "Suárez"]],
  USA: [["Tyler", "Brandon", "Jordan", "Christian", "Weston", "Gio", "Josh", "Caleb", "Malik", "Cole", "Ryan", "Ethan", "Luca", "Diego", "Brenden"], ["Johnson", "Williams", "Brown", "Jones", "Miller", "Davis", "Anderson", "Thomas", "Moore", "Jackson", "White", "Harris", "Robinson", "Reyna", "Adams"]],
};

/** A made-up name that sounds like it's from that country (international when we don't have one). */
export function nationalName(seed: number, country: string | undefined) {
  const pool = (country && NATIONAL[country]) || [FIRST.en, LAST.en];
  const r = new Rng(seed);
  return `${r.pick(pool[0])} ${r.pick(pool[1])}`;
}
