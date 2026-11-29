/**
 * Pact savings, streaks and milestones. Pure functions, no database.
 * Run with: npm run test:pact
 */
import {
  combineSavings,
  computeSavings,
  earnedMilestones,
  goblinStage,
  nextMilestone,
  perDay,
  projectSavings,
  summariseStreak,
  unlockedStages,
  type RecordedDay,
} from '../src/lib/pact-math';

let passed = 0;
let failed = 0;

function check(label: string, actual: unknown, expected: unknown) {
  const ok = String(actual) === String(expected);
  ok ? (passed += 1) : (failed += 1);
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : `\n        got ${actual}, want ${expected}`}`);
}

const day = (date: string, over: Partial<RecordedDay> = {}): RecordedDay => ({
  date,
  status: 'CLEAN',
  itemsConsumed: 0,
  baselinePerDay: 2,
  costPerItem: 3,
  ...over,
});

console.log('\nBaselines convert to a daily rate');
{
  check('per day stays as it is', perDay(2, 'DAY'), 2);
  check('per week divides by seven', perDay(14, 'WEEK'), 2);
  check('per month divides by thirty', perDay(60, 'MONTH'), 2);
  check('nothing entered means nothing', perDay(null, 'DAY'), 0);
  check('a negative baseline is ignored', perDay(-5, 'DAY'), 0);
}

console.log('\nThe worked example from the brief: 2 drinks a day at $3');
{
  const projection = projectSavings(2, 'DAY', 3, 'ELIMINATE');
  check('daily', projection.perDay, 6);
  check('weekly', projection.perWeek, 42);
  check('30 days', projection.days30, 180);
  check('60 days', projection.days60, 360);
  check('90 days', projection.days90, 540);
  check('one year', projection.perYear, 2190);
}

console.log('\nReducing saves the difference, not the lot');
{
  const projection = projectSavings(2, 'DAY', 3, 'REDUCE', 1, 'DAY');
  check('one a day instead of two saves $3', projection.perDay, 3);
  const none = projectSavings(2, 'DAY', 3, 'REDUCE', 5, 'DAY');
  check('a limit above the baseline saves nothing', none.perDay, 0);
}

console.log('\nSavings count recorded days only');
{
  const days = [day('2026-11-27'), day('2026-11-28'), day('2026-11-29')];
  const savings = computeSavings(days, '2026-11-29', '2026-11-23', '2026-11-01');
  check('three recorded days at $6', savings.savedTotal, 18);
  check('six items avoided', savings.itemsAvoided, 6);
  check('today alone', savings.savedToday, 6);
  check('days recorded is the basis', savings.daysRecorded, 3);

  // The crucial one: a gap in the record is not a win.
  const withGap = computeSavings([day('2026-11-01'), day('2026-11-29')], '2026-11-29', '2026-11-23', '2026-11-01');
  check('a month apart still only counts two days', withGap.savedTotal, 12);
  check('and only the recorded ones', withGap.daysRecorded, 2);
}

console.log('\nActual consumption reduces the saving');
{
  const days = [day('2026-11-29', { itemsConsumed: 1, status: 'WITHIN_LIMIT' })];
  const savings = computeSavings(days, '2026-11-29', '2026-11-23', '2026-11-01');
  check('one of two drunk saves one', savings.itemsAvoided, 1);
  check('which is $3', savings.savedTotal, 3);

  const blowout = computeSavings(
    [day('2026-11-29', { itemsConsumed: 5, status: 'SLIP' })],
    '2026-11-29',
    '2026-11-23',
    '2026-11-01'
  );
  check('going over the baseline never saves a negative amount', blowout.savedTotal, 0);
  check('nor avoids a negative number of items', blowout.itemsAvoided, 0);
}

console.log('\nChanging the price does not rewrite history');
{
  // Two days recorded at the old price, one at the new one.
  const days = [
    day('2026-11-27', { costPerItem: 2 }),
    day('2026-11-28', { costPerItem: 2 }),
    day('2026-11-29', { costPerItem: 4 }),
  ];
  const savings = computeSavings(days, '2026-11-29', '2026-11-23', '2026-11-01');
  check('old days keep the old price', savings.savedTotal, 2 * 2 * 2 + 2 * 4);
}

console.log('\nWindows');
{
  const days = [day('2026-10-15'), day('2026-11-25'), day('2026-11-29')];
  const savings = computeSavings(days, '2026-11-29', '2026-11-23', '2026-11-01');
  check('this week counts two', savings.savedThisWeek, 12);
  check('this month counts two', savings.savedThisMonth, 12);
  check('all time counts three', savings.savedTotal, 18);
}

console.log('\nCombining pacts does not double count');
{
  const soda = { habitKey: 'SODA', savings: computeSavings([day('2026-11-29')], '2026-11-29', '2026-11-23', '2026-11-01') };
  const fastFood = {
    habitKey: 'FAST_FOOD',
    savings: computeSavings([day('2026-11-29', { baselinePerDay: 1, costPerItem: 10 })], '2026-11-29', '2026-11-23', '2026-11-01'),
  };
  const combined = combineSavings([soda, fastFood]);
  check('different habits add up', combined.savedTotal, 16);
  check('and nothing is flagged', combined.overlapping, false);

  const duplicate = combineSavings([soda, { ...soda }]);
  check('the same habit twice counts once', duplicate.savedTotal, 6);
  check('and the overlap is flagged', duplicate.overlapping, true);
}

console.log('\nStreaks survive a setback');
{
  const days = [
    day('2026-11-20'),
    day('2026-11-21'),
    day('2026-11-22'),
    day('2026-11-23', { status: 'SLIP', itemsConsumed: 2 }),
    day('2026-11-24'),
    day('2026-11-25'),
  ];
  const summary = summariseStreak(days, '2026-11-20', '2026-11-24', '2026-11-25', 0);
  check('the current streak runs from the new anchor', summary.currentStreak, 2);
  check('the best run before the slip is remembered', summary.longestStreak, 3);
  check('kept days still count the five', summary.successfulDays, 5);
  check('days since starting', summary.daysSinceStart, 6);

  const withStored = summariseStreak(days, '2026-11-20', '2026-11-24', '2026-11-25', 42);
  check('a longer stored record is never lowered', withStored.longestStreak, 42);
}

console.log('\nMilestones');
{
  const summary = summariseStreak([day('2026-11-29')], '2026-11-01', '2026-11-01', '2026-11-29', 0);
  const savings = computeSavings([day('2026-11-29')], '2026-11-29', '2026-11-23', '2026-11-01');

  const earned = earnedMilestones(summary, savings, true);
  const keys = earned.map((m) => m.key);
  check('a 29-day streak earns the week badge', keys.includes('streak_7'), true);
  check('and the fortnight badge', keys.includes('streak_14'), true);
  check('but not the month badge', keys.includes('streak_30'), false);

  const noMoney = earnedMilestones(summary, { ...savings, savedTotal: 500, itemsAvoided: 300 }, false);
  check('a pact without money earns no money badge', noMoney.some((m) => m.kind === 'MONEY'), false);
  // What you avoided is a count, not a price, so it does not need money on.
  check('but still counts what it avoided', noMoney.some((m) => m.key === 'items_250'), true);

  const withMoney = earnedMilestones(summary, { ...savings, savedTotal: 500, itemsAvoided: 300 }, true);
  check('a pact with money earns $250', withMoney.some((m) => m.key === 'money_250'), true);
  check('and 250 items', withMoney.some((m) => m.key === 'items_250'), true);

  // Building a habit is not avoiding anything, so that badge never appears.
  const building = earnedMilestones(summary, { ...savings, itemsAvoided: 300 }, {
    trackMoney: false,
    goalType: 'BUILD',
  });
  check('a build pact earns no avoided badge', building.some((m) => m.kind === 'ITEMS'), false);
  check('but keeps its streak badges', building.some((m) => m.key === 'streak_14'), true);

  // A day count someone chose for themselves is judged like any other streak.
  const personal = earnedMilestones(summary, savings, {
    trackMoney: false,
    personalDays: [21, 45],
  });
  check('a personal 21 days is earned at 29', personal.some((m) => m.key === 'personal_21'), true);
  check('and 45 days is not', personal.some((m) => m.key === 'personal_45'), false);
}

console.log('\nStreak and cumulative milestones are distinct');
{
  // Twelve kept days scattered across a month, with slips between them: the
  // cumulative badge is earned, the streak badge is not.
  const scattered: RecordedDay[] = [];
  for (let i = 0; i < 12; i += 1) {
    scattered.push(day(`2026-11-${String(i * 2 + 1).padStart(2, '0')}`));
  }
  const summary = summariseStreak(scattered, '2026-11-01', '2026-11-23', '2026-11-23', 0);
  const earned = earnedMilestones(summary, computeSavings([], '2026-11-23', '2026-11-23', '2026-11-01'), false);
  check('ten kept days earns the cumulative badge', earned.some((m) => m.key === 'total_10'), true);
  check('kept days are counted, not inferred', summary.successfulDays, 12);
}

console.log('\nThe next thing to aim at');
{
  const summary = summariseStreak([], '2026-11-25', '2026-11-25', '2026-11-29', 0);
  const next = nextMilestone(summary, computeSavings([], '2026-11-29', '2026-11-23', '2026-11-01'), false);
  check('a five-day streak points at one week', next?.definition.key, 'streak_7');
  check('with two days to go', next?.remaining, 2);
  check('and a fraction of the way there', Math.round((next?.fraction ?? 0) * 100), 71);
}

console.log('\nThe goblin shrinks, and never gloats about a setback');
{
  check('day zero, smug', goblinStage(0).name, 'Smug');
  check('day three, rattled', goblinStage(3).name, 'Rattled');
  check('day seven, furious', goblinStage(7).name, 'Furious');
  check('day thirty, fading', goblinStage(30).name, 'Fading');
  check('day ninety, beaten', goblinStage(90).name, 'Beaten');
  check('a reset streak returns to the start, not below it', goblinStage(0).level, 0);
  check('stages unlocked stay unlocked', unlockedStages(95).length, 5);
  check('and a short record unlocks fewer', unlockedStages(4).length, 2);
}

console.log('\nNothing here rewards restriction');
{
  const everyMessage = [
    ...earnedMilestones(
      summariseStreak([], '2026-01-01', '2026-01-01', '2026-12-31', 400),
      { itemsAvoided: 2000, savedTotal: 9000, savedToday: 0, savedThisWeek: 0, savedThisMonth: 0, daysRecorded: 400 },
      true
    ),
  ]
    .map((m) => `${m.label} ${m.message}`)
    .join(' ')
    .toLowerCase();
  check('no mention of skipping meals', /skip.*meal|meal.*skip/.test(everyMessage), false);
  check('no mention of fasting', /fast(ing)?\b/.test(everyMessage), false);
  check('no mention of starving', /starv/.test(everyMessage), false);
}

console.log(failed === 0 ? `\n${passed} pact checks passed.\n` : `\n${failed} of ${passed + failed} FAILED.\n`);
process.exit(failed === 0 ? 0 : 1);
