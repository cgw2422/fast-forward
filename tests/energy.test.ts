/**
 * Energy estimates and their safety rules. Pure functions, no database.
 * Run with: npm run test:energy
 */
import {
  ACTIVITY_LEVELS,
  assessFeasibility,
  basalMetabolicRate,
  maintenanceCalories,
  suggestCalories,
  goalWeightNote,
  suggestProtein,
  suggestWaterMl,
  caveatsFor,
  bodyMassIndex,
  FLOOR_KCAL,
  MAX_WEEKLY_LOSS_KG,
  type Profile,
} from '../src/lib/energy';

let passed = 0;
let failed = 0;

function check(label: string, actual: unknown, expected: unknown) {
  const ok = String(actual) === String(expected);
  ok ? (passed += 1) : (failed += 1);
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : `\n        got ${actual}, want ${expected}`}`);
}

function near(label: string, actual: number | null, expected: number, tolerance = 1) {
  const ok = actual !== null && Math.abs(actual - expected) <= tolerance;
  ok ? (passed += 1) : (failed += 1);
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : `\n        got ${actual}, want ~${expected}`}`);
}

const TODAY = new Date('2026-11-29T00:00:00.000Z');

const man: Profile = {
  birthYear: 1986,
  heightCm: 180,
  weightKg: 100,
  metabolicSex: 'MALE',
  activityLevel: 'LIGHTLY_ACTIVE',
};
const woman: Profile = {
  birthYear: 1986,
  heightCm: 165,
  weightKg: 70,
  metabolicSex: 'FEMALE',
  activityLevel: 'SEDENTARY',
};

console.log('\nMifflin-St Jeor');
{
  // 10*100 + 6.25*180 - 5*40 + 5 = 1000 + 1125 - 200 + 5
  near('a 40-year-old man at 100 kg, 180 cm', basalMetabolicRate(man, TODAY), 1930);
  // 10*70 + 6.25*165 - 5*40 - 161 = 700 + 1031.25 - 200 - 161
  near('a 40-year-old woman at 70 kg, 165 cm', basalMetabolicRate(woman, TODAY), 1370);
  near('maintenance applies the activity factor', maintenanceCalories(man, TODAY), Math.round(1930 * 1.375), 2);
}

console.log('\nIt withholds an estimate rather than guessing');
{
  check('no birth year', basalMetabolicRate({ ...man, birthYear: null }, TODAY), null);
  check('no height', basalMetabolicRate({ ...man, heightCm: null }, TODAY), null);
  check('no weight', basalMetabolicRate({ ...man, weightKg: null }, TODAY), null);
  check('sex skipped', basalMetabolicRate({ ...man, metabolicSex: null }, TODAY), null);
  check('implausible height', basalMetabolicRate({ ...man, heightCm: 40 }, TODAY), null);
  check('implausible weight', basalMetabolicRate({ ...man, weightKg: 5 }, TODAY), null);

  const estimate = suggestCalories({ ...man, metabolicSex: null }, { desiredWeeklyLossKg: 0.45 }, [], TODAY);
  check('no number is suggested', estimate.suggested, null);
  check('and it says what is missing', estimate.notes.length > 0, true);
}

console.log('\nActivity levels');
{
  check('five levels, as specified', ACTIVITY_LEVELS.length, 5);
  const sedentary = maintenanceCalories({ ...man, activityLevel: 'SEDENTARY' }, TODAY)!;
  const extreme = maintenanceCalories({ ...man, activityLevel: 'EXTREMELY_ACTIVE' }, TODAY)!;
  check('more activity means more maintenance', extreme > sedentary, true);
}

console.log('\nSafety: the rate is capped');
{
  const greedy = suggestCalories(man, { desiredWeeklyLossKg: 2.5 }, [], TODAY);
  check('an aggressive request is adjusted', greedy.adjusted, true);
  check(
    'the implied rate never exceeds the cap',
    (greedy.impliedWeeklyKg ?? 0) <= MAX_WEEKLY_LOSS_KG + 0.01,
    true
  );
  check('and it says why', greedy.notes.some((n) => /capped/i.test(n)), true);
}

