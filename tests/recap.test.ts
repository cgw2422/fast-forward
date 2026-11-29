/**
 * The weekly recap. Run with: npm run test:recap
 *
 * The cases that matter are the awkward ones: a brand-new account, a week
 * with gaps in it, a week still running, and the places where the wording
 * must not turn into a telling-off.
 */
import {
  addDaysIso,
  isWeekOver,
  lastCompleteWeek,
  previousWeek,
  weekDays,
  weekEndFor,
  weekLabel,
  weekStartFor,
} from '../src/lib/recap-week';
import { buildRecap, type RecapDay, type RecapInput } from '../src/lib/recap';

let passed = 0;
let failed = 0;
function check(label: string, actual: unknown, expected: unknown) {
  const ok = String(actual) === String(expected);
  ok ? (passed += 1) : (failed += 1);
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : `\n        got ${actual}, want ${expected}`}`);
}
function truthy(label: string, value: unknown) {
  check(label, Boolean(value), true);
}

/* ------------------------------------------------------------ the weeks */

console.log('\nWeek boundaries');
// 2026-06-10 is a Wednesday.
check('a Wednesday belongs to its Monday', weekStartFor('2026-06-10'), '2026-06-08');
check('a Monday is its own start', weekStartFor('2026-06-08'), '2026-06-08');
// Sunday is the END of the week, not the start of the next one.
check('a Sunday belongs to the Monday before it', weekStartFor('2026-06-14'), '2026-06-08');
check('the week ends on Sunday', weekEndFor('2026-06-08'), '2026-06-14');
check('seven days in a week', weekDays('2026-06-08').length, 7);
check('first day is the Monday', weekDays('2026-06-08')[0], '2026-06-08');
check('last day is the Sunday', weekDays('2026-06-08')[6], '2026-06-14');
check('the week before', previousWeek('2026-06-08'), '2026-06-01');
check('a week spanning a month change', weekStartFor('2026-07-01'), '2026-06-29');
check('a week spanning a year change', weekStartFor('2027-01-01'), '2026-12-28');

console.log('\nWhen a week is finished');
// Still Sunday where the person lives: the week is not over, so late entries
// on Sunday evening are still counted.
check('Sunday itself is not over', isWeekOver('2026-06-08', '2026-06-14'), false);
check('Monday means it is over', isWeekOver('2026-06-08', '2026-06-15'), true);
check('mid-week is not over', isWeekOver('2026-06-08', '2026-06-11'), false);
check('the last finished week', lastCompleteWeek('2026-06-10'), '2026-06-01');
check('on a Monday, last week is the one that just ended', lastCompleteWeek('2026-06-15'), '2026-06-08');

console.log('\nWeek labels');
check('within one month', weekLabel('2026-06-08'), 'Jun 8 – 14');
check('across two months', weekLabel('2026-06-29'), 'Jun 29 – Jul 5');

/* ------------------------------------------------------------ the recap */

const WEEK = '2026-06-08';
const DATES = weekDays(WEEK);

const blank = (date: string): RecapDay => ({
  date,
  calories: null,
  protein: null,
  waterMl: null,
  weightKg: null,
  electrolytes: null,
  walkMinutes: null,
  steps: null,
  workouts: 0,
  ruckMinutes: null,
  habitsDone: 0,
  habitsPossible: 0,
  checkedIn: false,
});

const allOn = {
  weight: true,
  calories: true,
  protein: true,
  water: true,
  electrolytes: true,
  walking: true,
  steps: true,
  workouts: true,
  rucking: true,
  pacts: true,
  habits: true,
};

const base = (over: Partial<RecapInput> = {}): RecapInput => ({
  weekStart: WEEK,
  todayIso: '2026-06-16',
  enabled: allOn,
  goals: {
    calorieGoal: 2000,
    proteinGoal: 150,
    waterGoalMl: 2500,
    walkGoalMinutes: 30,
    stepGoal: 8000,
    goalWeightKg: 85,
    startWeightKg: 100,
    // Everything in these tests is in the same unit, so the limit is too.
    maxWeeklyLoss: 2,
  },
  days: DATES.map(blank),
  previousDays: [],
  pacts: [],
  habits: [],
  community: { received: 0, given: 0, from: [] },
  achievements: [],
  records: [],
  weightBeforeWeek: null,
  units: { weight: 'lb', volume: 'oz', distance: 'mi' },
  nextWeightMilestone: null,
  ...over,
});

console.log('\nA brand-new account with nothing in it');
{
  const recap = buildRecap(base());
  check('no active days', recap.activeDays, 0);
  check('the week is complete', recap.complete, true);
  check('a kind headline', recap.headline, 'A quiet week');
  // Nothing in the copy may read as a telling-off.
  const text = JSON.stringify(recap).toLowerCase();
  check('no failure language', /\bfailed\b|\byou didn't\b|\bshould have\b|\bonly managed\b/.test(text), false);
  truthy('it still produces sections', recap.sections.length > 0);
  check('nothing to share', recap.shareable.length, 0);
}

console.log('\nA week still running');
{
  const recap = buildRecap(base({ todayIso: '2026-06-11' }));
  check('not complete', recap.complete, false);
  check('and it says so', recap.headline, 'This week so far');
  truthy('the subhead mentions Sunday', /Sunday/.test(recap.subhead));
}

console.log('\nOnly the trackers that are switched on');
{
  const recap = buildRecap(
    base({
      enabled: { ...allOn, weight: false, water: false, pacts: false, habits: false },
    })
  );
  const kinds = recap.sections.map((section) => section.kind);
  check('no weight section', kinds.includes('weight'), false);
  check('no hydration section', kinds.includes('hydration'), false);
  check('nutrition is still there', kinds.includes('nutrition'), true);
}

console.log('\nMissing days are not zeros');
{
  // Two logged days at 2000 and 1000; the other five are blank.
  const days = DATES.map(blank);
  days[0].calories = 2000;
  days[1].calories = 1000;
  const recap = buildRecap(base({ days }));
  const nutrition = recap.sections.find((s) => s.kind === 'nutrition');
  if (nutrition?.kind === 'nutrition') {
    check('average over logged days only', nutrition.data.averageCalories, 1500);
    check('days logged', nutrition.data.daysLogged, 2);
    check('both were within goal', nutrition.data.daysWithinCalorieGoal, 2);
  }
  const hydration = recap.sections.find((s) => s.kind === 'hydration');
  if (hydration?.kind === 'hydration') {
    check('no water logged means no average', hydration.data.averageMl, null);
    check('and a total of zero', hydration.data.totalMl, 0);
    check('zero days logged', hydration.data.daysLogged, 0);
  }
}

console.log('\nWeight over a week');
{
  const days = DATES.map(blank);
  days[0].weightKg = 95;
  days[3].weightKg = 94.6;
  days[6].weightKg = 94.2;
  const recap = buildRecap(base({ days, weightBeforeWeek: 95.4, goals: { ...base().goals, startWeightKg: 100 } }));
  const weight = recap.sections.find((s) => s.kind === 'weight');
  if (weight?.kind === 'weight') {
    check('three weigh-ins', weight.data.weighIns, 3);
    check('start comes from before the week', weight.data.startKg, 95.4);
    check('end is the last weigh-in', weight.data.endKg, 94.2);
    check('weekly change', weight.data.weekChange, -1.2);
    check('total change since starting', weight.data.totalChange, -5.8);
    check('a sustainable week gets no pace note', weight.data.paceNote, null);
  }
}

console.log('\nA week of unusually fast loss');
{
  const days = DATES.map(blank);
  days[6].weightKg = 93;
  const recap = buildRecap(base({ days, weightBeforeWeek: 96 }));
  const weight = recap.sections.find((s) => s.kind === 'weight');
  if (weight?.kind === 'weight') {
    check('three down in a week, past the limit of two', weight.data.weekChange, -3);
    truthy('a quiet word about the pace', weight.data.paceNote);
    // It must never read as praise.
    check('the note is not a cheer', /great|amazing|well done|keep it up/i.test(weight.data.paceNote ?? ''), false);
    check('nothing fast-loss related is offered for sharing', recap.shareable.some((s) => /lb|kg|weight/i.test(s.text)), false);
  }
}

console.log('\nVotes');
{
  const days = DATES.map(blank);
  days.forEach((day, index) => {
    day.habitsPossible = 3;
    day.habitsDone = index < 5 ? 3 : 1;
  });
  const recap = buildRecap(
    base({
      days,
      habits: [
        { id: 'a', name: 'No pop', done: 7, possible: 7 },
        { id: 'b', name: 'Morning weight', done: 6, possible: 7 },
        { id: 'c', name: 'Workout', done: 2, possible: 7 },
      ],
    })
  );
  const votes = recap.sections.find((s) => s.kind === 'votes');
  if (votes?.kind === 'votes') {
    check('votes completed', votes.data.votesCompleted, 17);
    check('votes possible', votes.data.votesPossible, 21);
    check('percentage', votes.data.percent, 81);
    check('strongest habits listed', votes.data.strongest.length, 2);
    check('the weakest is named gently', votes.data.needsAttention[0]?.name, 'Workout');
    check('a best day was found', votes.data.bestDay?.percent, 100);
    check('a heatmap entry per day', votes.data.heatmap.length, 7);
    check('a high week is offered for sharing', recap.shareable.some((s) => /habits completed/.test(s.text)), true);
  }
}

console.log('\nPacts, including a clean week');
{
  const recap = buildRecap(
    base({
      pacts: [
        {
          id: 'p1',
          name: 'no soda',
          goblinName: 'Fizz',
          goblinStyle: 'CUP',
          goalType: 'ABSTAIN' as const,
          goalSentence: 'No soda at all',
          unitOfTime: 'day' as const,
          days: DATES.map((date) => ({ date, status: 'kept' as const })),
          currentStreak: 21,
          longestStreak: 21,
          savedThisWeek: 56,
          savedTotal: 168,
          milestones: [{ label: 'Three weeks clean', when: 'Jun 14' }],
        },
        {
          id: 'p2',
          name: 'no doomscrolling',
          goblinName: 'Scroll',
          goblinStyle: 'PHONE',
          goalType: 'REDUCE' as const,
          goalSentence: 'Up to 30 minutes a day',
          unitOfTime: 'day' as const,
          days: DATES.map((date, index) => ({
            date,
            status: index === 2 ? ('slip' as const) : ('kept' as const),
          })),
          currentStreak: 4,
          longestStreak: 9,
          savedThisWeek: null,
          savedTotal: null,
          milestones: [],
        },
      ],
    })
  );
  const pacts = recap.sections.find((s) => s.kind === 'pacts');
  if (pacts?.kind === 'pacts') {
    check('both pacts, not just soda', pacts.data.pacts.length, 2);
    check('the clean one kept seven', pacts.data.pacts[0].keptDays, 7);
    check('the other kept six', pacts.data.pacts[1].keptDays, 6);
    check('money saved this week', pacts.data.totalSavedThisWeek, 56);
    check('money saved ever', pacts.data.totalSavedEver, 168);
  }
  check('a clean week is shareable', recap.shareable.some((s) => /Seven days of keeping/.test(s.text)), true);
  check('the saving is shareable', recap.shareable.some((s) => /\$56 saved/.test(s.text)), true);
  check('a long streak is shareable', recap.shareable.some((s) => /21 days running/.test(s.text)), true);
  check('a custom pact is named, not "soda"', recap.shareable.some((s) => /doomscrolling/.test(s.text)), false);
}

console.log('\nA habit-building pact is recapped in its own terms');
{
  const recap = buildRecap(
    base({
      pacts: [
        {
          id: 'p3',
          name: 'Reading',
          goblinName: 'The Someday Goblin',
          goblinStyle: 'PHONE',
          goalType: 'BUILD',
          goalSentence: 'At least 20 minutes a day',
          unitOfTime: 'day',
          days: DATES.map((date) => ({ date, status: 'kept' as const })),
          currentStreak: 7,
          longestStreak: 7,
          savedThisWeek: null,
          savedTotal: null,
          milestones: [],
        },
      ],
    })
  );
  const pacts = recap.sections.find((s) => s.kind === 'pacts');
  if (pacts?.kind === 'pacts') {
    check('seven days on target', pacts.data.pacts[0].keptDays, 7);
    check('no money figure', pacts.data.totalSavedThisWeek, null);
    check(
      'and the message is about doing it, not avoiding it',
      /A full week of reading/.test(pacts.data.message),
      true
    );
    check('never "clean"', /clean/i.test(pacts.data.message), false);
  }
  check(
    'the share line reads right',
    recap.shareable.some((s) => /A full week of reading/.test(s.text)),
    true
  );
}

console.log('\nA weekly pact is judged on its week, not seven days');
{
  const recap = buildRecap(
    base({
      pacts: [
        {
          id: 'p4',
          name: 'Exercise',
          goblinName: 'The Couch Goblin',
          goblinStyle: 'PHONE',
          goalType: 'BUILD',
          goalSentence: 'At least 3 sessions a week',
          unitOfTime: 'week',
          // Three sessions, four days with nothing logged: the week was met.
          days: DATES.map((date, index) => ({
            date,
            status: index < 3 ? ('kept' as const) : ('none' as const),
          })),
          currentStreak: 1,
          longestStreak: 1,
          savedThisWeek: null,
          savedTotal: null,
          milestones: [],
        },
      ],
    })
  );
  const pacts = recap.sections.find((s) => s.kind === 'pacts');
  if (pacts?.kind === 'pacts') {
    check('three recorded days', pacts.data.pacts[0].recordedDays, 3);
    check('all of them on target', pacts.data.pacts[0].keptDays, 3);
    check(
      'counts as a full week',
      /A full week of exercise/.test(pacts.data.message),
      true
    );
  }
}

console.log('\nComparing with last week');
{
  const days = DATES.map(blank);
  days.forEach((day) => {
    day.walkMinutes = 30;
    day.habitsPossible = 2;
    day.habitsDone = 2;
  });
  const previous = weekDays(previousWeek(WEEK)).map(blank);
  previous.forEach((day) => {
    day.walkMinutes = 20;
    day.habitsPossible = 2;
    day.habitsDone = 1;
  });

  const recap = buildRecap(base({ days, previousDays: previous }));
  const movement = recap.sections.find((s) => s.kind === 'movement');
  if (movement?.kind === 'movement') {
    check('total minutes', movement.data.totalWalkMinutes, 210);
    check('comparison direction', movement.data.comparison?.direction, 'up');
    check('comparison delta', movement.data.comparison?.delta, 70);
  }
  const wins = recap.sections.find((s) => s.kind === 'wins');
  if (wins?.kind === 'wins') {
    truthy('an improvement was noticed', wins.data.improvements.length > 0);
  }
}

console.log('\nNo previous week to compare with');
{
  const days = DATES.map(blank);
  days[0].walkMinutes = 45;
  const recap = buildRecap(base({ days, previousDays: [] }));
  const movement = recap.sections.find((s) => s.kind === 'movement');
  if (movement?.kind === 'movement') {
    check('it says it is the first week', movement.data.comparison?.direction, 'new');
  }
}

console.log('\nCommunity only appears when there is something to say');
{
  const quiet = buildRecap(base());
  check('absent with no cheers', quiet.sections.some((s) => s.kind === 'community'), false);
  const loud = buildRecap(base({ community: { received: 3, given: 1, from: ['Dad'] } }));
  check('present with cheers', loud.sections.some((s) => s.kind === 'community'), true);
}

console.log('\nTone, across every section');
{
  const sparse = DATES.map(blank);
  sparse[0].calories = 1800;
  sparse[0].waterMl = 500;
  sparse[0].habitsPossible = 4;
  sparse[0].habitsDone = 1;
  const recap = buildRecap(base({ days: sparse, habits: [{ id: 'a', name: 'Walk', done: 1, possible: 7 }] }));
  const text = JSON.stringify(recap).toLowerCase();
  for (const word of ['failed', 'lazy', 'bad week', 'disappointing', 'you missed', 'poor']) {
    check(`nothing says "${word}"`, text.includes(word), false);
  }
  truthy('every section still carries a message', recap.sections.every((s) => Boolean((s.data as { message?: string }).message)));
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
