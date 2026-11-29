'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useToast } from '@/components/ui/Toast';
import { NUTRIENTS, type NutrientKey } from '@/lib/nutrients';

const GROUP_LABEL: Record<string, string> = {
  energy: 'Energy',
  macro: 'Macronutrients',
  micro: 'Vitamins and minerals',
};

/**
 * Which nutrients appear on the food page and in the charts.
 *
 * Everything is always recorded when a label or an import provides it — this
 * only decides what is put in front of you, so turning something off never
 * loses data.
 */
export function NutrientPicker({ initial }: { initial: NutrientKey[] }) {
  const router = useRouter();
  const { toast } = useToast();
  const [chosen, setChosen] = useState<NutrientKey[]>(initial);
  const [busy, setBusy] = useState(false);

  const groups = ['energy', 'macro', 'micro'] as const;

  async function save(next: NutrientKey[]) {
    setChosen(next);
    setBusy(true);
    const response = await fetch('/api/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ section: 'preferences', trackedNutrients: next }),
    });
    setBusy(false);
    if (response.ok) router.refresh();
    else toast('Could not save that', 'error');
  }

  function toggle(key: NutrientKey) {
    if (key === 'calories') return;
    save(chosen.includes(key) ? chosen.filter((item) => item !== key) : [...chosen, key]);
  }

  return (
    <section className="ff-card">
      <div className="ff-label mb-1">Nutrients to show</div>
      <p className="mb-3 text-[11px] leading-relaxed text-slate">
        Everything on a label is still recorded when you scan or import it. This only chooses what
        is shown on your food page and charts, so turning one off never loses anything.
      </p>

      {groups.map((group) => (
        <div key={group} className="mb-3 last:mb-0">
          <div className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.1em] text-slate">
            {GROUP_LABEL[group]}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {NUTRIENTS.filter((nutrient) => nutrient.group === group).map((nutrient) => {
              const on = chosen.includes(nutrient.key);
              const locked = nutrient.key === 'calories';
              return (
                <button
                  key={nutrient.key}
                  onClick={() => toggle(nutrient.key)}
                  disabled={busy || locked}
                  aria-pressed={on}
                  title={locked ? 'Calories are always shown' : undefined}
                  className={`rounded-full border px-3 py-1.5 text-[11px] font-bold transition disabled:opacity-100 ${
                    on
                      ? 'border-lime/40 bg-lime/10 text-lime'
                      : 'border-hairline/[0.12] text-slate hover:border-hairline/25'
                  } ${locked ? 'cursor-default' : ''}`}
                >
                  {on ? '✓ ' : ''}
                  {nutrient.label}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </section>
  );
}
