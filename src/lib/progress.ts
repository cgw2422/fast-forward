import 'server-only';
import { prisma } from './prisma';
import type { AppContext } from './context';
import { dayKey, todayKey, ymd } from './dates';
import { habitConsistency, habitRate } from './habit-math';
import { getCalorieGoal } from './food';

export type DayPoint = {
  /** ISO day key, for charts and CSV. */
  date: string;
  label: string;
  calories: number | null;
  protein: number | null;
  waterMl: number | null;
  weightKg: number | null;
  habitsDone: number;
  habitsPossible: number;
  fastingHours: number | null;
  walkMinutes: number | null;
  steps: number | null;
  checkedIn: boolean;
};

export type ProgressSummary = {
  days: DayPoint[];
  calorieGoal: number;
  proteinGoal: number | null;
  waterGoalMl: number;
  /**
   * Participation, not performance: how consistently someone showed up. There
   * is deliberately no "best loser" or longest-fast metric here.
   */
  participation: {
    daysWithAnyLog: number;
    daysLoggedFood: number;
    checkIns: number;
    habitRate: number;
    weighIns: number;
    photos: number;
  };
  weight: {
    firstKg: number | null;
    latestKg: number | null;
    changeKg: number | null;
  };
};

function addDays(date: Date, amount: number): Date {
  const next = new Date(date);
  next.setUTCDate(next.getUTCDate() + amount);
  return next;
}

/**
 * One pass over the window for every module, so the progress page and the
 * weekly report share exactly the same numbers.
 */
