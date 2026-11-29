import 'server-only';
import { prisma } from './prisma';
import { dayKey, ymd } from './dates';
import { habitsTriggeredBy, type AutoSource, type HabitRule } from './habit-auto';

/**
 * Keeps automatic votes in step with the logs that earn them.
 *
 * Every logging endpoint calls `syncAutoVotes` after it writes or deletes.
 * The call is deliberately fire-and-forget at the call site: a vote failing
 * to tick must never fail the log entry itself, because the entry is the real
 * record and the vote is a convenience on top of it.
 */

/** Still-true activity for a source on a day, so a delete can be judged. */
async function stillHappened(
  userId: string,
  source: AutoSource,
  day: Date,
  timezone: string,
  pactId?: string
): Promise<boolean> {
  const start = day;
  const end = new Date(day.getTime() + 86_400_000);
  const within = { gte: start, lt: end };

  switch (source) {
    case 'WEIGHT':
      return (await prisma.weightEntry.count({ where: { userId, loggedAt: within } })) > 0;
    case 'WATER':
      return (await prisma.waterEntry.count({ where: { userId, loggedAt: within } })) > 0;
    case 'FOOD':
      return (await prisma.foodLogEntry.count({ where: { userId, date: day } })) > 0;
    case 'WALK':
      return (await prisma.walkEntry.count({ where: { userId, loggedAt: within } })) > 0;
    case 'STEPS':
      return (await prisma.stepEntry.count({ where: { userId, date: day } })) > 0;
    case 'WORKOUT':
      return (await prisma.workout.count({ where: { userId, startedAt: within } })) > 0;
    case 'CHECKIN':
      return (await prisma.dailyCheckIn.count({ where: { userId, date: day } })) > 0;
    case 'ELECTROLYTES':
      return (await prisma.electrolyteEntry.count({ where: { userId, loggedAt: within } })) > 0;
    case 'FAST':
      return (
        (await prisma.fast.count({ where: { userId, endAt: { not: null, ...within } } })) > 0
      );
    case 'PHOTO':
      return (await prisma.progressPhoto.count({ where: { userId, capturedAt: within } })) > 0;
    case 'PACT': {
      const dayString = ymd(day, 'UTC');
      return (
        (await prisma.pactDay.count({
          where: {
            pact: { userId, ...(pactId ? { id: pactId } : {}) },
            date: new Date(`${dayString}T00:00:00.000Z`),
            status: { not: 'SLIP' },
          },
        })) > 0
      );
    }
    default:
      return false;
  }
}

/**
 * Ticks or un-ticks the habits tied to one kind of activity for one day.
 *
 * `when` is any instant on the day the activity belongs to; the calendar day
 * is resolved in the person's own timezone.
 */
export async function syncAutoVotes(params: {
  userId: string;
  timezone: string;
  source: AutoSource;
  when: Date;
  pactId?: string;
}): Promise<void> {
  const { userId, timezone, source, when, pactId } = params;
  const day = dayKey(when, timezone);
  const dayString = ymd(day, 'UTC');
  // Habit.scheduleDays is 0 = Sunday, which is what getUTCDay gives for a
  // date-only value.
  const weekday = day.getUTCDay();

  const habits = await prisma.habit.findMany({
    where: { userId, active: true, autoSource: source },
    select: { id: true, autoSource: true, autoPactId: true, scheduleDays: true, createdAt: true },
  });
  if (habits.length === 0) return;

  const rules: HabitRule[] = habits.map((habit) => ({
    id: habit.id,
    autoSource: habit.autoSource,
    autoPactId: habit.autoPactId,
    scheduleDays: habit.scheduleDays,
    createdDay: ymd(dayKey(habit.createdAt, timezone), 'UTC'),
  }));

  const matched = habitsTriggeredBy(rules, { source, date: dayString, weekday, pactId });
  if (matched.length === 0) return;

  const active = await stillHappened(userId, source, day, timezone, pactId);

  if (active) {
    for (const habitId of matched) {
      // A tick the person made by hand is left exactly as it is.
      await prisma.habitCompletion.upsert({
        where: { habitId_date: { habitId, date: day } },
        create: { habitId, date: day, status: 'DONE', auto: true },
        update: {},
      });
    }
    return;
  }

  // The activity is gone. Only automatic ticks are withdrawn.
  await prisma.habitCompletion.deleteMany({
    where: { habitId: { in: matched }, date: day, auto: true },
  });
}

/** Never lets a vote problem break the log entry that triggered it. */
export function syncAutoVotesQuietly(params: Parameters<typeof syncAutoVotes>[0]): Promise<void> {
  return syncAutoVotes(params).catch((error) => {
    console.error('[habits] could not sync an automatic vote', error);
  });
}
