/**
 * Habits that tick themselves when you log the thing they describe.
 *
 * "Log morning weight" should not need a second tap after you have already
 * stepped on the scale. A habit names the activity that completes it, and the
 * logging endpoints call into here.
 *
 * Two rules keep this honest:
 *
 *  - **An automatic tick is marked as automatic.** Deleting the weigh-in
 *    withdraws it. A tick someone made by hand is their own statement and is
 *    never withdrawn by the app.
 *  - **It never un-ticks something that still has a reason to be ticked.**
 *    Deleting one of three glasses of water does not undo the water vote.
 *
 * Pure: the database work lives in habit-sync.ts, so the matching rules below
 * can be tested on their own.
 */

export type AutoSource =
  | 'WEIGHT'
  | 'WATER'
  | 'FOOD'
  | 'WALK'
  | 'STEPS'
  | 'WORKOUT'
  | 'PACT'
  | 'CHECKIN'
  | 'ELECTROLYTES'
  | 'FAST'
  | 'PHOTO';

export const AUTO_SOURCES: { key: AutoSource; label: string; hint: string }[] = [
  { key: 'WEIGHT', label: 'Logging a weigh-in', hint: 'Ticks when you record your weight' },
  { key: 'WATER', label: 'Logging water', hint: 'Ticks on your first drink of the day' },
  { key: 'FOOD', label: 'Logging food', hint: 'Ticks when you log anything you ate' },
  { key: 'WALK', label: 'Logging a walk', hint: 'Ticks when you record minutes moving' },
  { key: 'STEPS', label: 'Recording steps', hint: 'Ticks when you record a step count' },
  { key: 'WORKOUT', label: 'Logging a workout', hint: 'Ticks when you finish a workout' },
  { key: 'PACT', label: 'Recording a pact day', hint: 'Ticks when you keep a pact for the day' },
  { key: 'CHECKIN', label: 'Writing a check-in', hint: 'Ticks when you fill in the daily check-in' },
  { key: 'ELECTROLYTES', label: 'Logging electrolytes', hint: 'Ticks on your first serving' },
  { key: 'FAST', label: 'Finishing a fast', hint: 'Ticks when you end a fast' },
  { key: 'PHOTO', label: 'Taking a progress photo', hint: 'Ticks when you add a photo' },
];

const KEYS = new Set<string>(AUTO_SOURCES.map((source) => source.key));

export function isAutoSource(value: unknown): value is AutoSource {
  return typeof value === 'string' && KEYS.has(value);
}

/* ------------------------------------------------------------- guessing */

/**
 * Words that give a habit away, longest phrase first so "morning weight"
 * beats "weight". Used to offer a sensible default when a habit is created,
 * never to override a choice the person has made.
 */
const HINTS: { source: AutoSource; patterns: RegExp[] }[] = [
  { source: 'WEIGHT', patterns: [/\bweigh[- ]?in\b/i, /\bmorning weight\b/i, /\bweight\b/i, /\bscale\b/i] },
  { source: 'WATER', patterns: [/\bfirst water\b/i, /\bdrink water\b/i, /\bhydrat/i, /\bwater\b/i] },
  { source: 'FOOD', patterns: [/\blog (?:my )?(?:food|meals?|calories)\b/i, /\btrack (?:my )?(?:food|calories|macros)\b/i] },
  { source: 'WALK', patterns: [/\b\d+[- ]minute walk\b/i, /\bgo for a walk\b/i, /\bwalk\b/i, /\bsteps outside\b/i] },
  { source: 'STEPS', patterns: [/\bstep count\b/i, /\b\d{3,}\s*steps\b/i, /\bsteps\b/i] },
  { source: 'WORKOUT', patterns: [/\bworkout\b/i, /\blift\b/i, /\bgym\b/i, /\bexercise\b/i, /\btrain\b/i] },
  // Kept for the habits people already have; their own pact names are
  // matched ahead of these, so nothing here assumes a particular habit.
  { source: 'PACT', patterns: [/\bno (?:pop|soda|energy drinks?)\b/i, /\bpact\b/i, /\bgoblin\b/i] },
  { source: 'CHECKIN', patterns: [/\bcheck[- ]?in\b/i, /\bjournal\b/i, /\breflect\b/i] },
  { source: 'ELECTROLYTES', patterns: [/\belectrolyte/i, /\bsalt\b/i] },
  { source: 'FAST', patterns: [/\bfast(?:ing)?\b/i, /\beating window\b/i] },
  { source: 'PHOTO', patterns: [/\bprogress photo\b/i, /\bphoto\b/i, /\bpicture\b/i] },
];

/**
 * Suggests the activity a habit's wording describes, or null when nothing
 * fits. Deliberately conservative: a wrong guess ticks a vote the person did
 * not earn, which is worse than no guess at all.
 */
export function guessAutoSource(
  name: string,
  /** The person's own pacts, by name, goblin name or habit noun. */
  pactWords: string[] = []
): AutoSource | null {
  const text = name.trim();
  if (!text) return null;

  // Somebody's own pact beats any word list: a habit called "Social media"
  // means their social media pact, not a guess about what social media is.
  const lower = text.toLowerCase();
  for (const word of pactWords) {
    const clean = word.trim().toLowerCase();
    if (clean.length >= 3 && (lower === clean || lower.includes(clean) || clean.includes(lower))) {
      return 'PACT';
    }
  }

  for (const { source, patterns } of HINTS) {
    for (const pattern of patterns) {
      if (pattern.test(text)) return source;
    }
  }
  return null;
}

/* --------------------------------------------------------------- matching */

export type HabitRule = {
  id: string;
  autoSource: string | null;
  autoPactId: string | null;
  scheduleDays: number[];
  /** Day the habit was created, yyyy-mm-dd, so it never back-fills history. */
  createdDay: string;
};

export type Trigger = {
  source: AutoSource;
  /** yyyy-mm-dd in the person's timezone. */
  date: string;
  /** Day of week, 0 = Sunday, matching Habit.scheduleDays. */
  weekday: number;
  /** For a PACT trigger, which pact fired it. */
  pactId?: string;
};

/**
 * Which habits a logged activity should tick.
 *
 * A habit only counts on a day it is scheduled for, and never before it
 * existed — the same rule the consistency maths uses, so a vote cannot appear
 * on a day that was never a vote.
 */
export function habitsTriggeredBy(habits: HabitRule[], trigger: Trigger): string[] {
  return habits
    .filter((habit) => {
      if (habit.autoSource !== trigger.source) return false;
      if (!habit.scheduleDays.includes(trigger.weekday)) return false;
      if (trigger.date < habit.createdDay) return false;
      // A habit tied to one pact ignores the others.
      if (habit.autoPactId && habit.autoPactId !== trigger.pactId) return false;
      return true;
    })
    .map((habit) => habit.id);
}
