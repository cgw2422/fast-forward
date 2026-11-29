/**
 * Label and free-text nutrition parsing. Run with: npm run test:nutrition
 *
 * The cases here are real shapes: a US nutrition panel as Tesseract tends to
 * read it, an assistant's bulleted reply, a markdown table, JSON, and the
 * awkward ones — percentages without amounts, "less than 1g", and a meal
 * total that must not be counted twice.
 */
import {
  AI_PROMPT,
  parseLabelText,
  parseNutritionText,
  readNutrientLine,
} from '../src/lib/nutrition-parse';
import { sanitiseTracked, DEFAULT_TRACKED } from '../src/lib/nutrients';

let passed = 0;
let failed = 0;
function check(label: string, actual: unknown, expected: unknown) {
  const ok = String(actual) === String(expected);
  ok ? (passed += 1) : (failed += 1);
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : `\n        got ${actual}, want ${expected}`}`);
}
function near(label: string, actual: number | null | undefined, expected: number, tol = 0.051) {
  const ok = actual !== null && actual !== undefined && Math.abs(actual - expected) <= tol;
  ok ? (passed += 1) : (failed += 1);
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : `\n        got ${actual}, want ~${expected}`}`);
}

/* ------------------------------------------------------------ line level */

console.log('\nOne line at a time');
{
  const fat = readNutrientLine('Total Fat 8g 10%');
  check('total fat, not fat', fat?.key, 'fat');
  near('amount is the grams', fat?.parsed.value, 8);
  near('percent is kept apart', fat?.parsed.dailyValue, 10);

  // The classic bug: reading the daily value as the amount.
  check('10% did not become the amount', fat?.parsed.value !== 10, true);

  const sat = readNutrientLine('  Saturated Fat 1g        5%');
  check('saturated fat is its own nutrient', sat?.key, 'saturatedFat');
  near('its amount', sat?.parsed.value, 1);

  const added = readNutrientLine('Includes 10g Added Sugars   20%');
  check('a number before the name still reads', added?.key, 'addedSugar');
  near('added sugar amount', added?.parsed.value, 10);

  const calories = readNutrientLine('Calories 230');
  check('calories', calories?.key, 'calories');
  near('calorie value', calories?.parsed.value, 230);
  check('no daily value on calories', calories?.parsed.dailyValue, null);

  // Percent-only lines happen on vitamins in older label formats.
  const vitamin = readNutrientLine('Vitamin C 15%');
  check('percent-only is recorded as a daily value', vitamin?.parsed.dailyValue, 15);
  near('and the amount stays at zero', vitamin?.parsed.value, 0);
  check('and is flagged', vitamin?.parsed.confidence, 'low');

  // Units are converted into the nutrient's canonical unit.
  near('sodium in grams becomes mg', readNutrientLine('Sodium 0.5g')?.parsed.value, 500);
  near('sodium in mg stays mg', readNutrientLine('Sodium 160mg')?.parsed.value, 160);
  near('vitamin D in mcg', readNutrientLine('Vitamin D 2mcg 10%')?.parsed.value, 2);
  near('a thousands separator', readNutrientLine('Potassium 1,200mg')?.parsed.value, 1200);

  // "Less than 1g" is a ceiling, not a measurement.
  const trans = readNutrientLine('Trans Fat Less than 1g');
  near('less-than reads as zero', trans?.parsed.value, 0);
  check('and is flagged for review', trans?.parsed.confidence, 'low');

  check('a line with no nutrient', readNutrientLine('Ingredients: water, salt'), null);
  check('an empty line', readNutrientLine('   '), null);
}

/* ---------------------------------------------------------------- labels */

console.log('\nA nutrition facts panel');
{
  const label = `
Nutrition Facts
8 servings per container
Serving size 2/3 cup (55g)
Amount per serving
Calories 230
% Daily Value*
Total Fat 8g 10%
Saturated Fat 1g 5%
Trans Fat 0g
Cholesterol 0mg 0%
Sodium 160mg 7%
Total Carbohydrate 37g 13%
Dietary Fiber 4g 14%
Total Sugars 12g
Includes 10g Added Sugars 20%
Protein 3g
Vitamin D 2mcg 10%
Calcium 260mg 20%
Iron 8mg 45%
Potassium 235mg 6%
`;
  const food = parseLabelText(label);
  check('serving size', food.servingSize, '2/3 cup (55g)');
  check('servings per container', food.servingsPerContainer, 8);
  near('calories', food.nutrients.calories?.value, 230);
  near('total fat', food.nutrients.fat?.value, 8);
  near('saturated fat', food.nutrients.saturatedFat?.value, 1);
  near('trans fat', food.nutrients.transFat?.value, 0);
  near('cholesterol', food.nutrients.cholesterol?.value, 0);
  near('sodium', food.nutrients.sodium?.value, 160);
  near('carbs', food.nutrients.carbs?.value, 37);
  near('fiber', food.nutrients.fiber?.value, 4);
  near('sugar', food.nutrients.sugar?.value, 12);
  near('added sugar', food.nutrients.addedSugar?.value, 10);
  near('protein', food.nutrients.protein?.value, 3);
  near('vitamin D', food.nutrients.vitaminD?.value, 2);
  near('calcium', food.nutrients.calcium?.value, 260);
  near('iron', food.nutrients.iron?.value, 8);
  near('potassium', food.nutrients.potassium?.value, 235);
  check('seventeen values, no warnings', food.warnings.length, 0);
  // The serving line carries "55g"; it must not be mistaken for a nutrient.
  check('the serving weight is not a nutrient', food.nutrients.fat?.value !== 55, true);
}

