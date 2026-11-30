/**
 * Energy estimates for the onboarding wizard.
 *
 * Pure functions, no database and no `server-only`, so the wizard can show a
 * live estimate as someone types and the same numbers can be unit tested.
 *
 * These are estimates from population equations, not measurements of a
 * particular body. Every function here is written to fail safe: where the
 * inputs are missing, implausible or belong to someone the equations were not
 * built for, it withholds a number rather than inventing one.
 */

export type MetabolicSex = 'FEMALE' | 'MALE';

export type ActivityLevel =
  | 'SEDENTARY'
  | 'LIGHTLY_ACTIVE'
  | 'MODERATELY_ACTIVE'
  | 'VERY_ACTIVE'
  | 'EXTREMELY_ACTIVE';

export const ACTIVITY_LEVELS: {
  value: ActivityLevel;
  label: string;
  hint: string;
  factor: number;
}[] = [
  { value: 'SEDENTARY', label: 'Sedentary', hint: 'Desk job, little deliberate movement', factor: 1.2 },
  { value: 'LIGHTLY_ACTIVE', label: 'Lightly active', hint: 'Light exercise 1–3 days a week', factor: 1.375 },
  { value: 'MODERATELY_ACTIVE', label: 'Moderately active', hint: 'Exercise 3–5 days a week', factor: 1.55 },
  { value: 'VERY_ACTIVE', label: 'Very active', hint: 'Hard exercise 6–7 days a week', factor: 1.725 },
  { value: 'EXTREMELY_ACTIVE', label: 'Extremely active', hint: 'Physical job, or training twice a day', factor: 1.9 },
];

export function activityFactor(level: ActivityLevel): number {
  return ACTIVITY_LEVELS.find((l) => l.value === level)?.factor ?? 1.375;
}

/** 1 kg of body fat is conventionally taken as about 7,700 kcal. */
export const KCAL_PER_KG = 7700;

/**
 * The slowest and fastest weekly rates the app will suggest. The ceiling is
 * deliberately conservative: faster loss than this is where the evidence for
 * muscle loss and rebound gets strong, and it is not something an app should
 * be nudging anyone towards.
 */
export const MIN_WEEKLY_LOSS_KG = 0.1;
export const MAX_WEEKLY_LOSS_KG = 0.9; // ~2 lb
export const DEFAULT_WEEKLY_LOSS_KG = 0.45; // ~1 lb

/**
 * Floors below which the app will not suggest eating, whatever the arithmetic
 * says. Widely used clinical guidance for unsupervised dieting.
 */
export const FLOOR_KCAL: Record<MetabolicSex, number> = { FEMALE: 1200, MALE: 1500 };

/** Never suggest a deficit larger than this share of maintenance. */
export const MAX_DEFICIT_FRACTION = 0.25;

export type Profile = {
  birthYear: number | null;
  heightCm: number | null;
  weightKg: number | null;
  metabolicSex: MetabolicSex | null;
  activityLevel: ActivityLevel;
};

export type Estimate = {
  /** Null when the inputs cannot support an honest estimate. */
  bmr: number | null;
  maintenance: number | null;
  /** What the app suggests eating, after every floor and cap. */
  suggested: number | null;
  /** The weekly change that target actually implies, in kg. */
  impliedWeeklyKg: number | null;
  /** Why a number is missing, or why it differs from what was asked for. */
  notes: string[];
  /** True when the request was reduced to stay inside a safety limit. */
  adjusted: boolean;
};

export function ageFrom(birthYear: number | null, today = new Date()): number | null {
  if (!birthYear) return null;
  const age = today.getUTCFullYear() - birthYear;
  return age >= 0 && age <= 120 ? age : null;
}

/**
 * Mifflin-St Jeor. Returns null rather than a guess when anything it needs is
 * missing — including the sex term, which someone is free to skip.
 */
