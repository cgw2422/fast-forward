import 'server-only';
import type { Prisma } from '@prisma/client';
import { prisma } from './prisma';
import { getContextFor, moduleOn, type AppContext } from './context';
import { dayKey, ymd } from './dates';
import { cheerCounts } from './cheers';
import { listPacts } from './pacts';
import { vocabularyFor } from './pact-config';
import { getCalorieGoal } from './food';
import { MAX_WEEKLY_LOSS_KG } from './energy';
import { kgToDisplay, mlToDisplay, volumeLabel, weightLabel, metersToDisplay, distanceLabel } from './units';
import { habitConsistency } from './habit-math';
import { milestones as weightMilestones, nextMilestone } from './weight-math';
import { buildRecap, type Recap, type RecapDay, type RecapPact } from './recap';
import {
  addDaysIso,
  fromIso,
  isWeekOver,
  lastCompleteWeek,
  previousWeek,
  weekDays,
  weekEndFor,
  weekLabel,
  weekStartFor,
} from './recap-week';

/**
 * Reading a week out of the database and turning it into a recap.
 *
 * The stored row is a cache, never a second source of truth: every figure is
 * recomputed from the entries, so correcting a weigh-in last Tuesday and
 * reopening that week gives the corrected number.
 */

/* --------------------------------------------------------- the raw week */

