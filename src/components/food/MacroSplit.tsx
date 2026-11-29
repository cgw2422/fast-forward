'use client';

import { CATEGORY } from '@/lib/chart-theme';

const KCAL_PER_GRAM = { protein: 4, carbs: 4, fat: 9 } as const;

/**
 * Where today's energy came from. Shown as a share of the macros that were
 * actually recorded, never against an invented carb or fat target — the app
 * has no business telling someone what their carb number should be.
 */
export function MacroSplit({
  protein,
  carbs,
  fat,
}: {
  protein: number | null;
  carbs: number | null;
  fat: number | null;
}) {
  const parts = [
    { key: 'protein' as const, label: 'Protein', grams: protein ?? 0 },
    { key: 'carbs' as const, label: 'Carbs', grams: carbs ?? 0 },
    { key: 'fat' as const, label: 'Fat', grams: fat ?? 0 },
  ].map((part) => ({ ...part, kcal: part.grams * KCAL_PER_GRAM[part.key] }));

  const total = parts.reduce((sum, part) => sum + part.kcal, 0);
  if (total <= 0) {
    return (
      <p className="text-[11px] leading-snug text-slate">
        Log protein, carbs or fat on an item and the split appears here.
      </p>
    );
  }

  return (
    <div>
      <div className="flex h-2 w-full overflow-hidden rounded-full bg-hairline/[0.08]">
        {parts.map((part) =>
          part.kcal > 0 ? (
            <div
              key={part.key}
              style={{
                width: `${(part.kcal / total) * 100}%`,
                backgroundColor: CATEGORY[part.key],
              }}
              className="h-full transition-[width] duration-500"
            />
          ) : null
        )}
      </div>
      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
        {parts.map((part) => (
          <span key={part.key} className="flex items-center gap-1.5 text-[11px]">
            <span
              className="h-2 w-2 shrink-0 rounded-sm"
              style={{ backgroundColor: CATEGORY[part.key] }}
            />
            <span className="font-bold text-cream">{Math.round(part.grams)}g</span>
            <span className="text-slate">
              {part.label} · {Math.round((part.kcal / total) * 100)}%
            </span>
          </span>
        ))}
      </div>
    </div>
  );
}
