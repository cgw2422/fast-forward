import 'server-only';
import { prisma } from './prisma';
import { dayRange, todayKey, weekdayIndex } from './dates';
import { getLoadComparison, getPackStats } from './ruck';
import type { AccessScope } from './authz';

/** Days from the streak anchor to today, inclusive. */
function pactStreak(streakStart: Date, timezone: string): number {
  const today = todayKey(timezone);
  const diff = Math.round((today.getTime() - streakStart.getTime()) / 86_400_000);
  return Math.max(0, diff + 1);
}


/**
 * Builds the family dashboard. Every section is gated on a module the owner
 * actually granted — an ungranted module returns null and renders nothing at
 * all, rather than a locked placeholder.
 */
export async function getFamilySnapshot(scope: AccessScope, timezone: string, now = new Date()) {
  const ownerId = scope.ownerId;
  const { start, end } = dayRange(now, timezone);
  const range = { gte: start, lt: end };
  const has = (m: Parameters<typeof scope.modules.has>[0]) => scope.modules.has(m);

  const [sharedPacts, walks, rucks, habits, completions, achievements, packStats] =
    await Promise.all([
      // Pacts a person chose to share. Streak, goblin and milestones only —
      // never a figure derived from weight.
      has('POP_PACT')
        ? prisma.pact.findMany({
            where: { userId: ownerId, status: 'ACTIVE', shareWithSupporters: true },
            include: { milestones: { orderBy: { earnedAt: 'desc' }, take: 3 } },
            orderBy: { createdAt: 'asc' },
          })
        : null,
      has('WALKING')
        ? prisma.walkEntry.aggregate({
            where: { userId: ownerId, loggedAt: range },
            _sum: { minutes: true, distanceMeters: true },
          })
        : null,
      has('RUCKING')
        ? prisma.ruckSession.findFirst({ where: { userId: ownerId }, orderBy: { startedAt: 'desc' } })
        : null,
      has('TINY_WINS')
        ? prisma.habit.findMany({ where: { userId: ownerId, active: true }, orderBy: { sortOrder: 'asc' } })
        : null,
      has('TINY_WINS')
        ? prisma.habitCompletion.findMany({ where: { habit: { userId: ownerId }, date: todayKey(timezone) } })
        : null,
      has('MILESTONES')
        ? prisma.achievement.findMany({ where: { userId: ownerId }, orderBy: { unlockedAt: 'desc' }, take: 6 })
        : null,
      has('RUCKING') ? getPackStats(ownerId) : null,
    ]);

  // Weight, body measurements and progress photos are not in this snapshot
  // at all. They are private to the person they belong to, so there is no
  // query to gate and nothing for a caller to accidentally render.

  const dow = weekdayIndex(now, timezone);
  const scheduled = (habits ?? []).filter((h) => h.scheduleDays.includes(dow));
  const doneIds = new Set((completions ?? []).filter((c) => c.status !== 'SKIPPED').map((c) => c.habitId));

  return {
    pacts: (sharedPacts ?? []).map((pact) => ({
      id: pact.id,
      name: pact.name,
      goblinName: pact.goblinName,
      goblinStyle: pact.goblinStyle,
      currentStreak: pactStreak(pact.streakStart, timezone),
      longestStreak: pact.longestStreakDays,
      trackMoney: pact.trackMoney,
      milestones: pact.milestones.map((m) => ({ id: m.id, label: m.label, earnedAt: m.earnedAt })),
    })),
    popStreak: sharedPacts && sharedPacts.length > 0 ? pactStreak(sharedPacts[0]!.streakStart, timezone) : null,
    promiseKeptToday:
      sharedPacts && sharedPacts.length > 0 ? pactStreak(sharedPacts[0]!.streakStart, timezone) > 0 : null,
    walkMinutes: walks ? (walks._sum.minutes ?? 0) : null,
    walkMeters: walks ? (walks._sum.distanceMeters ?? 0) : null,
    latestRuck: rucks
      ? {
          packWeightKg: rucks.packWeightKg,
          distanceMeters: rucks.distanceMeters,
          durationMinutes: rucks.durationMinutes,
          startedAt: rucks.startedAt,
        }
      : null,
    packStats,
    load: null,
    weightProgress: null,
    habits: scheduled.map((h) => ({ id: h.id, name: h.name, done: doneIds.has(h.id) })),
    votesCast: scheduled.filter((h) => doneIds.has(h.id)).length,
    votesTotal: scheduled.length,
    achievements: (achievements ?? []).map((a) => ({ id: a.id, label: a.label, unlockedAt: a.unlockedAt })),
    photos: [] as { id: string; capturedAt: Date; angle: string }[],
  };
}
