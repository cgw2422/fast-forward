/**
 * Pure food/nutrition arithmetic. No database, no server-only import, so both
 * the server and client components can use it — and it is directly testable.
 */

import { NUTRIENT_KEYS, type NutrientKey } from './nutrients';

/**
 * Every nutrient the app knows about, all present. Calories are a number;
 * everything else is a number or null, where null means "never recorded" and
 * is deliberately not the same as zero.
 *
 * Functions here always return a complete object, so a caller can read
 * `totals.sugar` without a guard.
 */
export type Nutrition = { calories: number } & {
  [K in Exclude<NutrientKey, 'calories'>]: number | null;
};

/** What callers pass in: a database row, a form, anything with some of them. */
export type NutritionInput = { calories?: number | null } & {
  [K in Exclude<NutrientKey, 'calories'>]?: number | null;
};

/** The nutrient columns, calories aside, that scale and sum iterate over. */
const SCALABLE = NUTRIENT_KEYS.filter(
  (key): key is Exclude<NutrientKey, 'calories'> => key !== 'calories'
);

export const MEAL_SLOT_KEYS = ['BREAKFAST', 'LUNCH', 'DINNER', 'SNACK'] as const;

export const SLOT_LABEL: Record<string, string> = {
  BREAKFAST: 'Breakfast',
  LUNCH: 'Lunch',
  DINNER: 'Dinner',
  SNACK: 'Snacks',
};

/** Scales per-serving nutrition. An unrecorded nutrient stays unrecorded. */
export function scale(base: NutritionInput, servings: number): Nutrition {
  const out = { calories: (base.calories ?? 0) * servings } as Nutrition;
  for (const key of SCALABLE) {
    const value = base[key];
    out[key] = value === null || value === undefined ? null : value * servings;
  }
  return out;
}

/** A zeroed total, ready to accumulate into. */
export function emptyTotals(): Nutrition {
  const out = { calories: 0 } as Nutrition;
  for (const key of SCALABLE) out[key] = 0;
  return out;
}

/** Sums entries; a null in one food never poisons another's total. */
export function sumNutrition(rows: NutritionInput[]): Nutrition {
  return rows.reduce<Nutrition>((total, row) => {
    total.calories += row.calories ?? 0;
    for (const key of SCALABLE) {
      total[key] = (total[key] ?? 0) + (row[key] ?? 0);
    }
    return total;
  }, emptyTotals());
}

/**
 * Keeps only the nutrient columns, dropping anything else on the object.
 * Used wherever a database row goes somewhere that should carry nutrition and
 * nothing else — no ids, no timestamps, no leakage.
 */
export function pickNutrition(source: Record<string, unknown>): Nutrition {
  const out = { calories: Number(source.calories ?? 0) } as Nutrition;
  for (const key of SCALABLE) {
    const value = source[key];
    out[key] = typeof value === 'number' ? value : null;
  }
  return out;
}

/** Nutrition for one serving of a recipe, derived from its ingredients. */
export function recipePerServing(
  ingredients: { servings: number; food: NutritionInput }[],
  recipeServings: number
): Nutrition {
  const total = sumNutrition(ingredients.map((i) => scale(i.food, i.servings)));
  // Guard against a zero-serving recipe rendering Infinity.
  const divisor = recipeServings > 0 ? recipeServings : 1;
  return scale(total, 1 / divisor);
}

/** Recovers per-serving values from a stored log entry so edits re-scale correctly. */
export function perServingFrom(entry: NutritionInput & { servings: number }): Nutrition {
  const divisor = entry.servings > 0 ? entry.servings : 1;
  return scale(entry, 1 / divisor);
}
