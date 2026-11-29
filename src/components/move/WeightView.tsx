'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ChartCard, ChartEmpty, LineSeries, StatTile } from '@/components/charts';
import { Sheet } from '@/components/ui/Sheet';
import { useToast } from '@/components/ui/Toast';
import { weightLabel, type WeightUnit } from '@/lib/units';
import { WEIGHT_COPY } from '@/lib/copy';

type SeriesPoint = {
  t: number;
  value: number;
  trend: number | null;
  label: string;
  full: string;
};

type Stats = {
  start: number | null;
  startOn: string | null;
  current: number | null;
  currentOn: string | null;
  goal: number | null;
  lost: number | null;
  remaining: number | null;
  goalPercent: number | null;
  average: number | null;
  averageDays: number;
  weekChange: number | null;
  monthChange: number | null;
  lowest: number | null;
  count: number;
};

type MilestoneRow = {
  lost: number;
  at: number;
  reached: boolean;
  reachedOn: string | null;
  label: string | null;
};

type Projection =
  | { kind: 'estimate'; on: string; weeks: number; weekly: number; fasterThanSafe: boolean }
  | { kind: 'reached' | 'no-goal' | 'not-trending-down' | 'insufficient-data' };

type Entry = { id: string; value: number; when: string; input: string; note: string | null };

/** Enough recent history to be useful without turning the page into a scroll. */
const VISIBLE_ENTRIES = 8;

const RANGES = [
  { key: '7', label: '7D', days: 7 },
  { key: '30', label: '30D', days: 30 },
  { key: '90', label: '90D', days: 90 },
  { key: '365', label: '1Y', days: 365 },
  { key: 'all', label: 'All', days: Infinity },
];

/** A signed change, coloured only by direction relative to the goal. */
function Delta({ value, unit, losing }: { value: number; unit: string; losing: boolean }) {
  if (value === 0) return <span className="text-slate">No change</span>;
  const down = value < 0;
  const good = losing ? down : !down;
  return (
    <span className={good ? 'text-mint' : 'text-cream'}>
      {down ? '−' : '+'}
      {Math.abs(value).toFixed(1)} {unit}
    </span>
  );
}

