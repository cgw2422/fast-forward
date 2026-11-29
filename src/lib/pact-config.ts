/**
 * The configuration behind a personal pact, and every word the app says
 * about it.
 *
 * A pact used to be "quitting soda with extra steps": the labels, the
 * recording buttons and the success rule were all written for consuming a
 * thing you wanted less of. Someone who picks social media and wants half an
 * hour a day was handed "Kept it" and "Had some" and a money-saved figure
 * they never asked for.
 *
 * So the pact is now a configuration, and everything else is derived from it:
 * what the button says, what counts as a good day, which statistics are even
 * worth showing. Adding a habit means adding a preset, not a special case.
 *
 * Pure — no database, no `server-only` — so the same rules run on the server,
 * in the browser and in the tests.
 */

/* ------------------------------------------------------------ goal types */

export type GoalType =
  /** Stop entirely. A good day is a zero. */
  | 'ABSTAIN'
  /** Keep it under a limit. A good day is at or below the target. */
  | 'REDUCE'
  /** Do more of something. A good day is at or above the target. */
  | 'BUILD';

export const GOAL_TYPES: { key: GoalType; label: string; hint: string; example: string }[] = [
  {
    key: 'ABSTAIN',
    label: 'Stop it completely',
    hint: 'A good day is a day you did not do it at all.',
    example: 'No soda · no smoking · no gambling',
  },
  {
    key: 'REDUCE',
    label: 'Cut it down',
    hint: 'A good day is a day you stayed within your limit.',
    example: '30 minutes of social media · one energy drink',
  },
  {
    key: 'BUILD',
    label: 'Build something good',
    hint: 'A good day is a day you reached your target.',
    example: 'Read 20 minutes · pray daily · three workouts a week',
  },
];

export type PactPeriod = 'DAY' | 'WEEK';

/* ----------------------------------------------------------------- units */

export type UnitKey =
  | 'MINUTES'
  | 'HOURS'
  | 'TIMES'
  | 'SERVINGS'
  | 'DRINKS'
  | 'ITEMS'
  | 'DOLLARS'
  | 'PAGES'
  | 'SESSIONS'
  | 'CIGARETTES'
  | 'DONE'
  | 'CUSTOM';

export type UnitSpec = {
  key: UnitKey;
  one: string;
  many: string;
  /** Shown beside an input, e.g. "min". */
  short: string;
  /** Sensible one-tap amounts for this unit. */
  quickAdd: number[];
  /** Whole numbers only, e.g. cigarettes; minutes allow halves. */
  integer: boolean;
  /** Money is written in front of the number. */
  prefix?: string;
};

export const UNITS: Record<UnitKey, UnitSpec> = {
  MINUTES: { key: 'MINUTES', one: 'minute', many: 'minutes', short: 'min', quickAdd: [5, 10, 15, 30], integer: true },
  HOURS: { key: 'HOURS', one: 'hour', many: 'hours', short: 'hr', quickAdd: [0.5, 1, 2], integer: false },
  TIMES: { key: 'TIMES', one: 'time', many: 'times', short: '×', quickAdd: [1, 2, 3], integer: true },
  SERVINGS: { key: 'SERVINGS', one: 'serving', many: 'servings', short: 'servings', quickAdd: [1, 2, 3], integer: false },
  DRINKS: { key: 'DRINKS', one: 'drink', many: 'drinks', short: 'drinks', quickAdd: [1, 2, 3], integer: true },
  ITEMS: { key: 'ITEMS', one: 'item', many: 'items', short: 'items', quickAdd: [1, 2, 3], integer: true },
  DOLLARS: { key: 'DOLLARS', one: 'dollar', many: 'dollars', short: '$', quickAdd: [5, 10, 20], integer: false, prefix: '$' },
  PAGES: { key: 'PAGES', one: 'page', many: 'pages', short: 'pages', quickAdd: [5, 10, 20], integer: true },
  SESSIONS: { key: 'SESSIONS', one: 'session', many: 'sessions', short: 'sessions', quickAdd: [1, 2], integer: true },
  CIGARETTES: { key: 'CIGARETTES', one: 'cigarette', many: 'cigarettes', short: 'cigs', quickAdd: [1, 2, 5], integer: true },
  // A habit with nothing to count: the day is either done or it is not.
  DONE: { key: 'DONE', one: 'day', many: 'days', short: '', quickAdd: [1], integer: true },
  CUSTOM: { key: 'CUSTOM', one: 'unit', many: 'units', short: '', quickAdd: [1, 2, 5], integer: false },
};

