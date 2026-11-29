/**
 * Streaks and statistics that follow the pact's own rules.
 *
 * The old version measured a streak as "days since the anchor", which counted
 * every day nobody recorded as a win. For someone quitting soda that quietly
 * inflated the number; for someone with a 30-minute social media limit it was
 * meaningless. A streak here is consecutive days that were *recorded and
 * met* — silence extends nothing.
 *
 * Weekly goals are judged a week at a time, because a weekly target is not
 * seven daily ones.
 *
 * Pure: no database, no clock. The caller says what today is.
 */

import {
  isGoodDay,
  outcomeFor,
  type DayOutcome,
  type PactConfig,
} from './pact-config';

const DAY_MS = 86_400_000;

export type RecordedAmount = {
  /** ISO yyyy-mm-dd. */
  date: string;
  amount: number;
  /**
   * The verdict stored when the day was recorded, if there is one. A finished
   * day is judged by this, not by whatever the goal says today — changing a
   * limit should not retroactively turn kept days into slips.
   */
  status?: 'CLEAN' | 'WITHIN_LIMIT' | 'SLIP' | null;
};

function iso(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function parse(key: string): Date {
  return new Date(`${key}T00:00:00.000Z`);
}

function addDays(key: string, days: number): string {
  return iso(new Date(parse(key).getTime() + days * DAY_MS));
}

function between(from: string, to: string): number {
  return Math.round((parse(to).getTime() - parse(from).getTime()) / DAY_MS);
}

/** Every day from `from` to `to` inclusive. */
function range(from: string, to: string): string[] {
  const span = between(from, to);
  if (span < 0) return [];
  return Array.from({ length: span + 1 }, (_, index) => addDays(from, index));
}

/** Monday of the week a day falls in. */
export function weekKey(day: string): string {
  const date = parse(day);
  const offset = (date.getUTCDay() + 6) % 7;
  return addDays(day, -offset);
}

/* --------------------------------------------------------- day outcomes */

export type JudgedDay = {
  date: string;
  amount: number | null;
  outcome: DayOutcome;
};

/**
 * Judges every day from the pact's start to today.
 *
 * Days before the pact began are not included at all: a pact cannot be
 * broken before it existed.
 */
export function judgeDays(
  config: PactConfig,
  recorded: RecordedAmount[],
  startDate: string,
  today: string
): JudgedDay[] {
  const byDate = new Map(recorded.map((entry) => [entry.date, entry]));
  return range(startDate, today).map((date) => {
    const entry = byDate.get(date) ?? null;
    const amount = entry ? entry.amount : null;
    const isToday = date === today;

    // A day that is already over keeps the verdict it was recorded with.
    if (entry && !isToday && entry.status) {
      return { date, amount, outcome: outcomeFromStatus(entry.status, config) };
    }
    return { date, amount, outcome: outcomeFor(config, { date, amount }, { isToday }) };
  });
}

/** The stored verdict, read back as an outcome. */
function outcomeFromStatus(
  status: 'CLEAN' | 'WITHIN_LIMIT' | 'SLIP',
  config: PactConfig
): DayOutcome {
  if (status !== 'SLIP') return 'SUCCESS';
  // Falling short of a target and going over a limit are different failures.
  return config.goalType === 'BUILD' ? 'SHORT' : 'OVER';
}

/* ------------------------------------------------------------- weeks */

export type JudgedWeek = {
  /** The Monday. */
  week: string;
  total: number;
  /** Days in the week that carried a record. */
  recordedDays: number;
  outcome: DayOutcome;
};

/**
 * Judges a weekly target over its own reporting period.
 *
 * A week is only called short once it is over — "three workouts a week" is
 * not a failure on Tuesday.
 */
export function judgeWeeks(
  config: PactConfig,
  recorded: RecordedAmount[],
  startDate: string,
  today: string
): JudgedWeek[] {
  const target = config.target ?? 0;
  const buckets = new Map<string, { total: number; days: number }>();

  for (const entry of recorded) {
    if (entry.date < startDate || entry.date > today) continue;
    const key = weekKey(entry.date);
    const bucket = buckets.get(key) ?? { total: 0, days: 0 };
    bucket.total += entry.amount;
    bucket.days += 1;
    buckets.set(key, bucket);
  }

  const firstWeek = weekKey(startDate);
  const thisWeek = weekKey(today);
  const weeks: JudgedWeek[] = [];

  for (let key = firstWeek; key <= thisWeek; key = addDays(key, 7)) {
    const bucket = buckets.get(key) ?? { total: 0, days: 0 };
    const isCurrent = key === thisWeek;

    let outcome: DayOutcome;
    if (bucket.days === 0) {
      outcome = isCurrent ? 'IN_PROGRESS' : 'UNRECORDED';
    } else if (config.goalType === 'BUILD') {
      outcome = bucket.total >= target ? 'SUCCESS' : isCurrent ? 'IN_PROGRESS' : 'SHORT';
    } else if (config.goalType === 'ABSTAIN') {
      outcome = bucket.total <= 0 ? 'SUCCESS' : 'OVER';
    } else {
      outcome = bucket.total <= target ? 'SUCCESS' : 'OVER';
    }

    weeks.push({ week: key, total: bucket.total, recordedDays: bucket.days, outcome });
  }
  return weeks;
}

/* ----------------------------------------------------------- the stats */

export type PactStats = {
  /** Consecutive successful periods ending at the current one. */
  currentStreak: number;
  longestStreak: number;
  /** Periods that were recorded and met. */
  successfulDays: number;
  /** Periods that were recorded at all. */
  recordedDays: number;
  /** Periods since the pact began, including today. */
  totalDays: number;
  /** Successes over recorded periods, or null with nothing recorded. */
  successRate: number | null;
  /** 'day' or 'week', so the interface can say the right word. */
  unitOfTime: 'day' | 'week';

  totalAmount: number;
  averagePerRecordedDay: number | null;
  /** Highest single recorded amount, with its day. */
  peak: { date: string; amount: number } | null;
  /** Lowest single recorded amount, with its day. */
  best: { date: string; amount: number } | null;

  /** Baseline minus actual, over recorded periods only. Never negative. */
  reclaimed: number | null;
  moneySaved: number | null;

  /** The most recent seven periods, for the strip. */
  recent: { key: string; outcome: DayOutcome; amount: number | null }[];
};

/**
 * Everything the dashboard needs, judged by the pact's own rules.
 *
 * `storedLongest` is the best run ever recorded against this pact. It is only
 * ever taken as a floor, so changing a goal or tightening a limit can never
 * take away a record someone already earned.
 */
export function pactStats(
  config: PactConfig,
  recorded: RecordedAmount[],
  startDate: string,
  today: string,
  storedLongest = 0
): PactStats {
  const weekly = config.targetPeriod === 'WEEK' && config.goalType !== 'ABSTAIN';

  const periods: { key: string; outcome: DayOutcome; amount: number | null; recorded: boolean }[] =
    weekly
      ? judgeWeeks(config, recorded, startDate, today).map((week) => ({
          key: week.week,
          outcome: week.outcome,
          amount: week.recordedDays > 0 ? week.total : null,
          recorded: week.recordedDays > 0,
        }))
      : judgeDays(config, recorded, startDate, today).map((day) => ({
          key: day.date,
          outcome: day.outcome,
          amount: day.amount,
          recorded: day.amount !== null,
        }));

  const successfulDays = periods.filter((period) => isGoodDay(period.outcome)).length;
  const recordedDays = periods.filter((period) => period.recorded).length;

  // Longest run anywhere in the history.
  let longest = 0;
  let run = 0;
  for (const period of periods) {
    if (isGoodDay(period.outcome)) {
      run += 1;
      if (run > longest) longest = run;
    } else {
      run = 0;
    }
  }

  // Current run, counting back from the newest period. The current period is
  // skipped while it is still open rather than breaking the run.
  let current = 0;
  for (let index = periods.length - 1; index >= 0; index -= 1) {
    const period = periods[index];
    if (isGoodDay(period.outcome)) {
      current += 1;
      continue;
    }
    if (index === periods.length - 1 && period.outcome === 'IN_PROGRESS') continue;
    break;
  }

  const amounts = recorded.filter((entry) => entry.date >= startDate && entry.date <= today);
  const totalAmount = amounts.reduce((sum, entry) => sum + entry.amount, 0);

  let peak: { date: string; amount: number } | null = null;
  let best: { date: string; amount: number } | null = null;
  for (const entry of amounts) {
    if (!peak || entry.amount > peak.amount) peak = { date: entry.date, amount: entry.amount };
    if (!best || entry.amount < best.amount) best = { date: entry.date, amount: entry.amount };
  }

  // Reclaimed and money saved only make sense when cutting something down,
  // and only over the days actually recorded.
  const baselinePerDay =
    config.baseline && config.baseline > 0
      ? config.baselinePeriod === 'WEEK'
        ? config.baseline / 7
        : config.baseline
      : null;

  let reclaimed: number | null = null;
  if (baselinePerDay !== null && config.goalType !== 'BUILD') {
    const perRecorded = weekly ? baselinePerDay * 7 : baselinePerDay;
    reclaimed = periods
      .filter((period) => period.recorded)
      .reduce((sum, period) => sum + Math.max(0, perRecorded - (period.amount ?? 0)), 0);
  }

  const moneySaved =
    config.trackMoney && (config.costPerUnit ?? 0) > 0 && reclaimed !== null
      ? Math.round(reclaimed * (config.costPerUnit as number) * 100) / 100
      : null;

  return {
    currentStreak: current,
    longestStreak: Math.max(storedLongest, longest),
    successfulDays,
    recordedDays,
    totalDays: periods.length,
    successRate: recordedDays > 0 ? successfulDays / recordedDays : null,
    unitOfTime: weekly ? 'week' : 'day',
    totalAmount: Math.round(totalAmount * 100) / 100,
    averagePerRecordedDay:
      recordedDays > 0 ? Math.round((totalAmount / recordedDays) * 100) / 100 : null,
    peak,
    best,
    reclaimed: reclaimed === null ? null : Math.round(reclaimed * 100) / 100,
    moneySaved,
    recent: periods.slice(-7).map((period) => ({
      key: period.key,
      outcome: period.outcome,
      amount: period.amount,
    })),
  };
}

/** Daily totals for a chart, oldest first, with gaps left as gaps. */
export function dailySeries(
  recorded: RecordedAmount[],
  from: string,
  to: string
): { date: string; value: number | null }[] {
  const byDate = new Map(recorded.map((entry) => [entry.date, entry.amount]));
  return range(from, to).map((date) => ({
    date,
    value: byDate.has(date) ? (byDate.get(date) as number) : null,
  }));
}

export { addDays as addDaysIso, between as daysBetween };
