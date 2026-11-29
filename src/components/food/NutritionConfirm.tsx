'use client';

import { useMemo, useState } from 'react';
import { NUTRIENTS, NUTRIENT_BY_KEY, type NutrientKey } from '@/lib/nutrients';
import {
  draftTotal,
  numberOrNull,
  servingsOf,
  validateDrafts,
  type DraftFood,
  type MealSlotKey,
} from '@/lib/nutrition-draft';
import { SLOT_LABEL } from '@/lib/food-math';

/**
 * The screen between "we read something" and "it is in your diary".
 *
 * Everything is editable, nothing is hidden, and a doubtful reading is marked
 * rather than quietly accepted. Values are per serving; the totals beside the
 * serving box update as the count changes.
 */
export function NutritionConfirm({
  drafts,
  onChange,
  warnings = [],
  busy = false,
  saveLabel = 'Add to diary',
  onSave,
  onCancel,
}: {
  drafts: DraftFood[];
  onChange: (next: DraftFood[]) => void;
  warnings?: string[];
  busy?: boolean;
  saveLabel?: string;
  onSave: () => void;
  onCancel: () => void;
}) {
  const problems = useMemo(() => validateDrafts(drafts), [drafts]);
  const includedCount = drafts.filter((draft) => draft.include).length;
  const totalCalories = drafts
    .filter((draft) => draft.include)
    .reduce((sum, draft) => sum + (draftTotal(draft, 'calories') ?? 0), 0);

  function update(id: string, patch: Partial<DraftFood>) {
    onChange(drafts.map((draft) => (draft.id === id ? { ...draft, ...patch } : draft)));
  }

  function setValue(id: string, key: NutrientKey, raw: string) {
    const draft = drafts.find((item) => item.id === id);
    if (!draft) return;
    const values = { ...draft.values };
    if (raw.trim() === '') delete values[key];
    else values[key] = raw;
    // Editing a flagged value is the person resolving it.
    update(id, { values, uncertain: draft.uncertain.filter((flagged) => flagged !== key) });
  }

  return (
    <div className="space-y-3">
      {warnings.map((warning) => (
        <p
          key={warning}
          className="rounded-xl border border-hairline/[0.12] bg-surface px-3 py-2.5 text-[12px] leading-relaxed text-slate"
        >
          {warning}
        </p>
      ))}

      {drafts.map((draft) => (
        <DraftCard
          key={draft.id}
          draft={draft}
          onUpdate={(patch) => update(draft.id, patch)}
          onValue={(key, raw) => setValue(draft.id, key, raw)}
          onRemove={() => onChange(drafts.filter((item) => item.id !== draft.id))}
        />
      ))}

      {problems.length > 0 ? (
        <ul className="space-y-1 rounded-xl border border-coral/25 bg-coral/[0.06] px-3 py-2.5">
          {problems.map((problem, index) => (
            <li key={`${problem.id}-${index}`} className="text-[12px] text-cream">
              {problem.message}
            </li>
          ))}
        </ul>
      ) : null}

      <div className="sticky bottom-2 z-10 flex gap-2 rounded-2xl border border-hairline/[0.1] bg-raised p-2 shadow-card">
        <button onClick={onCancel} className="ff-btn-secondary flex-1 py-3 text-[13px]">
          Back
        </button>
        <button
          onClick={onSave}
          disabled={busy || problems.length > 0}
          className="ff-btn-primary flex-[2] py-3 text-[13px] disabled:opacity-50"
        >
          {busy
            ? 'Saving…'
            : `${saveLabel}${includedCount > 1 ? ` (${includedCount})` : ''} · ${Math.round(totalCalories)} cal`}
        </button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ card */

const SLOTS: MealSlotKey[] = ['BREAKFAST', 'LUNCH', 'DINNER', 'SNACK'];

function DraftCard({
  draft,
  onUpdate,
  onValue,
  onRemove,
}: {
  draft: DraftFood;
  onUpdate: (patch: Partial<DraftFood>) => void;
  onValue: (key: NutrientKey, raw: string) => void;
  onRemove: () => void;
}) {
  const [showAll, setShowAll] = useState(false);

  // Found nutrients always show. The rest appear on request, so a label with
  // six values does not present seventeen empty boxes.
  const present = NUTRIENTS.filter((nutrient) => draft.values[nutrient.key] !== undefined);
  const missing = NUTRIENTS.filter((nutrient) => draft.values[nutrient.key] === undefined);
  const shown = showAll ? NUTRIENTS : present;
  const servings = servingsOf(draft);

  return (
    <section
      className={`ff-card !p-3.5 ${draft.include ? '' : 'opacity-60'} ${
        draft.isTotal ? 'border-coral/25' : ''
      }`}
    >
      <div className="mb-2.5 flex items-start gap-2">
        <button
          onClick={() => onUpdate({ include: !draft.include })}
          role="switch"
          aria-checked={draft.include}
          aria-label={draft.include ? 'Do not save this food' : 'Save this food'}
          className={`mt-1 grid h-5 w-5 shrink-0 place-items-center rounded-md border-2 transition ${
            draft.include ? 'border-lime bg-lime text-midnight' : 'border-hairline/25 text-transparent'
          }`}
        >
          <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M20 6 9 17l-5-5" />
          </svg>
        </button>

        <div className="min-w-0 flex-1 space-y-1.5">
          <input
            className="ff-input !py-2 text-[14px] font-bold"
            value={draft.name}
            placeholder="Food name"
            onChange={(event) => onUpdate({ name: event.target.value })}
          />
          <div className="flex gap-1.5">
            <input
              className="ff-input !py-1.5 flex-1 text-[12px]"
              value={draft.brand}
              placeholder="Brand (optional)"
              onChange={(event) => onUpdate({ brand: event.target.value })}
            />
            <input
              className="ff-input !py-1.5 flex-1 text-[12px]"
              value={draft.servingSize}
              placeholder="Serving size"
              onChange={(event) => onUpdate({ servingSize: event.target.value })}
            />
          </div>
        </div>

        <button
          onClick={onRemove}
          aria-label="Remove this food"
          className="mt-1 shrink-0 p-1 text-slate transition hover:text-coral"
        >
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
            <path d="M18 6 6 18M6 6l12 12" />
          </svg>
        </button>
      </div>

      {draft.isTotal ? (
        <p className="mb-2.5 rounded-lg border border-coral/25 bg-coral/[0.06] px-2.5 py-2 text-[11px] leading-relaxed text-cream">
          This looks like a meal total rather than a food. It is left unticked so the meal is not
          counted twice — tick it only if it really is a separate item.
        </p>
      ) : null}

      {draft.warnings.map((warning) => (
        <p
          key={warning}
          className="mb-2 rounded-lg border border-hairline/[0.12] bg-midnight px-2.5 py-2 text-[11px] leading-relaxed text-slate"
        >
          {warning}
        </p>
      ))}

      <div className="mb-2.5 flex items-center gap-2">
        <label className="ff-label shrink-0" htmlFor={`${draft.id}-servings`}>
          Servings eaten
        </label>
        <input
          id={`${draft.id}-servings`}
          className="ff-input !py-1.5 w-20 text-center text-[13px] font-bold"
          type="number"
          inputMode="decimal"
          step="any"
          min="0"
          value={draft.servings}
          onChange={(event) => onUpdate({ servings: event.target.value })}
        />
        <select
          className="ff-input !py-1.5 ml-auto w-auto text-[12px]"
          value={draft.slot}
          onChange={(event) => onUpdate({ slot: event.target.value as MealSlotKey })}
          aria-label="Meal"
        >
          {SLOTS.map((slot) => (
            <option key={slot} value={slot}>
              {SLOT_LABEL[slot]}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
        {shown.map((nutrient) => {
          const raw = draft.values[nutrient.key] ?? '';
          const flagged = draft.uncertain.includes(nutrient.key);
          const total = draftTotal(draft, nutrient.key);
          const dailyValue = draft.dailyValues[nutrient.key];
          return (
            <div
              key={nutrient.key}
              className={`rounded-xl border px-2 py-1.5 ${
                flagged ? 'border-coral/40 bg-coral/[0.05]' : 'border-hairline/[0.08] bg-midnight'
              }`}
            >
              <label
                className="flex items-baseline justify-between gap-1 text-[9px] font-bold uppercase tracking-[0.08em] text-slate"
                htmlFor={`${draft.id}-${nutrient.key}`}
              >
                <span className="truncate">{nutrient.short}</span>
                {dailyValue !== undefined ? (
                  <span className="shrink-0 font-semibold normal-case tracking-normal text-slate">
                    {dailyValue}% DV
                  </span>
                ) : null}
              </label>
              <div className="flex items-baseline gap-1">
                <input
                  id={`${draft.id}-${nutrient.key}`}
                  className="w-full bg-transparent text-[14px] font-extrabold tabular-nums text-cream outline-none placeholder:font-normal placeholder:text-slate"
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min="0"
                  placeholder="—"
                  value={raw}
                  onChange={(event) => onValue(nutrient.key, event.target.value)}
                />
                <span className="shrink-0 text-[10px] font-bold text-slate">
                  {nutrient.unit === 'kcal' ? 'cal' : nutrient.unit}
                </span>
              </div>
              {servings !== 1 && total !== null ? (
                <div className="text-[10px] text-slate">
                  {Number(total.toFixed(nutrient.precision))} total
                </div>
              ) : null}
            </div>
          );
        })}
      </div>

      {missing.length > 0 ? (
        <button
          onClick={() => setShowAll((on) => !on)}
          aria-expanded={showAll}
          className="mt-2 text-[11px] font-bold text-lime transition hover:opacity-80"
        >
          {showAll ? 'Hide the empty ones' : `Add another nutrient (${missing.length})`}
        </button>
      ) : null}

      {flaggedSummary(draft)}
    </section>
  );
}

function flaggedSummary(draft: DraftFood) {
  if (draft.uncertain.length === 0) return null;
  const names = draft.uncertain.map((key) => NUTRIENT_BY_KEY[key].label).join(', ');
  return (
    <p className="mt-2 text-[11px] leading-relaxed text-coral">
      Check {names} against the label — {draft.uncertain.length === 1 ? 'it was' : 'they were'} hard
      to read. Editing a value clears the flag.
    </p>
  );
}

/** Shared by the scanner and the importer for the "nothing found" case. */
export function ParseFailure({ messages, onRetry }: { messages: string[]; onRetry: () => void }) {
  return (
    <div className="ff-card space-y-2.5 text-center">
      {messages.map((message) => (
        <p key={message} className="text-[12px] leading-relaxed text-slate">
          {message}
        </p>
      ))}
      <button onClick={onRetry} className="ff-btn-secondary w-full py-2.5 text-[13px]">
        Try again
      </button>
    </div>
  );
}

export { numberOrNull };
