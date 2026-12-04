import type { CareerSave, Localized } from "./types";

// ---------------------------------------------------------------------------
// Derbies and rivalries. A derby is the city's match: hate in the stands, tifo
// against the other side, more fouls and cards. A rivalry is a fierce fixture
// between two clubs (Be'er Sheva – Netanya: fouls, flares and goals). Score in
// one and you can celebrate in front of their fans — the crowd and the game
// get hotter. Moving to your club's arch-rival is a national scandal.
// ---------------------------------------------------------------------------

export type RivalKind = "derby" | "rivalry";

export interface Rivalry {
  id: string;
  a: string;
  b: string;
  kind: RivalKind;
  name: Localized;
  /** Cards and fouls × this. */
  fouls: number;
  /** Goals × this (some rivalries are wild). */
  goals: number;
}

const R = (id: string, a: string, b: string, kind: RivalKind, he: string, en: string, fouls = kind === "derby" ? 1.8 : 1.5, goals = 1.05): Rivalry => ({ id, a, b, kind, name: { he, en }, fouls, goals });

// Club ids from the world file.
const C = {
  mta: "c656415c-5ab2-4d14-982e-19c78a41321b",
  hta: "a693eb0f-23f1-4c9b-adcb-1feb8bd63033",
  mhf: "aea0aafd-7402-40d8-bf24-65fb7e05d503",
  hhf: "0376756e-293d-4c20-b65e-9b0c08dc063b",
  bei: "d4c4cb8a-794e-48c1-b233-c703c1f89e64",
  hje: "f009c7df-3d32-4fc5-a24a-c498eb8fede4",
  hbs: "f810e212-ac8f-4789-a33b-53e0d00e1eb2",
  net: "a087964e-f4a1-4040-8bcd-bbefb8686b7e",
  mpt: "723d11c2-c720-407f-b267-84cca35fae91",
  hpt: "387520b4-6297-409a-9057-c45ebc9f170c",
  sak: "db91d9a8-633e-47ea-9c6c-4a12d5e054de",
  bny: "05248015-38dd-4b22-9e49-0e86cfb3c697",
  rma: "3f387232-520e-4ab1-b182-763c955298f2",
  bar: "02fdf9f3-113d-4f0d-821e-abdda9e94fd4",
  atm: "d2c1b32f-7a1e-4759-85f9-5c11887d5a4c",
  esp: "8e0146aa-488d-417f-a659-7137d9216d47",
  sev: "eba0d218-cfc9-4fec-bbe9-97023aa976d8",
  bet: "f7faaee5-66d6-4978-9386-08ca0b170552",
  ath: "2020c6fa-39d7-41dc-b831-f4f81a4a10e1",
  rso: "04f23805-e2fc-4185-8bd1-f19a2b8c3e4d",
  int: "11b211e9-fb1c-46fb-bad3-345ea3e9be00",
  mil: "5173b864-d277-42fb-9a0b-148228ba391f",
  juv: "42ee9097-4dae-4281-9923-c8e81e8095a3",
  tor: "7233548d-fca5-47fa-a4bf-c14da251eae8",
  rom: "925b1a3f-2afd-4a3b-8e32-ca2a72f5b583",
  laz: "f5661121-8efa-4cb1-99bb-fb3d28e848c1",
  mun: "b944734e-8d66-4a8f-b8fc-ca6938e540c6",
  mci: "c3de8843-9d91-489b-b36e-b60004e754d6",
  liv: "c821df00-56fb-4b62-975d-d5f13c4a24e3",
  eve: "3b966ec4-59a5-40fc-8c3b-624ff3a2510f",
  ars: "68eaf6cc-c7a6-4c4a-87df-7c0125cb0398",
  tot: "695576d3-2c43-4884-a523-670e8d12c659",
  new: "5d1d6b33-19a6-40e3-a663-1bbeb592eade",
  sun: "cd512d6a-fcc4-4538-a60c-a35150bbf57a",
  avl: "41cc00bf-6111-4d47-8332-591affd9945b",
  bir: "4e96e467-d363-42db-87ec-9f4f13c3c918",
  cel: "ad7955df-0f15-4a5b-8790-4a070e779772",
  ran: "e4a7b3f6-8168-48cc-acbc-4a3809ad9e58",
  hea: "abe4b39b-386a-49f0-af3a-87514c48fe19",
  hib: "1211e7e0-3945-470a-ac3f-b26cb10dadac",
  bvb: "d33fdc66-92ae-471d-8cd5-bfb0264af2d7",
  s04: "a7c96be5-14ad-4953-b9d7-a4fdf4804075",
  fcb: "36193100-e6ee-4478-a59a-3e6ad7674ac4",
  hsv: "3abe22af-c256-4dc5-b091-044a73208565",
  wer: "29b6bed8-c6f7-43b6-87bb-7407658c23d0",
  psg: "6b1c673e-7ff0-44a1-99db-fb5d5ae885e9",
  om: "c73142c2-ec6c-4099-b7d7-50167232b5c1",
  lens: "4c1626a1-f950-421e-8b0d-9882dcabe630",
  lil: "8c9b7841-d008-4b0e-8421-10ba4e5d13d7",
  ben: "42a4687e-7070-4252-8b4e-1816ec7b9fe7",
  por: "c630b0e2-2ad1-4eaf-83da-1070922aa51d",
  scp: "53d69313-0fb7-40af-8d5e-d8a6b233437f",
  aja: "84dfabcb-4d31-486e-be3f-92c202b93d67",
  fey: "14b21928-3dcc-4d10-969d-a875f0acf3b6",
  psv: "64208d75-2803-4bac-8589-98b3bdd7c886",
  and: "aab5f467-52d8-4c3b-95f9-af4353463c63",
  bru: "5f499f88-7a2d-44ae-938d-d26d556ab2da",
  sta: "889fe7b8-e8ff-4a16-a946-a0b8756209e4",
  fen: "b9785e5e-c683-42a1-a0a4-b0f33ed2767d",
  gal: "d39462e7-74aa-44e0-8d6d-2f081ad28d5e",
  oly: "db573810-b9fb-4fa1-8ae5-dafe6244f430",
  pao: "ee27524b-78bb-477d-962d-bed2692c8707",
  aek: "6ecffa3e-8f1a-4010-bf97-c6940d7523af",
  paok: "81e06831-ad9e-483c-aef2-f4a3e1a102cb",
  cph: "ae805b4d-2f40-4b19-b833-6d6b63fe397c",
  bro: "31e90839-e420-45ad-a10f-8393a3333338",
  bas: "3e971daf-71f9-4f2e-9111-d8fb63904e14",
  zur: "7d126397-f6a4-4208-ac6a-a87069fea086",
  boc: "a436ce8b-6f2e-48e7-9d92-98e2c0616542",
  riv: "9563f51a-c05d-4598-88bb-c5bbf1bdbca6",
  fla: "86d19a5d-f78e-49fa-917d-a676b6afdca1",
  flu: "6b78b223-0297-4e38-8887-fc5098fc7392",
  pal: "03186475-93e0-4246-9d30-f62e4fb2c1b3",
  cor: "276509ab-d9b6-4356-a186-4849423774f1",
  gre: "e735a7d9-c87b-45af-8701-f2d99f8e5e56",
  inr: "822c600c-fc12-449b-9a57-cc7c58d62673",
  nyc: "5ed22536-04d4-4079-8add-0c5854fdab90",
  nyr: "5c90c4f5-df40-4924-9dbf-51066853a574",
  por2: "ec0f91af-a0c7-4a52-bb4c-c957ab828bd4",
  sea: "193aa3a9-8aaf-4b82-865f-63a91a7b44c4",
};

