/**
 * The configuration-driven pact: wording, day outcomes and statistics.
 * Run with: npm run test:pact-config
 *
 * The cases that matter are the ones the old soda-shaped design got wrong —
 * a social-media limit, a reading target, a weekly goal, and the difference
 * between a day nobody recorded and a day that went badly.
 */
import {
  habitNounFor,
  outcomeFor,
  presetFor,
  progressFor,
  vocabularyFor,
  UNITS,
  type PactConfig,
} from '../src/lib/pact-config';
import { judgeDays, judgeWeeks, pactStats, weekKey } from '../src/lib/pact-stats';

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

const base = (over: Partial<PactConfig> = {}): PactConfig => ({
  name: 'Soda',
  goblinName: 'The Fizz Goblin',
  goalType: 'ABSTAIN',
  unit: 'DRINKS',
  unitLabel: null,
  target: null,
  targetPeriod: 'DAY',
  baseline: null,
  baselinePeriod: 'DAY',
  costPerUnit: null,
  trackMoney: false,
  ...over,
});

const soda = base();
const social = base({
  name: 'Social media',
  goblinName: 'The Scroll Goblin',
  goalType: 'REDUCE',
  unit: 'MINUTES',
  target: 30,
  baseline: 120,
});
const reading = base({
  name: 'Reading',
  goalType: 'BUILD',
  unit: 'MINUTES',
  target: 20,
});
const workouts = base({
  name: 'Exercise',
  goalType: 'BUILD',
  unit: 'SESSIONS',
  target: 3,
  targetPeriod: 'WEEK',
});

/* ---------------------------------------------------------- vocabulary */

console.log('\nThe words each pact uses');
{
  const v = vocabularyFor(soda);
  check('abstinence has a zero button', v.zeroButton, 'Stayed clear of soda');
  check('and the goal reads plainly', v.targetSentence, 'No soda at all');
  check('nothing remaining to count', v.remainingWord, null);
  check('money is off unless configured', v.showMoney, false);
}
{
  const v = vocabularyFor(social);
  // The whole point: no "Kept it"/"Had some" for a time limit.
  check('a limit says what it is', v.targetSentence, 'Up to 30 minutes a day');
  check('it counts down to a ceiling', v.remainingWord, 'remaining');
  check('minutes, not drinks', v.amount(15), '15 minutes');
  check('one minute is singular', v.amount(1), '1 minute');
  check('the prompt names the habit', v.recordPrompt, 'Log your social media');
  check('no money on a time limit', v.showMoney, false);
  check('quick adds suit minutes', JSON.stringify(v.quickAdd), JSON.stringify([5, 10, 15, 30]));
}
{
  const v = vocabularyFor(reading);
  check('a target counts up', v.countsUp, true);
  check('and says so', v.targetSentence, 'At least 20 minutes a day');
  check('what is left is "to go"', v.remainingWord, 'to go');
  check('money never applies to building a habit', v.showMoney, false);
}
{
  const v = vocabularyFor(workouts);
  check('a weekly target says a week', v.targetSentence, 'At least 3 sessions a week');
}
{
  const money = vocabularyFor(base({ trackMoney: true, costPerUnit: 2 }));
  check('money shows once a cost is set', money.showMoney, true);
  const noCost = vocabularyFor(base({ trackMoney: true, costPerUnit: null }));
  check('but not without a cost', noCost.showMoney, false);
}
{
  const custom = vocabularyFor(base({ unit: 'CUSTOM', unitLabel: 'episode', goalType: 'REDUCE', target: 2 }));
  check('a custom unit is used', custom.amount(1), '1 episode');
  check('and pluralised', custom.amount(3), '3 episodes');
  const tricky = vocabularyFor(base({ unit: 'CUSTOM', unitLabel: 'box', goalType: 'REDUCE', target: 2 }));
  check('an awkward plural', tricky.amount(2), '2 boxes');
}
{
  const yesNo = vocabularyFor(base({ name: 'Prayer', goalType: 'BUILD', unit: 'DONE', target: 1 }));
  check('a yes/no habit has no number', yesNo.amount(1), 'done');
  check('and asks plainly', yesNo.recordPrompt, 'Did you prayer today?');
  check('its goal is just "every day"', yesNo.targetSentence, 'Every day');
}
{
  const dollars = vocabularyFor(base({ name: 'Gambling', unit: 'DOLLARS', goalType: 'REDUCE', target: 20 }));
  check('money is written in front', dollars.amount(20), '$20');
}

