import 'server-only';
import { prisma } from './prisma';
import { todayKey, daysBetween } from './dates';
import type { Challenge, ChallengeParticipant } from '@prisma/client';

/**
 * Challenges are reusable: a 90-day run is just a start and end date. Membership
 * is deliberately independent of sharing — joining a challenge grants nobody
 * access to anyone's private health data.
 */

export type ChallengeProgress = {
  totalDays: number;
  dayNumber: number;
  daysRemaining: number;
  progress: number;
  hasStarted: boolean;
  hasEnded: boolean;
};

export function challengeProgress(challenge: Pick<Challenge, 'startDate' | 'endDate'>, timezone: string): ChallengeProgress {
  const today = todayKey(timezone);
  const totalDays = Math.max(1, daysBetween(challenge.startDate, challenge.endDate) + 1);
  const elapsed = daysBetween(challenge.startDate, today);

  const hasStarted = elapsed >= 0;
  const dayNumber = hasStarted ? Math.min(elapsed + 1, totalDays) : 0;
  const daysRemaining = Math.max(0, daysBetween(today, challenge.endDate));
  const hasEnded = daysBetween(today, challenge.endDate) < 0;

  return {
    totalDays,
    dayNumber,
    daysRemaining,
    progress: hasEnded ? 1 : hasStarted ? dayNumber / totalDays : 0,
    hasStarted,
    hasEnded,
  };
}

/** The day number a date falls on, for labelling photos and entries. */
export function challengeDayFor(challenge: Pick<Challenge, 'startDate'>, date: Date): number | null {
  const diff = daysBetween(challenge.startDate, date);
  return diff < 0 ? null : diff + 1;
}

/** The caller's current active challenge, if any. */
export async function getActiveChallenge(userId: string) {
  const membership = await prisma.challengeParticipant.findFirst({
    where: { userId, leftAt: null, challenge: { status: 'ACTIVE' } },
    include: { challenge: true },
    orderBy: { joinedAt: 'desc' },
  });
  return membership ?? null;
}

export async function listChallengesFor(userId: string) {
  return prisma.challengeParticipant.findMany({
    where: { userId },
    include: {
      challenge: {
        include: { _count: { select: { participants: true } } },
      },
    },
    orderBy: { joinedAt: 'desc' },
  });
}

/**
 * Effective goals for a participant: challenge overrides where set, personal
 * preferences otherwise. Pausing falls back to personal goals entirely.
 */
export async function effectiveGoals(userId: string) {
  const [prefs, membership] = await Promise.all([
    prisma.userPreference.findUnique({ where: { userId } }),
    prisma.challengeParticipant.findFirst({
      where: { userId, paused: false, leftAt: null, challenge: { status: 'ACTIVE' } },
      orderBy: { joinedAt: 'desc' },
    }),
  ]);

  return {
    calories: membership?.calorieGoal ?? prefs?.dailyCalorieGoal ?? 2000,
    protein: membership?.proteinGoal ?? prefs?.dailyProteinGoal ?? null,
    waterMl: membership?.waterGoalMl ?? prefs?.dailyWaterMl ?? 3549.4,
    habitsPerDay: membership?.habitGoalPerDay ?? null,
    goalWeightKg: membership?.goalWeightKg ?? prefs?.goalWeightKg ?? null,
    startWeightKg: membership?.startWeightKg ?? null,
    fromChallenge: Boolean(membership),
  };
}

/**
 * Per-day participation for a challenge member. "Participation" counts logging
 * activity and habit completion — deliberately not weight lost, calories under
 * target, or fasting duration, so nobody is ranked on restriction.
 */
export async function participationSummary(
  userId: string,
  start: Date,
  end: Date
): Promise<{ daysLogged: number; habitRate: number; checkIns: number }> {
  const [foodDays, habitRows, habitTotal, checkIns] = await Promise.all([
    prisma.foodLogEntry.findMany({
      where: { userId, date: { gte: start, lte: end } },
      distinct: ['date'],
      select: { date: true },
    }),
    prisma.habitCompletion.count({
      where: { habit: { userId }, date: { gte: start, lte: end }, status: { not: 'SKIPPED' } },
    }),
    prisma.habit.count({ where: { userId, active: true } }),
    prisma.dailyCheckIn.count({ where: { userId, date: { gte: start, lte: end } } }),
  ]);

  const days = Math.max(1, daysBetween(start, end) + 1);
  const possible = habitTotal * days;

  return {
    daysLogged: foodDays.length,
    habitRate: possible > 0 ? habitRows / possible : 0,
    checkIns,
  };
}

export type MembershipWithChallenge = ChallengeParticipant & { challenge: Challenge };