export const RIVALRIES: Rivalry[] = [
  // Israel
  R("telAviv", C.mta, C.hta, "derby", "דרבי תל אביב", "Tel Aviv derby", 2, 1.05),
  R("haifa", C.mhf, C.hhf, "derby", "דרבי חיפה", "Haifa derby"),
  R("jerusalem", C.bei, C.hje, "derby", "דרבי ירושלים", "Jerusalem derby", 2),
  R("petahTikva", C.mpt, C.hpt, "derby", "דרבי פתח תקווה", "Petah Tikva derby"),
  R("bigMatch", C.mta, C.mhf, "rivalry", "הקלאסיקו הישראלי", "Israel's clásico", 1.5, 1.1),
  R("southNet", C.hbs, C.net, "rivalry", "באר שבע – נתניה", "Be'er Sheva – Netanya", 1.9, 1.3),
  R("southTa", C.hbs, C.mta, "rivalry", "באר שבע – מכבי ת״א", "Be'er Sheva – Maccabi TA", 1.6, 1.1),
  R("beitarSakhnin", C.bei, C.sak, "rivalry", "בית״ר – סכנין", "Beitar – Sakhnin", 2.1, 1),
  R("beitarMta", C.bei, C.mta, "rivalry", "בית״ר – מכבי ת״א", "Beitar – Maccabi TA", 1.6),
  R("bneiYehuda", C.bny, C.hta, "derby", "דרבי השכונה", "The neighbourhood derby"),
  // Europe
  R("clasico", C.rma, C.bar, "rivalry", "אל קלאסיקו", "El Clásico", 1.6, 1.1),
  R("madrid", C.rma, C.atm, "derby", "דרבי מדריד", "Madrid derby"),
  R("barcelona", C.bar, C.esp, "derby", "דרבי ברצלונה", "Barcelona derby"),
  R("seville", C.sev, C.bet, "derby", "דרבי סביליה", "Seville derby", 2),
  R("basque", C.ath, C.rso, "derby", "הדרבי הבאסקי", "Basque derby", 1.5),
  R("milan", C.int, C.mil, "derby", "דרבי מילאנו", "Derby della Madonnina", 1.7, 1.1),
  R("rome", C.rom, C.laz, "derby", "דרבי רומא", "Derby della Capitale", 2.1),
  R("turin", C.juv, C.tor, "derby", "דרבי טורינו", "Derby della Mole"),
  R("italia", C.juv, C.int, "rivalry", "דרבי איטליה", "Derby d'Italia", 1.5),
  R("manchester", C.mun, C.mci, "derby", "דרבי מנצ'סטר", "Manchester derby", 1.6, 1.1),
  R("merseyside", C.liv, C.eve, "derby", "דרבי מרזיסייד", "Merseyside derby", 1.9),
  R("northWest", C.liv, C.mun, "rivalry", "ליברפול – יונייטד", "North West derby", 1.6, 1.1),
  R("northLondon", C.ars, C.tot, "derby", "דרבי צפון לונדון", "North London derby", 1.7, 1.15),
  R("tyneWear", C.new, C.sun, "derby", "דרבי טיין-ויר", "Tyne–Wear derby", 1.9),
  R("secondCity", C.avl, C.bir, "derby", "דרבי בירמינגהאם", "Second City derby", 1.8),
  R("oldFirm", C.cel, C.ran, "derby", "האולד פירם", "Old Firm", 2.3, 1.05),
  R("edinburgh", C.hea, C.hib, "derby", "דרבי אדינבורו", "Edinburgh derby"),
  R("revier", C.bvb, C.s04, "derby", "דרבי הרוהר", "Revierderby", 1.8),
  R("klassiker", C.fcb, C.bvb, "rivalry", "דר קלאסיקר", "Der Klassiker", 1.4, 1.15),
  R("nord", C.hsv, C.wer, "derby", "דרבי הצפון", "Nordderby"),
  R("classique", C.psg, C.om, "rivalry", "לה קלאסיק", "Le Classique", 1.9),
  R("nordFr", C.lens, C.lil, "derby", "דרבי הצפון", "Derby du Nord", 1.7),
  R("lisbon", C.ben, C.scp, "derby", "דרבי ליסבון", "Lisbon derby", 1.9),
  R("classicoPt", C.ben, C.por, "rivalry", "או קלאסיקו", "O Clássico", 1.9),
  R("klassieker", C.aja, C.fey, "rivalry", "דה קלאסיקר", "De Klassieker", 1.9, 1.1),
  R("topper", C.aja, C.psv, "rivalry", "אייאקס – פ.ס.וו", "De Topper", 1.4, 1.15),
  R("topperBe", C.and, C.bru, "rivalry", "אנדרלכט – ברוז'", "Topper", 1.6),
  R("walloon", C.and, C.sta, "rivalry", "הקלאסיקו הבלגי", "Le Clasico", 1.9),
  R("istanbul", C.fen, C.gal, "derby", "דרבי איסטנבול", "Intercontinental derby", 2.3),
  R("eternal", C.oly, C.pao, "derby", "דרבי הנצח", "Derby of the eternal enemies", 2.3),
  R("aekOly", C.aek, C.oly, "rivalry", "א.א.ק – אולימפיאקוס", "AEK – Olympiacos", 1.9),
  R("paokOly", C.paok, C.oly, "rivalry", "פא״וק – אולימפיאקוס", "PAOK – Olympiacos", 2),
  R("newFirm", C.cph, C.bro, "derby", "דרבי קופנהגן", "New Firm", 1.8),
  R("swiss", C.bas, C.zur, "rivalry", "באזל – ציריך", "Klassiker", 1.6),
  // The Americas
  R("superclasico", C.boc, C.riv, "derby", "הסופרקלאסיקו", "Superclásico", 2.4, 1),
  R("flaflu", C.fla, C.flu, "derby", "פלה-פלו", "Fla–Flu", 1.8, 1.1),
  R("paulista", C.pal, C.cor, "derby", "דרבי פאוליסטה", "Derby Paulista", 2),
  R("grenal", C.gre, C.inr, "derby", "גרה-נאל", "Grenal", 2.1),
  R("hudson", C.nyc, C.nyr, "derby", "דרבי ניו יורק", "Hudson River derby", 1.5, 1.1),
  R("cascadia", C.por2, C.sea, "rivalry", "קאסקדיה", "Cascadia Cup", 1.6, 1.1),
];

