/**
 * Encouragement, and the rules around it.
 *
 * Pure checks only: who may send what, how it is worded, and what counts as
 * an acknowledgement. The access rules themselves are exercised against a
 * real database in tests/authz.test.ts.
 */
import {
  ACKNOWLEDGEMENTS,
  ENCOURAGEMENT_PRESETS,
  MAX_ENCOURAGEMENT_LENGTH,
  encouragementNotification,
  isAcknowledgement,
  isPreset,
  prepareEncouragement,
} from '../src/lib/encouragement';

let passed = 0;
let failed = 0;

function check(label: string, actual: unknown, expected: unknown) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (ok) {
    passed += 1;
    console.log(`  PASS  ${label}`);
  } else {
    failed += 1;
    console.log(`  FAIL  ${label}\n        expected ${JSON.stringify(expected)}\n        actual   ${JSON.stringify(actual)}`);
  }
}

console.log('The offered phrases are exactly the ones asked for');
{
  check('there are seven', ENCOURAGEMENT_PRESETS.length, 7);
  check('first', ENCOURAGEMENT_PRESETS[0], "You've got this!");
  check('second', ENCOURAGEMENT_PRESETS[1], 'Proud of you!');
  check('third', ENCOURAGEMENT_PRESETS[2], 'Keep showing up!');
  check('fourth', ENCOURAGEMENT_PRESETS[3], 'One day at a time!');
  check('fifth', ENCOURAGEMENT_PRESETS[4], 'Keep fighting your Goblin!');
  check('sixth', ENCOURAGEMENT_PRESETS[5], "Look how far you've come!");
  check('seventh', ENCOURAGEMENT_PRESETS[6], "I'm cheering for you!");
}

console.log('\nA preset is recognised as one; anything else is a custom note');
{
  check('a preset is a preset', isPreset('Proud of you!'), true);
  check('with stray spaces too', isPreset('  Proud of you!  '), true);
  check('but not a near miss', isPreset('Proud of you'), false);
  check('and not something typed', isPreset('Dad I love you'), false);
}

console.log('\nWhat actually gets sent');
{
  check('a preset keeps its text and is marked as one', prepareEncouragement('Proud of you!'), {
    body: 'Proud of you!',
    preset: 'Proud of you!',
  });
  check('a custom note is kept as written', prepareEncouragement('  You can do   this  '), {
    body: 'You can do this',
    preset: null,
  });
  check('nothing is not a message', prepareEncouragement('   '), null);
  check('a newline alone is not either', prepareEncouragement('\n\t'), null);
  check(
    'and an essay is refused rather than silently cut',
    prepareEncouragement('x'.repeat(MAX_ENCOURAGEMENT_LENGTH + 1)),
    null
  );
  check(
    'right up to the limit is fine',
    prepareEncouragement('y'.repeat(MAX_ENCOURAGEMENT_LENGTH))?.body.length,
    MAX_ENCOURAGEMENT_LENGTH
  );
}

console.log('\nAcknowledgements are the two offered, and nothing else');
{
  check('two of them', ACKNOWLEDGEMENTS.length, 2);
  check('a heart', isAcknowledgement('❤️'), true);
  check('a thank you', isAcknowledgement('🙏'), true);
  check('not an arbitrary emoji', isAcknowledgement('💩'), false);
  check('not text', isAcknowledgement('thanks'), false);
  check('not empty', isAcknowledgement(''), false);
}

console.log('\nThe notification says who, and what they said');
{
  const note = encouragementNotification('Brittnee', 'Keep showing up!');
  check('names the sender', note.title, 'Brittnee is cheering you on');
  check('carries the message', note.body, 'Keep showing up!');

  const long = encouragementNotification('Eli', 'z'.repeat(200));
  check('a long one is trimmed for the shade', long.body.length, 158);
  check('and ends in an ellipsis', long.body.endsWith('…'), true);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
