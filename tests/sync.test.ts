/**
 * Everything on the dashboard that is derived from something else, checked
 * against the thing it is derived from.
 *
 * The complaint this answers: numbers that disagree. A vote that stays ticked
 * after the log is deleted, a streak that counts a day nobody recorded, a
 * money figure that does not match the price, a completion ring that says
 * something different from the list below it.
 *
 * Runs against a real database: these are joins and writes, not arithmetic.
 * Run with: npm run test:sync
 */
import { PrismaClient } from '@prisma/client';
import { syncAutoVotes } from '../src/lib/habit-sync';
import { summarisePact, recordDay } from '../src/lib/pacts';
import { scoreTrackedDay, completionForDay } from '../src/lib/day-score';
import { buildWeightSummary } from '../src/lib/weight-math';
import { unreadCount, notificationCentre } from '../src/lib/notifications';
import { challengeProgress } from '../src/lib/challenge';

const prisma = new PrismaClient();
const TZ = 'America/Chicago';
let passed = 0;
let failed = 0;

function check(label: string, actual: unknown, expected: unknown) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  ok ? (passed += 1) : (failed += 1);
  console.log(
    `  ${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : `\n        got ${JSON.stringify(actual)}, want ${JSON.stringify(expected)}`}`
  );
}

/** Midnight UTC for the day an instant falls in, the way the app stores days. */
function dayKey(date: Date): Date {
  return new Date(`${date.toISOString().slice(0, 10)}T00:00:00.000Z`);
}

async function voteFor(habitId: string, day: Date) {
  return prisma.habitCompletion.findUnique({
    where: { habitId_date: { habitId, date: day } },
  });
}