export const UNIT_CHOICES: UnitKey[] = [
  'MINUTES',
  'HOURS',
  'TIMES',
  'SERVINGS',
  'DRINKS',
  'ITEMS',
  'PAGES',
  'SESSIONS',
  'CIGARETTES',
  'DOLLARS',
  'DONE',
  'CUSTOM',
];

/* ------------------------------------------------------------ the config */

export type PactConfig = {
  /** What the pact is called, in the person's words: "No Soda". */
  name: string;
  /**
   * The habit itself, as a noun that reads inside a sentence: "soda",
   * "social media", "reading". Separate from the name so a pact called
   * "Less social media" does not produce "Log your less social media".
   * Falls back to the name when it is not set.
   */
  habitNoun?: string | null;
  goblinName: string;
  goalType: GoalType;
  unit: UnitKey;
  /** Only for CUSTOM: what one of them is called, e.g. "episodes". */
  unitLabel: string | null;
  /** The number to stay under, or reach. Null for a plain abstinence pact. */
  target: number | null;
  targetPeriod: PactPeriod;
  /** What they were doing before, for the reclaimed figure. */
  baseline: number | null;
  baselinePeriod: PactPeriod;
  costPerUnit: number | null;
  trackMoney: boolean;
};

/* ----------------------------------------------------------- vocabulary */

export type PactVocabulary = {
  /** "minute" / "minutes", honouring a custom label. */
  unitName: (amount: number) => string;
  /** "15 minutes", "$4", "3 drinks". */
  amount: (value: number) => string;
  /** The short form beside an input. */
  unitShort: string;
  /** "Log social media time" / "Record today" / "Log your reading". */
  recordPrompt: string;
  /** The primary button when nothing has happened: "Stayed clear today". */
  zeroButton: string | null;
  /** The button that opens the amount entry: "Log 15 minutes". */
  amountButton: string;
  /** The sentence describing the goal: "Up to 30 minutes a day". */
  targetSentence: string;
  /** What a good day is called, for the stats. */
  successWord: string;
  /** Suggested one-tap amounts. */
  quickAdd: number[];
  /** Whether to show money anywhere. */
  showMoney: boolean;
  /** Whether "remaining" makes sense (a ceiling), or "to go" (a target). */
  remainingWord: 'remaining' | 'to go' | null;
  /** True when more is better. */
  countsUp: boolean;
  /** True when the only meaningful amount is zero. */
  zeroOnly: boolean;
  /** "today" or "this week" — the period the running total covers. */
  periodNoun: 'today' | 'this week';
  /** True when there is nothing to count: the day is done or it is not. */
  yesNo: boolean;
};

function pluralise(amount: number, one: string, many: string): string {
  return Math.abs(amount) === 1 ? one : many;
}

function trimNumber(value: number): string {
  return Number.isInteger(value) ? String(value) : String(Number(value.toFixed(2)));
}