export function WeightView({
  weightUnit,
  series,
  stats,
  milestones,
  upcoming,
  projection,
  nowInput,
  entries,
}: {
  weightUnit: WeightUnit;
  series: SeriesPoint[];
  stats: Stats;
  milestones: MilestoneRow[];
  upcoming: { at: number; lost: number; toGo: number; fraction: number } | null;
  projection: Projection;
  nowInput: string;
  entries: Entry[];
}) {
  const router = useRouter();
  const { toast } = useToast();
  const unit = weightLabel(weightUnit);
  const [range, setRange] = useState('30');
  const [showTrend, setShowTrend] = useState(true);

  const [showAll, setShowAll] = useState(false);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Entry | null>(null);
  const [value, setValue] = useState('');
  const [loggedAt, setLoggedAt] = useState(nowInput);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  /**
   * Range filtering never drops the user below what they actually have. A
   * single weigh-in is a starting point, not an empty chart, so the filter
   * falls back to the whole history rather than returning nothing.
   */
  const chartData = useMemo(() => {
    const days = RANGES.find((r) => r.key === range)?.days ?? 30;
    if (days === Infinity || series.length <= 1) return series;
    const cutoff = Date.now() - days * 86_400_000;
    const filtered = series.filter((point) => point.t >= cutoff);
    return filtered.length > 0 ? filtered : series.slice(-1);
  }, [series, range]);

  const goalReference = useMemo(
    () => (stats.goal !== null ? [{ value: stats.goal, label: `Goal ${stats.goal}` }] : []),
    [stats.goal]
  );

  // Only mark milestones that fall inside the window being drawn.
  const markers = useMemo(() => {
    const visible = new Set(chartData.map((point) => point.label));
    return milestones
      .filter((milestone) => milestone.reached && milestone.label && visible.has(milestone.label))
      .map((milestone) => ({ label: milestone.label as string, title: `−${milestone.lost} ${unit}` }));
  }, [chartData, milestones, unit]);

  const hasTrend = chartData.some((point) => point.trend !== null);
  const trendDrawn = showTrend && hasTrend;

  const losing = stats.goal === null || stats.current === null || stats.goal <= stats.current;

  function openLogger() {
    setEditing(null);
    setValue('');
    setNote('');
    setLoggedAt(nowInput);
    setOpen(true);
  }

  function openEditor(entry: Entry) {
    setEditing(entry);
    setValue(String(entry.value));
    setNote(entry.note ?? '');
    setLoggedAt(entry.input);
    setOpen(true);
  }

  async function save() {
    const numeric = Number(value);
    if (!numeric || numeric <= 0) {
      toast('Enter a weight', 'error');
      return;
    }
    setBusy(true);
    const response = await fetch('/api/weight', {
      method: editing ? 'PATCH' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...(editing ? { id: editing.id } : {}),
        weight: numeric,
        loggedAt: new Date(loggedAt).toISOString(),
        note: note || undefined,
      }),
    });
    setBusy(false);
    if (response.ok) {
      toast(editing ? 'Updated' : WEIGHT_COPY.cheer);
      setOpen(false);
      setEditing(null);
      setValue('');
      setNote('');
      router.refresh();
    } else {
      toast('Could not save', 'error');
    }
  }

  async function remove(id: string) {
    const response = await fetch(`/api/weight?id=${id}`, { method: 'DELETE' });
    if (response.ok) {
      toast('Removed', 'info');
      setOpen(false);
      router.refresh();
    }
  }

  return (
    <div className="animate-fade-up space-y-3 pt-2">
      {/* ------------------------------------------------------ headline */}
      <section className="ff-card">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="ff-label">Current</div>
            <div className="mt-0.5 flex items-baseline gap-1.5">
              <span className="text-[2.4rem] font-black leading-none tracking-tight text-cream">
                {stats.current !== null ? stats.current.toFixed(1) : '—'}
              </span>
              <span className="text-sm font-bold text-slate">{unit}</span>
            </div>
            {stats.currentOn ? (
              <div className="mt-1 text-[11px] text-slate">as of {stats.currentOn}</div>
            ) : null}
          </div>
          <button onClick={openLogger} className="ff-btn-primary shrink-0 px-5 py-2.5 text-sm">
            Log
          </button>
        </div>

        {stats.goalPercent !== null && stats.start !== null ? (
          <div className="mt-4">
            <div className="mb-1.5 flex items-baseline justify-between text-[11px]">
              <span className="font-bold text-cream">{stats.goalPercent}% of goal</span>
              <span className="text-slate">
                {stats.start.toFixed(1)} → {stats.goal?.toFixed(1)} {unit}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-hairline/[0.08]">
              <div
                className="h-full rounded-full bg-lime transition-[width] duration-700 ease-out"
                style={{ width: `${stats.goalPercent}%` }}
              />
            </div>
          </div>
        ) : null}

        {stats.count === 0 ? (
          <p className="mt-3 text-[12px] leading-relaxed text-slate">
            Your first weigh-in becomes your starting weight. Everything else on this page builds
            from it.
          </p>
        ) : null}

        <div className={`mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4 ${stats.count === 0 ? 'hidden' : ''}`}>
          <StatTile
            label="Start"
            value={stats.start !== null ? stats.start.toFixed(1) : '—'}
            hint={stats.startOn ?? undefined}
          />
          <StatTile
            label="Total lost"
            value={
              stats.lost !== null && stats.lost !== 0 ? (
                <Delta value={-stats.lost} unit={unit} losing={losing} />
              ) : (
                '—'
              )
            }
            hint={stats.count < 2 ? 'Needs a second weigh-in' : undefined}
          />
          <StatTile
            label="Remaining"
            value={stats.remaining !== null ? stats.remaining.toFixed(1) : '—'}
            hint={stats.goal === null ? 'No goal set' : `to ${stats.goal.toFixed(1)} ${unit}`}
          />
          <StatTile
            label={`${stats.averageDays}-day avg`}
            value={stats.average !== null ? stats.average.toFixed(1) : '—'}
            hint={stats.average === null ? 'Needs more weigh-ins' : 'Smoothed'}
          />
        </div>

        <div className={`mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4 ${stats.count === 0 ? 'hidden' : ''}`}>
          <StatTile
            label="This week"
            value={
              stats.weekChange !== null ? (
                <Delta value={stats.weekChange} unit={unit} losing={losing} />
              ) : (
                '—'
              )
            }
          />
          <StatTile
            label="This month"
            value={
              stats.monthChange !== null ? (
                <Delta value={stats.monthChange} unit={unit} losing={losing} />
              ) : (
                '—'
              )
            }
          />
          <StatTile label="Lowest" value={stats.lowest !== null ? stats.lowest.toFixed(1) : '—'} />
          <StatTile label="Weigh-ins" value={stats.count} />
        </div>
      </section>

      {/* ------------------------------------------------------ the chart */}
      <ChartCard
        title="History"
        action={
          <div className="flex gap-0.5 rounded-lg bg-midnight p-1">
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
        }
      >
        {chartData.length === 0 ? (
          <ChartEmpty
            message="No weigh-ins yet. Step on, write it down, move on — one entry starts the line."
            action={
              <button onClick={openLogger} className="ff-btn-primary px-4 py-2 text-xs">
                Log your first weigh-in
              </button>
            }
          />
        ) : (
          <>
            <LineSeries
              data={chartData}
              category="weight"
              unit={unit}
              name="Weight"
              height={210}
              trendKey={trendDrawn ? 'trend' : undefined}
              trendName={`${stats.averageDays}-day trend`}
              references={goalReference}
              markers={markers}
              domainPadding={weightUnit === 'LB' ? 2 : 1}
            />
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-3 text-[10px] text-slate">
                <span className="flex items-center gap-1.5">
                  <span className="h-0.5 w-4 rounded bg-cream/50" /> Weigh-ins
                </span>
                {trendDrawn ? (
                  <span className="flex items-center gap-1.5">
                    <span className="h-0.5 w-4 rounded bg-lime" /> Trend
                  </span>
                ) : null}
                {stats.goal !== null ? (
                  <span className="flex items-center gap-1.5">
                    <span className="h-0.5 w-4 rounded border-t border-dashed border-slate" /> Goal
                  </span>
                ) : null}
                {markers.length > 0 ? <span>🏅 Milestone</span> : null}
              </div>
              {hasTrend ? (
                <button
                  onClick={() => setShowTrend((on) => !on)}
                  aria-pressed={showTrend}
                  className="rounded-md px-2 py-1 text-[10px] font-bold text-slate transition hover:text-cream"
                >
                  {showTrend ? 'Hide trend' : 'Show trend'}
                </button>
              ) : null}
            </div>
            {chartData.length === 1 ? (
              <p className="mt-2 text-[11px] leading-snug text-slate">
                That is your starting point. A second weigh-in draws the line.
              </p>
            ) : null}
          </>
        )}
      </ChartCard>

      {/* -------------------------------------------- milestone + estimate */}
      {upcoming || projection.kind === 'estimate' ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {upcoming ? (
            <section className="ff-card">
              <div className="ff-label">Next milestone</div>
              <div className="mt-1 text-xl font-extrabold tabular-nums text-cream">
                −{upcoming.lost} {unit}
                <span className="ml-1.5 text-sm font-semibold text-slate">at {upcoming.at}</span>
              </div>
              <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-hairline/[0.08]">
                <div
                  className="h-full rounded-full bg-lime transition-[width] duration-700 ease-out"
                  style={{ width: `${Math.round(upcoming.fraction * 100)}%` }}
                />
              </div>
              <p className="mt-2 text-[11px] text-slate">
                {upcoming.toGo > 0
                  ? `${upcoming.toGo} ${unit} to go.`
                  : 'You are right on the edge of it.'}
              </p>
            </section>
          ) : null}

          {projection.kind === 'estimate' ? (
            <section className="ff-card">
              <div className="ff-label">Estimated goal date</div>
              <div className="mt-1 text-xl font-extrabold text-cream">{projection.on}</div>
              <p className="mt-1.5 text-[11px] leading-relaxed text-slate">
                An estimate only, from your recent {Math.abs(projection.weekly)} {unit}/week pace.
                It moves as your weigh-ins do — about {projection.weeks}{' '}
                {projection.weeks === 1 ? 'week' : 'weeks'} out.
              </p>
              {projection.fasterThanSafe ? (
                <p className="mt-2 rounded-xl border border-coral/25 bg-coral/[0.06] px-3 py-2 text-[11px] leading-relaxed text-cream">
                  You have been dropping faster than about 2 {unit} a week. Quick loss is mostly
                  water and muscle, and it is hard to hold. The date above is worked out at a
                  steadier pace on purpose.
                </p>
              ) : null}
            </section>
          ) : null}
        </div>
      ) : null}

      {/* --------------------------------------------------- milestone list */}
      {milestones.length > 0 ? (
        <section className="ff-card">
          <div className="ff-label mb-2.5">Milestones</div>
          <div className="flex flex-wrap gap-1.5">
            {milestones.map((milestone) => (
              <span
                key={milestone.lost}
                className={`rounded-full border px-2.5 py-1 text-[11px] font-bold tabular-nums ${
                  milestone.reached
                    ? 'border-lime/30 bg-lime/10 text-lime'
                    : 'border-hairline/[0.1] text-slate'
                }`}
                title={milestone.reachedOn ? `Reached ${milestone.reachedOn}` : `At ${milestone.at} ${unit}`}
              >
                {milestone.reached ? '✓ ' : ''}−{milestone.lost}
              </span>
            ))}
          </div>
        </section>
      ) : null}

      {/* ----------------------------------------------------- the history */}
      <section className="ff-card">
        <div className="mb-2 flex items-baseline justify-between">
          <div className="ff-label">Weigh-ins</div>
          {entries.length > VISIBLE_ENTRIES ? (
            <button
              onClick={() => setShowAll((on) => !on)}
              aria-expanded={showAll}
              className="text-[11px] font-bold text-lime transition hover:opacity-80"
            >
              {showAll ? 'Show less' : `Show all ${entries.length}`}
            </button>
          ) : null}
        </div>
        {entries.length === 0 ? (
          <p className="py-2 text-[12px] text-slate">
            Nothing logged yet. Your first entry becomes your starting weight.
          </p>
        ) : (
          <ul className="divide-y divide-hairline/[0.06]">
            {(showAll ? entries : entries.slice(0, VISIBLE_ENTRIES)).map((entry) => (
              <li key={entry.id}>
                <button
                  onClick={() => openEditor(entry)}
                  className="flex w-full items-center gap-3 py-2.5 text-left transition hover:opacity-80"
                >
                  <span className="flex-1">
                    <span className="text-sm font-bold tabular-nums text-cream">
                      {entry.value.toFixed(1)} {unit}
                    </span>
                    {entry.note ? (
                      <span className="block text-[11px] italic text-slate">{entry.note}</span>
                    ) : null}
                  </span>
                  <span className="text-[11px] text-slate">{entry.when}</span>
                  <svg
                    viewBox="0 0 24 24"
                    width="13"
                    height="13"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    className="shrink-0 text-slate"
                    aria-hidden
                  >
                    <path d="m9 18 6-6-6-6" />
                  </svg>
                </button>
              </li>
            ))}
          </ul>
        )}
        {entries.length > 0 ? (
          <p className="mt-2.5 text-[10px] text-slate">Tap any entry to correct or remove it.</p>
        ) : null}
      </section>

      {/* ----------------------------------------------------------- sheet */}
      <Sheet open={open} onClose={() => setOpen(false)} title={editing ? 'Edit weigh-in' : 'Log weight'}>
        <div className="flex items-center gap-2">
          <input
            className="ff-input flex-1 text-3xl font-extrabold"
            type="number"
            inputMode="decimal"
            step="any"
            placeholder="0.0"
            value={value}
            onChange={(event) => setValue(event.target.value)}
            autoFocus
          />
          <span className="text-lg font-bold text-slate">{unit}</span>
        </div>
        <label className="ff-label mb-1.5 mt-4 block" htmlFor="weight-when">
          When
        </label>
        <input
          id="weight-when"
          className="ff-input"
          type="datetime-local"
          value={loggedAt}
          onChange={(event) => setLoggedAt(event.target.value)}
        />
        <label className="ff-label mb-1.5 mt-4 block" htmlFor="weight-note">
          Note
        </label>
        <input
          id="weight-note"
          className="ff-input"
          placeholder="Optional"
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
        <button disabled={busy} onClick={save} className="ff-btn-primary mt-5 w-full py-3.5">
          {editing ? 'Save changes' : 'Save'}
        </button>
        {editing ? (
          <button
            onClick={() => remove(editing.id)}
            className="mt-2 w-full py-3 text-sm font-bold text-coral transition hover:opacity-80"
          >
            Delete this weigh-in
          </button>
        ) : null}
      </Sheet>
    </div>
  );
}