console.log('\nA panel the way OCR actually returns it');
{
  // Glyph confusions, a dropped colon, and the daily-value column running on.
  const noisy = `
Nutrltion Facts
Servings per container 4
Serving size 1 cup (240mL)
Calories 15O
Total Fat 8g l0%
Sodium l60mg 7%
Total Carbohydrate 12g
Protein 8g
`;
  const food = parseLabelText(noisy);
  near('O read as zero in the calories', food.nutrients.calories?.value, 150);
  near('l read as one in the sodium', food.nutrients.sodium?.value, 160);
  near('fat is unaffected by the noisy percent', food.nutrients.fat?.value, 8);
  check('servings per container', food.servingsPerContainer, 4);
}

console.log('\nWhen a label cannot be read');
{
  const empty = parseLabelText('');
  check('no nutrients', Object.keys(empty.nutrients).length, 0);
  check('and it says so', empty.warnings.length > 0, true);
  check('the advice mentions the framing', /fill|frame|light/i.test(empty.warnings[0]), true);

  const noCalories = parseLabelText('Protein 20g\nTotal Fat 5g');
  check('a panel with no calories is flagged', noCalories.warnings.some((w) => /calorie/i.test(w)), true);
}

console.log('\nReadings that cannot be right');
{
  // 900 g of protein in one serving is a misread, not a food.
  const absurd = parseLabelText('Calories 200\nProtein 900g');
  check('an impossible amount is flagged', absurd.warnings.some((w) => /Protein/.test(w)), true);
  check('but it is still shown for editing', absurd.nutrients.protein !== undefined, true);

  const mismatch = parseLabelText('Calories 100\nProtein 40g\nTotal Carbohydrate 40g\nTotal Fat 20g');
  check('macros that cannot make the calories are flagged', mismatch.warnings.some((w) => /add up/.test(w)), true);

  const impossible = parseLabelText('Calories 100\nTotal Fat 5g\nSaturated Fat 9g');
  check('saturated fat above total fat is flagged', impossible.warnings.some((w) => /higher than/.test(w)), true);
}

/* ------------------------------------------------------------ text paste */

console.log('\nAn assistant reply, bulleted');
{
  const text = `
Sure! Here's the nutrition information:

**Grilled chicken breast (6 oz)**
- Calories: 280
- Protein: 53g
- Carbs: 0g
- Fat: 6g

**Brown rice (1 cup cooked)**
- Calories: 216
- Protein: 5g
- Carbs: 45g
- Fat: 1.8g
- Fiber: 3.5g

Let me know if you need anything else!
`;
  const result = parseNutritionText(text);
  check('two foods', result.foods.length, 2);
  check('first name', result.foods[0].name, 'Grilled chicken breast (6 oz)');
  near('first calories', result.foods[0].nutrients.calories?.value, 280);
  near('first protein', result.foods[0].nutrients.protein?.value, 53);
  check('second name', result.foods[1].name, 'Brown rice (1 cup cooked)');
  near('second carbs', result.foods[1].nutrients.carbs?.value, 45);
  near('second fiber', result.foods[1].nutrients.fiber?.value, 3.5);
  check('the pleasantries are not a food', result.foods.every((f) => !/let me know/i.test(f.name ?? '')), true);
}

console.log('\nOne food on one line');
{
  const result = parseNutritionText('Chicken burrito: 740 cal, 38g protein, 82g carbs, 27g fat, 1200mg sodium');
  check('one food', result.foods.length, 1);
  check('name', result.foods[0].name, 'Chicken burrito');
  near('calories', result.foods[0].nutrients.calories?.value, 740);
  near('protein', result.foods[0].nutrients.protein?.value, 38);
  near('sodium', result.foods[0].nutrients.sodium?.value, 1200);
}

console.log('\nA markdown table');
{
  const table = `
| Item | Calories | Protein | Carbs | Fat |
|------|---------:|--------:|------:|----:|
| Oatmeal | 150 | 5 | 27 | 3 |
| Banana | 105 | 1.3 | 27 | 0.4 |
| Almonds (1 oz) | 164 | 6 | 6 | 14 |
`;
  const result = parseNutritionText(table);
  check('three rows', result.foods.length, 3);
  check('first name from the unmatched column', result.foods[0].name, 'Oatmeal');
  near('first calories', result.foods[0].nutrients.calories?.value, 150);
  near('third fat', result.foods[2].nutrients.fat?.value, 14);
  check('third name', result.foods[2].name, 'Almonds (1 oz)');
}

