/**
 * Reading nutrition out of text — whether that text came from an OCR pass over
 * a label photo, or from something the person pasted in.
 *
 * Pure functions, no DOM and no database, so every rule below is directly
 * testable and both the scanner and the importer behave identically.
 *
 * Three rules shape all of it:
 *
 *  - **Never invent a value.** A nutrient that is not in the text is absent,
 *    not zero. Absent and zero mean different things on a food label.
 *  - **A percentage is not an amount.** "Total Fat 8g 10%" has one amount and
 *    one daily value; reading the 10 as grams is the classic label-scanner bug.
 *  - **Say when something looks wrong** rather than quietly keeping or quietly
 *    dropping it. Every doubtful reading carries a warning the person sees.
 */

import { NUTRIENTS, NUTRIENT_BY_KEY, type NutrientKey } from './nutrients';

export type Confidence = 'high' | 'low';

export type ParsedValue = {
  /** Converted into the nutrient's canonical unit. */
  value: number;
  /** The unit as written, before conversion. */
  rawUnit: string | null;
  /** The percent daily value, when the line carried one. */
  dailyValue: number | null;
  confidence: Confidence;
  /** The line it came from, for the confirmation screen. */
  source: string;
};

export type ParsedFood = {
  name: string | null;
  brand: string | null;
  servingSize: string | null;
  servingsPerContainer: number | null;
  nutrients: Partial<Record<NutrientKey, ParsedValue>>;
  warnings: string[];
  /** A "Total" row rather than a food. Kept, but not imported by default. */
  isTotal: boolean;
};

export type ParseResult = {
  foods: ParsedFood[];
  warnings: string[];
};

/* ------------------------------------------------------------ normalising */

/**
 * OCR reliably confuses a handful of glyphs. These substitutions are applied
 * only inside something that already looks like a number, never to words,
 * so "Iron" never becomes "1ron".
 */
const DIGIT_LOOKALIKES: Record<string, string> = {
  O: '0',
  I: '1',
  l: '1',
  '|': '1',
  S: '5',
  B: '8',
  Z: '2',
};

function normaliseText(input: string): string {
  return input
    .replace(/ /g, ' ')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, '-')
    .replace(/µ|μ/g, 'u') // micro sign and Greek mu both mean mcg
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+/g, ' ');
}

/** Fixes glyph confusions inside a token that is mostly digits already. */
function repairNumber(token: string): string {
  const digits = (token.match(/\d/g) ?? []).length;
  if (digits === 0) return token;
  // Only repair when the token is already majority-digit; "B12" stays "B12".
  if (digits / token.length < 0.5) return token;
  return token
    .split('')
    .map((char) => (/\d|[.,/]/.test(char) ? char : (DIGIT_LOOKALIKES[char] ?? char)))
    .join('');
}

/** "1/2" and "1 1/2" are common in serving sizes. */
function parseNumber(raw: string): number | null {
  const token = repairNumber(raw.trim());
  const mixed = token.match(/^(\d+)\s+(\d+)\/(\d+)$/);
  if (mixed) return Number(mixed[1]) + Number(mixed[2]) / Number(mixed[3]);
  const fraction = token.match(/^(\d+)\/(\d+)$/);
  if (fraction) {
    const denominator = Number(fraction[2]);
    return denominator === 0 ? null : Number(fraction[1]) / denominator;
  }
  // A comma is a thousands separator here: labels write 1,200mg.
  const plain = Number(token.replace(/,(?=\d{3}\b)/g, '').replace(',', '.'));
  return Number.isFinite(plain) ? plain : null;
}

/* ------------------------------------------------------------- conversion */

const UNIT_TO_MG: Record<string, number> = { g: 1000, mg: 1, mcg: 0.001, ug: 0.001 };

/** Converts a written amount into the nutrient's canonical unit. */
function convert(key: NutrientKey, value: number, unit: string | null): number {
  const target = NUTRIENT_BY_KEY[key].unit;
  if (!unit || target === 'kcal') return value;
  const from = unit.toLowerCase();
  if (!(from in UNIT_TO_MG)) return value;
  if (target === 'g') return (value * UNIT_TO_MG[from]) / 1000;
  if (target === 'mg') return value * UNIT_TO_MG[from];
  if (target === 'mcg') return (value * UNIT_TO_MG[from]) / 0.001;
  return value;
}

