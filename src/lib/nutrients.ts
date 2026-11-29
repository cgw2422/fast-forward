/**
 * The nutrients Fast Forward understands, in one place.
 *
 * Everything else — the label scanner, the text importer, the food form, the
 * charts and the per-user "which nutrients do I care about" setting — reads
 * this list, so adding a nutrient is a one-line change rather than a hunt
 * through a dozen files.
 *
 * `aliases` are matched case-insensitively against OCR and pasted text, and
 * `sane` is the range a single serving could plausibly fall in. A reading
 * outside that range is flagged for the person to confirm, never silently
 * dropped and never silently kept.
 */

export type NutrientKey =
  | 'calories'
  | 'protein'
  | 'carbs'
  | 'fat'
  | 'saturatedFat'
  | 'transFat'
  | 'fiber'
  | 'sugar'
  | 'addedSugar'
  | 'cholesterol'
  | 'sodium'
  | 'potassium'
  | 'calcium'
  | 'iron'
  | 'vitaminD'
  | 'vitaminA'
  | 'vitaminC';

export type NutrientUnit = 'kcal' | 'g' | 'mg' | 'mcg';

export type Nutrient = {
  key: NutrientKey;
  label: string;
  short: string;
  unit: NutrientUnit;
  /** Macros show by default; micros are opt-in per person. */
  group: 'energy' | 'macro' | 'micro';
  /** Indented under its parent on a real label, e.g. saturated fat under fat. */
  parent?: NutrientKey;
  aliases: string[];
  sane: { min: number; max: number };
  /** Decimal places when shown. */
  precision: number;
};

export const NUTRIENTS: Nutrient[] = [
  {
    key: 'calories',
    label: 'Calories',
    short: 'Cal',
    unit: 'kcal',
    group: 'energy',
    aliases: ['calories', 'calorie', 'energy', 'kcal', 'cal', 'calories per serving'],
    sane: { min: 0, max: 5000 },
    precision: 0,
  },
  {
    key: 'protein',
    label: 'Protein',
    short: 'Protein',
    unit: 'g',
    group: 'macro',
    aliases: ['protein', 'proteins'],
    sane: { min: 0, max: 300 },
    precision: 1,
  },
  {
    key: 'carbs',
    label: 'Total carbohydrate',
    short: 'Carbs',
    unit: 'g',
    group: 'macro',
    aliases: [
      'total carbohydrate',
      'total carbohydrates',
      'total carb',
      'carbohydrate',
      'carbohydrates',
      'carbs',
      'carb',
      'net carbohydrate',
    ],
    sane: { min: 0, max: 500 },
    precision: 1,
  },
  {
    key: 'fat',
    label: 'Total fat',
    short: 'Fat',
    unit: 'g',
    group: 'macro',
    aliases: ['total fat', 'total lipid', 'fat', 'fats', 'total fats'],
    sane: { min: 0, max: 300 },
    precision: 1,
  },
  {
    key: 'saturatedFat',
    label: 'Saturated fat',
    short: 'Sat fat',
    unit: 'g',
    group: 'macro',
    parent: 'fat',
    aliases: ['saturated fat', 'saturated fatty acids', 'saturates', 'sat fat', 'saturated'],
    sane: { min: 0, max: 200 },
    precision: 1,
  },
  {
    key: 'transFat',
    label: 'Trans fat',
    short: 'Trans',
    unit: 'g',
    group: 'macro',
    parent: 'fat',
    aliases: ['trans fat', 'trans fatty acids', 'trans', 'trans fats'],
    sane: { min: 0, max: 100 },
    precision: 1,
  },
  {
    key: 'fiber',
    label: 'Dietary fiber',
    short: 'Fiber',
    unit: 'g',
    group: 'macro',
    parent: 'carbs',
    aliases: ['dietary fiber', 'dietary fibre', 'fiber', 'fibre', 'total fiber'],
    sane: { min: 0, max: 200 },
    precision: 1,
  },
  {
    key: 'sugar',
    label: 'Total sugars',
    short: 'Sugar',
    unit: 'g',
    group: 'macro',
    parent: 'carbs',
    aliases: ['total sugars', 'total sugar', 'sugars', 'sugar', 'of which sugars'],
    sane: { min: 0, max: 400 },
    precision: 1,
  },
  {
    key: 'addedSugar',
    label: 'Added sugars',
    short: 'Added',
    unit: 'g',
    group: 'macro',
    parent: 'sugar',
    aliases: ['added sugars', 'added sugar', 'includes added sugars', 'incl added sugars'],
    sane: { min: 0, max: 400 },
    precision: 1,
  },
  {
    key: 'cholesterol',
    label: 'Cholesterol',
    short: 'Chol',
    unit: 'mg',
    group: 'micro',
    aliases: ['cholesterol', 'cholesteral'],
    sane: { min: 0, max: 5000 },
    precision: 0,
  },
  {
    key: 'sodium',
    label: 'Sodium',
    short: 'Sodium',
    unit: 'mg',
    group: 'micro',
    aliases: ['sodium', 'salt'],
    sane: { min: 0, max: 15000 },
    precision: 0,
  },
  {
    key: 'potassium',
    label: 'Potassium',
    short: 'Potassium',
    unit: 'mg',
    group: 'micro',
    aliases: ['potassium', 'potassium k'],
    sane: { min: 0, max: 10000 },
    precision: 0,
  },
  {
    key: 'calcium',
    label: 'Calcium',
    short: 'Calcium',
    unit: 'mg',
    group: 'micro',
    aliases: ['calcium'],
    sane: { min: 0, max: 5000 },
    precision: 0,
  },
  {
    key: 'iron',
    label: 'Iron',
    short: 'Iron',
    unit: 'mg',
    group: 'micro',
    aliases: ['iron'],
    sane: { min: 0, max: 500 },
    precision: 1,
  },
  {
    key: 'vitaminD',
    label: 'Vitamin D',
    short: 'Vit D',
    unit: 'mcg',
    group: 'micro',
    aliases: ['vitamin d', 'vit d', 'vitamind'],
    sane: { min: 0, max: 500 },
    precision: 1,
  },
  {
    key: 'vitaminA',
    label: 'Vitamin A',
    short: 'Vit A',
    unit: 'mcg',
    group: 'micro',
    aliases: ['vitamin a', 'vit a', 'vitamina'],
    sane: { min: 0, max: 10000 },
    precision: 0,
  },
  {
    key: 'vitaminC',
    label: 'Vitamin C',
    short: 'Vit C',
    unit: 'mg',
    group: 'micro',
    aliases: ['vitamin c', 'vit c', 'vitaminc', 'ascorbic acid'],
    sane: { min: 0, max: 5000 },
    precision: 0,
  },
];

