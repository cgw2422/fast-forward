import 'server-only';
import { prisma } from './prisma';
import { logTimeline } from './timeline';
import { notifySharedWin } from './connection-notify';

/**
 * Unlocks are idempotent — the unique index does the deduping, so callers can
 * fire this on every log without checking first.
 * Returns the label when it is newly unlocked so the UI can celebrate once.
 */
export async function unlockAchievement(params: {
  userId: string;
  key: string;
  category: string;
  label: string;
}): Promise<string | null> {
  const existing = await prisma.achievement.findUnique({
    where: { userId_key: { userId: params.userId, key: params.key } },
  });
  if (existing) return null;

  await prisma.achievement.create({
    data: { userId: params.userId, key: params.key, category: params.category, label: params.label },
  });
  await logTimeline({
    userId: params.userId,
    type: 'ACHIEVEMENT',
    occurredAt: new Date(),
    title: params.label,
    detail: 'Achievement unlocked',
  });
  // Anybody they share milestones with hears about it, if they asked to.
  // Failing to notify must never fail the unlock itself.
  await notifySharedWin(params.userId, {
    label: params.label,
    message: 'Achievement unlocked',
    key: `achievement:${params.key}`,
  }).catch(() => undefined);
  return params.label;
}

/**
 * Participation achievements. Every one of these is earned by showing up —
 * logging, reflecting, taking the photo — and none by eating less, weighing
 * less or fasting longer. That is deliberate: the app should never make
 * restriction feel like the way to win.
 */
export const PARTICIPATION_ACHIEVEMENTS: {
  key: string;
  label: string;
  /** Days with at least one entry of any kind. */
  daysLogged: number;
}[] = [
  { key: 'showed_up_1', label: 'Day One', daysLogged: 1 },
  { key: 'showed_up_7', label: 'A Full Week In', daysLogged: 7 },
  { key: 'showed_up_30', label: 'Thirty Days of Showing Up', daysLogged: 30 },
  { key: 'showed_up_60', label: 'Sixty Days Deep', daysLogged: 60 },
  { key: 'showed_up_90', label: 'Ninety Days. Finished.', daysLogged: 90 },
];

export const REFLECTION_ACHIEVEMENTS: { key: string; label: string; checkIns: number }[] = [
  { key: 'reflected_1', label: 'Told Yourself the Truth', checkIns: 1 },
  { key: 'reflected_10', label: 'Ten Honest Check-Ins', checkIns: 10 },
  { key: 'reflected_40', label: 'Forty Days of Noticing', checkIns: 40 },
];

/**
 * Called after any entry is logged. Counts distinct days with activity and
 * check-ins written, and unlocks whatever that crosses. Idempotent.
 */
export async function evaluateParticipation(userId: string): Promise<string | null> {
  const [days, checkIns] = await Promise.all([
    prisma.$queryRaw<{ count: bigint }[]>`
      SELECT COUNT(DISTINCT day)::bigint AS count FROM (
        SELECT "date" AS day FROM "FoodLogEntry" WHERE "userId" = ${userId}
        UNION SELECT "date" FROM "DailyCheckIn" WHERE "userId" = ${userId}
        UNION SELECT DATE("loggedAt") FROM "WaterEntry" WHERE "userId" = ${userId}
        UNION SELECT DATE("loggedAt") FROM "WeightEntry" WHERE "userId" = ${userId}
        UNION SELECT DATE("loggedAt") FROM "WalkEntry" WHERE "userId" = ${userId}
        UNION SELECT "date" FROM "HabitCompletion" hc
          JOIN "Habit" h ON h.id = hc."habitId" WHERE h."userId" = ${userId}
      ) AS activity
    `,
    prisma.dailyCheckIn.count({ where: { userId } }),
  ]);

  const daysLogged = Number(days[0]?.count ?? 0);
  let unlocked: string | null = null;

  for (const milestone of PARTICIPATION_ACHIEVEMENTS) {
    if (daysLogged < milestone.daysLogged) continue;
    const label = await unlockAchievement({
      userId,
      key: milestone.key,
      category: 'participation',
      label: milestone.label,
    });
    unlocked = label ?? unlocked;
  }

  for (const milestone of REFLECTION_ACHIEVEMENTS) {
    if (checkIns < milestone.checkIns) continue;
    const label = await unlockAchievement({
      userId,
      key: milestone.key,
      category: 'participation',
      label: milestone.label,
    });
    unlocked = label ?? unlocked;
  }

  return unlocked;
}
