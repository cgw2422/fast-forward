/**
 * Turning a list of daily values into the weekly and monthly views the
 * analytics pages draw. Pure, so the numbers can be tested without a browser
 * or a database.
 *
 * A day with no entry is null, never zero: "did not log" and "logged nothing"
 * are different facts, and averaging the first as a zero quietly punishes
 * people for the days they were away.
 */

export type DayValue = {
  /** ISO day, yyyy-mm-dd. */
  date: string;
  label: string;
  value: number | null;
};

export type Bucket = {
  key: string;
  label: string;
  /** Mean of the days that have a value. */
  average: number | null;
  total: number;
  /** How many days in the bucket carried a value. */
  logged: number;
  days: number;
  /** Days that reached the goal, when one was given. */
  met: number;
};

/**
 * Which side of the goal counts as hitting it. Water and movement are
 * "at least"; calories are "at most", because for calories the goal is a
 * ceiling, not a score to beat.
 */
export type GoalDirection = 'atLeast' | 'atMost';

function reached(value: number, goal: number, direction: GoalDirection): boolean {
  return direction === 'atMost' ? value <= goal : value >= goal;
}

function summarise(
  key: string,
  label: string,
  days: DayValue[],
  goal: number | null,
  direction: GoalDirection = 'atLeast'
): Bucket {
  const values = days.map((day) => day.value).filter((value): value is number => value !== null);
  const total = values.reduce((sum, value) => sum + value, 0);
  return {
    key,
    label,
    average: values.length > 0 ? total / values.length : null,
    total,
    logged: values.length,
    days: days.length,
    met: goal && goal > 0 ? values.filter((value) => reached(value, goal, direction)).length : 0,
  };
}

/** ISO week key (yyyy-Www), which keeps weeks comparable across a year end. */
export function isoWeekKey(date: string): string {
  const d = new Date(`${date}T00:00:00.000Z`);
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((d.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

export function groupByWeek(
  days: DayValue[],
  goal: number | null = null,
  direction: GoalDirection = 'atLeast'
): Bucket[] {
  const buckets = new Map<string, DayValue[]>();
  for (const day of days) {
    const key = isoWeekKey(day.date);
    const existing = buckets.get(key);
    if (existing) existing.push(day);
    else buckets.set(key, [day]);
  }
  return [...buckets.entries()].map(([key, group]) =>
    // Label by the week's first day, which reads better than "2026-W31".
    summarise(key, shortDate(group[0].date), group, goal, direction)
  );
}

export function groupByMonth(
  days: DayValue[],
  goal: number | null = null,
  direction: GoalDirection = 'atLeast'
): Bucket[] {
  const buckets = new Map<string, DayValue[]>();
  for (const day of days) {
    const key = day.date.slice(0, 7);
    const existing = buckets.get(key);
    if (existing) existing.push(day);
    else buckets.set(key, [day]);
  }
  return [...buckets.entries()].map(([key, group]) =>
    summarise(key, monthLabel(key), group, goal, direction)
  );
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function monthLabel(key: string): string {
  const [year, month] = key.split('-');
  return `${MONTHS[Number(month) - 1]} ${year.slice(2)}`;
}

function shortDate(date: string): string {
  const [, month, day] = date.split('-');
  return `${MONTHS[Number(month) - 1]} ${Number(day)}`;
}

export type SeriesStats = {
  average: number | null;
  total: number;
  best: { value: number; date: string; label: string } | null;
  logged: number;
  days: number;
  /** Days that reached the goal. Zero when there is no goal. */
  met: number;
  /** 0–1 share of logged days that reached the goal, null without a goal. */
  metRate: number | null;
  currentStreak: number;
  longestStreak: number;
};

/**
 * Headline numbers for a range. Streaks count days that reached the goal; with
 * no goal they count days with anything logged.
 */
export function seriesStats(
  days: DayValue[],
  goal: number | null = null,
  direction: GoalDirection = 'atLeast'
): SeriesStats {
  const values = days.filter((day) => day.value !== null) as (DayValue & { value: number })[];
  const total = values.reduce((sum, day) => sum + day.value, 0);

  let best: SeriesStats['best'] = null;
  for (const day of values) {
    if (!best || day.value > best.value) best = { value: day.value, date: day.date, label: day.label };
  }

  const qualifies = (day: DayValue) =>
    day.value !== null && (goal && goal > 0 ? reached(day.value, goal, direction) : day.value > 0);

  let longest = 0;
  let run = 0;
  for (const day of days) {
    run = qualifies(day) ? run + 1 : 0;
    if (run > longest) longest = run;
  }

  let current = 0;
  for (let i = days.length - 1; i >= 0; i -= 1) {
    if (qualifies(days[i])) current += 1;
    else if (i === days.length - 1) continue; // Today may not be finished.
    else break;
  }

  const met = goal && goal > 0 ? values.filter((day) => reached(day.value, goal, direction)).length : 0;

  return {
    average: values.length > 0 ? total / values.length : null,
    total,
    best,
    logged: values.length,
    days: days.length,
    met,
    metRate: goal && goal > 0 && values.length > 0 ? met / values.length : null,
    currentStreak: current,
    longestStreak: longest,
  };
}