/* --------------------------------------------------------- alias matching */

type AliasEntry = { key: NutrientKey; alias: string };

// Longest first, so "total fat" wins over "fat" and "added sugars" over "sugars".
const ALIASES: AliasEntry[] = NUTRIENTS.flatMap((nutrient) =>
  nutrient.aliases.map((alias) => ({ key: nutrient.key, alias }))
).sort((a, b) => b.alias.length - a.alias.length);

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** The nutrient a line is about, plus where its name sits in the line. */
function matchNutrient(line: string): { key: NutrientKey; start: number; end: number } | null {
  const haystack = line.toLowerCase();
  for (const { key, alias } of ALIASES) {
    const pattern = new RegExp(`(?:^|[^a-z])${escapeRegex(alias)}(?![a-z])`, 'i');
    const found = pattern.exec(haystack);
    if (!found) continue;
    const start = found.index + (found[0].length - alias.length);
    return { key, start, end: start + alias.length };
  }
  return null;
}

/* ----------------------------------------------------------- line reading */

const DIGITISH = '0-9OIlSBZ|';
const AMOUNT = new RegExp(
  `([${DIGITISH}]*\\d[${DIGITISH},]*(?:\\.[${DIGITISH}]+)?|\\d+\\s*/\\s*\\d+)\\s*(kcal|cal|calories|g|mg|mcg|ug|%)?`,
  'gi'
);

type Reading = { value: number; unit: string | null; isPercent: boolean; index: number };

function readNumbers(segment: string): Reading[] {
  const readings: Reading[] = [];
  AMOUNT.lastIndex = 0;
  let found: RegExpExecArray | null;
  while ((found = AMOUNT.exec(segment)) !== null) {
    const value = parseNumber(found[1]);
    if (value === null) continue;
    const unit = found[2]?.toLowerCase() ?? null;
    readings.push({
      value,
      unit: unit === '%' ? null : unit,
      isPercent: unit === '%',
      index: found.index,
    });
  }
  return readings;
}

/**
 * Pulls one nutrient out of one line.
 *
 * The amount is the first non-percentage number after the nutrient's name;
 * failing that, the first one before it, which covers "Includes 10g Added
 * Sugars". A percentage is recorded separately as the daily value and is
 * never used as the amount.
 */
export function readNutrientLine(
  line: string
): { key: NutrientKey; parsed: ParsedValue } | null {
  const trimmed = line.trim();
  if (!trimmed) return null;
  const match = matchNutrient(trimmed);
  if (!match) return null;

  const after = readNumbers(trimmed.slice(match.end));
  const before = readNumbers(trimmed.slice(0, match.start));

  const amount = after.find((r) => !r.isPercent) ?? before.reverse().find((r) => !r.isPercent);
  const percent = after.find((r) => r.isPercent) ?? before.find((r) => r.isPercent);

  // A line with only a percentage tells us the daily value and nothing else.
  // Recording it as grams is exactly the bug this guards against.
  if (!amount) {
    if (!percent) return null;
    return {
      key: match.key,
      parsed: {
        value: 0,
        rawUnit: null,
        dailyValue: percent.value,
        confidence: 'low',
        source: trimmed,
      },
    };
  }

  const nutrient = NUTRIENT_BY_KEY[match.key];
  // "Less than 1g" / "<0.5g" is a ceiling, not a measurement. Zero is the
  // conventional reading and the only one that cannot overstate intake.
  const isLessThan = /(^|[^a-z])(less than|<)\s*$/i.test(
    trimmed.slice(0, trimmed.indexOf(String(amount.value)))
  );

  const converted = isLessThan ? 0 : convert(match.key, amount.value, amount.unit);
  const inRange = converted >= nutrient.sane.min && converted <= nutrient.sane.max;

  return {
    key: match.key,
    parsed: {
      value: converted,
      rawUnit: amount.unit,
      dailyValue: percent ? percent.value : null,
      confidence: inRange && !isLessThan ? 'high' : 'low',
      source: trimmed,
    },
  };
}

