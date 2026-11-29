/**
 * Pure food/nutrition arithmetic. No database, no server-only import, so both
 * the server and client components can use it — and it is directly testable.
 */

export type Nutrition = {
  calories: number;
  protein: number | null;
  carbs: number | null;
  fat: number | null;
  fiber: number | null;
  sodium: number | null;
};

export const MEAL_SLOT_KEYS = ['BREAKFAST', 'LUNCH', 'DINNER', 'SNACK'] as const;

export const SLOT_LABEL: Record<string, string> = {
  BREAKFAST: 'Breakfast',
  LUNCH: 'Lunch',
  DINNER: 'Dinner',
  SNACK: 'Snacks',
};

/** Scales per-serving nutrition. An unrecorded nutrient stays unrecorded. */
export function scale(base: Nutrition, servings: number): Nutrition {
  const mul = (value: number | null | undefined) =>
    value === null || value === undefined ? null : value * servings;
  return {
    calories: base.calories * servings,
    protein: mul(base.protein),
    carbs: mul(base.carbs),
    fat: mul(base.fat),
    fiber: mul(base.fiber),
    sodium: mul(base.sodium),
  };
}

export function emptyTotals(): Nutrition {
  return { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0, sodium: 0 };
}

/** Sums entries; a null in one food never poisons another's total. */
export function sumNutrition(rows: Partial<Nutrition>[]): Nutrition {
  return rows.reduce<Nutrition>((total, row) => {
    total.calories += row.calories ?? 0;
    total.protein = (total.protein ?? 0) + (row.protein ?? 0);
    total.carbs = (total.carbs ?? 0) + (row.carbs ?? 0);
    total.fat = (total.fat ?? 0) + (row.fat ?? 0);
    total.fiber = (total.fiber ?? 0) + (row.fiber ?? 0);
    total.sodium = (total.sodium ?? 0) + (row.sodium ?? 0);
    return total;
  }, emptyTotals());
}

/** Nutrition for one serving of a recipe, derived from its ingredients. */
export function recipePerServing(
  ingredients: { servings: number; food: Nutrition }[],
  recipeServings: number
): Nutrition {
  const total = sumNutrition(ingredients.map((i) => scale(i.food, i.servings)));
  // Guard against a zero-serving recipe rendering Infinity.
  const divisor = recipeServings > 0 ? recipeServings : 1;
  return scale(total, 1 / divisor);
}

/** Recovers per-serving values from a stored log entry so edits re-scale correctly. */
export function perServingFrom(entry: Nutrition & { servings: number }): Nutrition {
  const divisor = entry.servings > 0 ? entry.servings : 1;
  return scale(entry, 1 / divisor);
}
