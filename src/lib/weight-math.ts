/**
 * Weight statistics. Everything here works in kilograms, which is how the
 * database stores weight; conversion to the user's unit happens at the view
 * boundary so the maths is only written once.
 *
 * Two rules shape this module:
 *
 *  - Nothing is invented. With one weigh-in you get one weigh-in: a starting
 *    point, no trend, no projection. Stats that need history return null
 *    rather than a plausible-looking number.
 *  - Projections are capped by what is safe. A week of unusually fast loss
 *    does not get extrapolated into an exciting date.
 */

import { MAX_WEEKLY_LOSS_KG } from '@/lib/energy';

export type WeighIn = {
  /** Epoch milliseconds. */
  t: number;
  kg: number;
};

const DAY = 86_400_000;

/* ------------------------------------------------------------- smoothing */

/**
 * Trailing simple average over `days`, evaluated at each point. This is the
 * line that answers "am I actually going down", because it ignores the two
 * pounds of water a pizza puts on overnight.
 *
 * Returns null for a point until the window holds at least two readings, so
 * the trend line never pretends to smooth a single number.
 */
export function rollingAverage(points: WeighIn[], days = 7): (number | null)[] {
  const span = days * DAY;
  return points.map((point, index) => {
    const window: number[] = [];
    for (let i = index; i >= 0; i -= 1) {
      if (point.t - points[i].t > span) break;
      window.push(points[i].kg);
    }
    if (window.length < 2) return null;
    return window.reduce((sum, value) => sum + value, 0) / window.length;
  });
}

/** The most recent trailing average, or null if there isn't enough history. */
export function currentAverage(points: WeighIn[], days = 7): number | null {
  const series = rollingAverage(points, days);
  for (let i = series.length - 1; i >= 0; i -= 1) {
    if (series[i] !== null) return series[i];
  }
  return null;
}

/* --------------------------------------------------------------- changes */

/**
 * Change over the last `days`, comparing the latest reading to the newest
 * reading at or before the cutoff. Null when no reading is old enough —
 * comparing against the only entry you have would always report zero.
 */
export function changeOver(points: WeighIn[], days: number): number | null {
  if (points.length < 2) return null;
  const latest = points[points.length - 1];
  const cutoff = latest.t - days * DAY;
  let baseline: WeighIn | null = null;
  for (const point of points) {
    if (point.t <= cutoff) baseline = point;
  }
  if (!baseline) return null;
  return latest.kg - baseline.kg;
}

/* ------------------------------------------------------------ milestones */

export type Milestone = {
  /** Kilograms lost from the starting weight. */
  lostKg: number;
  /** The weight this milestone is reached at. */
  atKg: number;
  reached: boolean;
  /** Epoch ms of the weigh-in that crossed it, when it has been reached. */
  reachedAt: number | null;
};

/**
 * Milestones every `stepKg` below the starting weight, stopping at the goal
 * so the list never dangles past the finish line. With no goal we look a few
 * steps ahead of where the user is now.
 */
export function milestones(
  points: WeighIn[],
  stepKg: number,
  goalKg: number | null
): Milestone[] {
  if (points.length === 0 || stepKg <= 0) return [];
  const startKg = points[0].kg;
  const latestKg = points[points.length - 1].kg;

  const totalDrop = goalKg !== null ? startKg - goalKg : startKg - latestKg + stepKg * 3;
  if (totalDrop <= 0) return [];

  const count = Math.min(40, Math.floor(totalDrop / stepKg));
  const result: Milestone[] = [];

  for (let i = 1; i <= count; i += 1) {
    const lostKg = stepKg * i;
    const atKg = startKg - lostKg;
    // The first weigh-in at or below the threshold is the one that earned it.
    const crossing = points.find((point) => point.kg <= atKg + 1e-9);
    result.push({
      lostKg,
      atKg,
      reached: Boolean(crossing),
      reachedAt: crossing ? crossing.t : null,
    });
  }
  return result;
}

export function nextMilestone(list: Milestone[]): Milestone | null {
  return list.find((milestone) => !milestone.reached) ?? null;
}

/* ------------------------------------------------------------ projection */

export type Projection =
  | { kind: 'reached' }
  | { kind: 'insufficient-data'; weighInsNeeded: number }
  | { kind: 'no-goal' }
  | { kind: 'not-trending-down' }
  | {
      kind: 'estimate';
      /** Epoch ms. */
      at: number;
      days: number;
      weeklyKg: number;
      /** True when the observed pace is faster than a sustainable one. */
      fasterThanSafe: boolean;
    };

/**
 * Estimated date of reaching the goal, from the smoothed rate of change.
 *
 * Requires at least four weigh-ins spanning fourteen days: below that the
 * "rate" is mostly noise, and a projection built on noise is worse than no
 * projection. The caller is expected to label the result an estimate.
 */