/* -------------------------------------------------------- day outcomes */

console.log('\nWhat a day amounts to');
check('no soda is a good day', outcomeFor(soda, { date: 'd', amount: 0 }), 'SUCCESS');
check('any soda is over', outcomeFor(soda, { date: 'd', amount: 1 }), 'OVER');
check('15 of 30 minutes is a good day', outcomeFor(social, { date: 'd', amount: 15 }), 'SUCCESS');
check('exactly 30 is still good', outcomeFor(social, { date: 'd', amount: 30 }), 'SUCCESS');
check('31 is over', outcomeFor(social, { date: 'd', amount: 31 }), 'OVER');
check('20 minutes read is a good day', outcomeFor(reading, { date: 'd', amount: 20 }), 'SUCCESS');
check('10 minutes read, day over, is short', outcomeFor(reading, { date: 'd', amount: 10 }), 'SHORT');
// Not a failure while the day is still running.
check('10 minutes read today is still in progress', outcomeFor(reading, { date: 'd', amount: 10 }, { isToday: true }), 'IN_PROGRESS');
check('nothing recorded is not a success', outcomeFor(soda, { date: 'd', amount: null }), 'UNRECORDED');
check('nothing recorded today is in progress', outcomeFor(soda, { date: 'd', amount: null }, { isToday: true }), 'IN_PROGRESS');
// Moderation is never a failure for simply using the thing.
check('using some of the allowance is not a failure', outcomeFor(social, { date: 'd', amount: 29 }) === 'OVER', false);

console.log('\nProgress against the goal');
{
  const p = progressFor(social, 15);
  check('half the allowance used', p.fraction, 0.5);
  check('and half remaining', p.remaining, 15);
  const over = progressFor(social, 45);
  check('over the limit caps the ring', over.fraction, 1);
  check('with nothing remaining', over.remaining, 0);
  const none = progressFor(soda, 0);
  check('abstinence with nothing has no target to fill', none.target, 0);
}

/* ------------------------------------------------------------- streaks */

console.log('\nStreaks follow the actual pact');
{
  // Four recorded clean days ending today.
  const recorded = [
    { date: '2026-06-08', amount: 0 },
    { date: '2026-06-09', amount: 0 },
    { date: '2026-06-10', amount: 0 },
    { date: '2026-06-11', amount: 0 },
  ];
  const stats = pactStats(soda, recorded, '2026-06-08', '2026-06-11');
  check('four in a row', stats.currentStreak, 4);
  check('four successful days', stats.successfulDays, 4);
  check('a perfect rate', stats.successRate, 1);
  check('measured in days', stats.unitOfTime, 'day');
}
{
  // A day in the middle nobody recorded must NOT count as a win.
  const recorded = [
    { date: '2026-06-08', amount: 0 },
    { date: '2026-06-09', amount: 0 },
    { date: '2026-06-11', amount: 0 },
  ];
  const stats = pactStats(soda, recorded, '2026-06-08', '2026-06-11');
  check('the gap breaks the run', stats.currentStreak, 1);
  check('only recorded days are successes', stats.successfulDays, 3);
  check('four days have passed', stats.totalDays, 4);
  check('three of them were recorded', stats.recordedDays, 3);
}
{
  // Today unrecorded leaves yesterday's streak standing.
  const recorded = [
    { date: '2026-06-08', amount: 0 },
    { date: '2026-06-09', amount: 0 },
    { date: '2026-06-10', amount: 0 },
  ];
  const stats = pactStats(soda, recorded, '2026-06-08', '2026-06-11');
  check('an open today does not break it', stats.currentStreak, 3);
}
{
  const slipped = [
    { date: '2026-06-08', amount: 0 },
    { date: '2026-06-09', amount: 2 },
    { date: '2026-06-10', amount: 0 },
    { date: '2026-06-11', amount: 0 },
  ];
  const stats = pactStats(soda, slipped, '2026-06-08', '2026-06-11');
  check('a slip resets the current run', stats.currentStreak, 2);
  check('but the best run is remembered', stats.longestStreak, 2);
  check('three good days in total', stats.successfulDays, 3);
  check('rate over recorded days', Math.round((stats.successRate ?? 0) * 100), 75);
}
{
  // A record already earned is never taken away by a later change.
  const stats = pactStats(soda, [{ date: '2026-06-11', amount: 0 }], '2026-06-08', '2026-06-11', 42);
  check('a stored record is a floor', stats.longestStreak, 42);
}