/* -------------------------------------------------------- serving details */

const SERVING_SIZE = /serving\s*size[:\s]*(.+)/i;
const SERVINGS_PER = /(?:about\s*)?(\d+(?:\.\d+)?)\s*servings?\s*per\s*(?:container|package|pack)/i;
const SERVINGS_PER_REVERSED = /servings?\s*per\s*(?:container|package|pack)[:\s]*(?:about\s*)?(\d+(?:\.\d+)?)/i;

function readServing(lines: string[]): { size: string | null; perContainer: number | null } {
  let size: string | null = null;
  let perContainer: number | null = null;
  for (const line of lines) {
    if (!size) {
      const found = SERVING_SIZE.exec(line);
      if (found) {
        const text = found[1].trim().replace(/\s+/g, ' ');
        if (text) size = text.slice(0, 60);
      }
    }
    if (perContainer === null) {
      const found = SERVINGS_PER_REVERSED.exec(line) ?? SERVINGS_PER.exec(line);
      if (found) {
        const value = Number(found[1]);
        if (Number.isFinite(value) && value > 0 && value <= 200) perContainer = value;
      }
    }
  }
  return { size, perContainer };
}

/* ------------------------------------------------------------ label parse */

function emptyFood(): ParsedFood {
  return {
    name: null,
    brand: null,
    servingSize: null,
    servingsPerContainer: null,
    nutrients: {},
    warnings: [],
    isTotal: false,
  };
}

/** Flags readings a person should look at twice before saving. */
function auditFood(food: ParsedFood): void {
  for (const [key, parsed] of Object.entries(food.nutrients) as [NutrientKey, ParsedValue][]) {
    const nutrient = NUTRIENT_BY_KEY[key];
    if (parsed.value < nutrient.sane.min || parsed.value > nutrient.sane.max) {
      food.warnings.push(
        `${nutrient.label} read as ${parsed.value}${nutrient.unit === 'kcal' ? '' : nutrient.unit}, which is outside the usual range for one serving. Check it against the label.`
      );
    }
  }

  // A macro breakdown that cannot produce the stated calories usually means a
  // misread digit somewhere.
  const { calories, protein, carbs, fat } = food.nutrients;
  if (calories && protein && carbs && fat && calories.value > 0) {
    const fromMacros = protein.value * 4 + carbs.value * 4 + fat.value * 9;
    const gap = Math.abs(fromMacros - calories.value);
    if (gap > Math.max(60, calories.value * 0.35)) {
      food.warnings.push(
        `The protein, carbs and fat add up to about ${Math.round(fromMacros)} calories, but the label says ${Math.round(calories.value)}. One of these was probably misread.`
      );
    }
  }

  // Children cannot exceed their parent.
  for (const nutrient of NUTRIENTS) {
    if (!nutrient.parent) continue;
    const child = food.nutrients[nutrient.key];
    const parent = food.nutrients[nutrient.parent];
    if (child && parent && child.value > parent.value + 0.51) {
      food.warnings.push(
        `${nutrient.label} (${child.value}${nutrient.unit}) is higher than ${NUTRIENT_BY_KEY[nutrient.parent].label} (${parent.value}${nutrient.unit}), which cannot be right.`
      );
    }
  }
}

/**
 * Reads a single nutrition-facts panel, as produced by an OCR pass. Lines
 * arrive noisy and out of order, so each is judged on its own.
 */
export function parseLabelText(raw: string): ParsedFood {
  const text = normaliseText(raw);
  const lines = text.split('\n').map((line) => line.trim()).filter(Boolean);
  const food = emptyFood();

  const serving = readServing(lines);
  food.servingSize = serving.size;
  food.servingsPerContainer = serving.perContainer;

  for (const line of lines) {
    // The serving-size line often contains a weight; it is not a nutrient.
    if (SERVING_SIZE.test(line)) continue;
    const reading = readNutrientLine(line);
    if (!reading) continue;
    const existing = food.nutrients[reading.key];
    // First confident reading wins; a later line does not overwrite it.
    if (existing && existing.confidence === 'high') continue;
    food.nutrients[reading.key] = reading.parsed;
  }

  if (Object.keys(food.nutrients).length === 0) {
    food.warnings.push(
      'No nutrition values were found in this image. Try again with the label filling more of the frame, in even light and with the text upright.'
    );
  } else if (!food.nutrients.calories) {
    food.warnings.push('No calorie line was found. Add it by hand before saving.');
  }

  auditFood(food);
  return food;
}

