/**
 * Habit consistency maths. Pure functions, no database.
 * Run with: npm run test:progress
 */
import { habitConsistency, habitRate, type ScheduledHabit } from '../src/lib/habit-math';

let passed = 0;
let failed = 0;

function check(label: string, actual: unknown, expected: unknown) {
  const ok = String(actual) === String(expected);
  ok ? (passed += 1) : (failed += 1);
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : `\n        got ${actual}, want ${expected}`}`);
}

const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
// 2026-11-23 is a Monday, so this week runs Mon..Sun.
const week = [
  '2026-11-23',
  '2026-11-24',
  '2026-11-25',
  '2026-11-26',
  '2026-11-27',
  '2026-11-28',
  '2026-11-29',
];

const everyDay: ScheduledHabit = { id: 'a', createdDay: day('2026-11-01'), scheduleDays: [] };
const weekdays: ScheduledHabit = { id: 'b', createdDay: day('2026-11-01'), scheduleDays: [1, 2, 3, 4, 5] };

console.log('\nScheduling');
{
  const days = habitConsistency([everyDay, weekdays], [], week);
  check('an every-day habit is due all seven days', days.filter((d) => d.possible >= 1).length, 7);
  check('Monday has both habits due', days[0].possible, 2);
  check('Saturday has only the every-day habit due', days[5].possible, 1);
  check('Sunday has only the every-day habit due', days[6].possible, 1);
}

console.log('\nCreation date');
{
  const newHabit: ScheduledHabit = { id: 'c', createdDay: day('2026-11-27'), scheduleDays: [] };
  const days = habitConsistency([newHabit], [], week);
  check('not due before it existed', days[0].possible, 0);
  check('due on the day it was created', days[4].possible, 1);
  check('due after', days[6].possible, 1);
}

console.log('\nCompletions');
{
  const completions = week.map((date) => ({ date, habitId: 'a' }));
  const days = habitConsistency([everyDay], completions, week);
  check('every day completed', habitRate(days), 1);

  const partial = habitConsistency([everyDay], completions.slice(0, 3), week);
  check('three of seven', Math.round(habitRate(partial) * 100), 43);
}

console.log('\nThe ratio can never exceed 100%');
{
  // A completion recorded on a day the habit was not scheduled — exactly the
  // case that once produced a 440% follow-through figure.
  const offSchedule = week.map((date) => ({ date, habitId: 'b' }));
  const days = habitConsistency([weekdays], offSchedule, week);
  check('weekend completions are not counted', days[5].done, 0);
  check('rate stays at 100%', habitRate(days), 1);

  const brandNew: ScheduledHabit = { id: 'd', createdDay: day('2026-11-29'), scheduleDays: [] };
  const backfilled = habitConsistency([brandNew], week.map((date) => ({ date, habitId: 'd' })), week);
  check('completions before creation are ignored', habitRate(backfilled), 1);
  check('and only the one real day counts', backfilled.reduce((s, d) => s + d.possible, 0), 1);
}

console.log('\nNo habits');
{
  const days = habitConsistency([], [], week);
  check('rate is zero, not NaN', habitRate(days), 0);
  check('no day claims a scheduled habit', days.every((d) => d.possible === 0), true);
}

console.log(failed === 0 ? `\n${passed} progress checks passed.\n` : `\n${failed} of ${passed + failed} FAILED.\n`);
process.exit(failed === 0 ? 0 : 1);