console.log('\nModeration streaks');
{
  const recorded = [
    { date: '2026-06-08', amount: 20 },
    { date: '2026-06-09', amount: 28 },
    { date: '2026-06-10', amount: 55 },
    { date: '2026-06-11', amount: 10 },
  ];
  const stats = pactStats(social, recorded, '2026-06-08', '2026-06-11');
  check('staying under counts', stats.successfulDays, 3);
  check('the day over the limit broke the run', stats.currentStreak, 1);
  check('average over recorded days', stats.averagePerRecordedDay, 28.25);
  check('the heaviest day', stats.peak?.amount, 55);
  check('the lightest day', stats.best?.amount, 10);
  // 120 a day before, four recorded days: 480 - 113 = 367 reclaimed.
  check('time reclaimed against the baseline', stats.reclaimed, 367);
  check('no money without a cost', stats.moneySaved, null);
}

console.log('\nBuilding a habit');
{
  const recorded = [
    { date: '2026-06-08', amount: 25 },
    { date: '2026-06-09', amount: 20 },
    { date: '2026-06-10', amount: 5 },
    { date: '2026-06-11', amount: 30 },
  ];
  const stats = pactStats(reading, recorded, '2026-06-08', '2026-06-11');
  check('reaching the target counts', stats.successfulDays, 3);
  check('the short day broke the run', stats.currentStreak, 1);
  // Reclaimed is meaningless when you are trying to do more of something.
  check('no reclaimed figure for a build goal', stats.reclaimed, null);
}

console.log('\nWeekly goals are judged weekly');
{
  check('a Monday is its own week', weekKey('2026-06-08'), '2026-06-08');
  check('a Sunday belongs to that Monday', weekKey('2026-06-14'), '2026-06-08');

  const recorded = [
    { date: '2026-06-08', amount: 1 },
    { date: '2026-06-10', amount: 1 },
    { date: '2026-06-12', amount: 1 },
    { date: '2026-06-16', amount: 1 },
  ];
  // Week one reached three sessions; week two has one so far and is current.
  const weeks = judgeWeeks(workouts, recorded, '2026-06-08', '2026-06-17');
  check('two weeks', weeks.length, 2);
  check('the first week was met', weeks[0].outcome, 'SUCCESS');
  check('the current week is not yet short', weeks[1].outcome, 'IN_PROGRESS');

  const stats = pactStats(workouts, recorded, '2026-06-08', '2026-06-17');
  check('counted in weeks', stats.unitOfTime, 'week');
  check('one good week', stats.successfulDays, 1);
  check('the open week keeps the run', stats.currentStreak, 1);
}

console.log('\nNothing recorded at all');
{
  const stats = pactStats(soda, [], '2026-06-08', '2026-06-11');
  check('no streak', stats.currentStreak, 0);
  check('no successes', stats.successfulDays, 0);
  check('no rate rather than zero', stats.successRate, null);
  check('no average', stats.averagePerRecordedDay, null);
  check('four days have still passed', stats.totalDays, 4);
  const days = judgeDays(soda, [], '2026-06-08', '2026-06-11');
  check('three are unrecorded', days.filter((d) => d.outcome === 'UNRECORDED').length, 3);
  check('and today is in progress', days[3].outcome, 'IN_PROGRESS');
}

