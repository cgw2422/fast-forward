'use client';

import { useMemo, useState } from 'react';
import { BarSeries, ChartCard, ChartEmpty, StatTile } from '@/components/charts';
import { CATEGORY, type CategoryKey } from '@/lib/chart-theme';
import { groupByMonth, groupByWeek, seriesStats, type DayValue } from '@/lib/series';

const RANGES = [
  { key: '7', label: '7D', days: 7 },
  { key: '30', label: '30D', days: 30 },
  { key: '90', label: '90D', days: 90 },
];

/**
 * The analytics block shared by hydration, food and activity: a daily chart
 * with the goal marked, the headline averages, and the same data rolled up by
 * week and by month.
 *
 * Everything degrades to a sentence when there is nothing to draw, because a
 * chart of one empty day is worse than no chart.
 */
export function TrackerAnalytics({
  title,
  days,
  goal,
  unit,
  category,
  name,
  emptyMessage,
  decimals = 0,
  /** Set when exceeding the goal is not an achievement, e.g. calories. */
  overIsNeutral = false,
  yMax,
  href,
}: {
  title: string;
  /** Ascending, oldest first, one entry per calendar day. */
  days: DayValue[];
  goal: number | null;
  unit: string;
  category: CategoryKey;
  name: string;
  emptyMessage: string;
  decimals?: number;
  overIsNeutral?: boolean;
  /** Hard ceiling for the axis; percentage charts pass 100. */
  yMax?: number;
  /** Where the detail for this tracker lives, when it has a page. */
  href?: string;
}) {
  const [range, setRange] = useState('30');
  const [grain, setGrain] = useState<'day' | 'week' | 'month'>('day');

  const windowed = useMemo(() => {
    const size = RANGES.find((option) => option.key === range)?.days ?? 30;
    return days.slice(-size);
  }, [days, range]);

  // For calories the goal is a ceiling, so "met" means at or under it.
  const direction = overIsNeutral ? ('atMost' as const) : ('atLeast' as const);
  const stats = useMemo(() => seriesStats(windowed, goal, direction), [windowed, goal, direction]);
  const weeks = useMemo(() => groupByWeek(days, goal, direction).slice(-12), [days, goal, direction]);
  const months = useMemo(() => groupByMonth(days, goal, direction).slice(-6), [days, goal, direction]);

  const round = (value: number | null) =>
    value === null ? '—' : value.toFixed(decimals);

  const chartData = useMemo(() => {
    if (grain === 'day') {
      return windowed.map((day) => ({
        label: day.label,
        value: day.value === null ? null : Number(day.value.toFixed(decimals)),
      }));
    }
    const buckets = grain === 'week' ? weeks : months;
    return buckets.map((bucket) => ({
      label: bucket.label,
      value: bucket.average === null ? null : Number(bucket.average.toFixed(decimals)),
    }));
  }, [grain, windowed, weeks, months, decimals]);

  const hasData = chartData.some((point) => point.value !== null && point.value > 0);

  // Bars that reached the goal read as the category colour; the rest stay
  // muted, so a glance tells you which days landed.
  const colorFor = (point: { value: number | null }) => {
    if (goal === null || point.value === null) return CATEGORY[category];
    if (point.value >= goal) return CATEGORY[category];
    return 'rgb(var(--c-slate) / 0.5)';
  };

  return (
    <ChartCard
      title={title}
      href={href}
      action={
        <div className="flex gap-0.5 rounded-lg bg-midnight p-1">
          {(
            [
              ['day', 'Day'],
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
      {grain === 'day' ? (
        <div className="mb-2 flex gap-0.5 rounded-lg bg-midnight p-1 self-start w-fit">
          {RANGES.map((option) => (
            <button
              key={option.key}
              onClick={() => setRange(option.key)}
              aria-pressed={range === option.key}
              className={`rounded-md px-2 py-1 text-[10px] font-bold transition ${
                range === option.key ? 'bg-lime text-midnight' : 'text-slate hover:text-cream'
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
      ) : null}

      {hasData ? (
        <BarSeries
          data={chartData}
          category={category}
          unit={unit}
          name={grain === 'day' ? name : `Average ${name.toLowerCase()}`}
          goal={goal}
          height={180}
          yMax={yMax}
          colorFor={overIsNeutral ? undefined : colorFor}
        />
      ) : (
        <ChartEmpty message={emptyMessage} />
      )}

      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <StatTile
          label="Daily average"
          value={stats.average === null ? '—' : `${round(stats.average)}`}
          hint={unit}
        />
        <StatTile
          label="Days logged"
          value={`${stats.logged}`}
          hint={`of ${stats.days}`}
        />
        {goal !== null ? (
          <StatTile
            label={overIsNeutral ? 'Days at or under' : 'Days at goal'}
            value={`${stats.met}`}
            hint={stats.metRate !== null ? `${Math.round(stats.metRate * 100)}% of logged days` : undefined}
          />
        ) : (
          <StatTile label="Total" value={round(stats.total)} hint={unit} />
        )}
        <StatTile
          label="Best day"
          value={stats.best ? round(stats.best.value) : '—'}
          hint={stats.best?.label}
        />
      </div>

      {/* A run of days is encouraging for water or movement. For calories it
          would turn a ceiling into a score, so it is left off. */}
      {goal !== null && stats.logged > 0 && !overIsNeutral ? (
        <p className="mt-2.5 text-[11px] leading-relaxed text-slate">
          Longest run at goal: <span className="font-bold text-cream">{stats.longestStreak}</span>{' '}
          {stats.longestStreak === 1 ? 'day' : 'days'}
          {stats.currentStreak > 0 ? (
            <>
              {' '}
              · current run <span className="font-bold text-cream">{stats.currentStreak}</span>
            </>
          ) : null}
        </p>
      ) : null}
    </ChartCard>
  );
}
