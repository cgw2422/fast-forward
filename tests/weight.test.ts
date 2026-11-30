/**
 * Weight statistics, with particular attention to the thin-data cases: zero
 * weigh-ins, exactly one, and a couple close together. Those are where the
 * old page told users they had no weigh-ins while showing them one.
 *
 * Run with: npm run test:weight
 */
import {
  buildWeightSummary,
  changeOver,
  currentAverage,
  milestones,
  nextMilestone,
  projectGoal,
  rollingAverage,
  weightStats,
  type WeighIn,
} from '../src/lib/weight-math';

let passed = 0;
let failed = 0;

function check(label: string, actual: unknown, expected: unknown) {
  const ok = String(actual) === String(expected);
  ok ? (passed += 1) : (failed += 1);
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : `\n        got ${actual}, want ${expected}`}`);
}

function near(label: string, actual: number | null, expected: number, tolerance = 0.05) {
  const ok = actual !== null && Math.abs(actual - expected) <= tolerance;
  ok ? (passed += 1) : (failed += 1);
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : `\n        got ${actual}, want ~${expected}`}`);
}

const DAY = 86_400_000;
const T0 = Date.UTC(2026, 7, 1);
const at = (dayOffset: number, kg: number): WeighIn => ({ t: T0 + dayOffset * DAY, kg });

/* --------------------------------------------------------- no data at all */

console.log('\nEmpty history');
{
  const stats = weightStats([], 80);
  check('no current weight', stats.currentKg, null);
  check('no start weight', stats.startKg, null);
  check('goal is still reported', stats.goalKg, 80);
  check('count is zero', stats.count, 0);
  check('no average', stats.averageKg, null);
  check('no weekly change', stats.weekChangeKg, null);
  check('rolling average is empty', rollingAverage([]).length, 0);
  check('milestones are empty', milestones([], 2.5, 80).length, 0);
  check('projection needs data', projectGoal([], 80).kind, 'insufficient-data');
}

/* ------------------------------------------------------- exactly one entry */

console.log('\nA single weigh-in');
{
  const points = [at(0, 95)];
  const stats = weightStats(points, 85);
  check('current is that entry', stats.currentKg, 95);
  check('start is that entry', stats.startKg, 95);
  check('count is one', stats.count, 1);
  check('nothing lost yet', stats.lostKg, 0);
  check('remaining to goal', stats.remainingKg, 10);
  check('no progress toward goal', stats.goalFraction, 0);
  check('no 7-day average from one point', stats.averageKg, null);
  check('no weekly change from one point', stats.weekChangeKg, null);
  check('no monthly change from one point', stats.monthChangeKg, null);
  check('lowest equals the entry', stats.lowestKg, 95);
  check('highest equals the entry', stats.highestKg, 95);
  // The chart must still have a point to draw; that was the reported bug.
  check('one row in the trend series', rollingAverage(points).length, 1);
  check('trend value is null, not invented', rollingAverage(points)[0], null);
  check('projection withheld', projectGoal(points, 85).kind, 'insufficient-data');
}

/* ------------------------------------------------------------- two entries */

console.log('\nTwo weigh-ins');
{
  const points = [at(0, 95), at(7, 94)];
  const stats = weightStats(points, 85);
  near('lost one kilo', stats.lostKg, 1);
  near('tenth of the way to goal', stats.goalFraction, 0.1);
  near('weekly change is negative', stats.weekChangeKg, -1);
  check('still no monthly change', stats.monthChangeKg, null);
  near('average of the two', stats.averageKg, 94.5);
  check('two points still too few to project', projectGoal(points, 85).kind, 'insufficient-data');
}

/* ------------------------------------------------------------- smoothing */

console.log('\nRolling average');
{
  const points = [at(0, 100), at(1, 102), at(2, 98), at(3, 100)];
  const series = rollingAverage(points, 7);
  check('first point has no window', series[0], null);
  near('second averages two', series[1], 101);
  near('third averages three', series[2], 100);
  near('fourth averages four', series[3], 100);
  near('latest average', currentAverage(points, 7), 100);

  // Readings outside the window must drop out of it.
  const spread = [at(0, 110), at(30, 100), at(31, 100)];
  near('old reading falls out of a 7-day window', currentAverage(spread, 7), 100);
}

console.log('\nChange over a period');
{
  const points = [at(0, 100), at(10, 98), at(20, 96), at(30, 94)];
  near('30-day change', changeOver(points, 30), -6);
  near('20-day change uses the entry at the cutoff', changeOver(points, 20), -4);
  check('no baseline old enough', changeOver([at(0, 100), at(1, 99)], 30), null);
}

