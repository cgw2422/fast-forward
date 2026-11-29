'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Card, EmptyState, SectionHeader } from '@/components/ui/Card';

export type ProgressPoint = {
  date: string;
  label: string;
  calories: number | null;
  waterMl: number | null;
  weight: number | null;
  habitPercent: number | null;
  fastingHours: number | null;
  walkMinutes: number | null;
  steps: number | null;
};

const CHART_STYLE = {
  background: 'rgb(var(--c-surface))',
  border: '1px solid rgb(var(--c-hairline) / 0.12)',
  borderRadius: 12,
  fontSize: 12,
  color: 'rgb(var(--c-cream))',
};

const RANGES = [
  { days: 7, label: '7d' },
  { days: 30, label: '30d' },
  { days: 90, label: '90d' },
];

function axisProps() {
  return {
    stroke: 'rgb(var(--c-slate))',
    tick: { fontSize: 10, fill: 'rgb(var(--c-slate))' },
    tickLine: false,
    axisLine: false,
  } as const;
}

export function ProgressView({
  windowDays,
  points,
  calorieGoal,
  waterGoal,
  weightUnit,
  volumeUnit,
  participation,
  weightChange,
  modules,
}: {
  windowDays: number;
  points: ProgressPoint[];
  calorieGoal: number;
  waterGoal: number;
  weightUnit: string;
  volumeUnit: string;
  participation: {
    daysWithAnyLog: number;
    daysLoggedFood: number;
    checkIns: number;
    habitRate: number;
    weighIns: number;
    photos: number;
  };
  weightChange: number | null;
  modules: { calories: boolean; water: boolean; weight: boolean; habits: boolean; fasting: boolean; walking: boolean };
}) {
  const [tab, setTab] = useState<'consistency' | 'trends'>('consistency');
  const hasAny = points.some(
    (p) => p.calories !== null || p.waterMl !== null || p.weight !== null || p.habitPercent !== null
  );

  return (
    <div className="animate-fade-up pb-4">
      <div className="mb-3 flex gap-1.5">
        {RANGES.map((range) => (
          <Link
            key={range.days}
            href={`/progress?days=${range.days}`}
            scroll={false}
            className={`rounded-full border px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.12em] transition ${
              windowDays === range.days
                ? 'border-lime/50 bg-lime/10 text-lime'
                : 'border-white/10 text-slate hover:text-cream'
            }`}
          >
            {range.label}
          </Link>
        ))}
      </div>

      <div className="mb-4 grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Stat label="Days logged" value={`${participation.daysWithAnyLog}/${windowDays}`} hint="Showing up counts" />
        <Stat label="Habit follow-through" value={`${Math.round(participation.habitRate * 100)}%`} hint="Of scheduled tiny wins" />
        <Stat label="Check-ins" value={String(participation.checkIns)} hint="Reflections written" />
        <Stat label="Photos" value={String(participation.photos)} hint="Private unless you share" />
      </div>

      <div className="mb-3 flex gap-1.5 lg:max-w-md">
        {(
          [
            ['consistency', 'Consistency'],
            ['trends', 'Trends'],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            onClick={() => setTab(value)}
            className={`flex-1 rounded-xl px-3 py-2 text-xs font-bold transition ${
              tab === value ? 'bg-lime text-midnight' : 'bg-surface text-slate'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {!hasAny ? (
        <EmptyState
          icon="📈"
          message="Nothing to chart yet. Log a day or two and your trends will fill in here."
          action={
            <Link href="/log" className="ff-btn-primary px-4 py-2 text-xs">
              Start logging
            </Link>
          }
        />
      ) : tab === 'consistency' ? (
        <div className="grid gap-3 lg:grid-cols-2">
          {modules.habits ? (
            <ChartCard title="Habit follow-through" hint="Share of scheduled tiny wins completed">
              <ResponsiveContainer width="100%" height={170}>
                <BarChart data={points} margin={{ top: 4, right: 4, left: -24, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke="rgb(var(--c-hairline) / 0.06)" />
                  <XAxis dataKey="label" {...axisProps()} interval="preserveStartEnd" minTickGap={24} />
                  <YAxis domain={[0, 100]} unit="%" {...axisProps()} />
                  <Tooltip contentStyle={CHART_STYLE} formatter={(v) => [`${v}%`, 'Completed']} />
                  <Bar dataKey="habitPercent" fill="rgb(var(--c-lime))" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>
          ) : null}

          {modules.water ? (
            <ChartCard title="Water" hint={`Goal line at your daily target`}>
              <ResponsiveContainer width="100%" height={170}>
                <BarChart data={points} margin={{ top: 4, right: 4, left: -16, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke="rgb(var(--c-hairline) / 0.06)" />
                  <XAxis dataKey="label" {...axisProps()} interval="preserveStartEnd" minTickGap={24} />
                  <YAxis {...axisProps()} />
                  <Tooltip contentStyle={CHART_STYLE} formatter={(v) => [`${v} ${volumeUnit}`, 'Water']} />
                  <ReferenceLine y={waterGoal} stroke="rgb(var(--c-electric))" strokeDasharray="4 4" />
                  <Bar dataKey="waterMl" fill="rgb(var(--c-electric))" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>
          ) : null}

          {modules.walking ? (
            <ChartCard title="Movement" hint="Minutes walked each day">
              <ResponsiveContainer width="100%" height={170}>
                <AreaChart data={points} margin={{ top: 4, right: 4, left: -24, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke="rgb(var(--c-hairline) / 0.06)" />
                  <XAxis dataKey="label" {...axisProps()} interval="preserveStartEnd" minTickGap={24} />
                  <YAxis {...axisProps()} />
                  <Tooltip contentStyle={CHART_STYLE} formatter={(v) => [`${v} min`, 'Walked']} />
                  <Area
                    dataKey="walkMinutes"
                    stroke="rgb(var(--c-mint))"
                    fill="rgb(var(--c-mint) / 0.18)"
                    strokeWidth={2}
                    connectNulls
                  />
                </AreaChart>
              </ResponsiveContainer>
            </ChartCard>
          ) : null}
        </div>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {modules.weight ? (
            <ChartCard
              title="Weight"
              hint={
                weightChange === null
                  ? 'Weigh in twice to see a trend'
                  : `${weightChange > 0 ? '+' : ''}${weightChange.toFixed(1)} ${weightUnit} across this window`
              }
            >
              <ResponsiveContainer width="100%" height={180}>
                <LineChart data={points} margin={{ top: 4, right: 4, left: -16, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke="rgb(var(--c-hairline) / 0.06)" />
                  <XAxis dataKey="label" {...axisProps()} interval="preserveStartEnd" minTickGap={24} />
                  <YAxis domain={['dataMin - 2', 'dataMax + 2']} {...axisProps()} />
                  <Tooltip contentStyle={CHART_STYLE} formatter={(v) => [`${v} ${weightUnit}`, 'Weight']} />
                  <Line
                    dataKey="weight"
                    stroke="rgb(var(--c-cream))"
                    strokeWidth={2}
                    dot={{ r: 2 }}
                    connectNulls
                  />
                </LineChart>
              </ResponsiveContainer>
            </ChartCard>
          ) : null}

          {modules.calories ? (
            <ChartCard title="Calories" hint="Dashed line is your target, not a ceiling to beat">
              <ResponsiveContainer width="100%" height={180}>
                <BarChart data={points} margin={{ top: 4, right: 4, left: -16, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke="rgb(var(--c-hairline) / 0.06)" />
                  <XAxis dataKey="label" {...axisProps()} interval="preserveStartEnd" minTickGap={24} />
                  <YAxis {...axisProps()} />
                  <Tooltip contentStyle={CHART_STYLE} formatter={(v) => [`${v} cal`, 'Eaten']} />
                  <ReferenceLine y={calorieGoal} stroke="rgb(var(--c-lime))" strokeDasharray="4 4" />
                  <Bar dataKey="calories" fill="rgb(var(--c-slate) / 0.75)" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>
          ) : null}

          {modules.fasting ? (
            <ChartCard title="Fasting" hint="Hours completed, on the days you chose to fast">
              <ResponsiveContainer width="100%" height={170}>
                <BarChart data={points} margin={{ top: 4, right: 4, left: -24, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke="rgb(var(--c-hairline) / 0.06)" />
                  <XAxis dataKey="label" {...axisProps()} interval="preserveStartEnd" minTickGap={24} />
                  <YAxis {...axisProps()} />
                  <Tooltip contentStyle={CHART_STYLE} formatter={(v) => [`${v} h`, 'Fasted']} />
                  <Bar dataKey="fastingHours" fill="rgb(var(--c-coral) / 0.8)" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>
          ) : null}
        </div>
      )}

      <SectionHeader title="Go deeper" />
      <div className="grid gap-2 sm:grid-cols-2">
        <Card href="/reports" className="flex items-center gap-3">
          <span className="text-xl">🗂</span>
          <span>
            <span className="block text-sm font-bold text-cream">Reports</span>
            <span className="block text-[11px] text-slate">Weekly and end-of-challenge summaries</span>
          </span>
        </Card>
        <Card href="/forward-focus/compare" className="flex items-center gap-3">
          <span className="text-xl">🪞</span>
          <span>
            <span className="block text-sm font-bold text-cream">Before / after</span>
            <span className="block text-[11px] text-slate">Compare progress photos</span>
          </span>
        </Card>
        <Card href="/achievements" className="flex items-center gap-3">
          <span className="text-xl">🏆</span>
          <span>
            <span className="block text-sm font-bold text-cream">Achievements</span>
            <span className="block text-[11px] text-slate">Earned for showing up</span>
          </span>
        </Card>
        <Card href="/timeline" className="flex items-center gap-3">
          <span className="text-xl">📋</span>
          <span>
            <span className="block text-sm font-bold text-cream">Daily timeline</span>
            <span className="block text-[11px] text-slate">Everything, day by day</span>
          </span>
        </Card>
      </div>
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="ff-card py-3">
      <div className="ff-label">{label}</div>
      <div className="mt-1 text-2xl font-extrabold tabular-nums text-cream">{value}</div>
      <div className="text-[11px] text-slate">{hint}</div>
    </div>
  );
}

function ChartCard({
  title,
  hint,
  children,
}: {
  title: string;
  hint: string;
  children: React.ReactNode;
}) {
  return (
    <div className="ff-card">
      <div className="mb-2">
        <div className="text-sm font-bold text-cream">{title}</div>
        <div className="text-[11px] text-slate">{hint}</div>
      </div>
      {children}
    </div>
  );
}