console.log('\nMoney, only where it belongs');
{
  const smoking = base({
    name: 'Smoking',
    unit: 'CIGARETTES',
    goalType: 'ABSTAIN',
    baseline: 10,
    costPerUnit: 0.6,
    trackMoney: true,
  });
  const stats = pactStats(smoking, [
    { date: '2026-06-08', amount: 0 },
    { date: '2026-06-09', amount: 2 },
  ], '2026-06-08', '2026-06-09');
  check('cigarettes avoided', stats.reclaimed, 18);
  check('money saved at the configured price', stats.moneySaved, 10.8);

  const gaming = base({ name: 'Gaming', goalType: 'REDUCE', unit: 'HOURS', target: 2, baseline: 5 });
  const gamingStats = pactStats(gaming, [{ date: '2026-06-08', amount: 1 }], '2026-06-08', '2026-06-08');
  check('hours reclaimed', gamingStats.reclaimed, 4);
  check('but no money figure', gamingStats.moneySaved, null);
}

console.log('\nPresets are starting points, not categories');
{
  check('soda is abstinence', presetFor('SODA').goalType, 'ABSTAIN');
  check('energy drinks default to moderation', presetFor('ENERGY_DRINKS').goalType, 'REDUCE');
  check('social media is minutes', presetFor('SOCIAL_MEDIA').unit, 'MINUTES');
  check('with a sensible limit', presetFor('SOCIAL_MEDIA').target, 30);
  check('and no money', presetFor('SOCIAL_MEDIA').trackMoney, false);
  check('reading builds', presetFor('READING').goalType, 'BUILD');
  check('exercise is weekly', presetFor('EXERCISE').targetPeriod, 'WEEK');
  check('an unknown key falls back to custom', presetFor('NONSENSE').key, 'CUSTOM');
  truthy('every unit has quick adds', Object.values(UNITS).every((unit) => unit.quickAdd.length > 0));
}

console.log('\nA unit somebody typed is pluralised sensibly');
{
  const chapters = base({ unit: 'CUSTOM', unitLabel: 'chapters', goalType: 'BUILD', target: 2 });
  const vocab = vocabularyFor(chapters);
  check('an already-plural label is left alone', vocab.unitName(2), 'chapters');
  check('and still reads right for one', vocab.unitName(1), 'chapters');
  check('the sentence uses it', vocab.targetSentence, 'At least 2 chapters a day');

  const lap = vocabularyFor(base({ unit: 'CUSTOM', unitLabel: 'lap', goalType: 'BUILD', target: 3 }));
  check('a singular label is pluralised', lap.unitName(3), 'laps');
  check('and kept singular for one', lap.unitName(1), 'lap');

  const glass = vocabularyFor(base({ unit: 'CUSTOM', unitLabel: 'glass', goalType: 'REDUCE', target: 1 }));
  check('a word ending in s gets es', glass.unitName(2), 'glasses');

  const story = vocabularyFor(base({ unit: 'CUSTOM', unitLabel: 'story', goalType: 'BUILD', target: 2 }));
  check('a consonant-y becomes ies', story.unitName(2), 'stories');
}

console.log('\nA weekly goal never says "today"');
{
  const weekly = base({
    name: 'Exercise',
    goalType: 'BUILD',
    unit: 'SESSIONS',
    target: 3,
    targetPeriod: 'WEEK',
  });
  const vocab = vocabularyFor(weekly);
  check('the sentence is weekly', vocab.targetSentence, 'At least 3 sessions a week');
  check('and the running total is this week', vocab.periodNoun, 'this week');

  const daily = vocabularyFor(base({ goalType: 'REDUCE', unit: 'MINUTES', target: 30 }));
  check('a daily goal says today', daily.periodNoun, 'today');
  check('and offers a zero for today', daily.zeroButton, 'None today');
}