/* ------------------------------------------------------------ milestones */

console.log('\nMilestones');
{
  const points = [at(0, 100), at(10, 97), at(20, 94.5)];
  const list = milestones(points, 2.5, 90);
  check('four milestones between 100 and 90', list.length, 4);
  check('first is 2.5 lost', list[0].lostKg, 2.5);
  check('first reached', list[0].reached, true);
  check('second reached', list[1].reached, true);
  check('third not reached', list[2].reached, false);
  check('next milestone is 7.5', nextMilestone(list)?.lostKg, 7.5);
  check('next milestone sits at 92.5kg', nextMilestone(list)?.atKg, 92.5);
  check('milestone list never passes the goal', list[list.length - 1].atKg, 90);

  const noGoal = milestones([at(0, 100)], 2.5, null);
  check('without a goal we look a few steps ahead', noGoal.length, 3);
  check('none reached on day one', noGoal.filter((m) => m.reached).length, 0);

  const reachedAll = milestones([at(0, 100), at(5, 89)], 2.5, 90);
  check('all milestones reached when goal is passed', reachedAll.every((m) => m.reached), true);
}

/* ------------------------------------------------------------ projection */

console.log('\nGoal projection');
{
  // Half a kilo a week over six weeks: a sustainable, projectable pace.
  const steady: WeighIn[] = [];
  for (let week = 0; week <= 6; week += 1) steady.push(at(week * 7, 100 - week * 0.5));

  const projection = projectGoal(steady, 95);
  check('a steady run projects', projection.kind, 'estimate');
  if (projection.kind === 'estimate') {
    near('weekly pace', projection.weeklyKg, 0.5, 0.12);
    check('pace flagged as safe', projection.fasterThanSafe, false);
    // ~2kg to go at ~0.5kg/week is about four weeks out.
    const weeks = projection.days / 7;
    check('roughly four weeks away', weeks > 2 && weeks < 8, true);
    check('date is in the future', projection.at > steady[steady.length - 1].t, true);
  }

  check('no goal means no projection', projectGoal(steady, null).kind, 'no-goal');
  check('goal already met', projectGoal(steady, 105).kind, 'reached');

  const gaining: WeighIn[] = [];
  for (let week = 0; week <= 6; week += 1) gaining.push(at(week * 7, 100 + week * 0.3));
  check('gaining weight gives no date', projectGoal(gaining, 90).kind, 'not-trending-down');

  const flat: WeighIn[] = [];
  for (let week = 0; week <= 6; week += 1) flat.push(at(week * 7, 100));
  check('a plateau gives no date', projectGoal(flat, 90).kind, 'not-trending-down');

  // A crash fortnight must not be extrapolated into a flattering date.
  const crash: WeighIn[] = [];
  for (let day = 0; day <= 28; day += 3) crash.push(at(day, 100 - day * 0.3));
  const crashProjection = projectGoal(crash, 70);
  check('fast loss still projects', crashProjection.kind, 'estimate');
  if (crashProjection.kind === 'estimate') {
    check('pace flagged as unsafe', crashProjection.fasterThanSafe, true);
    // 2.1 kg/week observed; the date must be computed at the 0.9 kg/week cap.
    const atObserved = (crash[crash.length - 1].kg - 70) / (2.1 / 7);
    check('projection is not extrapolated at the unsafe pace', crashProjection.days > atObserved * 1.8, true);
  }
}


console.log('\nA single weigh-in is not a change of zero');
{
  const day = (offset: number) => new Date(Date.now() - offset * 86_400_000);

  const one = buildWeightSummary([{ weightKg: 92, loggedAt: day(0) }], 10, 30);
  check('the reading itself is kept', one.current, 92);
  check('and there is no change to report', one.change, null);

  const two = buildWeightSummary(
    [
      { weightKg: 94, loggedAt: day(20) },
      { weightKg: 92, loggedAt: day(0) },
    ],
    10,
    30
  );
  check('two readings do compare', two.change, -2);

  // Everything inside the window but nothing before it: the earliest reading
  // in the window is the comparison, which is a real one.
  const inside = buildWeightSummary(
    [
      { weightKg: 93, loggedAt: day(5) },
      { weightKg: 92.5, loggedAt: day(1) },
    ],
    10,
    30
  );
  check('the earliest in the window is used', Number(inside.change?.toFixed(2)), -0.5);

  const same = buildWeightSummary(
    [
      { weightKg: 92, loggedAt: day(10) },
      { weightKg: 92, loggedAt: day(0) },
    ],
    10,
    30
  );
  check('no movement is a real zero, not a null', same.change, 0);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