async function gather(ctx: AppContext, weekStart: string): Promise<RecapDay[]> {
  const dates = weekDays(weekStart);
  const start = fromIso(weekStart);
  const endExclusive = new Date(fromIso(weekEndFor(weekStart)).getTime() + 86_400_000);
  const within = { gte: start, lt: endExclusive };

  const [food, water, weights, electrolytes, walks, steps, workouts, rucks, habits, habitLogs, checkIns] =
    await Promise.all([
      prisma.foodLogEntry.findMany({
        where: { userId: ctx.user.id, date: { gte: start, lte: fromIso(weekEndFor(weekStart)) } },
        select: { date: true, calories: true, protein: true },
      }),
      prisma.waterEntry.findMany({
        where: { userId: ctx.user.id, loggedAt: within },
        select: { loggedAt: true, volumeMl: true },
      }),
      prisma.weightEntry.findMany({
        where: { userId: ctx.user.id, loggedAt: within },
        select: { loggedAt: true, weightKg: true },
        orderBy: { loggedAt: 'asc' },
      }),
      prisma.electrolyteEntry.findMany({
        where: { userId: ctx.user.id, loggedAt: within },
        select: { loggedAt: true, servings: true },
      }),
      prisma.walkEntry.findMany({
        where: { userId: ctx.user.id, loggedAt: within },
        select: { loggedAt: true, minutes: true, steps: true },
      }),
      prisma.stepEntry.findMany({
        where: { userId: ctx.user.id, date: { gte: start, lte: fromIso(weekEndFor(weekStart)) } },
        select: { date: true, steps: true },
      }),
      prisma.workout.findMany({
        where: { userId: ctx.user.id, startedAt: within },
        select: { startedAt: true },
      }),
      prisma.ruckSession.findMany({
        where: { userId: ctx.user.id, startedAt: within },
        select: { startedAt: true, durationMinutes: true },
      }),
      prisma.habit.findMany({
        where: { userId: ctx.user.id, active: true },
        select: { id: true, name: true, createdAt: true, scheduleDays: true },
      }),
      prisma.habitCompletion.findMany({
        where: {
          habit: { userId: ctx.user.id, active: true },
          date: { gte: start, lte: fromIso(weekEndFor(weekStart)) },
          status: { in: ['DONE', 'TINY'] },
        },
        select: { date: true, habitId: true },
      }),
      prisma.dailyCheckIn.findMany({
        where: { userId: ctx.user.id, date: { gte: start, lte: fromIso(weekEndFor(weekStart)) } },
        select: { date: true },
      }),
    ]);

  const blank = (date: string): RecapDay => ({
    date,
    calories: null,
    protein: null,
    waterMl: null,
    weightKg: null,
    electrolytes: null,
    walkMinutes: null,
    steps: null,
    workouts: 0,
    ruckMinutes: null,
    habitsDone: 0,
    habitsPossible: 0,
    checkedIn: false,
  });

  const byDate = new Map(dates.map((date) => [date, blank(date)]));
  const day = (when: Date) => byDate.get(ymd(when, ctx.timezone));
  const dayUtc = (when: Date) => byDate.get(ymd(when, 'UTC'));

  for (const row of food) {
    const point = dayUtc(row.date);
    if (!point) continue;
    point.calories = (point.calories ?? 0) + row.calories;
    if (row.protein !== null) point.protein = (point.protein ?? 0) + row.protein;
  }
  for (const row of water) {
    const point = day(row.loggedAt);
    if (point) point.waterMl = (point.waterMl ?? 0) + row.volumeMl;
  }
  for (const row of weights) {
    const point = day(row.loggedAt);
    // Entries arrive ascending, so the last of the day wins.
    if (point) point.weightKg = row.weightKg;
  }
  for (const row of electrolytes) {
    const point = day(row.loggedAt);
    if (point) point.electrolytes = (point.electrolytes ?? 0) + row.servings;
  }
  for (const row of walks) {
    const point = day(row.loggedAt);
    if (!point) continue;
    point.walkMinutes = (point.walkMinutes ?? 0) + row.minutes;
    if (row.steps) point.steps = (point.steps ?? 0) + row.steps;
  }
  for (const row of steps) {
    const point = dayUtc(row.date);
    if (point) point.steps = Math.max(point.steps ?? 0, row.steps);
  }
  for (const row of workouts) {
    const point = day(row.startedAt);
    if (point) point.workouts += 1;
  }
  for (const row of rucks) {
    const point = day(row.startedAt);
    if (point) point.ruckMinutes = (point.ruckMinutes ?? 0) + row.durationMinutes;
  }
  for (const row of checkIns) {
    const point = dayUtc(row.date);
    if (point) point.checkedIn = true;
  }

  // A habit only counts on the weekdays it is scheduled for, and never before
  // it existed — the same rule the rest of the app uses.
  const consistency = habitConsistency(
    habits.map((habit) => ({
      id: habit.id,
      createdDay: dayKey(habit.createdAt, ctx.timezone),
      scheduleDays: habit.scheduleDays,
    })),
    habitLogs.map((log) => ({ date: ymd(log.date, 'UTC'), habitId: log.habitId })),
    dates
  );
  for (const row of consistency) {
    const point = byDate.get(row.date);
    if (!point) continue;
    point.habitsDone = row.done;
    point.habitsPossible = row.possible;
  }

  return dates.map((date) => byDate.get(date) as RecapDay);
}

/** Per-habit totals for the week, for "most consistent" and the gentle list. */
async function habitTotals(ctx: AppContext, weekStart: string) {
  const dates = weekDays(weekStart);
  const [habits, logs] = await Promise.all([
    prisma.habit.findMany({
      where: { userId: ctx.user.id, active: true },
      select: { id: true, name: true, createdAt: true, scheduleDays: true },
    }),
    prisma.habitCompletion.findMany({
      where: {
        habit: { userId: ctx.user.id, active: true },
        date: { gte: fromIso(weekStart), lte: fromIso(weekEndFor(weekStart)) },
        status: { in: ['DONE', 'TINY'] },
      },
      select: { date: true, habitId: true },
    }),
  ]);

  const done = new Map<string, number>();
  for (const log of logs) done.set(log.habitId, (done.get(log.habitId) ?? 0) + 1);

  return habits.map((habit) => {
    const createdDay = ymd(habit.createdAt, ctx.timezone);
    const possible = dates.filter(
      (date) => date >= createdDay && habit.scheduleDays.includes(fromIso(date).getUTCDay())
    ).length;
    return { id: habit.id, name: habit.name, done: done.get(habit.id) ?? 0, possible };
  });
}