/** Everything the interface says about one pact, derived from its config. */
export function vocabularyFor(config: PactConfig): PactVocabulary {
  const spec = UNITS[config.unit] ?? UNITS.CUSTOM;
  const customOne = config.unitLabel?.trim();
  const one = customOne || spec.one;
  const many = customOne ? pluraliseCustom(customOne) : spec.many;

  const unitName = (amount: number) => pluralise(amount, one, many);
  const amount = (value: number) => {
    if (config.unit === 'DONE') return value > 0 ? 'done' : 'not yet';
    const number = trimNumber(value);
    return spec.prefix ? `${spec.prefix}${number}` : `${number} ${unitName(value)}`;
  };

  const periodWord = config.targetPeriod === 'WEEK' ? 'a week' : 'a day';
  const periodNoun: 'today' | 'this week' = config.targetPeriod === 'WEEK' ? 'this week' : 'today';
  const lowerName = (config.habitNoun?.trim() || config.name.trim()).toLowerCase();

  const showMoney = config.trackMoney && (config.costPerUnit ?? 0) > 0;

  if (config.goalType === 'ABSTAIN') {
    return {
      unitName,
      amount,
      unitShort: spec.short,
      recordPrompt: `How did ${lowerName} go today?`,
      zeroButton: `Stayed clear of ${lowerName}`,
      amountButton: config.unit === 'DONE' ? 'It happened today' : `Had some ${lowerName}`,
      targetSentence: `No ${lowerName} at all`,
      successWord: 'clear',
      quickAdd: spec.quickAdd,
      showMoney,
      remainingWord: null,
      countsUp: false,
      zeroOnly: true,
      periodNoun,
      yesNo: config.unit === 'DONE',
    };
  }

  if (config.goalType === 'BUILD') {
    const target = config.target ?? 0;
    return {
      unitName,
      amount,
      unitShort: spec.short,
      recordPrompt: config.unit === 'DONE' ? `Did you ${lowerName} today?` : `Log your ${lowerName}`,
      zeroButton: config.unit === 'DONE' ? `Did it today` : null,
      amountButton: config.unit === 'DONE' ? 'Did it today' : `Add ${unitName(2)}`,
      targetSentence:
        config.unit === 'DONE'
          ? `Every ${config.targetPeriod === 'WEEK' ? 'week' : 'day'}`
          : `At least ${amount(target)} ${periodWord}`,
      successWord: 'on target',
      quickAdd: spec.quickAdd,
      showMoney: false,
      remainingWord: 'to go',
      countsUp: true,
      zeroOnly: false,
      periodNoun,
      yesNo: config.unit === 'DONE',
    };
  }

  const target = config.target ?? 0;
  return {
    unitName,
    amount,
    unitShort: spec.short,
    recordPrompt: `Log your ${lowerName}`,
    zeroButton: config.unit === 'DONE' ? null : `None ${periodNoun}`,
    amountButton: `Add ${unitName(2)}`,
    targetSentence: `Up to ${amount(target)} ${periodWord}`,
    successWord: 'within limit',
    quickAdd: spec.quickAdd,
    showMoney,
    remainingWord: 'remaining',
    countsUp: false,
    zeroOnly: false,
    periodNoun,
    yesNo: config.unit === 'DONE',
  };
}

/**
 * A plural for a unit somebody typed. People usually type the plural already
 * ("chapters", "laps"), so a word that is already plural is left alone rather
 * than becoming "chapterses".
 */
function pluraliseCustom(word: string): string {
  const trimmed = word.trim();
  if (/(ss|us|is)$/i.test(trimmed)) return `${trimmed}es`;
  if (/s$/i.test(trimmed)) return trimmed;
  if (/(x|z|ch|sh)$/i.test(trimmed)) return `${trimmed}es`;
  if (/[^aeiou]y$/i.test(trimmed)) return `${trimmed.slice(0, -1)}ies`;
  return `${trimmed}s`;
}

/* --------------------------------------------------------- day outcomes */

export type DayOutcome =
  /** Recorded, and it met the pact. */
  | 'SUCCESS'
  /** Recorded, and it went past a limit. */
  | 'OVER'
  /** Recorded, but short of a target that is still reachable later. */
  | 'SHORT'
  /** Today, with something logged but the day not finished. */
  | 'IN_PROGRESS'
  /** Nothing recorded. Explicitly not a success and not a failure. */
  | 'UNRECORDED';

export type DayInput = {
  date: string;
  /** Null when nothing was recorded for the day at all. */
  amount: number | null;
};

/**
 * What a single day amounts to.
 *
 * The distinction that matters: a day nobody recorded is UNRECORDED, never
 * SUCCESS. Counting silence as success is how a streak quietly becomes a lie.
 * Today is judged gently — a build target you have not reached yet is still
 * reachable until the day is over.
 */
export function outcomeFor(
  config: PactConfig,
  day: DayInput,
  options: { isToday?: boolean } = {}
): DayOutcome {
  if (day.amount === null) {
    // Today with nothing logged is simply not finished yet.
    return options.isToday ? 'IN_PROGRESS' : 'UNRECORDED';
  }

  if (config.goalType === 'ABSTAIN') {
    return day.amount <= 0 ? 'SUCCESS' : 'OVER';
  }

  const target = config.target ?? 0;

  if (config.goalType === 'BUILD') {
    if (day.amount >= target) return 'SUCCESS';
    // Short of the target, but the day is not over.
    return options.isToday ? 'IN_PROGRESS' : 'SHORT';
  }

  // REDUCE: at or under the limit is a good day, whatever time it is.
  if (day.amount <= target) return options.isToday ? 'SUCCESS' : 'SUCCESS';
  return 'OVER';
}

