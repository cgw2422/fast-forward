/**
 * The editable shape behind the confirmation screen, and the conversion from
 * what a parser produced into it.
 *
 * Values are held as strings because they are bound to text inputs and a
 * half-typed "1." must survive a keystroke. They become numbers once, on the
 * way to the server.
 */

import { NUTRIENT_KEYS, NUTRIENT_BY_KEY, type NutrientKey } from './nutrients';
import type { ParsedFood } from './nutrition-parse';

export type MealSlotKey = 'BREAKFAST' | 'LUNCH' | 'DINNER' | 'SNACK';

export type DraftFood = {
  /** Local only, for React keys. */
  id: string;
  name: string;
  brand: string;
  servingSize: string;
  /** How many servings were eaten. */
  servings: string;
  slot: MealSlotKey;
  /** Per-serving values, as typed. An absent key was never recorded. */
  values: Partial<Record<NutrientKey, string>>;
  /** Nutrients the parser was unsure about, highlighted for a second look. */
  uncertain: NutrientKey[];
  /** Daily-value percentages, shown beside the amount but never saved. */
  dailyValues: Partial<Record<NutrientKey, number>>;
  warnings: string[];
  /** Unticked rows are not saved. Totals arrive unticked. */
  include: boolean;
  isTotal: boolean;
};

let counter = 0;
function nextId(): string {
  counter += 1;
  return `draft-${counter}`;
}

function trim(value: number, key: NutrientKey): string {
  const precision = NUTRIENT_BY_KEY[key].precision;
  const rounded = Number(value.toFixed(precision));
  return String(rounded);
}

export function draftFromParsed(parsed: ParsedFood, slot: MealSlotKey = 'SNACK'): DraftFood {
  const values: Partial<Record<NutrientKey, string>> = {};
  const dailyValues: Partial<Record<NutrientKey, number>> = {};
  const uncertain: NutrientKey[] = [];

  for (const key of NUTRIENT_KEYS) {
    const found = parsed.nutrients[key];
    if (!found) continue;
    values[key] = trim(found.value, key);
    if (found.dailyValue !== null) dailyValues[key] = found.dailyValue;
    if (found.confidence === 'low') uncertain.push(key);
  }

  return {
    id: nextId(),
    name: parsed.name ?? '',
    brand: parsed.brand ?? '',
    servingSize: parsed.servingSize ?? '',
    servings: '1',
    slot,
    values,
    uncertain,
    dailyValues,
    warnings: [...parsed.warnings],
    // A total row is shown so the person can see what was found, but it is
    // never saved by default — that is what double-counts a meal.
    include: !parsed.isTotal,
    isTotal: parsed.isTotal,
  };
}

export function emptyDraft(slot: MealSlotKey = 'SNACK'): DraftFood {
  return {
    id: nextId(),
    name: '',
    brand: '',
    servingSize: '',
    servings: '1',
    slot,
    values: {},
    uncertain: [],
    dailyValues: {},
    warnings: [],
    include: true,
    isTotal: false,
  };
}

/** Parses a typed value; blank and nonsense both mean "not recorded". */
export function numberOrNull(raw: string | undefined): number | null {
  if (raw === undefined) return null;
  const trimmed = raw.trim();
  if (trimmed === '') return null;
  const value = Number(trimmed);
  return Number.isFinite(value) && value >= 0 ? value : null;
}

export function servingsOf(draft: DraftFood): number {
  const value = Number(draft.servings);
  return Number.isFinite(value) && value > 0 ? value : 1;
}

/** What one row contributes once servings are applied. */
export function draftTotal(draft: DraftFood, key: NutrientKey): number | null {
  const base = numberOrNull(draft.values[key]);
  if (base === null) return null;
  return base * servingsOf(draft);
}

export type DraftProblem = { id: string; message: string };

/**
 * Blocks a save that cannot mean anything. Deliberately short: the person is
 * allowed to save an odd-looking but deliberate number.
 */
export function validateDrafts(drafts: DraftFood[]): DraftProblem[] {
  const problems: DraftProblem[] = [];
  const included = drafts.filter((draft) => draft.include);

  if (included.length === 0) {
    problems.push({ id: '', message: 'Nothing is ticked to save.' });
  }

  for (const draft of included) {
    if (!draft.name.trim()) {
      problems.push({ id: draft.id, message: 'This food needs a name.' });
    }
    if (numberOrNull(draft.values.calories) === null) {
      problems.push({ id: draft.id, message: `${draft.name || 'This food'} needs a calorie figure.` });
    }
    const servings = Number(draft.servings);
    if (!Number.isFinite(servings) || servings <= 0) {
      problems.push({ id: draft.id, message: `${draft.name || 'This food'} needs a serving count above zero.` });
    }
  }
  return problems;
}

/** The payload for POST /api/food/import. Absent nutrients stay absent. */
export function draftsToPayload(drafts: DraftFood[]) {
  return drafts
    .filter((draft) => draft.include)
    .map((draft) => {
      const body: Record<string, unknown> = {
        name: draft.name.trim(),
        brand: draft.brand.trim() || null,
        servingSize: draft.servingSize.trim() || null,
        servings: servingsOf(draft),
        slot: draft.slot,
        calories: numberOrNull(draft.values.calories) ?? 0,
      };
      for (const key of NUTRIENT_KEYS) {
        if (key === 'calories') continue;
        const value = numberOrNull(draft.values[key]);
        // Only send what was actually recorded; the column stays null otherwise.
        if (value !== null) body[key] = value;
      }
      return body;
    });
}
