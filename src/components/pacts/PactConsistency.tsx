'use client';

import { useMemo, useState } from 'react';
import { BarSeries, ChartCard, ChartEmpty, StatTile } from '@/components/charts';
import { groupByMonth, groupByWeek, type DayValue } from '@/lib/series';

/**
 * How often the pact was kept, by week and by month.
 *
 * Only days with a record count. A day nobody logged is not a slip, and
 * treating it as one would make an honest week look like a bad one.
 */
export function PactConsistency({
  days,
  successRate,
  keptDays,
  recordedDays,
  successWord = 'kept',
  unitOfTime = 'day',
}: {
  /** One entry per recorded day: 100 when the goal was met, 0 when not. */
  days: DayValue[];
  successRate: number | null;
  keptDays: number;
  recordedDays: number;
  /** What a good day is called here: "kept", "within limit", "on target". */
  successWord?: string;
  unitOfTime?: 'day' | 'week';
}) {
  const goodDays = `${unitOfTime === 'week' ? 'Weeks' : 'Days'} ${successWord === 'kept' ? 'kept' : successWord}`;
  const [grain, setGrain] = useState<'week' | 'month'>('week');

  const buckets = useMemo(
    () => (grain === 'week' ? groupByWeek(days).slice(-12) : groupByMonth(days).slice(-6)),
    [days, grain]
  );

  const chartData = useMemo(
    () =>
      buckets.map((bucket) => ({
        label: bucket.label,
        value: bucket.average === null ? null : Math.round(bucket.average),
      })),
    [buckets]
  );

  const hasData = chartData.some((point) => point.value !== null);

  return (
    <ChartCard
      title="Consistency"
      action={
        <div className="flex gap-0.5 rounded-lg bg-midnight p-1">
          {(
            [
              ['week', 'Week'],
              ['month', 'Month'],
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
          data={chartData}
          category="habits"
          unit="%"
          name={goodDays}
          goal={100}
          yMax={100}
          height={160}
        />
      ) : (
        <ChartEmpty message="Record a few days and your week-by-week consistency shows up here." />
      )}

      <div className="mt-3 grid grid-cols-3 gap-2">
        <StatTile
          label="Success rate"
          value={successRate === null ? '—' : `${Math.round(successRate * 100)}%`}
          hint="of recorded days"
        />
        <StatTile label={goodDays} value={keptDays} />
        <StatTile label={`${unitOfTime === 'week' ? 'Weeks' : 'Days'} recorded`} value={recordedDays} />
      </div>
    </ChartCard>
  );
}
