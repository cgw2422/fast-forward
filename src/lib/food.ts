import 'server-only';
import { prisma } from './prisma';
import { dayKey } from './dates';
import type { MealSlot } from '@prisma/client';
import { sumNutrition } from './food-math';

export * from './food-math';

export const MEAL_SLOTS: MealSlot[] = ['BREAKFAST', 'LUNCH', 'DINNER', 'SNACK'];

export const SLOT_LABEL: Record<MealSlot, string> = {
  BREAKFAST: 'Breakfast',
  LUNCH: 'Lunch',
  DINNER: 'Dinner',
  SNACK: 'Snacks',
};

/**
 * Records that a food was used, which is what powers "recent" and "frequent"
 * without the user maintaining a library by hand.
 */
export async function touchFood(foodId: string) {
  await prisma.foodItem
    .update({ where: { id: foodId }, data: { useCount: { increment: 1 }, lastUsedAt: new Date() } })
    .catch(() => {});
}

export async function getDayTotals(userId: string, date: Date, timezone: string) {
  const day = dayKey(date, timezone);
  const entries = await prisma.foodLogEntry.findMany({
    where: { userId, date: day },
    orderBy: { loggedAt: 'asc' },
  });
  return { entries, totals: sumNutrition(entries) };
}

/**
 * The goal for a day: a challenge goal overrides the personal one, so a
 * participant can run a challenge target without rewriting their own.
 */
export async function getCalorieGoal(userId: string): Promise<{ calories: number; protein: number | null }> {
  const membership = await prisma.challengeParticipant.findFirst({
    where: {
      userId,
      paused: false,
      leftAt: null,
      challenge: { status: 'ACTIVE' },
      calorieGoal: { not: null },
    },
    orderBy: { joinedAt: 'desc' },
  });
  if (membership?.calorieGoal) {
    return { calories: membership.calorieGoal, protein: membership.proteinGoal ?? null };
  }
  const prefs = await prisma.userPreference.findUnique({ where: { userId } });
  return { calories: prefs?.dailyCalorieGoal ?? 2000, protein: prefs?.dailyProteinGoal ?? null };
}
