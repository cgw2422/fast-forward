'use client';

import { useMemo, useState } from 'react';
import { BarSeries, ChartCard, ChartEmpty, StatTile } from '@/components/charts';

/**
 * How much, over time — the graph a moderation or habit-building pact needs
 * and an abstinence pact does not.
 *
 * Days nobody recorded are left out rather than drawn as zero: a blank day is
 * not a day of none. Bars are coloured against the goal, so a glance says
 * whether the limit held or the target was reached.
 */
export function PactUsage({
  days,
  weeks,
  target,
  unitShort,
  countsUp,
  average,
  peak,
  baseline,
  reclaimedLabel,
}: {
  /** One entry per day, oldest first. Null means nothing recorded. */
  days: { label: string; value: number | null }[];
  /** One entry per week, oldest first. */
  weeks: { label: string; value: number | null }[];
  /** The limit or target for a single day, for the reference line. */
  target: number | null;
  unitShort: string;
  /** True for a target (more is better), false for a limit. */
  countsUp: boolean;
  average: number | null;
  peak: number | null;
  /** What they were doing before, per day, when they told us. */
  baseline: number | null;
  /** "6 hours reclaimed", already worded. Null when there is no baseline. */
  reclaimedLabel: string | null;
}) {
  const [grain, setGrain] = useState<'day' | 'week'>('day');
  const data = grain === 'day' ? days : weeks;
  const hasData = data.some((point) => point.value !== null);

  const colour = useMemo(
    () => (point: { value: number | null }) => {
      if (point.value === null || target === null || target <= 0 || grain === 'week') {
        return 'rgb(var(--c-lime))';
      }
      if (countsUp) {
        return point.value >= target ? 'rgb(var(--c-mint))' : 'rgb(var(--c-lime))';
      }
      return point.value > target ? 'rgb(var(--c-coral))' : 'rgb(var(--c-lime))';
    },
    [target, countsUp, grain]
  );

  return (
    <ChartCard
      title={countsUp ? 'How much you did' : 'How much you used'}
      action={
        <div className="flex gap-0.5 rounded-lg bg-midnight p-1">
          {(
            [
              ['day', 'Day'],
              ['week', 'Week'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setGrain(key)}
              aria-pressed={grain === key}
              className={`rounded-md px-2 py-1 text-[10px] font-bold transition ${
                grain === key ? 'bg-lime text-midnight' : 'text-slate hover:text-cream'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      }
    >
      {hasData ? (
        <BarSeries
          data={data}
          unit={unitShort}
          name={countsUp ? 'Done' : 'Used'}
          goal={grain === 'day' ? target : null}
          colorFor={colour}
          height={160}
        />
      ) : (
        <ChartEmpty message="Log a few days and the pattern shows up here." />
      )}

      <div className="mt-3 grid grid-cols-3 gap-2">
        <StatTile
          label="Daily average"
          value={average === null ? '—' : `${Math.round(average * 10) / 10}`}
          hint={unitShort || undefined}
        />
        <StatTile
          label={countsUp ? 'Best day' : 'Heaviest day'}
          value={peak === null ? '—' : `${Math.round(peak * 10) / 10}`}
          hint={unitShort || undefined}
        />
        <StatTile
          label={baseline === null ? 'Before' : countsUp ? 'Added' : 'Reclaimed'}
          value={baseline === null ? '—' : (reclaimedLabel ?? '—')}
          hint={baseline === null ? 'not set' : `vs ${baseline} a day`}
        />
      </div>
    </ChartCard>
  );
}