/** The fixture between these two clubs, if it is a derby or a rivalry. */
export function rivalryOf(a: string, b: string): Rivalry | null {
  return RIVALRIES.find((r) => (r.a === a && r.b === b) || (r.a === b && r.b === a)) ?? null;
}

/** A club's arch-rival (its derby first). */
export function archRival(clubId: string): string | null {
  const own = RIVALRIES.filter((r) => r.a === clubId || r.b === clubId).sort((x, y) => (x.kind === y.kind ? y.fouls - x.fouls : x.kind === "derby" ? -1 : 1))[0];
  return own ? (own.a === clubId ? own.b : own.a) : null;
}

/** You crossed over: your old club's fans see a traitor in every match against them. */
export const traitorVs = (save: CareerSave, opponentId: string) => !!save.betrayal && save.betrayal.from === opponentId && save.contract?.clubId === save.betrayal.to;

/** How hot a match is: 0 none, 1 rivalry, 2 derby, 3 a derby against the club you betrayed. */
export function heatOf(save: CareerSave, myClub: string, opponentId: string) {
  const r = rivalryOf(myClub, opponentId);
  const traitor = traitorVs(save, opponentId);
  if (!r && !traitor) return 0;
  return traitor ? 3 : r!.kind === "derby" ? 2 : 1;
}