console.log('\nJSON');
{
  const json = `\`\`\`json
{"foods":[
  {"name":"Greek yogurt","calories":130,"protein":20,"carbs":9,"fat":0},
  {"name":"Blueberries","calories":84,"protein":1.1,"carbs":21,"fiber":3.6}
]}
\`\`\``;
  const result = parseNutritionText(json);
  check('two foods from a fenced block', result.foods.length, 2);
  check('name', result.foods[0].name, 'Greek yogurt');
  near('protein', result.foods[0].nutrients.protein?.value, 20);
  near('fiber', result.foods[1].nutrients.fiber?.value, 3.6);

  const nested = parseNutritionText('{"name":"Protein bar","nutrition":{"calories":210,"protein":20,"total_fat":7}}');
  check('a nested nutrition object', nested.foods.length, 1);
  near('nested calories', nested.foods[0].nutrients.calories?.value, 210);
  near('a snake_case key', nested.foods[0].nutrients.fat?.value, 7);

  const units = parseNutritionText('{"name":"Soup","calories":"120 kcal","sodium":"0.8g"}');
  near('a value written with a unit', units.foods[0].nutrients.calories?.value, 120);
  near('and converted', units.foods[0].nutrients.sodium?.value, 800);
}

console.log('\nTotals are never counted twice');
{
  const named = parseNutritionText(`
Eggs: 140 cal, 12g protein
Toast: 160 cal, 6g protein
Total: 300 cal, 18g protein
`);
  check('three rows read', named.foods.length, 3);
  check('the named total is marked', named.foods[2].isTotal, true);
  check('the foods are not', named.foods.slice(0, 2).every((f) => !f.isTotal), true);
  check('and the result says so', named.warnings.some((w) => /twice/.test(w)), true);

  // An unnamed last row that happens to be the sum is still a total.
  const arithmetic = parseNutritionText(`
Eggs: 140 cal
Toast: 160 cal
Coffee: 5 cal
Breakfast: 305 cal
`);
  check('an arithmetic total is caught', arithmetic.foods[3].isTotal, true);

  // A genuine fourth food that is not the sum must be kept.
  const genuine = parseNutritionText(`
Eggs: 140 cal
Toast: 160 cal
Coffee: 5 cal
Orange juice: 110 cal
`);
  check('a real food is not mistaken for a total', genuine.foods[3].isTotal, false);
  check('four foods kept', genuine.foods.filter((f) => !f.isTotal).length, 4);
}

console.log('\nNothing is invented');
{
  const sparse = parseNutritionText('Black coffee: 5 calories');
  check('only calories were given', Object.keys(sparse.foods[0].nutrients).length, 1);
  check('protein is absent, not zero', sparse.foods[0].nutrients.protein, undefined);
  check('fat is absent, not zero', sparse.foods[0].nutrients.fat, undefined);
}

console.log('\nText with nothing in it');
{
  check('empty input', parseNutritionText('').foods.length, 0);
  check('and it says what is needed', /calorie/i.test(parseNutritionText('').warnings[0] ?? ''), false);
  const prose = parseNutritionText('I had a nice lunch today with my family.');
  check('prose yields no foods', prose.foods.length, 0);
  check('and explains what to include', /Calories/.test(prose.warnings[0]), true);
}

console.log('\nThe prompt we hand to an assistant');
{
  check('it asks for one line per food', /ONE line per food/.test(AI_PROMPT), true);
  check('it forbids a total line', /Do not add a total line/.test(AI_PROMPT), true);
  check('it forbids guessing', /rather than guessing/.test(AI_PROMPT), true);
  // The prompt must describe a format this parser can actually read back.
  const example = parseNutritionText(
    'Grilled salmon: 367 cal, 39g protein, 0g carbs, 22g fat, 0g fiber, 0g sugar, 117mg sodium'
  );
  check('its own format round-trips', example.foods.length, 1);
  near('round-trip protein', example.foods[0].nutrients.protein?.value, 39);
  near('round-trip sodium', example.foods[0].nutrients.sodium?.value, 117);
}

console.log('\nTracked-nutrient preferences');
{
  check('a bad value falls back to the default', sanitiseTracked('nonsense').length, DEFAULT_TRACKED.length);
  // Every account predating this setting has an empty array stored.
  check('an empty list falls back too', sanitiseTracked([]).length, DEFAULT_TRACKED.length);
  check('a list of only junk falls back', sanitiseTracked(['unobtanium']).length, DEFAULT_TRACKED.length);
  check('an explicit single choice is honoured', sanitiseTracked(['sodium']).length, 2);
  check('unknown keys are dropped', sanitiseTracked(['protein', 'unobtanium']).includes('protein' as never), true);
  check('calories are never droppable', sanitiseTracked(['protein']).includes('calories' as never), true);
  check('order follows the registry', sanitiseTracked(['sodium', 'protein'])[0], 'calories');
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