/* ------------------------------------------------------------- building */

export async function computeRecap(ctx: AppContext, weekStart: string): Promise<Recap> {
  const unit = ctx.prefs.weightUnit;
  const volume = ctx.prefs.volumeUnit;
  const todayIso = ymd(new Date(), ctx.timezone);

  const [days, previousDays, habits, pactList, calorieGoal, community, achievements, allWeights] =
    await Promise.all([
      gather(ctx, weekStart),
      gather(ctx, previousWeek(weekStart)),
      habitTotals(ctx, weekStart),
      moduleOn(ctx, 'POP_PACT') ? listPacts(ctx.user.id, ctx.timezone) : Promise.resolve(null),
      getCalorieGoal(ctx.user.id),
      cheerCounts(
        ctx.user.id,
        fromIso(weekStart),
        new Date(fromIso(weekEndFor(weekStart)).getTime() + 86_400_000)
      ),
      prisma.achievement.findMany({
        where: {
          userId: ctx.user.id,
          unlockedAt: {
            gte: fromIso(weekStart),
            lt: new Date(fromIso(weekEndFor(weekStart)).getTime() + 86_400_000),
          },
        },
        orderBy: { unlockedAt: 'asc' },
      }),
      prisma.weightEntry.findMany({
        where: { userId: ctx.user.id },
        select: { loggedAt: true, weightKg: true },
        orderBy: { loggedAt: 'asc' },
        take: 2000,
      }),
    ]);

  /* ---- weight, in display units ---- */
  const beforeWeek = allWeights.filter((row) => ymd(row.loggedAt, ctx.timezone) < weekStart);
  const weightBeforeWeek =
    beforeWeek.length > 0 ? beforeWeek[beforeWeek.length - 1].weightKg : null;
  const startWeightKg = allWeights.length > 0 ? allWeights[0].weightKg : null;

  const points = allWeights.map((row) => ({ t: row.loggedAt.getTime(), kg: row.weightKg }));
  const stepKg = unit === 'LB' ? 5 / 2.2046226218 : 2.5;
  const upcoming = nextMilestone(weightMilestones(points, stepKg, ctx.prefs.goalWeightKg ?? null));
  const latestKg = points.length > 0 ? points[points.length - 1].kg : null;

  const show = (kg: number | null) => (kg === null ? null : Number(kgToDisplay(kg, unit).toFixed(1)));
  const showVolume = (ml: number | null) =>
    ml === null ? null : Number(mlToDisplay(ml, volume).toFixed(volume === 'L' ? 1 : 0));

  /* ---- personal records, all time ---- */
  const bestWalk = await prisma.walkEntry.aggregate({
    where: { userId: ctx.user.id },
    _max: { minutes: true, steps: true, distanceMeters: true },
  });
  const records: { label: string; value: string }[] = [];
  if (bestWalk._max.minutes) {
    records.push({ label: 'Longest walk', value: `${bestWalk._max.minutes} min` });
  }
  if (bestWalk._max.distanceMeters) {
    records.push({
      label: 'Furthest walk',
      value: `${metersToDisplay(bestWalk._max.distanceMeters, ctx.prefs.distanceUnit).toFixed(1)} ${distanceLabel(ctx.prefs.distanceUnit)}`,
    });
  }
  if (bestWalk._max.steps) {
    records.push({ label: 'Most steps', value: bestWalk._max.steps.toLocaleString() });
  }

  /* ---- pacts ---- */
  const dates = weekDays(weekStart);
  const pacts: RecapPact[] = (pactList?.summaries ?? []).map((summary) => {
    const byDate = new Map(summary.days.map((day) => [day.date, day.status]));
    return {
      id: summary.pact.id,
      name: summary.pact.name,
      goblinName: summary.pact.goblinName,
      goblinStyle: summary.pact.goblinStyle,
      goalType: summary.config.goalType,
      goalSentence: vocabularyFor(summary.config).targetSentence,
      unitOfTime: summary.stats.unitOfTime,
      days: dates.map((date) => {
        const status = byDate.get(date);
        return {
          date,
          status:
            status === 'SLIP'
              ? ('slip' as const)
              : status === 'WITHIN_LIMIT'
                ? ('limit' as const)
                : status
                  ? ('kept' as const)
                  : ('none' as const),
        };
      }),
      currentStreak: summary.streak.currentStreak,
      longestStreak: summary.streak.longestStreak,
      savedThisWeek: summary.pact.trackMoney ? summary.savings.savedThisWeek : null,
      savedTotal: summary.pact.trackMoney ? summary.savings.savedTotal : null,
      milestones: summary.milestones
        .filter((milestone) => {
          const when = ymd(milestone.earnedAt, ctx.timezone);
          return when >= weekStart && when <= weekEndFor(weekStart);
        })
        .map((milestone) => ({ label: milestone.label, when: ymd(milestone.earnedAt, ctx.timezone) })),
    };
  });

  /* ---- convert the day series into display units ---- */
  const toDisplay = (day: RecapDay): RecapDay => ({
    ...day,
    weightKg: show(day.weightKg),
    waterMl: showVolume(day.waterMl),
  });

  return buildRecap({
    weekStart,
    todayIso,
    enabled: {
      weight: moduleOn(ctx, 'WEIGHT'),
      calories: moduleOn(ctx, 'CALORIES'),
      protein: moduleOn(ctx, 'PROTEIN'),
      water: moduleOn(ctx, 'WATER'),
      electrolytes: moduleOn(ctx, 'ELECTROLYTES'),
      walking: moduleOn(ctx, 'WALKING'),
      steps: moduleOn(ctx, 'STEPS'),
      workouts: moduleOn(ctx, 'WORKOUTS'),
      rucking: moduleOn(ctx, 'RUCKING'),
      pacts: moduleOn(ctx, 'POP_PACT'),
      habits: moduleOn(ctx, 'HABITS'),
    },
    goals: {
      calorieGoal: calorieGoal.calories,
      proteinGoal: calorieGoal.protein,
      waterGoalMl: showVolume(ctx.prefs.dailyWaterMl) ?? 0,
      walkGoalMinutes: ctx.prefs.dailyWalkMinutes,
      stepGoal: ctx.prefs.dailyStepGoal,
      goalWeightKg: show(ctx.prefs.goalWeightKg),
      startWeightKg: show(startWeightKg),
      maxWeeklyLoss: Number(kgToDisplay(MAX_WEEKLY_LOSS_KG, unit).toFixed(1)),
    },
    days: days.map(toDisplay),
    previousDays: previousDays.map(toDisplay),
    pacts,
    habits,
    community,
    achievements: achievements.map((row) => ({
      label: row.label,
      when: ymd(row.unlockedAt, ctx.timezone),
    })),
    records,
    weightBeforeWeek: show(weightBeforeWeek),
    units: {
      weight: weightLabel(unit),
      volume: volumeLabel(volume),
      distance: distanceLabel(ctx.prefs.distanceUnit),
    },
    nextWeightMilestone:
      upcoming && latestKg !== null
        ? {
            at: show(upcoming.atKg) ?? 0,
            toGo: Number(kgToDisplay(Math.max(0, latestKg - upcoming.atKg), unit).toFixed(1)),
            fraction: Math.max(
              0,
              Math.min(1, startWeightKg !== null ? (startWeightKg - latestKg) / Math.max(1e-9, upcoming.lostKg) : 0)
            ),
          }
        : null,
  });
}

