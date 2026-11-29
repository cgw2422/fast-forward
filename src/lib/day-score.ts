/**
 * How much of a day someone actually completed, across whichever trackers
 * they have switched on.
 *
 * Two deliberate choices:
 *
 *  - Food counts as done when it is *logged*, never when it is low. Rewarding
 *    a smaller number would make the dashboard cheer for skipping meals.
 *  - Every slot is capped at 1. Drinking four litres against a two-litre goal
 *    is not 200% of a day, and showing it that way encourages the wrong thing.
 */

export type GoalSlot = {
  key: string;
  label: string;
  /** 0–1, capped. */
  fraction: number;
  met: boolean;
};

export type DayScore = {
  slots: GoalSlot[];
  met: number;
  total: number;
  /** 0–1 across every enabled slot, partial credit included. */
  fraction: number;
  percent: number;
};

/** A slot measured against a target, e.g. water or walking minutes. */
export function targetSlot(
  key: string,
  label: string,
  value: number | null,
  goal: number | null
): GoalSlot {
  if (!goal || goal <= 0) {
    return { key, label, fraction: value && value > 0 ? 1 : 0, met: Boolean(value && value > 0) };
  }
  const fraction = Math.max(0, Math.min(1, (value ?? 0) / goal));
  return { key, label, fraction, met: fraction >= 0.999 };
}

/** A slot that is simply done or not, e.g. "weighed in today". */
export function doneSlot(key: string, label: string, done: boolean): GoalSlot {
  return { key, label, fraction: done ? 1 : 0, met: done };
}

/** A slot measured as a count out of a possible count, e.g. habits. */
export function countSlot(
  key: string,
  label: string,
  done: number,
  possible: number
): GoalSlot | null {
  if (possible <= 0) return null; // Nothing scheduled is not a failure.
  const fraction = Math.max(0, Math.min(1, done / possible));
  return { key, label, fraction, met: done >= possible };
}

export function dayScore(slots: (GoalSlot | null)[]): DayScore {
  const present = slots.filter((slot): slot is GoalSlot => slot !== null);
  if (present.length === 0) {
    return { slots: [], met: 0, total: 0, fraction: 0, percent: 0 };
  }
  const met = present.filter((slot) => slot.met).length;
  const fraction =
    present.reduce((sum, slot) => sum + slot.fraction, 0) / present.length;
  return {
    slots: present,
    met,
    total: present.length,
    fraction,
    percent: Math.round(fraction * 100),
  };
}

/**
 * Heatmap level 0–4 for a day's completion. Level 0 is reserved for days with
 * nothing recorded at all, so an empty square never reads as a bad day.
 */
export function heatLevel(fraction: number, anyActivity: boolean): number {
  if (!anyActivity) return 0;
  if (fraction >= 0.999) return 4;
  if (fraction >= 0.66) return 3;
  if (fraction >= 0.33) return 2;
  return 1;
}

/**
 * Longest and current run of qualifying days, newest day last. A day only
 * breaks a streak once it is over, so today counts while it is still open.
 */
export function streaks(
  days: { qualified: boolean }[],
  todayIsOpen = true
): { current: number; longest: number } {
  let longest = 0;
  let run = 0;
  for (const day of days) {
    run = day.qualified ? run + 1 : 0;
    if (run > longest) longest = run;
  }

  let current = 0;
  for (let i = days.length - 1; i >= 0; i -= 1) {
    if (days[i].qualified) {
      current += 1;
    } else if (i === days.length - 1 && todayIsOpen) {
      continue; // Today isn't finished; it can't have broken anything yet.
    } else {
      break;
    }
  }
  return { current, longest };
}

/* ------------------------------------------------------- a tracked day */

export type TrackedDay = {
  calories: number | null;
  protein: number | null;
  waterMl: number | null;
  weightKg: number | null;
  habitsDone: number;
  habitsPossible: number;
  walkMinutes: number | null;
  steps: number | null;
  checkedIn: boolean;
};

export type TrackedGoals = {
  calorieGoal: number;
  proteinGoal: number | null;
  waterGoalMl: number;
  walkGoalMinutes: number;
  stepGoal: number;
};

export type EnabledTrackers = {
  calories: boolean;
  water: boolean;
  walking: boolean;
  steps: boolean;
  weight: boolean;
  habits: boolean;
  checkIn: boolean;
};

/** True when anything at all was recorded, which is what level 0 hinges on. */
export function hadActivity(day: TrackedDay): boolean {
  return Boolean(
    day.calories ||
      day.waterMl ||
      day.habitsDone > 0 ||
      day.walkMinutes ||
      day.steps ||
      day.weightKg !== null ||
      day.checkedIn
  );
}

/**
 * Scores one day against the trackers the person actually has switched on.
 * Food scores on having been logged, never on being low — see the note at the
 * top of this file.
 */
export function scoreTrackedDay(
  day: TrackedDay,
  goals: TrackedGoals,
  enabled: EnabledTrackers
): DayScore {
  return dayScore([
    enabled.calories ? doneSlot('calories', 'Food logged', (day.calories ?? 0) > 0) : null,
    enabled.water ? targetSlot('water', 'Water', day.waterMl, goals.waterGoalMl) : null,
    enabled.walking ? targetSlot('walk', 'Movement', day.walkMinutes, goals.walkGoalMinutes) : null,
    enabled.steps && goals.stepGoal > 0 ? targetSlot('steps', 'Steps', day.steps, goals.stepGoal) : null,
    enabled.weight ? doneSlot('weight', 'Weighed in', day.weightKg !== null) : null,
    enabled.habits ? countSlot('habits', 'Votes', day.habitsDone, day.habitsPossible) : null,
    enabled.checkIn ? doneSlot('checkIn', 'Check-in', day.checkedIn) : null,
  ]);
}

/* ------------------------------------------------- one number for the day */

export type DayCompletion = {
  met: number;
  total: number;
  fraction: number;
  percent: number;
  /** Which calculation produced it, so the label can say so. */
  basis: 'votes' | 'trackers' | 'none';
};

/**
 * The single "how much of today is done" figure.
 *
 * When the person keeps habits, the votes *are* the answer: logging water now
 * ticks the water vote, so the two numbers would otherwise sit next to each
 * other on the dashboard disagreeing. Votes win, and the ring reads the same
 * as the list below it.
 *
 * Someone with no habits still gets a meaningful ring, worked out from the
 * trackers they have switched on.
 */
export function completionForDay(
  votes: { done: number; possible: number },
  trackers: DayScore
): DayCompletion {
  if (votes.possible > 0) {
    const fraction = Math.max(0, Math.min(1, votes.done / votes.possible));
    return {
      met: votes.done,
      total: votes.possible,
      fraction,
      percent: Math.round(fraction * 100),
      basis: 'votes',
    };
  }
  if (trackers.total > 0) {
    return {
      met: trackers.met,
      total: trackers.total,
      fraction: trackers.fraction,
      percent: trackers.percent,
      basis: 'trackers',
    };
  }
  return { met: 0, total: 0, fraction: 0, percent: 0, basis: 'none' };
}
