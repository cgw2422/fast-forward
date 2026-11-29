/**
 * Pact maths: streaks, savings and milestones.
 *
 * Pure functions with no database and no `server-only`, so the same numbers
 * run on the server, in the dashboard and in the unit tests.
 *
 * The guiding rule for savings: only days the person actually recorded can
 * produce a saving. A missing day is not a win, it is a day we know nothing
 * about, and counting it would quietly inflate the figure.
 */

export type PactPeriod = 'DAY' | 'WEEK' | 'MONTH';
/** ELIMINATE is the stored name for abstinence; BUILD arrived with the
 *  configuration-driven rewrite. See pact-config.ts for the modern view. */
export type PactMode = 'ELIMINATE' | 'REDUCE' | 'BUILD';
export type PactDayStatus = 'CLEAN' | 'WITHIN_LIMIT' | 'SLIP';

const PERIOD_DAYS: Record<PactPeriod, number> = { DAY: 1, WEEK: 7, MONTH: 30 };

/** The baseline expressed per day, whatever period it was entered in. */
export function perDay(amount: number | null | undefined, period: PactPeriod): number {
  if (!amount || amount <= 0) return 0;
  return amount / PERIOD_DAYS[period];
}

export type RecordedDay = {
  /** ISO yyyy-mm-dd. */
  date: string;
  status: PactDayStatus;
  itemsConsumed: number;
  /** Snapshotted when the day was recorded, so later edits do not rewrite it. */
  baselinePerDay: number;
  costPerItem: number;
};

export type Savings = {
  /** Items the baseline says would have happened, minus what actually did. */
  itemsAvoided: number;
  savedTotal: number;
  savedToday: number;
  savedThisWeek: number;
  savedThisMonth: number;
  /** Days that have a record at all — the basis for every figure above. */
  daysRecorded: number;
};

