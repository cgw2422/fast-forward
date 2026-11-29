/**
 * Availability and no-duplicate rules for the weekly recap, as pure logic.
 * Run with: npm run test:recap
 *
 * The scheduler itself needs a database; what is worth testing here is the
 * decision it makes about *which* week and *when*, which is pure arithmetic
 * over a date string and an hour.
 */
import { fromIso, isWeekOver, lastCompleteWeek, weekStartFor } from '../src/lib/recap-week';

let passed = 0;
let failed = 0;
function check(label: string, actual: unknown, expected: unknown) {
  const ok = String(actual) === String(expected);
  ok ? (passed += 1) : (failed += 1);
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : `\n        got ${actual}, want ${expected}`}`);
}

/** The same decision runRecapTick makes, kept here so it can be exercised. */
function weekToOffer(todayIso: string, hour: number): string | null {
  const localDay = fromIso(todayIso).getUTCDay();
  const sundayEvening = localDay === 0 && hour >= 18;
  if (localDay === 0 && !sundayEvening) return null;
  return sundayEvening ? weekStartFor(todayIso) : lastCompleteWeek(todayIso);
}

console.log('\nWhen the recap becomes available');
// 2026-06-14 is a Sunday; 2026-06-15 is the Monday after it.
check('Sunday morning: not yet', weekToOffer('2026-06-14', 9), null);
check('Sunday at five: not yet', weekToOffer('2026-06-14', 17), null);
check('Sunday evening: the week that is ending', weekToOffer('2026-06-14', 18), '2026-06-08');
check('Sunday late: still that week', weekToOffer('2026-06-14', 23), '2026-06-08');
check('Monday: the week that just ended', weekToOffer('2026-06-15', 7), '2026-06-08');
check('Wednesday: still last week', weekToOffer('2026-06-17', 12), '2026-06-08');
check('the following Sunday evening: the new week', weekToOffer('2026-06-21', 20), '2026-06-15');

console.log('\nLate Sunday entries are still counted');
// The week is only "over" from Monday, so Sunday-evening logging lands in it
// and the Monday rebuild picks it up.
check('Sunday evening does not finalise the week', isWeekOver('2026-06-08', '2026-06-14'), false);
check('Monday finalises it', isWeekOver('2026-06-08', '2026-06-15'), true);

console.log('\nThe same week is offered all week, so it is only announced once');
{
  const offers = ['2026-06-15', '2026-06-16', '2026-06-17', '2026-06-18', '2026-06-19', '2026-06-20'].map(
    (day) => weekToOffer(day, 10)
  );
  check('every weekday points at one week', new Set(offers).size, 1);
  check('and it is the finished one', offers[0], '2026-06-08');
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
