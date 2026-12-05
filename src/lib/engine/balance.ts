/** Every tunable number of the Player Career in one place (playtest and adjust). */
export const BALANCE = {
  start: {
    age: 16,
    rating: [36, 42] as const, // world rating range for a new player (a long way from the top)
    // Hidden. Wide on purpose: some careers never leave the lower divisions, a few become world class.
    potential: { min: 47, max: 96, mean: 69, sd: 12 },
    bars: { trust: 50, form: 50, training: 50, fitness: 90, fans: 20, chemistry: 50, morale: 55 },
  },

  offers: {
    count: 3, // offers on the table at once (start and every summer)
    /** Youth contract: years */
    youthYears: [2, 3] as const,
    /** Weekly wage (€) for a youth contract = base × growth^reputation */
    youthWageBase: 140,
    youthWageGrowth: 1.025,
    /** First-team wage (€/week) = base × growth^reputation × 1.12^(rating-60) */
    seniorWageBase: 900,
    seniorWageGrowth: 1.045,
  },

  negotiation: {
    winChance: 0.5,
    raise: [0.15, 0.3] as const, // +15–30% on a win
    trustPenalty: 15, // lost from that club's starting trust on a loss
  },

  agents: {
    /** quality 1..5 → commission range and extra offers / reputation reach */
    commission: { 1: [3, 5], 2: [5, 7], 3: [7, 10], 4: [10, 12], 5: [12, 15] } as Record<number, readonly [number, number]>,
    extraOffers: { 0: 0, 1: 0, 2: 1, 3: 1, 4: 2, 5: 2 } as Record<number, number>,
    reputationReach: { 0: -10, 1: 0, 2: 4, 3: 8, 4: 12, 5: 16 } as Record<number, number>, // how far above your level offers can come from
    /** World rating a player needs before an agent of that quality wants to represent him. */
    unlockRating: { 1: 0, 2: 60, 3: 67, 4: 73, 5: 79 } as Record<number, number>,
    /** ...and enough fame (fans bar): good agents only chase players people talk about. */
    unlockFans: { 1: 0, 2: 35, 3: 50, 4: 65, 5: 80 } as Record<number, number>,
    wageBoost: { 0: 0.85, 1: 1, 2: 1.08, 3: 1.15, 4: 1.23, 5: 1.32 } as Record<number, number>,
  },

  season: {
    /** League matches per half season is (teams - 1); youth plays a fixed count. */
    youthMatchesPerHalf: 10,
    homeAdvantage: 2.5,
    /** Expected goals per team per match at equal strength. */
    baseGoals: 1.35,
  },

  growth: {
    /** Rating points gained per half season at age, before potential gap scaling. */
    /** After `declineFrom` (your body clock, about 30) you lose a little more each half; `fade` < 1 = slower. */
    perHalfByAge: (age: number, declineFrom = 30, fade = 1) => (age <= 18 ? 2.2 : age <= 21 ? 1.8 : age <= 24 ? 1.1 : age <= 27 ? 0.5 : age <= declineFrom ? 0 : -(age - declineFrom) * 0.25 * fade),
  },

  promotion: {
    /** Youth player moves up when rating ≥ first-team XI average − this many points. */
    gapToFirstTeam: 8,
    minTrust: 50,
  },

  injuries: {
    /** Chance per match played; grows when fitness is low and with risky choices. */
    base: 0.012,
    lowFitness: 0.0007, // per point of fitness below 100
    /** kind -> [min, max] DAYS out (about one match a week), attribute damage (pace/physical points), how common */
    kinds: {
      knock: { days: [3, 10], damage: 0.2, weight: 5 }, // dead leg / bruised thigh
      ankle: { days: [10, 35], damage: 0.7, weight: 3 }, // ankle sprain
      hamstring: { days: [14, 42], damage: 1, weight: 3 }, // hamstring strain
      calf: { days: [10, 30], damage: 0.7, weight: 2 }, // calf strain
      groin: { days: [10, 28], damage: 0.6, weight: 2 }, // groin strain
      thigh: { days: [12, 32], damage: 0.8, weight: 2 }, // quad (thigh) strain
      concussion: { days: [7, 14], damage: 0.1, weight: 1 },
      back: { days: [7, 21], damage: 0.4, weight: 1 }, // back spasm
      shoulder: { days: [21, 56], damage: 0.6, weight: 0.6 }, // dislocated shoulder
      knee: { days: [28, 60], damage: 1.8, weight: 0.8 }, // knee ligament (MCL) sprain
      metatarsal: { days: [42, 84], damage: 1.2, weight: 0.5 }, // broken metatarsal
      meniscus: { days: [35, 90], damage: 2, weight: 0.5 }, // torn meniscus
      acl: { days: [200, 300], damage: 4, weight: 0.25 }, // torn ACL
      achilles: { days: [180, 270], damage: 4.5, weight: 0.12 }, // ruptured Achilles
    } as Record<string, { days: [number, number]; damage: number; weight: number }>,
  },

  /** Nobody plays past this (your body clock decides when you really stop: see bodyClock). */
  retirementAge: 45,
};