async function main() {
  const stamp = Date.now();
  const user = await prisma.user.create({
    data: {
      email: `sync-${stamp}@t.test`,
      name: 'Sync Test',
      passwordHash: 'x',
      timezone: TZ,
      onboardingCompletedAt: new Date(),
      onboardingVersion: 1,
    },
  });
  await prisma.userPreference.create({ data: { userId: user.id } });
  await prisma.notificationPreference.create({ data: { userId: user.id } });

  const today = dayKey(new Date());
  const everyDay = [0, 1, 2, 3, 4, 5, 6];

  const waterHabit = await prisma.habit.create({
    data: { userId: user.id, name: 'Drink water', autoSource: 'WATER', scheduleDays: everyDay },
  });
  const weightHabit = await prisma.habit.create({
    data: { userId: user.id, name: 'Weigh in', autoSource: 'WEIGHT', scheduleDays: everyDay },
  });
  const handHabit = await prisma.habit.create({
    data: { userId: user.id, name: 'Read a chapter', scheduleDays: everyDay },
  });

  console.log('Hydration logs and the hydration vote');
  {
    const first = await prisma.waterEntry.create({
      data: { userId: user.id, volumeMl: 500, loggedAt: new Date() },
    });
    await syncAutoVotes({ userId: user.id, timezone: TZ, source: 'WATER', when: new Date() });
    check('logging water ticks the vote', (await voteFor(waterHabit.id, today))?.status, 'DONE');
    check('and marks it as automatic', (await voteFor(waterHabit.id, today))?.auto, true);

    const second = await prisma.waterEntry.create({
      data: { userId: user.id, volumeMl: 250, loggedAt: new Date() },
    });
    await prisma.waterEntry.delete({ where: { id: second.id } });
    await syncAutoVotes({ userId: user.id, timezone: TZ, source: 'WATER', when: new Date() });
    check(
      'deleting one of two entries leaves the vote',
      (await voteFor(waterHabit.id, today))?.status,
      'DONE'
    );

    await prisma.waterEntry.delete({ where: { id: first.id } });
    await syncAutoVotes({ userId: user.id, timezone: TZ, source: 'WATER', when: new Date() });
    check('deleting the last one withdraws it', await voteFor(waterHabit.id, today), null);

    // A tick made by hand is the person's own statement and is never undone.
    await prisma.habitCompletion.create({
      data: { habitId: waterHabit.id, date: today, status: 'DONE', auto: false },
    });
    await syncAutoVotes({ userId: user.id, timezone: TZ, source: 'WATER', when: new Date() });
    check(
      'a hand-made tick survives having no log',
      (await voteFor(waterHabit.id, today))?.status,
      'DONE'
    );
    await prisma.habitCompletion.deleteMany({ where: { habitId: waterHabit.id } });
  }

  console.log('\nWeigh-ins and the weight vote');
  {
    const entry = await prisma.weightEntry.create({
      data: { userId: user.id, weightKg: 92, loggedAt: new Date() },
    });
    await syncAutoVotes({ userId: user.id, timezone: TZ, source: 'WEIGHT', when: new Date() });
    check('a weigh-in ticks its vote', (await voteFor(weightHabit.id, today))?.status, 'DONE');

    const summary = buildWeightSummary([{ weightKg: 92, loggedAt: entry.loggedAt }], 10, 30);
    check('one weigh-in is a starting point', summary.current, 92);
    check('with no change to report', summary.change, null);

    await prisma.weightEntry.delete({ where: { id: entry.id } });
    await syncAutoVotes({ userId: user.id, timezone: TZ, source: 'WEIGHT', when: new Date() });
    check('deleting it withdraws the vote', await voteFor(weightHabit.id, today), null);
  }

  console.log('\nA pact, its vote, its streak and its money');
  {
    const pact = await prisma.pact.create({
      data: {
        userId: user.id,
        name: 'No soda',
        habitKey: 'SODA',
        goblinName: 'The Fizz Goblin',
        goblinStyle: 'CUP',
        mode: 'ELIMINATE',
        unit: 'DRINKS',
        startDate: new Date(today.getTime() - 2 * 86_400_000),
        streakStart: new Date(today.getTime() - 2 * 86_400_000),
        baselineAmount: 3,
        costPerItem: 2,
        trackMoney: true,
      },
    });
    const pactHabit = await prisma.habit.create({
      data: {
        userId: user.id,
        name: 'Keep my pact',
        autoSource: 'PACT',
        autoPactId: pact.id,
        scheduleDays: everyDay,
      },
    });

    await recordDay(pact, new Date(today.getTime() - 86_400_000), 0, null, TZ);
    await recordDay(pact, today, 0, null, TZ);
    await syncAutoVotes({
      userId: user.id,
      timezone: TZ,
      source: 'PACT',
      when: new Date(),
      pactId: pact.id,
    });
    check('recording the pact ticks its vote', (await voteFor(pactHabit.id, today))?.status, 'DONE');

    const summary = await summarisePact(
      await prisma.pact.findFirstOrThrow({ where: { id: pact.id } }),
      TZ
    );
    check('two clear days is a streak of two', summary.stats.currentStreak, 2);
    check('both count as successes', summary.stats.successfulDays, 2);
    check('and both are recorded', summary.stats.recordedDays, 2);
    // Three a day avoided, at two each, for two days.
    check('money saved matches the price', summary.savings.savedTotal, 12);
    check('and the count avoided', summary.savings.itemsAvoided, 6);

    // The day before the pact started is not a missed day.
    check('days since starting counts from the start', summary.stats.totalDays, 3);

    // A day nobody recorded is neither a win nor a loss.
    const judged = summary.stats;
    check('the unrecorded day is not counted as a success', judged.successfulDays < judged.totalDays, true);

    await prisma.pactDay.deleteMany({ where: { pactId: pact.id, date: today } });
    await syncAutoVotes({
      userId: user.id,
      timezone: TZ,
      source: 'PACT',
      when: new Date(),
      pactId: pact.id,
    });
    check('removing the record withdraws the vote', await voteFor(pactHabit.id, today), null);

    const after = await summarisePact(
      await prisma.pact.findFirstOrThrow({ where: { id: pact.id } }),
      TZ
    );
    check('and the streak no longer counts today', after.stats.currentStreak, 1);
    check('nor does the money', after.savings.savedTotal, 6);

    await prisma.habit.delete({ where: { id: pactHabit.id } });
    await prisma.pact.delete({ where: { id: pact.id } });
  }

  console.log('\nThe ring and the vote list agree');
  {
    await prisma.habitCompletion.create({
      data: { habitId: handHabit.id, date: today, status: 'DONE', auto: false },
    });
    const votes = { done: 1, possible: 3 };
    const trackers = scoreTrackedDay(
      {
        calories: null,
        protein: null,
        waterMl: 0,
        weightKg: null,
        habitsDone: 1,
        habitsPossible: 3,
        walkMinutes: 0,
        steps: 0,
        checkedIn: false,
      },
      {
        calorieGoal: 2000,
        proteinGoal: 150,
        waterGoalMl: 3000,
        walkGoalMinutes: 30,
        stepGoal: 8000,
      },
      {
        calories: true,
        water: true,
        walking: true,
        steps: false,
        weight: true,
        habits: true,
        checkIn: true,
      }
    );
    const completion = completionForDay(votes, trackers);
    check('votes decide the ring when there are any', completion.basis, 'votes');
    check('and the figures are the vote figures', [completion.met, completion.total], [1, 3]);
    check('the percentage is rounded from those', completion.percent, 33);

    const none = completionForDay({ done: 0, possible: 0 }, trackers);
    check('with no votes it falls back to trackers', none.basis, 'trackers');
    check('and never invents a total', none.total, trackers.total);
  }

  console.log('\nThe bell agrees with the list');
  {
    const sender = await prisma.user.create({
      data: { email: `sender-${stamp}@t.test`, name: 'Sender', passwordHash: 'x', timezone: TZ },
    });
    const relationship = await prisma.familyRelationship.create({
      data: { ownerId: user.id, viewerId: sender.id, role: 'ADULT_VIEWER' },
    });

    const before = await unreadCount(user.id);
    await prisma.familyMessage.create({
      data: {
        ownerId: user.id,
        senderId: sender.id,
        body: 'Proud of you!',
        kind: 'ENCOURAGEMENT',
      },
    });
    const after = await unreadCount(user.id);
    check('an unread message adds one', after - before, 1);

    const items = await notificationCentre(user.id);
    check('and appears in the list', items.some((item) => item.kind === 'encouragement'), true);
    check(
      'the count matches the unread items',
      after,
      items.filter((item) => item.unread).length
    );

    await prisma.familyMessage.updateMany({
      where: { ownerId: user.id },
      data: { readAt: new Date() },
    });
    check('reading it takes the count back down', await unreadCount(user.id), before);

    await prisma.familyRelationship.delete({ where: { id: relationship.id } });
    await prisma.user.delete({ where: { id: sender.id } });
  }

  console.log('\nChallenge day numbering');
  {
    const start = new Date(today.getTime() - 9 * 86_400_000);
    const challenge = await prisma.challenge.create({
      data: {
        name: 'Ninety days',
        startDate: start,
        endDate: new Date(start.getTime() + 89 * 86_400_000),
        ownerId: user.id,
      },
    });
    const progress = challengeProgress(challenge, TZ);
    check('the first day is day one, not day zero', progress.dayNumber, 10);
    check('the length is inclusive of both ends', progress.totalDays, 90);
    check('and the remainder adds up', progress.dayNumber + progress.daysRemaining, 90);
    await prisma.challenge.delete({ where: { id: challenge.id } });
  }

  await prisma.user.delete({ where: { id: user.id } });
  console.log(`\n${passed} passed, ${failed} failed`);
  await prisma.$disconnect();
  process.exit(failed === 0 ? 0 : 1);
}

main().catch(async (error) => {
  console.error(error);
  await prisma.$disconnect();
  process.exit(1);
});