console.log('\nSafety: the deficit is capped as a share of maintenance');
{
  const small: Profile = { ...woman, weightKg: 50, heightCm: 150, activityLevel: 'SEDENTARY' };
  const estimate = suggestCalories(small, { desiredWeeklyLossKg: 0.9 }, [], TODAY);
  const maintenance = maintenanceCalories(small, TODAY)!;
  check('never below 75% of maintenance', (estimate.suggested ?? 0) >= Math.round(maintenance * 0.75) - 1, true);
}

console.log('\nSafety: absolute floors');
{
  const tiny: Profile = {
    birthYear: 1950,
    heightCm: 150,
    weightKg: 45,
    metabolicSex: 'FEMALE',
    activityLevel: 'SEDENTARY',
  };
  const estimate = suggestCalories(tiny, { desiredWeeklyLossKg: 0.9 }, [], TODAY);
  check('a woman is never sent below 1200', (estimate.suggested ?? 0) >= FLOOR_KCAL.FEMALE, true);

  const manTiny: Profile = { ...tiny, metabolicSex: 'MALE' };
  const estimate2 = suggestCalories(manTiny, { desiredWeeklyLossKg: 0.9 }, [], TODAY);
  check('a man is never sent below 1500', (estimate2.suggested ?? 0) >= FLOOR_KCAL.MALE, true);
}

console.log('\nSafety: who the estimate is not for');
{
  const minor = suggestCalories({ ...man, birthYear: 2012 }, { desiredWeeklyLossKg: 0.45 }, ['MINOR'], TODAY);
  check('no target for a minor', minor.suggested, null);
  check('and the reason is given', minor.notes.some((n) => /doctor|dietitian/i.test(n)), true);

  const expecting = suggestCalories(woman, { desiredWeeklyLossKg: 0.45 }, ['PREGNANT_OR_NURSING'], TODAY);
  check('no target during pregnancy or nursing', expecting.suggested, null);
  check('and the reason is given', expecting.notes.some((n) => /midwife|doctor/i.test(n)), true);
}

console.log('\nFasting is never offered as the mechanism');
{
  const estimate = suggestCalories(man, { desiredWeeklyLossKg: 0.45 }, [], TODAY);
  check('the explanation says so explicitly', estimate.notes.some((n) => /not a way to hit a calorie target/i.test(n)), true);
  check('nothing suggests skipping meals', estimate.notes.some((n) => /skip (a )?meal/i.test(n)), false);
}

console.log('\nMaintenance and no goal');
{
  const estimate = suggestCalories(man, null, [], TODAY);
  check('suggests maintenance', estimate.suggested, maintenanceCalories(man, TODAY));
  check('implying no change', estimate.impliedWeeklyKg, 0);
  check('nothing was adjusted', estimate.adjusted, false);
}

console.log('\nFeasibility prefers a longer timeline to a smaller plate');
{
  // 20 kg at 0.45 kg/week is ~45 weeks: far outside 90 days.
  const far = assessFeasibility(100, 80, 0.45, null, TODAY);
  check('weeks are counted honestly', far.weeksNeeded, 45);
  check('and it does not fit 90 days', far.fitsNinetyDays, false);
  check('which is said plainly', /past a 90-day challenge/.test(far.message ?? ''), true);

  const deadline = new Date('2027-01-31T00:00:00.000Z');
  const rushed = assessFeasibility(100, 80, 0.45, deadline, TODAY);
  check('a too-soon date is flagged', rushed.fitsTargetDate, false);
  check('and the answer is more time, not less food', /will not cut your calories/.test(rushed.message ?? ''), true);

  const fine = assessFeasibility(100, 97, 0.45, null, TODAY);
  check('a modest goal fits inside 90 days', fine.fitsNinetyDays, true);
  check('with nothing to warn about', fine.message, null);

  const none = assessFeasibility(100, null, 0.45, null, TODAY);
  check('no goal weight means no verdict', none.weeksNeeded, null);
  const gaining = assessFeasibility(80, 90, 0.45, null, TODAY);
  check('a gain goal is not treated as loss', gaining.weeksNeeded, null);
}