export function basalMetabolicRate(profile: Profile, today = new Date()): number | null {
  const age = ageFrom(profile.birthYear, today);
  const { heightCm, weightKg, metabolicSex } = profile;
  if (age === null || !heightCm || !weightKg || !metabolicSex) return null;
  if (heightCm < 100 || heightCm > 250) return null;
  if (weightKg < 25 || weightKg > 400) return null;

  const base = 10 * weightKg + 6.25 * heightCm - 5 * age;
  return Math.round(metabolicSex === 'MALE' ? base + 5 : base - 161);
}

export function maintenanceCalories(profile: Profile, today = new Date()): number | null {
  const bmr = basalMetabolicRate(profile, today);
  if (bmr === null) return null;
  return Math.round(bmr * activityFactor(profile.activityLevel));
}

/**
 * Who the automated estimate is not appropriate for. The app still lets them
 * track; it just refuses to put a number in front of them.
 */
export type Caveat = 'MINOR' | 'PREGNANT_OR_NURSING' | 'CLINICIAN_GOAL' | 'LOW_BMI';

export function caveatMessage(caveat: Caveat): string {
  switch (caveat) {
    case 'MINOR':
      return 'Calorie targets for under-18s belong with a doctor or dietitian who knows you, not an app. Everything else here still works.';
    case 'PREGNANT_OR_NURSING':
      return 'Energy needs in pregnancy and while breastfeeding are different, and higher. Please use a target from your midwife or doctor.';
    case 'CLINICIAN_GOAL':
      return 'Using the target your healthcare professional gave you. The app will not change it on its own.';
    case 'LOW_BMI':
      return 'Your height and weight put you below the range where a weight-loss target is appropriate. Maintenance is suggested instead.';
  }
}

/** BMI, or null when either measurement is missing or implausible. */
export function bodyMassIndex(heightCm: number | null, weightKg: number | null): number | null {
  if (!heightCm || !weightKg) return null;
  if (heightCm < 100 || heightCm > 250) return null;
  if (weightKg < 25 || weightKg > 400) return null;
  const metres = heightCm / 100;
  return weightKg / (metres * metres);
}

/** The BMI below which the app stops suggesting a weight-loss target. */
export const LOW_BMI_THRESHOLD = 18.5;

/**
 * Which caveats apply to someone, worked out from their own figures rather
 * than left to each caller to remember.
 *
 * `declaredMinor` and `pregnantOrNursing` are things only the person can tell
 * us; age and BMI the app can see for itself. Deriving the age here means the
 * rule holds on every path, including recalculating a target months later,
 * rather than only on the screen where the question was asked.
 */
export function caveatsFor(
  profile: Profile,
  flags: { declaredMinor?: boolean; pregnantOrNursing?: boolean } = {},
  today = new Date()
): Caveat[] {
  const caveats: Caveat[] = [];
  const age = ageFrom(profile.birthYear, today);
  if (flags.declaredMinor || (age !== null && age < 18)) caveats.push('MINOR');
  if (flags.pregnantOrNursing) caveats.push('PREGNANT_OR_NURSING');
  const bmi = bodyMassIndex(profile.heightCm, profile.weightKg);
  if (bmi !== null && bmi < LOW_BMI_THRESHOLD) caveats.push('LOW_BMI');
  return caveats;
}

export type GoalInput = {
  /** Positive means losing weight. */
  desiredWeeklyLossKg: number;
  /** Optional; used only to say whether the pace is realistic. */
  goalWeightKg?: number | null;
  targetDate?: Date | null;
  currentWeightKg?: number | null;
};

/**
 * The suggested daily target, with every safety rule applied in the open.
 *
 * Order matters: the requested rate is clamped first, then the deficit is
 * capped as a share of maintenance, then the absolute floor applies. Each step
 * that changes the number leaves a note explaining itself.
 */