/** Only SUCCESS counts. Everything else, including silence, does not. */
export function isGoodDay(outcome: DayOutcome): boolean {
  return outcome === 'SUCCESS';
}

/* ---------------------------------------------------------- the ceiling */

export type DayProgress = {
  used: number;
  target: number | null;
  /** 0–1 against the target; capped so a ring never wraps. */
  fraction: number;
  /** How much is left under a ceiling, or still needed for a target. */
  remaining: number | null;
  outcome: DayOutcome;
};

export function progressFor(
  config: PactConfig,
  amount: number | null,
  options: { isToday?: boolean } = {}
): DayProgress {
  const used = amount ?? 0;
  const target = config.goalType === 'ABSTAIN' ? 0 : (config.target ?? null);
  const outcome = outcomeFor(config, { date: '', amount }, options);

  if (target === null || target <= 0) {
    return { used, target, fraction: used > 0 ? 1 : 0, remaining: null, outcome };
  }

  return {
    used,
    target,
    fraction: Math.max(0, Math.min(1, used / target)),
    remaining: Math.max(0, target - used),
    outcome,
  };
}

/* -------------------------------------------------------------- presets */

export type PactPreset = {
  key: string;
  label: string;
  goblinName: string;
  goblinStyle: string;
  icon: string;
  goalType: GoalType;
  unit: UnitKey;
  target: number | null;
  targetPeriod: PactPeriod;
  trackMoney: boolean;
  /** A typical price, only as a starting suggestion. */
  costPerUnit: number | null;
};

/**
 * Starting points, not categories. Every field is editable afterwards, and
 * "Something else" exists so nobody has to pick the nearest wrong one.
 */
