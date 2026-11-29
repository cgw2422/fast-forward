/**
 * Habits that tick themselves. Run with: npm run test:habit-auto
 *
 * The cases that matter are the ones where a vote must NOT appear: an
 * unscheduled day, a day before the habit existed, and a pact-specific habit
 * fired by a different pact.
 */
import {
  guessAutoSource,
  habitsTriggeredBy,
  isAutoSource,
  AUTO_SOURCES,
  type HabitRule,
  type Trigger,
} from '../src/lib/habit-auto';

let passed = 0;
let failed = 0;
function check(label: string, actual: unknown, expected: unknown) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected) || String(actual) === String(expected);
  ok ? (passed += 1) : (failed += 1);
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : `\n        got ${JSON.stringify(actual)}, want ${JSON.stringify(expected)}`}`);
}

const everyDay = [0, 1, 2, 3, 4, 5, 6];
const habit = (over: Partial<HabitRule> = {}): HabitRule => ({
  id: 'h1',
  autoSource: 'WEIGHT',
  autoPactId: null,
  scheduleDays: everyDay,
  createdDay: '2026-01-01',
  ...over,
});
const trigger = (over: Partial<Trigger> = {}): Trigger => ({
  source: 'WEIGHT',
  date: '2026-06-10',
  weekday: 3,
  ...over,
});

console.log('\nMatching a logged activity to habits');
check('the matching habit fires', habitsTriggeredBy([habit()], trigger()), ['h1']);
check('a different activity does not', habitsTriggeredBy([habit({ autoSource: 'WATER' })], trigger()), []);
check('a habit with no source never fires', habitsTriggeredBy([habit({ autoSource: null })], trigger()), []);
check('no habits at all', habitsTriggeredBy([], trigger()), []);

// A habit scheduled for weekdays must not appear on a Sunday.
check(
  'an unscheduled day is skipped',
  habitsTriggeredBy([habit({ scheduleDays: [1, 2, 3, 4, 5] })], trigger({ weekday: 0 })),
  []
);
check(
  'a scheduled day fires',
  habitsTriggeredBy([habit({ scheduleDays: [1, 2, 3, 4, 5] })], trigger({ weekday: 3 })),
  ['h1']
);

// Back-dating a weigh-in must not invent votes from before the habit existed.
check(
  'a day before the habit existed is skipped',
  habitsTriggeredBy([habit({ createdDay: '2026-06-15' })], trigger({ date: '2026-06-10' })),
  []
);
check(
  'the day it was created counts',
  habitsTriggeredBy([habit({ createdDay: '2026-06-10' })], trigger({ date: '2026-06-10' })),
  ['h1']
);

console.log('\nPact-specific habits');
{
  const soda = habit({ id: 'soda', autoSource: 'PACT', autoPactId: 'pact-soda' });
  const anyPact = habit({ id: 'any', autoSource: 'PACT', autoPactId: null });
  const fired = trigger({ source: 'PACT', pactId: 'pact-soda' });
  const other = trigger({ source: 'PACT', pactId: 'pact-scrolling' });

  check('its own pact fires it', habitsTriggeredBy([soda], fired), ['soda']);
  check('another pact does not', habitsTriggeredBy([soda], other), []);
  check('a habit tied to no pact takes any', habitsTriggeredBy([anyPact], other), ['any']);
  check('both match their own pact', habitsTriggeredBy([soda, anyPact], fired), ['soda', 'any']);
}

console.log('\nSeveral habits at once');
{
  const habits = [
    habit({ id: 'a', autoSource: 'WATER' }),
    habit({ id: 'b', autoSource: 'WATER' }),
    habit({ id: 'c', autoSource: 'FOOD' }),
  ];
  check('every water habit fires', habitsTriggeredBy(habits, trigger({ source: 'WATER' })), ['a', 'b']);
}

console.log('\nGuessing from the wording');
check('morning weight', guessAutoSource('Log morning weight'), 'WEIGHT');
check('first water', guessAutoSource('Drink first water'), 'WATER');
check('a walk with a number', guessAutoSource('Take a 30-minute walk'), 'WALK');
check('workout', guessAutoSource('Workout'), 'WORKOUT');
check('no pop', guessAutoSource('No pop'), 'PACT');
check('check-in', guessAutoSource('Evening check-in'), 'CHECKIN');

// Somebody's own pact names beat the word list, so a habit about their habit
// links to their pact rather than being guessed at.
check(
  'a habit named after their pact',
  guessAutoSource('Social media', ['Social media', 'The Scroll Goblin']),
  'PACT'
);
check(
  'a habit named after their goblin',
  guessAutoSource('Beat the Scroll Goblin', ['Social media', 'The Scroll Goblin']),
  'PACT'
);
check(
  'but a weigh-in is still a weigh-in',
  guessAutoSource('Log morning weight', ['Social media']),
  'WEIGHT'
);
check('and a two-letter pact name is ignored', guessAutoSource('Workout', ['TV']), 'WORKOUT');
check('progress photo', guessAutoSource('Progress photo'), 'PHOTO');
// Nothing recognisable must stay manual rather than guess wrong.
check('an unrelated habit', guessAutoSource('Call my mother'), null);
check('an empty name', guessAutoSource('   '), null);
check('read is not a workout', guessAutoSource('Read ten pages'), null);

console.log('\nSource keys');
check('a known key', isAutoSource('WATER'), true);
check('an unknown key', isAutoSource('TELEPORT'), false);
check('not a string', isAutoSource(7), false);
check('every listed source is valid', AUTO_SOURCES.every((s) => isAutoSource(s.key)), true);

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