export function suggestCalories(
  profile: Profile,
  goal: GoalInput | null,
  caveats: Caveat[] = [],
  today = new Date()
): Estimate {
  const notes: string[] = [];
  const bmr = basalMetabolicRate(profile, today);
  const maintenance = maintenanceCalories(profile, today);

  if (caveats.includes('MINOR') || caveats.includes('PREGNANT_OR_NURSING')) {
    for (const caveat of caveats) {
      if (caveat === 'MINOR' || caveat === 'PREGNANT_OR_NURSING') notes.push(caveatMessage(caveat));
    }
    return { bmr, maintenance, suggested: null, impliedWeeklyKg: null, notes, adjusted: false };
  }

  if (maintenance === null || bmr === null) {
    notes.push(
      'Add your age, height, weight and the sex to use for the calculation and the app can estimate this for you. You can always set a target yourself instead.'
    );
    return { bmr, maintenance, suggested: null, impliedWeeklyKg: null, notes, adjusted: false };
  }

  if (!goal || goal.desiredWeeklyLossKg <= 0) {
    notes.push('Maintenance: roughly what you burn in a day at your current activity level.');
    return { bmr, maintenance, suggested: maintenance, impliedWeeklyKg: 0, notes, adjusted: false };
  }

  // Already below the healthy range: the app offers maintenance and says why,
  // rather than handing someone a deficit they should not be eating to.
  if (caveats.includes('LOW_BMI')) {
    notes.push(caveatMessage('LOW_BMI'));
    return { bmr, maintenance, suggested: maintenance, impliedWeeklyKg: 0, notes, adjusted: true };
  }

  let adjusted = false;
  let weekly = goal.desiredWeeklyLossKg;

  if (weekly > MAX_WEEKLY_LOSS_KG) {
    weekly = MAX_WEEKLY_LOSS_KG;
    adjusted = true;
    notes.push(
      'Capped at about 1 lb a week. Faster than that is mostly water and muscle, and it rarely stays off.'
    );
  }
  if (weekly < MIN_WEEKLY_LOSS_KG) weekly = MIN_WEEKLY_LOSS_KG;

  let deficit = (weekly * KCAL_PER_KG) / 7;
  const maxDeficit = maintenance * MAX_DEFICIT_FRACTION;
  if (deficit > maxDeficit) {
    deficit = maxDeficit;
    adjusted = true;
    notes.push('Trimmed so the deficit stays within a quarter of what you burn, which is the pace most people can actually hold.');
  }

  let suggested = Math.round(maintenance - deficit);

  const floor = FLOOR_KCAL[profile.metabolicSex ?? 'FEMALE'];
  if (suggested < floor) {
    suggested = floor;
    adjusted = true;
    notes.push(
      `Raised to ${floor} calories. Below that it is hard to get enough protein and micronutrients without supervision.`
    );
  }

  const impliedWeeklyKg = ((maintenance - suggested) * 7) / KCAL_PER_KG;
  notes.push('Never do this by not eating at all. Fasting is a separate choice, not a way to hit a calorie target.');

  return { bmr, maintenance, suggested, impliedWeeklyKg, notes, adjusted };
}

export type Feasibility = {
  /** Weeks the goal needs at the suggested pace. */
  weeksNeeded: number | null;
  /** Whether it fits inside the window the person named. */
  fitsTargetDate: boolean | null;
  /** Whether it fits inside a 90-day challenge. */
  fitsNinetyDays: boolean | null;
  message: string | null;
};

/**
 * Whether a weight goal is reachable in the time asked for, at a sustainable
 * pace. When it is not, the honest answer is a longer timeline — never a
 * smaller plate.
 */