export function projectGoal(
  points: WeighIn[],
  goalKg: number | null,
  options: { minDays?: number; minPoints?: number } = {}
): Projection {
  const minDays = options.minDays ?? 14;
  const minPoints = options.minPoints ?? 4;

  if (goalKg === null) return { kind: 'no-goal' };

  const latest = points[points.length - 1];
  if (latest && latest.kg <= goalKg) return { kind: 'reached' };

  const spanDays = points.length >= 2 ? (latest.t - points[0].t) / DAY : 0;
  if (points.length < minPoints || spanDays < minDays) {
    return { kind: 'insufficient-data', weighInsNeeded: Math.max(1, minPoints - points.length) };
  }

  // Rate from the smoothed series, so a single heavy day can't set the pace.
  const smoothed = rollingAverage(points, 7)
    .map((value, index) => (value === null ? null : { t: points[index].t, kg: value }))
    .filter((entry): entry is { t: number; kg: number } => entry !== null);
  const series = smoothed.length >= 2 ? smoothed : points;

  const first = series[0];
  const last = series[series.length - 1];
  const days = (last.t - first.t) / DAY;
  if (days <= 0) return { kind: 'insufficient-data', weighInsNeeded: 1 };

  const perDay = (first.kg - last.kg) / days; // positive means losing
  if (perDay <= 0.001) return { kind: 'not-trending-down' };

  const weeklyKg = perDay * 7;
  const remaining = last.kg - goalKg;
  if (remaining <= 0) return { kind: 'reached' };

  // Project at the observed pace, but never at a pace faster than the one we
  // would ever recommend — an aggressive fortnight shouldn't produce a date
  // the user then treats as a target.
  const safePerDay = Math.min(perDay, MAX_WEEKLY_LOSS_KG / 7);
  const daysToGoal = Math.ceil(remaining / safePerDay);

  return {
    kind: 'estimate',
    at: last.t + daysToGoal * DAY,
    days: daysToGoal,
    weeklyKg,
    fasterThanSafe: weeklyKg > MAX_WEEKLY_LOSS_KG + 0.05,
  };
}

/* ----------------------------------------------------------------- stats */

export type WeightStats = {
  startKg: number | null;
  startAt: number | null;
  currentKg: number | null;
  currentAt: number | null;
  goalKg: number | null;
  /** Positive when weight has come down since the first weigh-in. */
  lostKg: number | null;
  remainingKg: number | null;
  /** 0–1, how much of start→goal has been covered. Null without a goal. */
  goalFraction: number | null;
  averageKg: number | null;
  weekChangeKg: number | null;
  monthChangeKg: number | null;
  lowestKg: number | null;
  highestKg: number | null;
  count: number;
};

export function weightStats(
  points: WeighIn[],
  goalKg: number | null,
  averageDays = 7
): WeightStats {
  if (points.length === 0) {
    return {
      startKg: null,
      startAt: null,
      currentKg: null,
      currentAt: null,
      goalKg,
      lostKg: null,
      remainingKg: null,
      goalFraction: null,
      averageKg: null,
      weekChangeKg: null,
      monthChangeKg: null,
      lowestKg: null,
      highestKg: null,
      count: 0,
    };
  }

  const start = points[0];
  const latest = points[points.length - 1];
  const values = points.map((point) => point.kg);

  const lostKg = start.kg - latest.kg;
  const remainingKg = goalKg !== null ? Math.max(0, latest.kg - goalKg) : null;
  const span = goalKg !== null ? start.kg - goalKg : null;

  return {
    startKg: start.kg,
    startAt: start.t,
    currentKg: latest.kg,
    currentAt: latest.t,
    goalKg,
    // A single weigh-in has lost nothing yet, and saying so is honest.
    lostKg: points.length >= 2 ? lostKg : 0,
    remainingKg,
    goalFraction:
      span !== null && span > 0 ? Math.max(0, Math.min(1, lostKg / span)) : span !== null ? 1 : null,
    averageKg: currentAverage(points, averageDays),
    weekChangeKg: changeOver(points, 7),
    monthChangeKg: changeOver(points, 30),
    lowestKg: Math.min(...values),
    highestKg: Math.max(...values),
    count: points.length,
  };
}

/**
 * Trend uses an exponentially-weighted average so a salty dinner doesn't look
 * like a setback — the number the user should actually watch.
 */
export function buildWeightSummary(
  entries: { weightKg: number; loggedAt: Date }[],
  trendDays: number,
  compareDays: number
) {
  if (entries.length === 0) {
    return { current: null, trend: null, change: null, compareDays, latestAt: null };
  }

  const ascending = [...entries].sort((a, b) => a.loggedAt.getTime() - b.loggedAt.getTime());
  const alpha = 2 / (Math.max(1, trendDays) + 1);
  let trend = ascending[0].weightKg;
  for (const entry of ascending) {
    trend = alpha * entry.weightKg + (1 - alpha) * trend;
  }

  const latest = ascending[ascending.length - 1]!;
  const cutoff = new Date(latest.loggedAt.getTime() - compareDays * 86_400_000);
  const past = ascending.filter((e) => e.loggedAt.getTime() <= cutoff.getTime()).pop() ?? ascending[0]!;

  // Comparing a reading with itself is not a change of zero, it is no
  // comparison at all — which is why a single weigh-in used to read as
  // "−0.0 / 30d" rather than "building a trend".
  const comparable = past !== latest;

  return {
    current: latest.weightKg,
    trend,
    change: comparable ? latest.weightKg - past.weightKg : null,
    compareDays,
    latestAt: latest.loggedAt,
  };
}