console.log('\nA yes/no habit has nothing to count');
{
  const prayer = base({ name: 'Prayer', goalType: 'BUILD', unit: 'DONE', target: 1 });
  const vocab = vocabularyFor(prayer);
  check('it is marked as yes/no', vocab.yesNo, true);
  check('the sentence is plain', vocab.targetSentence, 'Every day');
  check('an amount reads as done', vocab.amount(1), 'done');
  check('and zero as not yet', vocab.amount(0), 'not yet');
  check('doing it counts', outcomeFor(prayer, { date: '2026-06-08', amount: 1 }), 'SUCCESS');
  check(
    'a finished day with nothing is short',
    outcomeFor(prayer, { date: '2026-06-08', amount: 0 }),
    'SHORT'
  );
  check(
    'but today with nothing is simply not finished',
    outcomeFor(prayer, { date: '2026-06-08', amount: null }, { isToday: true }),
    'IN_PROGRESS'
  );
}

console.log('\nA finished day keeps the verdict it was recorded with');
{
  // Someone logged 25 minutes under a 30-minute limit, then tightened the
  // limit to 20. The kept day stays kept.
  const tightened = base({ name: 'Social media', goalType: 'REDUCE', unit: 'MINUTES', target: 20 });
  const judged = judgeDays(
    tightened,
    [
      { date: '2026-06-08', amount: 25, status: 'WITHIN_LIMIT' },
      { date: '2026-06-09', amount: 25, status: 'SLIP' },
    ],
    '2026-06-08',
    '2026-06-10'
  );
  check('the kept day is still a success', judged[0].outcome, 'SUCCESS');
  check('and the slip is still a slip', judged[1].outcome, 'OVER');

  // With no stored verdict, the current goal is all there is to go on.
  const unjudged = judgeDays(
    tightened,
    [{ date: '2026-06-08', amount: 25 }],
    '2026-06-08',
    '2026-06-10'
  );
  check('an unlabelled day falls back to the goal', unjudged[0].outcome, 'OVER');

  // Today is always judged live, because today is not finished.
  const liveToday = judgeDays(
    tightened,
    [{ date: '2026-06-10', amount: 25, status: 'WITHIN_LIMIT' }],
    '2026-06-08',
    '2026-06-10'
  );
  check('today is judged by the goal as it stands', liveToday[2].outcome, 'OVER');

  const stats = pactStats(
    tightened,
    [
      { date: '2026-06-08', amount: 25, status: 'WITHIN_LIMIT' },
      { date: '2026-06-09', amount: 10, status: 'WITHIN_LIMIT' },
    ],
    '2026-06-08',
    '2026-06-09'
  );
  check('both days still count as successes', stats.successfulDays, 2);
  check('and the streak is intact', stats.currentStreak, 2);
}

console.log('\nThe habit noun reads inside a sentence');
{
  check('a preset knows its own noun', habitNounFor('SOCIAL_MEDIA', 'Social media'), 'Social media');
  check('even when the pact is named differently', habitNounFor('SODA', 'The Pop Pact'), 'Soda');
  check('a custom pact drops a leading no', habitNounFor('CUSTOM', 'No doomscrolling'), 'doomscrolling');
  check('and a leading less', habitNounFor('CUSTOM', 'Less takeaway'), 'takeaway');
  check('but keeps a plain name', habitNounFor('CUSTOM', 'Guitar practice'), 'Guitar practice');

  // The bug this exists for: "Log your less social media".
  const named = vocabularyFor({
    name: 'Less social media',
    habitNoun: 'Social media',
    goblinName: 'The Scroll Goblin',
    goalType: 'REDUCE',
    unit: 'MINUTES',
    unitLabel: null,
    target: 30,
    targetPeriod: 'DAY',
    baseline: null,
    baselinePeriod: 'DAY',
    costPerUnit: null,
    trackMoney: false,
  });
  check('the prompt uses the noun', named.recordPrompt, 'Log your social media');
  check('and the sentence too', named.targetSentence, 'Up to 30 minutes a day');

  const unnamed = vocabularyFor({
    name: 'Soda',
    goblinName: 'The Fizz Goblin',
    goalType: 'ABSTAIN',
    unit: 'DRINKS',
    unitLabel: null,
    target: null,
    targetPeriod: 'DAY',
    baseline: null,
    baselinePeriod: 'DAY',
    costPerUnit: null,
    trackMoney: false,
  });
  check('with no noun it falls back to the name', unnamed.targetSentence, 'No soda at all');
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