// ---------------------------------------------------------------------------
// Celebrating in a derby
// ---------------------------------------------------------------------------

export type Celebration = "provoke" | "calm";

/** What each celebration does (bars), shown on the buttons. */
export const CELEBRATE_FX: Record<Celebration, Partial<Record<"fans" | "morale" | "trust" | "chemistry", number>>> = {
  provoke: { fans: 6, morale: 4, trust: -2 },
  calm: { trust: 2, chemistry: 2, fans: 1 },
};

/**
 * You scored in a derby: run to their end and wind them up, or keep it classy.
 * Winding them up thrills your fans, but the referee may book you and the next
 * derby will be hotter still.
 */
export function celebrate(save: CareerSave, index: number, kind: Celebration, hash: (s: string) => number): { save: CareerSave; booked: boolean } {
  const s = save.season;
  const m = s?.matches[index];
  if (!s || !m || !m.derby || !m.goals || m.celebrated) return { save, booked: false };
  const booked = kind === "provoke" && !m.yellow && !m.red && hash(`${save.id}:${s.year}:${index}:celebrate`) % 100 < 35;
  const bars = { ...save.bars };
  for (const [k, v] of Object.entries(CELEBRATE_FX[kind]) as [keyof typeof bars, number][]) bars[k] = Math.max(0, Math.min(100, Math.round((bars[k] ?? 50) + v)));
  const matches = s.matches.map((x, i) => (i === index ? { ...x, celebrated: kind, ...(booked ? { yellow: true } : {}) } : x));
  // Heat is kept per rivalry (the next meeting of the same two clubs gets hotter).
  const key = (save.contract && rivalryOf(save.contract.clubId, m.opponentId)?.id) ?? m.opponentId;
  const heat = kind === "provoke" ? { ...save.heat, [key]: Math.min(3, (save.heat?.[key] ?? 0) + 1) } : save.heat;
  return { save: { ...save, bars, heat, season: { ...s, matches } }, booked };
}