export async function getProgressSummary(
  ctx: AppContext,
  windowDays = 30,
  endDay = todayKey(ctx.timezone)
): Promise<ProgressSummary> {
  const start = addDays(endDay, -(windowDays - 1));
  const rangeEnd = addDays(endDay, 1);

  const [food, water, weights, habits, habitLogs, fasts, walks, checkIns, photos, calorieGoal, prefs] =
    await Promise.all([
      prisma.foodLogEntry.findMany({
        where: { userId: ctx.user.id, date: { gte: start, lte: endDay } },
        select: { date: true, calories: true, protein: true },
      }),
      prisma.waterEntry.findMany({
        where: { userId: ctx.user.id, loggedAt: { gte: start, lt: rangeEnd } },
        select: { loggedAt: true, volumeMl: true },
      }),
      prisma.weightEntry.findMany({
        where: { userId: ctx.user.id, loggedAt: { gte: start, lt: rangeEnd } },
        select: { loggedAt: true, weightKg: true },
        orderBy: { loggedAt: 'asc' },
      }),
      prisma.habit.findMany({
        where: { userId: ctx.user.id, active: true },
        select: { id: true, createdAt: true, scheduleDays: true },
      }),
      prisma.habitCompletion.findMany({
        where: {
          habit: { userId: ctx.user.id, active: true },
          date: { gte: start, lte: endDay },
          status: 'DONE',
        },
        select: { date: true, habitId: true },
      }),
      prisma.fast.findMany({
        where: {
          userId: ctx.user.id,
          startAt: { gte: addDays(start, -2), lt: rangeEnd },
          endAt: { not: null },
        },
        select: { startAt: true, endAt: true },
      }),
      prisma.walkEntry.findMany({
        where: { userId: ctx.user.id, loggedAt: { gte: start, lt: rangeEnd } },
        select: { loggedAt: true, minutes: true, steps: true },
      }),
      prisma.dailyCheckIn.findMany({
        where: { userId: ctx.user.id, date: { gte: start, lte: endDay } },
        select: { date: true },
      }),
      prisma.progressPhoto.count({
        where: { userId: ctx.user.id, capturedAt: { gte: start, lt: rangeEnd } },
      }),
      getCalorieGoal(ctx.user.id),
      prisma.userPreference.findUnique({ where: { userId: ctx.user.id } }),
    ]);

  const byDay = new Map<string, DayPoint>();
  const order: string[] = [];
  for (let i = 0; i < windowDays; i += 1) {
    const date = addDays(start, i);
    const key = ymd(date, 'UTC');
    order.push(key);
    byDay.set(key, {
      date: key,
      label: new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(date),
      calories: null,
      protein: null,
      waterMl: null,
      weightKg: null,
      habitsDone: 0,
      habitsPossible: 0,
      fastingHours: null,
      walkMinutes: null,
      steps: null,
      checkedIn: false,
    });
  }

  const touch = (day: Date) => byDay.get(ymd(day, 'UTC'));

  for (const entry of food) {
    const point = touch(entry.date);
    if (!point) continue;
    point.calories = (point.calories ?? 0) + entry.calories;
    if (entry.protein !== null) point.protein = (point.protein ?? 0) + entry.protein;
  }
  for (const entry of water) {
    const point = touch(dayKey(entry.loggedAt, ctx.timezone));
    if (!point) continue;
    point.waterMl = (point.waterMl ?? 0) + entry.volumeMl;
  }
  for (const entry of weights) {
    const point = touch(dayKey(entry.loggedAt, ctx.timezone));
    if (!point) continue;
    // Last weigh-in of the day wins; entries arrive in ascending order.
    point.weightKg = entry.weightKg;
  }
  // A habit only counts on the weekdays it is scheduled for, and only from the
  // day it was created — otherwise a new habit would retroactively look missed.
  const habitDays = habitConsistency(
    habits.map((h) => ({
      id: h.id,
      createdDay: dayKey(h.createdAt, ctx.timezone),
      scheduleDays: h.scheduleDays,
    })),
    habitLogs.map((log) => ({ date: ymd(log.date, 'UTC'), habitId: log.habitId })),
    order
  );
  for (const row of habitDays) {
    const point = byDay.get(row.date);
    if (!point) continue;
    point.habitsDone = row.done;
    point.habitsPossible = row.possible;
  }
  for (const fast of fasts) {
    if (!fast.endAt) continue;
    const point = touch(dayKey(fast.endAt, ctx.timezone));
    if (!point) continue;
    const hours = (fast.endAt.getTime() - fast.startAt.getTime()) / 3_600_000;
    point.fastingHours = Math.round(((point.fastingHours ?? 0) + hours) * 10) / 10;
  }
  for (const walk of walks) {
    const point = touch(dayKey(walk.loggedAt, ctx.timezone));
    if (!point) continue;
    point.walkMinutes = (point.walkMinutes ?? 0) + walk.minutes;
    if (walk.steps !== null) point.steps = (point.steps ?? 0) + walk.steps;
  }
  for (const checkIn of checkIns) {
    const point = touch(checkIn.date);
    if (point) point.checkedIn = true;
  }

  const days = order.map((key) => byDay.get(key)!);
  const logged = days.filter(
    (d) =>
      d.calories !== null ||
      d.waterMl !== null ||
      d.weightKg !== null ||
      d.habitsDone > 0 ||
      d.walkMinutes !== null ||
      d.checkedIn
  );
  const weighed = days
    .filter((d): d is DayPoint & { weightKg: number } => d.weightKg !== null)
    .map((d) => d.weightKg);

  return {
    days,
    calorieGoal: calorieGoal.calories,
    proteinGoal: calorieGoal.protein,
    waterGoalMl: prefs?.dailyWaterMl ?? 2500,
    participation: {
      daysWithAnyLog: logged.length,
      daysLoggedFood: days.filter((d) => d.calories !== null).length,
      checkIns: days.filter((d) => d.checkedIn).length,
      habitRate: habitRate(habitDays),
      weighIns: weighed.length,
      photos,
    },
    weight: {
      firstKg: weighed[0] ?? null,
      latestKg: weighed[weighed.length - 1] ?? null,
      changeKg: weighed.length >= 2 ? weighed[weighed.length - 1]! - weighed[0]! : null,
    },
  };
}
