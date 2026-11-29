/**
 * Food calculation rules. Pure functions, no database.
 * Run with: npm run test:food
 */
import {
  scale,
  sumNutrition,
  recipePerServing,
  emptyTotals,
  type NutritionInput,
} from '../src/lib/food-math';

let passed = 0;
let failed = 0;

function check(label: string, actual: unknown, expected: unknown) {
  const ok = String(actual) === String(expected);
  ok ? (passed += 1) : (failed += 1);
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : `\n        got ${actual}, want ${expected}`}`);
}

const yogurt: NutritionInput = { calories: 150, protein: 15, carbs: 8, fat: 4, fiber: null, sodium: 60 };
const oats: NutritionInput = { calories: 300, protein: 10, carbs: 54, fat: 5, fiber: 8, sodium: null };

console.log('\nScaling by servings');
{
  const two = scale(yogurt, 2);
  check('calories double', two.calories, 300);
  check('protein doubles', two.protein, 30);
  check('an unrecorded nutrient stays unrecorded', two.fiber, null);
  const half = scale(yogurt, 0.5);
  check('half serving halves calories', half.calories, 75);
  check('fractional servings keep precision', scale(oats, 1.5).calories, 450);
}

console.log('\nDaily totals');
{
  const totals = sumNutrition([scale(yogurt, 1), scale(oats, 1)]);
  check('calories sum', totals.calories, 450);
  check('protein sums', totals.protein, 25);
  // A null in one food must not poison the total of the other.
  check('fiber counts only what was recorded', totals.fiber, 8);
  check('sodium counts only what was recorded', totals.sodium, 60);
  check('empty day is zero, not null', emptyTotals().calories, 0);
  check('summing nothing is zero', sumNutrition([]).calories, 0);
}

console.log('\nRecipes');
{
  // Chili: 2x oats + 4x yogurt, makes 6 servings.
  const per = recipePerServing(
    [
      { servings: 2, food: oats },
      { servings: 4, food: yogurt },
    ],
    6
  );
  // (300*2 + 150*4) / 6 = 1200/6 = 200
  check('calories per serving', per.calories, 200);
  // (10*2 + 15*4) / 6 = 80/6
  check('protein per serving', Math.round((per.protein ?? 0) * 100) / 100, 13.33);
  check('a one-serving recipe equals its total', recipePerServing([{ servings: 1, food: oats }], 1).calories, 300);
  // Guard against divide-by-zero producing Infinity on screen.
  check('zero servings is treated as one', recipePerServing([{ servings: 1, food: oats }], 0).calories, 300);
}

console.log('\nRe-scaling an edited entry');
{
  // The edit path divides stored totals back to per-serving, then re-scales.
  const logged = scale(yogurt, 3); // 450 cal at 3 servings
  const perServing: NutritionInput = {
    calories: logged.calories / 3,
    protein: logged.protein === null ? null : logged.protein / 3,
    carbs: null,
    fat: null,
    fiber: null,
    sodium: null,
  };
  check('round-trips back to one serving', scale(perServing, 1).calories, 150);
  check('re-scales to five servings', scale(perServing, 5).calories, 750);
}

console.log(failed === 0 ? `\n${passed} food checks passed.\n` : `\n${failed} of ${passed + failed} FAILED.\n`);
process.exit(failed === 0 ? 0 : 1);
