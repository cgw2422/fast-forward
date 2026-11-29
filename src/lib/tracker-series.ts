import 'server-only';
import { prisma } from './prisma';
import type { AppContext } from './context';
import { dayKey, todayKey, ymd } from './dates';
import type { DayValue } from './series';

/**
 * Per-day history for a single tracker, for the analytics blocks on the food,
 * hydration and activity pages. Each page needs one or two metrics, so these
 * stay separate rather than going through the full progress summary.
 *
 * Days with no entry come back as null, not zero — see the note in series.ts.
 */

function addDays(date: Date, amount: number): Date {
  const next = new Date(date);
  next.setUTCDate(next.getUTCDate() + amount);
  return next;
}

const LABEL = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});

/** An empty skeleton of `days` calendar days ending today, oldest first. */
function skeleton(ctx: AppContext, days: number) {
  const end = todayKey(ctx.timezone);
  const start = addDays(end, -(days - 1));
  const order: string[] = [];
  const index = new Map<string, { date: string; label: string }>();
  for (let i = 0; i < days; i += 1) {
    const date = addDays(start, i);
    const key = ymd(date, 'UTC');
    order.push(key);
    index.set(key, { date: key, label: LABEL.format(date) });
  }
  return { start, end, rangeEnd: addDays(end, 1), order, index };
}

function assemble(
  order: string[],
  index: Map<string, { date: string; label: string }>,
  totals: Map<string, number>
): DayValue[] {
  return order.map((key) => ({
    date: key,
    label: index.get(key)?.label ?? key,
    value: totals.has(key) ? (totals.get(key) as number) : null,
  }));
}

function add(totals: Map<string, number>, key: string, amount: number) {
  totals.set(key, (totals.get(key) ?? 0) + amount);
}

/* ------------------------------------------------------------- hydration */

export async function waterSeries(ctx: AppContext, days = 90): Promise<DayValue[]> {
  const { start, rangeEnd, order, index } = skeleton(ctx, days);
  const rows = await prisma.waterEntry.findMany({
    where: { userId: ctx.user.id, loggedAt: { gte: start, lt: rangeEnd } },
    select: { loggedAt: true, volumeMl: true },
  });
  const totals = new Map<string, number>();
  for (const row of rows) add(totals, ymd(dayKey(row.loggedAt, ctx.timezone), 'UTC'), row.volumeMl);
  return assemble(order, index, totals);
}

export async function electrolyteSeries(ctx: AppContext, days = 90): Promise<DayValue[]> {
  const { start, rangeEnd, order, index } = skeleton(ctx, days);
  const rows = await prisma.electrolyteEntry.findMany({
    where: { userId: ctx.user.id, loggedAt: { gte: start, lt: rangeEnd } },
    select: { loggedAt: true, servings: true },
  });
  const totals = new Map<string, number>();
  for (const row of rows) add(totals, ymd(dayKey(row.loggedAt, ctx.timezone), 'UTC'), row.servings);
  return assemble(order, index, totals);
}

/* ------------------------------------------------------------------ food */

export type FoodSeries = {
  calories: DayValue[];
  protein: DayValue[];
  carbs: DayValue[];
  fat: DayValue[];
  /** Totals across the window, for the macro split. */
  macroTotals: { protein: number; carbs: number; fat: number };
};

export async function foodSeries(ctx: AppContext, days = 90): Promise<FoodSeries> {
  const { start, end, order, index } = skeleton(ctx, days);
  const rows = await prisma.foodLogEntry.findMany({
    where: { userId: ctx.user.id, date: { gte: start, lte: end } },
    select: { date: true, calories: true, protein: true, carbs: true, fat: true },
  });

  const calories = new Map<string, number>();
  const protein = new Map<string, number>();
  const carbs = new Map<string, number>();
  const fat = new Map<string, number>();
  const macroTotals = { protein: 0, carbs: 0, fat: 0 };

  for (const row of rows) {
    const key = ymd(row.date, 'UTC');
    add(calories, key, row.calories);
    if (row.protein !== null) {
      add(protein, key, row.protein);
      macroTotals.protein += row.protein;
    }
    if (row.carbs !== null) {
      add(carbs, key, row.carbs);
      macroTotals.carbs += row.carbs;
    }
    if (row.fat !== null) {
      add(fat, key, row.fat);
      macroTotals.fat += row.fat;
    }
  }

  return {
    calories: assemble(order, index, calories),
    protein: assemble(order, index, protein),
    carbs: assemble(order, index, carbs),
    fat: assemble(order, index, fat),
    macroTotals,
  };
}

/* -------------------------------------------------------------- activity */

export type ActivitySeries = {
  minutes: DayValue[];
  steps: DayValue[];
  meters: DayValue[];
  /** Best single day on record, for the personal-records panel. */
  records: {
    longestWalkMinutes: number | null;
    mostSteps: number | null;
    furthestMeters: number | null;
  };
};

export async function activitySeries(ctx: AppContext, days = 90): Promise<ActivitySeries> {
  const { start, rangeEnd, order, index } = skeleton(ctx, days);
  const rows = await prisma.walkEntry.findMany({
    where: { userId: ctx.user.id, loggedAt: { gte: start, lt: rangeEnd } },
    select: { loggedAt: true, minutes: true, steps: true, distanceMeters: true },
  });

  const minutes = new Map<string, number>();
  const steps = new Map<string, number>();
  const meters = new Map<string, number>();
  for (const row of rows) {
    const key = ymd(dayKey(row.loggedAt, ctx.timezone), 'UTC');
    add(minutes, key, row.minutes);
    if (row.steps) add(steps, key, row.steps);
    if (row.distanceMeters) add(meters, key, row.distanceMeters);
  }

  // Records look at every day on record, not just this window.
  const allTime = await prisma.walkEntry.aggregate({
    where: { userId: ctx.user.id },
    _max: { minutes: true, steps: true, distanceMeters: true },
  });

  return {
    minutes: assemble(order, index, minutes),
    steps: assemble(order, index, steps),
    meters: assemble(order, index, meters),
    records: {
      longestWalkMinutes: allTime._max.minutes,
      mostSteps: allTime._max.steps,
      furthestMeters: allTime._max.distanceMeters,
    },
  };
}