/* -------------------------------------------------------------- storage */

/**
 * Computes a week and stores it. Always recomputes: a corrected weigh-in from
 * three weeks ago should change that week's recap, not leave a stale copy.
 */
export async function saveRecap(ctx: AppContext, weekStart: string) {
  const recap = await computeRecap(ctx, weekStart);
  const todayIso = ymd(new Date(), ctx.timezone);
  const finalised = isWeekOver(weekStart, todayIso);

  return prisma.weeklyRecap.upsert({
    where: { userId_weekStart: { userId: ctx.user.id, weekStart: fromIso(weekStart) } },
    create: {
      userId: ctx.user.id,
      weekStart: fromIso(weekStart),
      weekEnd: fromIso(weekEndFor(weekStart)),
      data: recap as unknown as Prisma.InputJsonValue,
      finalisedAt: finalised ? new Date() : null,
    },
    update: {
      data: recap as unknown as Prisma.InputJsonValue,
      generatedAt: new Date(),
      finalisedAt: finalised ? new Date() : null,
    },
  });
}

/**
 * The most recent finished week, if the person has not opened it yet.
 *
 * This is what puts the card on the dashboard. A week with nothing in it at
 * all is skipped: offering a recap of a week someone was away would be noise.
 */
export async function availableRecap(
  userId: string,
  timezone: string
): Promise<{ weekStart: string; label: string } | null> {
  const todayIso = ymd(new Date(), timezone);
  const week = lastCompleteWeek(todayIso);

  const row = await prisma.weeklyRecap.findUnique({
    where: { userId_weekStart: { userId, weekStart: fromIso(week) } },
    select: { seenAt: true, dismissedAt: true, data: true },
  });
  // Dismissing takes it off the dashboard; the recap itself is kept and
  // stays readable from Progress, which is where old weeks live anyway.
  if (!row || row.seenAt || row.dismissedAt) return null;

  const data = row.data as unknown as Recap | null;
  if (!data || data.activeDays === 0) return null;

  return { weekStart: week, label: weekLabel(week) };
}

