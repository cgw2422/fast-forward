/**
 * Daily completion scoring. Run with: npm run test:day
 */
import {
  countSlot,
  dayScore,
  doneSlot,
  hadActivity,
  heatLevel,
  scoreTrackedDay,
  streaks,
  targetSlot,
  type EnabledTrackers,
  type TrackedDay,
  type TrackedGoals,
} from '../src/lib/day-score';

let passed = 0;
let failed = 0;
function check(label: string, actual: unknown, expected: unknown) {
  const ok = String(actual) === String(expected);
  ok ? (passed += 1) : (failed += 1);
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : `\n        got ${actual}, want ${expected}`}`);
}

console.log('\nSlots');
check('half a water goal', targetSlot('w', 'Water', 1000, 2000).fraction, 0.5);
check('half a goal is not met', targetSlot('w', 'Water', 1000, 2000).met, false);
check('exactly the goal is met', targetSlot('w', 'Water', 2000, 2000).met, true);
// Overshooting must not inflate the day.
check('double the goal still caps at one', targetSlot('w', 'Water', 4000, 2000).fraction, 1);
check('nothing logged', targetSlot('w', 'Water', null, 2000).fraction, 0);
check('no goal set, something logged', targetSlot('w', 'Water', 500, null).met, true);
check('no goal set, nothing logged', targetSlot('w', 'Water', 0, null).met, false);
check('done slot', doneSlot('c', 'Check-in', true).fraction, 1);
check('two of four habits', countSlot('h', 'Habits', 2, 4)?.fraction, 0.5);
check('nothing scheduled is skipped entirely', countSlot('h', 'Habits', 0, 0), null);

console.log('\nDay score');
{
  const score = dayScore([
    targetSlot('water', 'Water', 2000, 2000),
    targetSlot('walk', 'Walk', 15, 30),
    doneSlot('weight', 'Weight', false),
  ]);
  check('three slots', score.total, 3);
  check('one met', score.met, 1);
  check('half credit averaged in', score.percent, 50);
}
{
  const empty = dayScore([null, null]);
  check('no enabled trackers scores nothing', empty.total, 0);
  check('and does not divide by zero', empty.percent, 0);
}
{
  const perfect = dayScore([doneSlot('a', 'A', true), doneSlot('b', 'B', true)]);
  check('a full day is 100%', perfect.percent, 100);
}

console.log('\nHeat levels');
check('nothing recorded is level 0', heatLevel(0, false), 0);
check('a little recorded is level 1', heatLevel(0.1, true), 1);
check('a third is level 2', heatLevel(0.4, true), 2);
check('two thirds is level 3', heatLevel(0.7, true), 3);
check('a full day is level 4', heatLevel(1, true), 4);
// A day with activity but zero completion must still be visible.
check('activity with no goals met is still level 1', heatLevel(0, true), 1);

console.log('\nStreaks');
{
  const days = [true, true, false, true, true, true].map((qualified) => ({ qualified }));
  check('longest run', streaks(days).longest, 3);
  check('current run', streaks(days).current, 3);
}
{
  // Today is still open, so an unfinished today must not zero the streak.
  const days = [true, true, true, false].map((qualified) => ({ qualified }));
  check('open today does not break the streak', streaks(days, true).current, 3);
  check('closed today does break it', streaks(days, false).current, 0);
}
check('no days', streaks([]).current, 0);
check('never qualified', streaks([{ qualified: false }], false).longest, 0);

console.log('\nA tracked day');
{
  const goals: TrackedGoals = {
    calorieGoal: 2000,
    proteinGoal: 150,
    waterGoalMl: 2500,
    walkGoalMinutes: 30,
    stepGoal: 8000,
  };
  const allOff: EnabledTrackers = {
    calories: false,
    water: false,
    walking: false,
    steps: false,
    weight: false,
    habits: false,
    checkIn: false,
  };
  const blank: TrackedDay = {
    calories: null,
    protein: null,
    waterMl: null,
    weightKg: null,
    habitsDone: 0,
    habitsPossible: 0,
    walkMinutes: null,
    steps: null,
    checkedIn: false,
  };

  check('no trackers on, nothing to score', scoreTrackedDay(blank, goals, allOff).total, 0);
  check('a blank day has no activity', hadActivity(blank), false);

  const water = { ...allOff, water: true };
  check('only water is scored', scoreTrackedDay({ ...blank, waterMl: 2500 }, goals, water).total, 1);
  check('and it is met', scoreTrackedDay({ ...blank, waterMl: 2500 }, goals, water).percent, 100);

  // Eating well under the goal must not score higher than eating at it.
  const food = { ...allOff, calories: true };
  const tiny = scoreTrackedDay({ ...blank, calories: 600 }, goals, food);
  const onTarget = scoreTrackedDay({ ...blank, calories: 2000 }, goals, food);
  const over = scoreTrackedDay({ ...blank, calories: 2600 }, goals, food);
  check('a small day scores the same as an on-target day', tiny.percent, onTarget.percent);
  check('so does a day over the goal', over.percent, onTarget.percent);
  check('logging food is what counts', onTarget.met, 1);

  const full: TrackedDay = {
    calories: 1900,
    protein: 150,
    waterMl: 2500,
    weightKg: 90,
    habitsDone: 3,
    habitsPossible: 3,
    walkMinutes: 45,
    steps: 9000,
    checkedIn: true,
  };
  const allOn: EnabledTrackers = {
    calories: true,
    water: true,
    walking: true,
    steps: true,
    weight: true,
    habits: true,
    checkIn: true,
  };
  check('a complete day', scoreTrackedDay(full, goals, allOn).percent, 100);
  check('seven slots', scoreTrackedDay(full, goals, allOn).total, 7);
  check('a complete day had activity', hadActivity(full), true);
  check(
    'habits with nothing scheduled drop out',
    scoreTrackedDay({ ...full, habitsPossible: 0, habitsDone: 0 }, goals, allOn).total,
    6
  );
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