/* ------------------------------------------------------------- text parse */

const TOTAL_NAME = /^(?:daily\s+)?(?:grand\s+|meal\s+|day\s+|running\s+)?totals?\b|^sum\b|^overall\b/i;

const NOISE_LINE =
  /^(?:here(?:'s| is)|sure|of course|certainly|based on|i hope|let me know|note:|disclaimer|approximate|these are estimates|nutrition(?:al)? (?:info|information|facts)[:\s]*$)/i;

/** Strips markdown emphasis, bullets and numbering from the start of a line. */
function stripBullet(line: string): string {
  // Emphasis first: stripping the bullet from "**Name**" would otherwise
  // consume one asterisk and leave the other behind.
  return line
    .replace(/\*\*/g, '')
    .replace(/^\s*(?:[-*•‣●▪+]|\d+[.)])\s*/, '')
    .replace(/^#+\s*/, '')
    .trim();
}

function cleanName(value: string): string {
  return value
    .replace(/\*\*/g, '')
    .replace(/^#+\s*/, '')
    .replace(/[:\-–]\s*$/, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
}

/* ---- JSON ---- */

function fromJsonValue(value: unknown): ParsedFood[] {
  if (Array.isArray(value)) return value.flatMap(fromJsonValue);
  if (!value || typeof value !== 'object') return [];

  const record = value as Record<string, unknown>;
  // A wrapper object such as { foods: [...] } or { items: [...] }.
  for (const wrapper of ['foods', 'items', 'entries', 'meals', 'results', 'data']) {
    if (Array.isArray(record[wrapper])) return fromJsonValue(record[wrapper]);
  }

  const food = emptyFood();
  for (const [rawKey, rawValue] of Object.entries(record)) {
    const key = rawKey.toLowerCase().replace(/[_\s-]/g, '');

    if (['name', 'food', 'item', 'title', 'description'].includes(key)) {
      if (typeof rawValue === 'string') food.name = cleanName(rawValue);
      continue;
    }
    if (key === 'brand') {
      if (typeof rawValue === 'string') food.brand = cleanName(rawValue);
      continue;
    }
    if (['servingsize', 'serving', 'portion'].includes(key)) {
      if (typeof rawValue === 'string' || typeof rawValue === 'number') {
        food.servingSize = String(rawValue).slice(0, 60);
      }
      continue;
    }
    if (['servingspercontainer', 'servings'].includes(key) && typeof rawValue === 'number') {
      food.servingsPerContainer = rawValue;
      continue;
    }
    // Nested nutrition objects are common: { nutrition: { protein: 10 } }
    if (rawValue && typeof rawValue === 'object' && !Array.isArray(rawValue)) {
      const nested = fromJsonValue(rawValue)[0];
      if (nested) Object.assign(food.nutrients, nested.nutrients);
      continue;
    }

    const match = matchNutrient(rawKey.replace(/[_-]/g, ' '));
    if (!match) continue;
    const numeric =
      typeof rawValue === 'number'
        ? rawValue
        : typeof rawValue === 'string'
          ? (readNumbers(rawValue).find((r) => !r.isPercent)?.value ?? null)
          : null;
    if (numeric === null) continue;
    const unit = typeof rawValue === 'string' ? (readNumbers(rawValue)[0]?.unit ?? null) : null;
    const converted = convert(match.key, numeric, unit);
    const nutrient = NUTRIENT_BY_KEY[match.key];
    food.nutrients[match.key] = {
      value: converted,
      rawUnit: unit,
      dailyValue: null,
      confidence:
        converted >= nutrient.sane.min && converted <= nutrient.sane.max ? 'high' : 'low',
      source: `${rawKey}: ${String(rawValue)}`,
    };
  }

  if (food.name && TOTAL_NAME.test(food.name)) food.isTotal = true;
  return Object.keys(food.nutrients).length > 0 || food.name ? [food] : [];
}

function tryJson(text: string): ParsedFood[] | null {
  const trimmed = text.trim();
  // Also handles a fenced ```json block, which is how assistants usually reply.
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  if (!/^[[{]/.test(candidate)) return null;
  try {
    const foods = fromJsonValue(JSON.parse(candidate));
    return foods.length > 0 ? foods : null;
  } catch {
    return null;
  }
}

/* ---- markdown / plain tables ---- */

function splitRow(line: string): string[] {
  return line
    .replace(/^\s*\|/, '')
    .replace(/\|\s*$/, '')
    .split('|')
    .map((cell) => cell.trim());
}

function isDivider(line: string): boolean {
  return /^\s*\|?[\s:|-]+\|[\s:|-]*$/.test(line) && line.includes('-');
}

function tryTable(lines: string[]): ParsedFood[] | null {
  const rows = lines.filter((line) => (line.match(/\|/g) ?? []).length >= 2 && !isDivider(line));
  if (rows.length < 2) return null;

  const header = splitRow(rows[0]);
  const columns = header.map((cell) => matchNutrient(cell)?.key ?? null);
  if (columns.filter(Boolean).length === 0) return null;

  const foods: ParsedFood[] = [];
  for (const row of rows.slice(1)) {
    const cells = splitRow(row);
    if (cells.length < 2) continue;
    const food = emptyFood();
    const nameIndex = columns.findIndex((column) => column === null);
    food.name = cleanName(cells[nameIndex >= 0 ? nameIndex : 0] ?? '');
    if (!food.name) continue;
    if (TOTAL_NAME.test(food.name)) food.isTotal = true;

    cells.forEach((cell, index) => {
      const key = columns[index];
      if (!key) return;
      const reading = readNumbers(cell).find((r) => !r.isPercent);
      if (!reading) return;
      const converted = convert(key, reading.value, reading.unit);
      const nutrient = NUTRIENT_BY_KEY[key];
      food.nutrients[key] = {
        value: converted,
        rawUnit: reading.unit,
        dailyValue: null,
        confidence:
          converted >= nutrient.sane.min && converted <= nutrient.sane.max ? 'high' : 'low',
        source: `${header[index]}: ${cell}`,
      };
    });

    if (Object.keys(food.nutrients).length > 0) foods.push(food);
  }
  return foods.length > 0 ? foods : null;
}

/* ---- free text ---- */

/**
 * A line that names a food rather than stating a nutrient: no nutrient alias,
 * short enough to be a title, and not obvious assistant padding.
 */
function looksLikeName(line: string): boolean {
  const stripped = stripBullet(line);
  if (!stripped || stripped.length > 90) return false;
  if (NOISE_LINE.test(stripped)) return false;
  if (matchNutrient(stripped)) return false;
  if (SERVING_SIZE.test(stripped)) return false;
  if (/^[\d\s.,%:-]+$/.test(stripped)) return false;
  return /[a-z]/i.test(stripped);
}

function tryFreeText(lines: string[]): ParsedFood[] {
  const foods: ParsedFood[] = [];
  let current: ParsedFood | null = null;

  const commit = () => {
    if (current && Object.keys(current.nutrients).length > 0) foods.push(current);
    current = null;
  };

  for (const rawLine of lines) {
    const line = stripBullet(rawLine);
    if (!line) continue;

    // "Chicken breast: 165 cal, 31g protein" — a name and its values on one
    // line, which is how most people paste a single food.
    const inline = /^([^:]{2,80}?)\s*[:–-]\s*(.+)$/.exec(line);
    const hasNutrient = Boolean(matchNutrient(line));

    if (looksLikeName(line)) {
      commit();
      current = emptyFood();
      current.name = cleanName(line);
      if (TOTAL_NAME.test(current.name)) current.isTotal = true;
      continue;
    }

    if (inline && hasNutrient && !matchNutrient(inline[1])) {
      const headName = cleanName(inline[1]);
      // Only start a new food if the head is a plausible name, not "Serving".
      if (headName && !SERVING_SIZE.test(inline[1])) {
        commit();
        current = emptyFood();
        current.name = headName;
        if (TOTAL_NAME.test(headName)) current.isTotal = true;
      }
    }

    if (!current) current = emptyFood();

    // One line can carry several nutrients: "250 cal, 20g protein, 10g fat".
    for (const segment of line.split(/[,;•]|\s{2,}|\s\|\s/)) {
      const reading = readNutrientLine(segment);
      if (!reading) continue;
      const existing = current.nutrients[reading.key];
      if (existing && existing.confidence === 'high') continue;
      current.nutrients[reading.key] = reading.parsed;
    }

    const serving = readServing([line]);
    if (serving.size && !current.servingSize) current.servingSize = serving.size;
    if (serving.perContainer && current.servingsPerContainer === null) {
      current.servingsPerContainer = serving.perContainer;
    }
  }

  commit();
  return foods;
}

/* ---- the entry point ---- */

/**
 * Reads whatever was pasted in: an assistant's reply, a restaurant page, a
 * markdown table, a JSON blob, or a single line typed by hand.
 *
 * A row that is a running total of the others is detected and marked rather
 * than imported, so a meal is never counted twice.
 */
export function parseNutritionText(raw: string): ParseResult {
  const warnings: string[] = [];
  const text = normaliseText(raw);
  if (!text.trim()) return { foods: [], warnings: ['Nothing to read — paste some text first.'] };

  const lines = text.split('\n').map((line) => line.trim());

  let foods = tryJson(text) ?? tryTable(lines) ?? tryFreeText(lines);
  foods = foods.filter((food) => Object.keys(food.nutrients).length > 0);

  if (foods.length === 0) {
    return {
      foods: [],
      warnings: [
        'No nutrition values were found in that text. It needs at least a calorie figure — try including lines like "Calories: 250" or "20g protein".',
      ],
    };
  }

  markTotals(foods, warnings);
  for (const food of foods) auditFood(food);

  return { foods, warnings };
}

/**
 * Marks any row that is the sum of the others, by name or by arithmetic.
 *
 * Assistants habitually end a list with a "Total" line, and importing both the
 * items and the total double-counts the meal.
 */
export function markTotals(foods: ParsedFood[], warnings: string[]): void {
  for (const food of foods) {
    if (food.name && TOTAL_NAME.test(food.name)) food.isTotal = true;
  }

  if (foods.length < 3) {
    if (foods.some((food) => food.isTotal)) {
      warnings.push('A total row was found and left out, so the meal is not counted twice.');
    }
    return;
  }

  const last = foods[foods.length - 1];
  if (!last.isTotal) {
    const others = foods.slice(0, -1);
    const sum = others.reduce((total, food) => total + (food.nutrients.calories?.value ?? 0), 0);
    const stated = last.nutrients.calories?.value ?? 0;
    // Within 3% of the sum of everything above it, and bigger than any single
    // item: that is a total, whatever it is called.
    const biggest = Math.max(...others.map((food) => food.nutrients.calories?.value ?? 0));
    if (sum > 0 && stated > biggest && Math.abs(stated - sum) <= Math.max(15, sum * 0.03)) {
      last.isTotal = true;
      last.warnings.push(
        'This row adds up to everything above it, so it looks like a meal total rather than a separate food. It is left out to avoid counting the meal twice.'
      );
    }
  }

  if (foods.some((food) => food.isTotal)) {
    warnings.push('A total row was found and left out, so the meal is not counted twice.');
  }
}

/* ------------------------------------------------------------- the prompt */

/** Pasted into an assistant to get something this importer can read back. */
export const AI_PROMPT = `Give me the nutrition for the food below.

Reply with ONE line per food, in exactly this format, and nothing else:

<food name>: <calories> cal, <protein>g protein, <carbs>g carbs, <fat>g fat, <fiber>g fiber, <sugar>g sugar, <sodium>mg sodium

Rules:
- One line per food. Do not add a total line.
- Use the amount I actually ate, not a generic 100g serving.
- If you do not know a value, leave that part out rather than guessing.
- No commentary before or after the list.

The food:
`;