console.log('\nSuggested side goals');
{
  // A goal below a healthy BMI gets a note, never a block and never a label.
  check('a very low goal is flagged', goalWeightNote(180, 55) !== null, true);
  check('a healthy goal is not flagged', goalWeightNote(180, 75), null);
  check('a high goal is never flagged', goalWeightNote(180, 110), null);
  // BMI 18.5 at 1.80 m is about 60 kg, so just above it passes quietly.
  check('just above the boundary passes', goalWeightNote(180, 60.5), null);
  check('just below the boundary is flagged', goalWeightNote(180, 59) !== null, true);
  check('no height, no note', goalWeightNote(null, 50), null);
  check('no goal, no note', goalWeightNote(180, null), null);

  check('protein is ~1.6 g/kg rounded to 5', suggestProtein(100), 160);
  check('no weight, no protein suggestion', suggestProtein(null), null);
  // A very heavy person should not be told to eat 240 g of protein a day.
  check('protein has a ceiling', suggestProtein(150), 220);
  check('protein has a floor', suggestProtein(30), 60);
  // Protein tracks lean mass, so a lower goal weight is the better reference.
  check('protein uses goal weight when it is lower', suggestProtein(120, 90), 145);
  check('a higher goal weight is ignored', suggestProtein(90, 120), 145);

  check('water scales with weight', suggestWaterMl(100), 3500);
  check('water has a floor', suggestWaterMl(40), 1800);
  // Four litres from drinks is as far as the app will ever suggest.
  check('water has a ceiling', suggestWaterMl(200), 4000);
  check('water uses goal weight when it is lower', suggestWaterMl(130, 90), 3200);
  check('no weight falls back to a sane default', suggestWaterMl(null), 2500);
}

{
  console.log('\nWho the estimate is withheld from');
  const now = new Date('2026-06-01T00:00:00.000Z');
  const adult: Profile = {
    birthYear: 1990,
    heightCm: 178,
    weightKg: 95,
    metabolicSex: 'MALE',
    activityLevel: 'LIGHTLY_ACTIVE',
  };

  check('an ordinary adult has no caveats', caveatsFor(adult, {}, now), []);

  // Age is derivable, so the rule holds even months after onboarding asked.
  check(
    'a seventeen-year-old is a minor without being asked again',
    caveatsFor({ ...adult, birthYear: 2010 }, {}, now),
    ['MINOR']
  );
  check(
    'eighteen is not',
    caveatsFor({ ...adult, birthYear: 2008 }, {}, now),
    []
  );
  check(
    'the declared answer is still honoured',
    caveatsFor(adult, { declaredMinor: true }, now),
    ['MINOR']
  );
  check(
    'pregnancy has to be told to us',
    caveatsFor(adult, { pregnantOrNursing: true }, now),
    ['PREGNANT_OR_NURSING']
  );

  check('BMI is null without both measurements', bodyMassIndex(178, null), null);
  check('and null when a figure is implausible', bodyMassIndex(178, 10), null);
  check(
    'someone underweight gets the low-BMI caveat',
    caveatsFor({ ...adult, weightKg: 52 }, {}, now),
    ['LOW_BMI']
  );

  const lossGoal = { desiredWeeklyLossKg: 0.45 };

  // The point of the fix: a deficit is never suggested to someone already
  // below the healthy range, however the arithmetic comes out.
  const low = suggestCalories({ ...adult, weightKg: 52 }, lossGoal, caveatsFor({ ...adult, weightKg: 52 }, {}, now), now);
  check('a low BMI gets maintenance, not a deficit', low.suggested, low.maintenance);
  check('and no implied weekly loss', low.impliedWeeklyKg, 0);
  check('and says it changed the answer', low.adjusted, true);

  const minor = suggestCalories({ ...adult, birthYear: 2012 }, lossGoal, caveatsFor({ ...adult, birthYear: 2012 }, {}, now), now);
  check('a minor gets no number at all', minor.suggested, null);

  const expecting = suggestCalories(adult, lossGoal, caveatsFor(adult, { pregnantOrNursing: true }, now), now);
  check('nor does someone pregnant or nursing', expecting.suggested, null);

  // And the ordinary case still works, so the guards have not swallowed it.
  const ordinary = suggestCalories(adult, lossGoal, caveatsFor(adult, {}, now), now);
  check('an adult still gets a target', typeof ordinary.suggested, 'number');
  check('below maintenance', (ordinary.suggested ?? 0) < (ordinary.maintenance ?? 0), true);
}

console.log(failed === 0 ? `\n${passed} energy checks passed.\n` : `\n${failed} of ${passed + failed} FAILED.\n`);
process.exit(failed === 0 ? 0 : 1);
