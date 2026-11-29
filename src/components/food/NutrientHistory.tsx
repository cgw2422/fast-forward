'use client';

import { useState } from 'react';
import { TrackerAnalytics } from '@/components/charts/TrackerAnalytics';
import { NUTRIENT_BY_KEY, type NutrientKey } from '@/lib/nutrients';
import type { DayValue } from '@/lib/series';

/**
 * Historical intake for whichever nutrient you want to look at.
 *
 * Calories and protein get their own permanent charts above; this is for
 * everything else the person chose to track, behind one picker rather than a
 * dozen stacked charts.
 */
export function NutrientHistory({
  series,
  options,
  goals,
}: {
  series: Partial<Record<NutrientKey, DayValue[]>>;
  /** Tracked nutrients, calories and protein excluded. */
  options: NutrientKey[];
  goals: Partial<Record<NutrientKey, number | null>>;
}) {
  const [key, setKey] = useState<NutrientKey>(options[0]);
  if (options.length === 0) return null;

  const nutrient = NUTRIENT_BY_KEY[key];
  const days = series[key] ?? [];

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5">
        {options.map((option) => (
          <button
            key={option}
            onClick={() => setKey(option)}
            aria-pressed={key === option}
            className={`rounded-full border px-3 py-1.5 text-[11px] font-bold transition ${
              key === option
                ? 'border-lime/40 bg-lime/10 text-lime'
                : 'border-hairline/[0.1] text-slate hover:border-hairline/25'
            }`}
          >
            {NUTRIENT_BY_KEY[option].short}
          </button>
        ))}
      </div>

      <TrackerAnalytics
        // Remounting on change keeps the range and grain sensible per nutrient.
        key={key}
        title={`${nutrient.label} history`}
        days={days}
        goal={goals[key] ?? null}
        unit={nutrient.unit === 'kcal' ? 'cal' : nutrient.unit}
        category={
          key === 'fiber' || key === 'sugar' || key === 'addedSugar'
            ? 'carbs'
            : key === 'saturatedFat' || key === 'transFat'
              ? 'fat'
              : key === 'sodium' || key === 'potassium'
                ? 'sodium'
                : 'neutral'
        }
        name={nutrient.label}
        decimals={nutrient.precision}
        emptyMessage={`No ${nutrient.label.toLowerCase()} recorded in this range. Scanning a label or pasting nutrition fills this in automatically.`}
      />
    </div>
  );
}