function avoidedOn(day: RecordedDay): number {
  // Consuming more than the baseline does not create a negative saving; it
  // just means nothing was saved that day.
  return Math.max(0, day.baselinePerDay - day.itemsConsumed);
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Everything saved so far, from recorded days only.
 *
 * `today`, `weekStart` and `monthStart` are ISO day keys so the caller owns
 * the timezone decision; this function never asks what day it is.
 */
export function computeSavings(
  days: RecordedDay[],
  today: string,
  weekStart: string,
  monthStart: string
): Savings {
  let itemsAvoided = 0;
  let savedTotal = 0;
  let savedToday = 0;
  let savedThisWeek = 0;
  let savedThisMonth = 0;

  for (const day of days) {
    const avoided = avoidedOn(day);
    const money = avoided * day.costPerItem;
    itemsAvoided += avoided;
    savedTotal += money;
    if (day.date === today) savedToday += money;
    if (day.date >= weekStart) savedThisWeek += money;
    if (day.date >= monthStart) savedThisMonth += money;
  }

  return {
    itemsAvoided: round2(itemsAvoided),
    savedTotal: round2(savedTotal),
    savedToday: round2(savedToday),
    savedThisWeek: round2(savedThisWeek),
    savedThisMonth: round2(savedThisMonth),
    daysRecorded: days.length,
  };
}

export type Projection = {
  perDay: number;
  perWeek: number;
  days30: number;
  days60: number;
  days90: number;
  perYear: number;
};

/**
 * What the current plan would save if it holds. Explicitly a forecast: it
 * assumes every future day goes to plan, which is why it is never mixed in
 * with the figure for days actually recorded.
 */
export function projectSavings(
  baselineAmount: number | null | undefined,
  baselinePeriod: PactPeriod,
  costPerItem: number | null | undefined,
  mode: PactMode,
  limitAmount?: number | null,
  limitPeriod: PactPeriod = 'DAY'
): Projection {
  const baseline = perDay(baselineAmount, baselinePeriod);
  // Building a habit saves nothing by definition, so the forecast is zero.
  if (mode === 'BUILD') {
    return { perDay: 0, perWeek: 0, days30: 0, days60: 0, days90: 0, perYear: 0 };
  }
  const allowed = mode === 'REDUCE' ? perDay(limitAmount, limitPeriod) : 0;
  const avoidedPerDay = Math.max(0, baseline - allowed);
  const daily = avoidedPerDay * (costPerItem ?? 0);

  return {
    perDay: round2(daily),
    perWeek: round2(daily * 7),
    days30: round2(daily * 30),
    days60: round2(daily * 60),
    days90: round2(daily * 90),
    perYear: round2(daily * 365),
  };
}

/**
 * Combined savings across several pacts, without double counting.
 *
 * Two pacts on the same habit — "soda" and "junk food" for someone who counts
 * soda as junk food — would otherwise add the same avoided purchase twice.
 * Within a habit only the largest figure counts; across habits they sum.
 */
export function combineSavings(
  pacts: { habitKey: string; savings: Savings }[]
): { savedTotal: number; itemsAvoided: number; overlapping: boolean } {
  const byHabit = new Map<string, { saved: number; items: number }>();
  let overlapping = false;

  for (const pact of pacts) {
    const existing = byHabit.get(pact.habitKey);
    if (existing) {
      overlapping = true;
      existing.saved = Math.max(existing.saved, pact.savings.savedTotal);
      existing.items = Math.max(existing.items, pact.savings.itemsAvoided);
    } else {
      byHabit.set(pact.habitKey, {
        saved: pact.savings.savedTotal,
        items: pact.savings.itemsAvoided,
      });
    }
  }

  let savedTotal = 0;
  let itemsAvoided = 0;
  for (const entry of byHabit.values()) {
    savedTotal += entry.saved;
    itemsAvoided += entry.items;
  }

  return { savedTotal: round2(savedTotal), itemsAvoided: round2(itemsAvoided), overlapping };
}

/* ------------------------------------------------------------- streaks */

export type StreakSummary = {
  currentStreak: number;
  longestStreak: number;
  successfulDays: number;
  daysSinceStart: number;
};

function daysBetweenKeys(from: string, to: string): number {
  const a = Date.parse(`${from}T00:00:00.000Z`);
  const b = Date.parse(`${to}T00:00:00.000Z`);
  return Math.round((b - a) / 86_400_000);
}

/**
 * A day counts towards a streak when it was recorded and kept. A slip ends
 * the run; a day with no record simply does not extend it, which is why the
 * current streak is measured from the streak anchor rather than inferred.
 */
export function summariseStreak(
  days: RecordedDay[],
  startDate: string,
  streakStart: string,
  today: string,
  storedLongest = 0
): StreakSummary {
  const kept = days.filter((d) => d.status !== 'SLIP');
  const successfulDays = kept.length;

  const currentStreak = Math.max(0, daysBetweenKeys(streakStart, today) + 1);

  // Walk the recorded days in order to find the best unbroken run.
  const sorted = [...days].sort((a, b) => a.date.localeCompare(b.date));
  let best = 0;
  let run = 0;
  let previous: string | null = null;
  for (const day of sorted) {
    if (day.status === 'SLIP') {
      run = 0;
      previous = day.date;
      continue;
    }
    run = previous !== null && daysBetweenKeys(previous, day.date) === 1 ? run + 1 : 1;
    best = Math.max(best, run);
    previous = day.date;
  }

  return {
    currentStreak,
    longestStreak: Math.max(storedLongest, best, currentStreak),
    successfulDays,
    daysSinceStart: Math.max(0, daysBetweenKeys(startDate, today) + 1),
  };
}

/* ---------------------------------------------------------- milestones */

export type MilestoneKind = 'STREAK' | 'CUMULATIVE' | 'MONEY' | 'ITEMS' | 'PERSONAL';

export type MilestoneDefinition = {
  key: string;
  kind: MilestoneKind;
  threshold: number;
  label: string;
  message: string;
};

/** Consecutive days kept. These reset with the streak but stay earned. */
export const STREAK_MILESTONES: MilestoneDefinition[] = [
  { key: 'streak_1', kind: 'STREAK', threshold: 1, label: 'First Victory', message: 'Day one is the hardest one to start. You started.' },
  { key: 'streak_3', kind: 'STREAK', threshold: 3, label: 'Building Momentum', message: 'Three days. It is becoming a decision you already made.' },
  { key: 'streak_7', kind: 'STREAK', threshold: 7, label: 'One Week Strong', message: 'A full week. That is long enough to notice the difference.' },
  { key: 'streak_14', kind: 'STREAK', threshold: 14, label: 'Two Weeks Strong', message: 'Two weeks in. The goblin is getting quieter.' },
  { key: 'streak_30', kind: 'STREAK', threshold: 30, label: 'One Month Strong', message: 'A month. This is who you are now, not what you are trying.' },
  { key: 'streak_60', kind: 'STREAK', threshold: 60, label: 'Two Months Strong', message: 'Sixty days of keeping your word to yourself.' },
  { key: 'streak_90', kind: 'STREAK', threshold: 90, label: 'Pact Conquered', message: 'Ninety days. You did the thing you said you would do.' },
  { key: 'streak_180', kind: 'STREAK', threshold: 180, label: 'Half a Year Strong', message: 'Half a year. Most people never get a week.' },
  { key: 'streak_365', kind: 'STREAK', threshold: 365, label: 'One Year Strong', message: 'A full year. The goblin does not live here any more.' },
];

/** Total days kept, slips and all. Progress that a reset cannot take away. */
export const CUMULATIVE_MILESTONES: MilestoneDefinition[] = [
  { key: 'total_10', kind: 'CUMULATIVE', threshold: 10, label: '10 Good Days', message: 'Ten days kept, whatever happened in between.' },
  { key: 'total_30', kind: 'CUMULATIVE', threshold: 30, label: '30 Good Days', message: 'Thirty days kept in total. The slips did not erase those.' },
  { key: 'total_100', kind: 'CUMULATIVE', threshold: 100, label: '100 Good Days', message: 'One hundred days kept. That is a serious total.' },
  { key: 'total_250', kind: 'CUMULATIVE', threshold: 250, label: '250 Good Days', message: 'Two hundred and fifty. Consistency, not perfection.' },
];

export const MONEY_MILESTONES: MilestoneDefinition[] = [
  10, 25, 50, 100, 250, 500, 1000, 2500, 5000,
].map((amount) => ({
  key: `money_${amount}`,
  kind: 'MONEY' as const,
  threshold: amount,
  label: `$${amount.toLocaleString('en-US')} Saved`,
  message: `An estimated $${amount.toLocaleString('en-US')} still in your pocket.`,
}));

export const ITEM_MILESTONES: MilestoneDefinition[] = [
  10, 25, 50, 100, 250, 500, 1000,
].map((count) => ({
  key: `items_${count}`,
  kind: 'ITEMS' as const,
  threshold: count,
  label: `${count.toLocaleString('en-US')} Avoided`,
  message: `${count.toLocaleString('en-US')} you decided against, one at a time.`,
}));

/**
 * Milestones someone set for themselves, in days. Judged exactly like the
 * built-in streak ones so "my 45 days" means the same thing as "30 days".
 */
export function personalMilestones(days: number[]): MilestoneDefinition[] {
  return [...new Set(days)]
    .filter((day) => Number.isFinite(day) && day > 0)
    .sort((a, b) => a - b)
    .map((day) => ({
      key: `personal_${day}`,
      kind: 'PERSONAL' as const,
      threshold: day,
      label: `${day.toLocaleString('en-US')} Days`,
      message: `${day.toLocaleString('en-US')} days — the one you said you were aiming for.`,
    }));
}

export const ALL_MILESTONES: MilestoneDefinition[] = [
  ...STREAK_MILESTONES,
  ...CUMULATIVE_MILESTONES,
  ...MONEY_MILESTONES,
  ...ITEM_MILESTONES,
];

/**
 * How to judge one pact's milestones. Passing a plain boolean is the old
 * money-only behaviour and still works.
 */
export type MilestoneOptions = {
  trackMoney: boolean;
  /** Building a habit is not "avoiding" anything, so those badges are skipped. */
  goalType?: 'ABSTAIN' | 'REDUCE' | 'BUILD';
  /** Day counts this person chose themselves. */
  personalDays?: number[];
  /**
   * How to word an amount badge in this pact's unit, so a time limit earns
   * "75 minutes reclaimed" rather than a bare "75 Avoided".
   */
  amountLabel?: (count: number) => { label: string; message: string };
};

function readOptions(options: boolean | MilestoneOptions) {
  const base =
    typeof options === 'boolean' ? { trackMoney: options } : options;
  return {
    trackMoney: base.trackMoney,
    goalType: base.goalType ?? ('ABSTAIN' as const),
    personalDays: base.personalDays ?? [],
    amountLabel: base.amountLabel,
  };
}

/**
 * The amount badges, worded in the pact's own unit when a formatter is given
 * and left as they were for the pacts that earned them before.
 */
function amountMilestones(
  amountLabel?: (count: number) => { label: string; message: string }
): MilestoneDefinition[] {
  if (!amountLabel) return ITEM_MILESTONES;
  return ITEM_MILESTONES.map((milestone) => ({
    ...milestone,
    ...amountLabel(milestone.threshold),
  }));
}

export type MilestoneProgress = {
  definition: MilestoneDefinition;
  current: number;
  remaining: number;
  fraction: number;
};

/**
 * Which milestones a pact has reached. Money and item milestones are only
 * considered when the pact actually tracks money, so a habit with no price
 * tag never shows a dollar badge it cannot earn.
 */
export function earnedMilestones(
  summary: StreakSummary,
  savings: Savings,
  options: boolean | MilestoneOptions
): MilestoneDefinition[] {
  const { trackMoney, goalType, personalDays, amountLabel } = readOptions(options);
  const earned: MilestoneDefinition[] = [];
  for (const milestone of [...STREAK_MILESTONES, ...personalMilestones(personalDays)]) {
    if (summary.longestStreak >= milestone.threshold) earned.push(milestone);
  }
  for (const milestone of CUMULATIVE_MILESTONES) {
    if (summary.successfulDays >= milestone.threshold) earned.push(milestone);
  }
  if (trackMoney) {
    for (const milestone of MONEY_MILESTONES) {
      if (savings.savedTotal >= milestone.threshold) earned.push(milestone);
    }
  }
  // "Avoided" only means something when there is something you are not doing.
  if (goalType !== 'BUILD') {
    for (const milestone of amountMilestones(amountLabel)) {
      if (savings.itemsAvoided >= milestone.threshold) earned.push(milestone);
    }
  }
  return earned;
}

/** The next thing to aim at, and how close it is. */
export function nextMilestone(
  summary: StreakSummary,
  savings: Savings,
  options: boolean | MilestoneOptions
): MilestoneProgress | null {
  const { trackMoney, goalType, personalDays, amountLabel } = readOptions(options);
  const candidates: { definition: MilestoneDefinition; current: number }[] = [];

  const streakLadder = [...STREAK_MILESTONES, ...personalMilestones(personalDays)].sort(
    (a, b) => a.threshold - b.threshold
  );
  const nextStreak = streakLadder.find((m) => summary.currentStreak < m.threshold);
  if (nextStreak) candidates.push({ definition: nextStreak, current: summary.currentStreak });

  if (trackMoney) {
    const nextMoney = MONEY_MILESTONES.find((m) => savings.savedTotal < m.threshold);
    if (nextMoney) candidates.push({ definition: nextMoney, current: savings.savedTotal });
  }
  if (goalType !== 'BUILD') {
    const nextItems = amountMilestones(amountLabel).find((m) => savings.itemsAvoided < m.threshold);
    if (nextItems) candidates.push({ definition: nextItems, current: savings.itemsAvoided });
  }

  if (candidates.length === 0) return null;

  // Whichever is closest as a share of the way there.
  const best = candidates.reduce((closest, candidate) => {
    const a = candidate.current / candidate.definition.threshold;
    const b = closest.current / closest.definition.threshold;
    return a > b ? candidate : closest;
  });

  return {
    definition: best.definition,
    current: round2(best.current),
    remaining: round2(Math.max(0, best.definition.threshold - best.current)),
    fraction: Math.min(1, best.current / best.definition.threshold),
  };
}

/* ------------------------------------------------------ goblin stages */

export type GoblinStage = {
  level: number;
  name: string;
  mood: 'smug' | 'angry' | 'defeated';
  /** Days of the current streak needed to reach this stage. */
  atDays: number;
  blurb: string;
};

/**
 * The goblin shrinks as the streak grows. It never mocks a setback: the worst
 * it does is return to being smug, which is where everyone starts.
 */
export const GOBLIN_STAGES: GoblinStage[] = [
  { level: 0, name: 'Smug', mood: 'smug', atDays: 0, blurb: 'It thinks you will be back by Friday.' },
  { level: 1, name: 'Rattled', mood: 'angry', atDays: 3, blurb: 'Three days in and it has started shouting.' },
  { level: 2, name: 'Furious', mood: 'angry', atDays: 7, blurb: 'A week. It is furious, which is a good sign.' },
  { level: 3, name: 'Fading', mood: 'defeated', atDays: 30, blurb: 'A month on and it is running out of arguments.' },
  { level: 4, name: 'Beaten', mood: 'defeated', atDays: 90, blurb: 'Ninety days. It barely bothers to show up.' },
];

export function goblinStage(currentStreak: number): GoblinStage {
  let stage = GOBLIN_STAGES[0]!;
  for (const candidate of GOBLIN_STAGES) {
    if (currentStreak >= candidate.atDays) stage = candidate;
  }
  return stage;
}

export function unlockedStages(longestStreak: number): GoblinStage[] {
  return GOBLIN_STAGES.filter((stage) => longestStreak >= stage.atDays);
}