export const NUTRIENT_KEYS = NUTRIENTS.map((nutrient) => nutrient.key);

export const NUTRIENT_BY_KEY: Record<NutrientKey, Nutrient> = Object.fromEntries(
  NUTRIENTS.map((nutrient) => [nutrient.key, nutrient])
) as Record<NutrientKey, Nutrient>;

/** Shown on a food card unless the person says otherwise. */
export const DEFAULT_TRACKED: NutrientKey[] = [
  'calories',
  'protein',
  'carbs',
  'fat',
  'fiber',
  'sugar',
  'sodium',
];

export function isNutrientKey(value: string): value is NutrientKey {
  return (NUTRIENT_KEYS as string[]).includes(value);
}

/**
 * Keeps a stored preference list valid as the registry changes.
 *
 * An empty list means "never chosen" — which is how the column arrives for
 * every account that existed before this setting did — so it falls back to the
 * defaults rather than leaving someone with a food page showing calories and
 * nothing else.
 */
export function sanitiseTracked(keys: unknown): NutrientKey[] {
  if (!Array.isArray(keys) || keys.length === 0) return DEFAULT_TRACKED;
  const valid = keys.filter((key): key is NutrientKey => typeof key === 'string' && isNutrientKey(key));
  if (valid.length === 0) return DEFAULT_TRACKED;
  // Calories are not optional; everything is measured against them.
  const withCalories = valid.includes('calories') ? valid : ['calories' as NutrientKey, ...valid];
  return NUTRIENT_KEYS.filter((key) => withCalories.includes(key));
}

export function formatNutrient(key: NutrientKey, value: number | null): string {
  if (value === null || Number.isNaN(value)) return '—';
  const nutrient = NUTRIENT_BY_KEY[key];
  const rounded = value.toFixed(nutrient.precision);
  return nutrient.unit === 'kcal' ? rounded : `${rounded}${nutrient.unit}`;
}