/** Takes the card off the dashboard without touching the recap itself. */
export async function dismissRecap(userId: string, weekStart: string) {
  await prisma.weeklyRecap.updateMany({
    where: { userId, weekStart: fromIso(weekStart), dismissedAt: null },
    data: { dismissedAt: new Date() },
  });
}

/** Reads one week, computing and storing it on first request. */
export async function getOrBuildRecap(ctx: AppContext, weekStart: string) {
  const existing = await prisma.weeklyRecap.findUnique({
    where: { userId_weekStart: { userId: ctx.user.id, weekStart: fromIso(weekStart) } },
  });

  // An unfinished week is recomputed on every visit, because it is still
  // changing. A finished one is only rebuilt when it has never been built.
  const todayIso = ymd(new Date(), ctx.timezone);
  if (!existing || !isWeekOver(weekStart, todayIso)) {
    return saveRecap(ctx, weekStart);
  }
  return existing;
}

/**
 * Builds the week that has just finished for everyone who has data in it.
 * Called by the scheduler; safe to run repeatedly.
 */
export async function generateDueRecaps(now = new Date()): Promise<{ built: number }> {
  const users = await prisma.user.findMany({
    where: { isParticipant: true },
    select: { id: true, timezone: true },
  });

  let built = 0;
  for (const user of users) {
    const todayIso = ymd(now, user.timezone);
    const week = lastCompleteWeek(todayIso);
    const existing = await prisma.weeklyRecap.findUnique({
      where: { userId_weekStart: { userId: user.id, weekStart: fromIso(week) } },
      select: { id: true, finalisedAt: true },
    });
    if (existing?.finalisedAt) continue;

    try {
      const ctx = await getContextFor(user.id);
      await saveRecap(ctx, week);
      built += 1;
    } catch (error) {
      console.error('[recap] could not build a week for a user', error);
    }
  }
  return { built };
}

export { weekStartFor, weekLabel, addDaysIso };