export const PACT_PRESETS: PactPreset[] = [
  { key: 'SODA', icon: '🥤', label: 'Soda', goblinName: 'The Fizz Goblin', goblinStyle: 'CUP', goalType: 'ABSTAIN', unit: 'DRINKS', target: null, targetPeriod: 'DAY', trackMoney: true, costPerUnit: 2 },
  { key: 'ENERGY_DRINKS', icon: '⚡', label: 'Energy drinks', goblinName: 'The Buzz Goblin', goblinStyle: 'CAN', goalType: 'REDUCE', unit: 'DRINKS', target: 1, targetPeriod: 'DAY', trackMoney: true, costPerUnit: 3.5 },
  { key: 'SOCIAL_MEDIA', icon: '📱', label: 'Social media', goblinName: 'The Scroll Goblin', goblinStyle: 'PHONE', goalType: 'REDUCE', unit: 'MINUTES', target: 30, targetPeriod: 'DAY', trackMoney: false, costPerUnit: null },
  { key: 'GAMING', icon: '🎮', label: 'Gaming', goblinName: 'The Respawn Goblin', goblinStyle: 'PHONE', goalType: 'REDUCE', unit: 'HOURS', target: 2, targetPeriod: 'DAY', trackMoney: false, costPerUnit: null },
  { key: 'TV', icon: '📺', label: 'Television', goblinName: 'The Binge Goblin', goblinStyle: 'PHONE', goalType: 'REDUCE', unit: 'HOURS', target: 1, targetPeriod: 'DAY', trackMoney: false, costPerUnit: null },
  { key: 'SMOKING', icon: '🚬', label: 'Smoking', goblinName: 'The Smoke Goblin', goblinStyle: 'CUP', goalType: 'ABSTAIN', unit: 'CIGARETTES', target: null, targetPeriod: 'DAY', trackMoney: true, costPerUnit: 0.6 },
  { key: 'VAPING', icon: '💨', label: 'Vaping', goblinName: 'The Vapour Goblin', goblinStyle: 'CUP', goalType: 'ABSTAIN', unit: 'TIMES', target: null, targetPeriod: 'DAY', trackMoney: false, costPerUnit: null },
  { key: 'ALCOHOL', icon: '🍺', label: 'Alcohol', goblinName: 'The Nightcap Goblin', goblinStyle: 'CUP', goalType: 'REDUCE', unit: 'DRINKS', target: 1, targetPeriod: 'WEEK', trackMoney: true, costPerUnit: 7 },
  { key: 'GAMBLING', icon: '🎲', label: 'Gambling', goblinName: 'The Odds Goblin', goblinStyle: 'CUP', goalType: 'ABSTAIN', unit: 'DOLLARS', target: null, targetPeriod: 'DAY', trackMoney: true, costPerUnit: 1 },
  { key: 'FAST_FOOD', icon: '🍔', label: 'Fast food', goblinName: 'The Drive-Thru Goblin', goblinStyle: 'CUP', goalType: 'REDUCE', unit: 'TIMES', target: 1, targetPeriod: 'WEEK', trackMoney: true, costPerUnit: 12 },
  { key: 'READING', icon: '📖', label: 'Reading', goblinName: 'The Someday Goblin', goblinStyle: 'PHONE', goalType: 'BUILD', unit: 'MINUTES', target: 20, targetPeriod: 'DAY', trackMoney: false, costPerUnit: null },
  { key: 'PRAYER', icon: '🙏', label: 'Prayer', goblinName: 'The Rush Goblin', goblinStyle: 'PHONE', goalType: 'BUILD', unit: 'DONE', target: 1, targetPeriod: 'DAY', trackMoney: false, costPerUnit: null },
  { key: 'SCRIPTURE', icon: '📜', label: 'Scripture', goblinName: 'The Later Goblin', goblinStyle: 'PHONE', goalType: 'BUILD', unit: 'MINUTES', target: 15, targetPeriod: 'DAY', trackMoney: false, costPerUnit: null },
  { key: 'EXERCISE', icon: '🏃', label: 'Exercise', goblinName: 'The Couch Goblin', goblinStyle: 'PHONE', goalType: 'BUILD', unit: 'SESSIONS', target: 3, targetPeriod: 'WEEK', trackMoney: false, costPerUnit: null },
  { key: 'FAMILY_TIME', icon: '👨‍👩‍👧', label: 'Time with family', goblinName: 'The Busy Goblin', goblinStyle: 'PHONE', goalType: 'BUILD', unit: 'MINUTES', target: 30, targetPeriod: 'DAY', trackMoney: false, costPerUnit: null },
  { key: 'CANDY', icon: '🍬', label: 'Candy and sweets', goblinName: 'The Sugar Goblin', goblinStyle: 'CANDY', goalType: 'ABSTAIN', unit: 'SERVINGS', target: null, targetPeriod: 'DAY', trackMoney: true, costPerUnit: 2 },
  { key: 'JUNK_FOOD', icon: '🍟', label: 'Junk food', goblinName: 'The Snack Goblin', goblinStyle: 'BAG', goalType: 'REDUCE', unit: 'SERVINGS', target: 1, targetPeriod: 'DAY', trackMoney: true, costPerUnit: 3 },
  { key: 'LATE_NIGHT', icon: '🌙', label: 'Late-night snacking', goblinName: 'The Midnight Goblin', goblinStyle: 'MOON', goalType: 'ABSTAIN', unit: 'TIMES', target: null, targetPeriod: 'DAY', trackMoney: false, costPerUnit: null },
  { key: 'MINDLESS_SNACKING', icon: '🍿', label: 'Mindless snacking', goblinName: 'The Autopilot Goblin', goblinStyle: 'BAG', goalType: 'ABSTAIN', unit: 'TIMES', target: null, targetPeriod: 'DAY', trackMoney: false, costPerUnit: null },
  { key: 'CAFFEINE', icon: '☕', label: 'Excessive caffeine', goblinName: 'The Jitter Goblin', goblinStyle: 'MUG', goalType: 'REDUCE', unit: 'DRINKS', target: 2, targetPeriod: 'DAY', trackMoney: true, costPerUnit: 3 },
  { key: 'CUSTOM', icon: '👾', label: 'Something else', goblinName: 'My Goblin', goblinStyle: 'CUP', goalType: 'ABSTAIN', unit: 'TIMES', target: null, targetPeriod: 'DAY', trackMoney: false, costPerUnit: null },
];

/**
 * The habit as a noun fit for a sentence. A preset knows its own; a custom
 * pact has only its name, so the leading "no" or "less" comes off.
 */
export function habitNounFor(habitKey: string, name: string): string {
  const preset = PACT_PRESETS.find((p) => p.key === habitKey);
  if (preset && preset.key !== 'CUSTOM') return preset.label;
  return name.trim().replace(/^(no|less|fewer|more|quit|stop)\s+/i, '') || name.trim();
}

export function presetFor(key: string): PactPreset {
  return PACT_PRESETS.find((preset) => preset.key === key) ?? (PACT_PRESETS[PACT_PRESETS.length - 1] as PactPreset);
}