export function assessFeasibility(
  currentWeightKg: number | null,
  goalWeightKg: number | null,
  weeklyLossKg: number,
  targetDate: Date | null,
  today = new Date()
): Feasibility {
  if (!currentWeightKg || !goalWeightKg || goalWeightKg >= currentWeightKg || weeklyLossKg <= 0) {
    return { weeksNeeded: null, fitsTargetDate: null, fitsNinetyDays: null, message: null };
  }

  const toLose = currentWeightKg - goalWeightKg;
  const weeksNeeded = Math.ceil(toLose / weeklyLossKg);
  const ninetyDayWeeks = Math.floor(90 / 7);
  const fitsNinetyDays = weeksNeeded <= ninetyDayWeeks;

  let fitsTargetDate: boolean | null = null;
  let message: string | null = null;

  if (targetDate) {
    const weeksAvailable = Math.floor((targetDate.getTime() - today.getTime()) / (7 * 86_400_000));
    fitsTargetDate = weeksAvailable >= weeksNeeded;
    if (!fitsTargetDate) {
      const realistic = new Date(today.getTime() + weeksNeeded * 7 * 86_400_000);
      message = `At a sustainable pace this takes about ${weeksNeeded} weeks, which lands around ${realistic.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })} rather than the date you picked. The app will not cut your calories further to make the earlier date — the longer timeline is the one that works.`;
    }
  }

  if (!message && !fitsNinetyDays) {
    message = `This is about ${weeksNeeded} weeks of steady progress, so it reaches past a 90-day challenge. That is completely fine: the challenge is 90 days of showing up, not the whole goal.`;
  }

  return { weeksNeeded, fitsTargetDate, fitsNinetyDays, message };
}

/**
 * A note when a goal weight sits below the range usually considered healthy
 * for someone's height.
 *
 * Deliberately not a diagnosis and not a block: the app states the range,
 * suggests a conversation with a doctor, and lets the person set whatever
 * goal they want. It only ever speaks up on the low side — there is no
 * message telling anyone they ought to weigh less.
 */
export function goalWeightNote(heightCm: number | null, goalWeightKg: number | null): string | null {
  if (!heightCm || !goalWeightKg || heightCm < 120) return null;
  const metres = heightCm / 100;
  const lowerHealthy = 18.5 * metres * metres;
  if (goalWeightKg >= lowerHealthy) return null;
  return 'That goal sits below the weight range usually considered healthy for your height. You can still set it, but it is worth talking through with a doctor first — and the app will not cut your calories further to chase it.';
}

/** Protein suggestions stay inside a band most people can actually eat. */
export const PROTEIN_BAND_G = { min: 60, max: 220 } as const;
/**
 * Water suggestions stop here. Past about four litres from drinks alone there
 * is no benefit to chase, and at the extreme there is real harm, so the app
 * will not suggest more however heavy someone is.
 */
export const WATER_BAND_ML = { min: 1800, max: 4000 } as const;

/**
 * Suggested protein: a gentle 1.6 g per kg, rounded to something memorable.
 *
 * Measured against goal weight when that is lower, because protein needs
 * track lean mass rather than total mass — 1.6 g/kg of a very high current
 * weight produces a number nobody can eat. Clamped to a sensible band at both
 * ends so the suggestion is never absurd in either direction.
 */
export function suggestProtein(weightKg: number | null, goalWeightKg: number | null = null): number | null {
  if (!weightKg) return null;
  const reference = goalWeightKg && goalWeightKg > 0 ? Math.min(weightKg, goalWeightKg) : weightKg;
  const raw = Math.round((reference * 1.6) / 5) * 5;
  return Math.min(PROTEIN_BAND_G.max, Math.max(PROTEIN_BAND_G.min, raw));
}

/**
 * Suggested water: ~35 mL per kg, measured against goal weight when that is
 * lower, and clamped to {@link WATER_BAND_ML}. This is a starting point, not a
 * quota — thirst, heat and activity matter more than the number.
 */
export function suggestWaterMl(weightKg: number | null, goalWeightKg: number | null = null): number {
  if (!weightKg) return 2500;
  const reference = goalWeightKg && goalWeightKg > 0 ? Math.min(weightKg, goalWeightKg) : weightKg;
  const raw = Math.round((reference * 35) / 100) * 100;
  return Math.min(WATER_BAND_ML.max, Math.max(WATER_BAND_ML.min, raw));
}
