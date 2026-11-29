/**
 * Weekly and monthly aggregation. Run with: npm run test:series
 */
import { groupByMonth, groupByWeek, isoWeekKey, seriesStats, type DayValue } from '../src/lib/series';

let passed = 0;
let failed = 0;
function check(label: string, actual: unknown, expected: unknown) {
  const ok = String(actual) === String(expected);
  ok ? (passed += 1) : (failed += 1);
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : `\n        got ${actual}, want ${expected}`}`);
}

const day = (date: string, value: number | null): DayValue => ({ date, label: date.slice(5), value });

console.log('\nEmpty and tiny inputs');
check('no days, no average', seriesStats([]).average, null);
check('no days, no best', seriesStats([]).best, null);
check('no days groups to nothing', groupByWeek([]).length, 0);
check('one day averages to itself', seriesStats([day('2026-03-02', 10)]).average, 10);
check('one day is its own best', seriesStats([day('2026-03-02', 10)]).best?.value, 10);

console.log('\nMissing days');
{
  const days = [day('2026-03-02', 10), day('2026-03-03', null), day('2026-03-04', 20)];
  const stats = seriesStats(days);
  // A blank day must not drag the average down to 10.
  check('blank days are not zeros', stats.average, 15);
  check('total ignores blanks', stats.total, 30);
  check('two days logged of three', `${stats.logged}/${stats.days}`, '2/3');
}

console.log('\nGoals');
{
  const days = [day('2026-03-02', 100), day('2026-03-03', 60), day('2026-03-04', 120)];
  const stats = seriesStats(days, 100);
  check('two days reached the goal', stats.met, 2);
  check('two thirds met rate', Math.round((stats.metRate ?? 0) * 100), 67);
  check('no goal means no rate', seriesStats(days).metRate, null);
}

console.log('\nA goal that is a ceiling');
{
  // Calories: the goal is a limit, so a day under it is a day that landed.
  const days = [day('2026-03-02', 1800), day('2026-03-03', 2400), day('2026-03-04', 2000)];
  check('days at or under the goal', seriesStats(days, 2000, 'atMost').met, 2);
  check('the same days read differently as a floor', seriesStats(days, 2000, 'atLeast').met, 2);
  check('well under still counts once', seriesStats([day('2026-03-02', 400)], 2000, 'atMost').met, 1);
  const weeks = groupByWeek(days, 2000, 'atMost');
  check('weekly buckets respect the direction', weeks[0].met, 2);
}

console.log('\nStreaks');
{
  const days = [day('2026-03-01', 100), day('2026-03-02', 100), day('2026-03-03', 10)];
  // The last day is "today" and still open, so it must not reset the run.
  check('open last day keeps the streak', seriesStats(days, 100).currentStreak, 2);
  check('longest run', seriesStats(days, 100).longestStreak, 2);
}

console.log('\nWeeks');
{
  check('iso week of a Monday', isoWeekKey('2026-03-02'), '2026-W10');
  check('same week on the Sunday', isoWeekKey('2026-03-08'), '2026-W10');
  check('next week on the Monday', isoWeekKey('2026-03-09'), '2026-W11');
  // A year boundary must not split a single ISO week in two.
  check('end of year joins the next year', isoWeekKey('2026-12-31'), isoWeekKey('2027-01-01'));

  const days = [
    day('2026-03-02', 10),
    day('2026-03-03', 20),
    day('2026-03-09', 60),
    day('2026-03-10', null),
  ];
  const weeks = groupByWeek(days, 50);
  check('two weeks', weeks.length, 2);
  check('first week average', weeks[0].average, 15);
  check('first week total', weeks[0].total, 30);
  check('first week label', weeks[0].label, 'Mar 2');
  check('no goal days in the first week', weeks[0].met, 0);
  check('second week average skips the blank', weeks[1].average, 60);
  check('second week met the goal once', weeks[1].met, 1);
  check('second week counts both days', weeks[1].days, 2);
}

console.log('\nMonths');
{
  const days = [day('2026-02-27', 10), day('2026-03-01', 30), day('2026-03-02', 50)];
  const months = groupByMonth(days);
  check('two months', months.length, 2);
  check('february label', months[0].label, 'Feb 26');
  check('march average', months[1].average, 40);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
