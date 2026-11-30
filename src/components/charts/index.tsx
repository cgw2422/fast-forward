'use client';

import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';

import type { ReactNode } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AXIS, CATEGORY, GRID, TOOLTIP_STYLE, type CategoryKey } from '@/lib/chart-theme';

/* ------------------------------------------------------------- shells */

/** The standard frame: a title, an optional figure, and the chart itself. */
export function ChartCard({
  title,
  value,
  hint,
  action,
  href,
  children,
  className = '',
}: {
  title: string;
  value?: ReactNode;
  hint?: ReactNode;
  action?: ReactNode;
  /** Where the detail for this chart lives. The heading becomes the link. */
  href?: string;
  children: ReactNode;
  className?: string;
}) {
  const heading = (
    <div className="min-w-0">
      <h3 className="ff-label flex items-center gap-1">
        {title}
        {href ? <Icon name="chevronRight" size={12} className="text-slate" /> : null}
      </h3>
      {value !== undefined ? (
        <div className="mt-0.5 text-2xl font-extrabold tabular-nums text-cream">{value}</div>
      ) : null}
      {hint ? <p className="mt-0.5 text-[11px] leading-snug text-slate">{hint}</p> : null}
    </div>
  );

  return (
    <section className={`ff-card ${className}`}>
      <header className="mb-3 flex items-start justify-between gap-3">
        {href ? (
          <Link href={href} className="ff-pressable min-w-0 flex-1">
            {heading}
          </Link>
        ) : (
          heading
        )}
        {action}
      </header>
      {children}
    </section>
  );
}

/**
 * Used wherever a chart has nothing to draw. Deliberately not a shrug: it
 * says what one entry would get you, because that is the next useful step.
 */
export function ChartEmpty({ message, action }: { message: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-8 text-center">
      <p className="max-w-[18rem] text-[12px] leading-relaxed text-slate">{message}</p>
      {action}
    </div>
  );
}

/* -------------------------------------------------------------- rings */

/**
 * A compact progress ring. `value` is a fraction; anything over 1 fills the
 * ring and is reported honestly in the label rather than wrapping around.
 */
export function StatRing({
  value,
  label,
  primary,
  secondary,
  category = 'calories',
  size = 104,
  stroke = 9,
  over = false,
}: {
  value: number;
  label: string;
  primary: string;
  secondary?: string | null;
  category?: CategoryKey;
  size?: number;
  stroke?: number;
  /** Draws the ring in the warning colour without implying failure. */
  over?: boolean;
}) {
  const clamped = Math.max(0, Math.min(1, value));
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const colour = over ? 'rgb(var(--c-coral))' : CATEGORY[category];

  return (
    <div className="flex flex-col items-center">
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90" aria-hidden>
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="rgb(var(--c-hairline) / 0.08)"
            strokeWidth={stroke}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={colour}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={circumference * (1 - clamped)}
            style={{ transition: 'stroke-dashoffset 700ms cubic-bezier(0.4, 0, 0.2, 1)' }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-[17px] font-extrabold leading-none tabular-nums text-cream">
            {primary}
          </span>
          {secondary ? (
            <span className="mt-0.5 text-[10px] font-semibold leading-none text-slate">{secondary}</span>
          ) : null}
        </div>
      </div>
      <span className="mt-1.5 text-[10px] font-bold uppercase tracking-[0.1em] text-slate">{label}</span>
    </div>
  );
}

/* ------------------------------------------------------------- charts */

export type Point = { label: string; value: number | null; [key: string]: unknown };

/**
 * Rounds the top of an axis up to a readable number. Paired with six ticks
 * below, every multiplier here divides into five even steps.
 */
function niceMax(value: number): number {
  if (value <= 0) return 1;
  const target = value * 1.06;
  const magnitude = Math.pow(10, Math.floor(Math.log10(target)));
  for (const multiplier of [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8]) {
    if (magnitude * multiplier >= target) return magnitude * multiplier;
  }
  return magnitude * 10;
}

const tooltipProps = {
  contentStyle: TOOLTIP_STYLE,
  labelStyle: { color: 'rgb(var(--c-slate))', fontSize: 11, marginBottom: 2 },
  cursor: { fill: 'rgb(var(--c-hairline) / 0.06)' },
  // Touch devices get the tooltip on tap, and it stays put long enough to read.
  wrapperStyle: { outline: 'none' },
} as const;

export function BarSeries({
  data,
  category = 'calories',
  unit = '',
  goal,
  height = 170,
  name = 'Value',
  colorFor,
  yMax,
}: {
  data: Point[];
  category?: CategoryKey;
  unit?: string;
  goal?: number | null;
  height?: number;
  name?: string;
  /** Lets a chart colour individual bars, e.g. over-goal days. */
  colorFor?: (point: Point) => string;
  /** Hard ceiling for the axis. Percentages stop at 100. */
  yMax?: number;
}) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 4, right: 6, left: -10, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke={GRID} />
        <XAxis dataKey="label" {...AXIS} interval="preserveStartEnd" minTickGap={22} />
        <YAxis
          {...AXIS}
          width={46}
          tickCount={6}
          allowDecimals={false}
          domain={[0, (dataMax: number) => yMax ?? niceMax(Math.max(dataMax, goal ?? 0))]}
        />
        <Tooltip
          {...tooltipProps}
          formatter={(value) => [`${value}${unit ? ` ${unit}` : ''}`, name]}
        />
        {goal ? <ReferenceLine y={goal} stroke={CATEGORY.goal} strokeDasharray="4 4" /> : null}
        <Bar dataKey="value" radius={[3, 3, 0, 0]} fill={CATEGORY[category]} isAnimationActive>
          {colorFor
            ? data.map((point, index) => <Cell key={index} fill={colorFor(point)} />)
            : null}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export function AreaSeries({
  data,
  category = 'activity',
  unit = '',
  height = 170,
  name = 'Value',
}: {
  data: Point[];
  category?: CategoryKey;
  unit?: string;
  height?: number;
  name?: string;
}) {
  const id = `fill-${category}`;
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 4, right: 6, left: -10, bottom: 0 }}>
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={CATEGORY[category]} stopOpacity={0.3} />
            <stop offset="100%" stopColor={CATEGORY[category]} stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} stroke={GRID} />
        <XAxis dataKey="label" {...AXIS} interval="preserveStartEnd" minTickGap={22} />
        <YAxis {...AXIS} width={46} tickCount={5} />
        <Tooltip {...tooltipProps} formatter={(value) => [`${value}${unit ? ` ${unit}` : ''}`, name]} />
        <Area
          dataKey="value"
          stroke={CATEGORY[category]}
          strokeWidth={2}
          fill={`url(#${id})`}
          connectNulls
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}

/** A line chart that can carry a smoothed trend and reference lines. */
export function LineSeries({
  data,
  category = 'weight',
  unit = '',
  height = 200,
  name = 'Value',
  trendKey,
  trendName = 'Trend',
  references = [],
  markers = [],
  domainPadding = 2,
}: {
  data: Point[];
  category?: CategoryKey;
  unit?: string;
  height?: number;
  name?: string;
  trendKey?: string;
  trendName?: string;
  references?: { value: number; label?: string; color?: string }[];
  /** Vertical markers, used for milestones on the weight chart. */
  markers?: { label: string; title: string }[];
  domainPadding?: number;
}) {
  const values = data.map((d) => d.value).filter((v): v is number => v !== null);
  const refValues = references.map((r) => r.value);
  const all = [...values, ...refValues];
  const min = all.length > 0 ? Math.min(...all) : 0;
  const max = all.length > 0 ? Math.max(...all) : 1;
  const pad = Math.max(domainPadding, (max - min) * 0.2);

  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 6, right: 8, left: -10, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke={GRID} />
        <XAxis dataKey="label" {...AXIS} interval="preserveStartEnd" minTickGap={28} />
        <YAxis
          {...AXIS}
          width={46}
          tickCount={5}
          domain={[Math.floor(min - pad), Math.ceil(max + pad)]}
          allowDecimals={false}
        />
        <Tooltip
          {...tooltipProps}
          cursor={{ stroke: 'rgb(var(--c-hairline) / 0.2)' }}
          formatter={(value, key) => [
            `${value}${unit ? ` ${unit}` : ''}`,
            key === 'trend' ? trendName : name,
          ]}
        />
        {references.map((reference) => (
          <ReferenceLine
            key={`${reference.value}-${reference.label}`}
            y={reference.value}
            stroke={reference.color ?? CATEGORY.goal}
            strokeDasharray="5 4"
            label={
              reference.label
                ? { value: reference.label, position: 'insideTopRight', fill: 'rgb(var(--c-slate))', fontSize: 10 }
                : undefined
            }
          />
        ))}
        {markers.map((marker) => (
          <ReferenceLine
            key={marker.label}
            x={marker.label}
            stroke="rgb(var(--c-lime) / 0.45)"
            strokeDasharray="2 3"
            label={{ value: '🏅', position: 'top', fontSize: 11 }}
          />
        ))}
        {/* Daily readings sit underneath; the trend is the headline. */}
        <Line
          dataKey="value"
          stroke={CATEGORY[category]}
          strokeWidth={trendKey ? 1.8 : 2.5}
          // Faded so the trend reads as the headline, but not so faded that it
          // disappears against the light theme's white cards.
          strokeOpacity={trendKey ? 0.55 : 1}
          dot={data.length === 1 ? { r: 4, fill: CATEGORY[category] } : { r: 2 }}
          activeDot={{ r: 4 }}
          connectNulls
          isAnimationActive
        />
        {trendKey ? (
          <Line
            dataKey={trendKey}
            stroke={CATEGORY.trend}
            strokeWidth={2.5}
            dot={false}
            connectNulls
            isAnimationActive
          />
        ) : null}
      </LineChart>
    </ResponsiveContainer>
  );
}

/* ------------------------------------------------------------ heatmap */

export type HeatDay = { date: string; label: string; level: number; detail?: string };

/**
 * A calendar heatmap, weeks as columns. `level` runs 0–4, where 0 means
 * nothing recorded — which is drawn as a blank, not as a failure.
 */
export function CalendarHeatmap({
  days,
  category = 'habits',
  legend = ['None', 'Some', 'Most', 'All'],
  cell = 13,
}: {
  days: HeatDay[];
  category?: CategoryKey;
  legend?: string[];
  /** Square size in pixels. Fixed rather than stretched, so ninety days of
   *  history reads as a calendar instead of a wall of colour. */
  cell?: number;
}) {
  const colour = CATEGORY[category];
  const opacity = [0, 0.25, 0.5, 0.75, 1];

  return (
    <div>
      <div className="-mx-1 overflow-x-auto px-1 pb-1">
        <div
          className="grid grid-flow-col grid-rows-7 gap-[3px]"
          style={{ gridAutoColumns: `${cell}px`, width: 'max-content' }}
        >
          {days.map((day) => (
            <div
              key={day.date}
              title={`${day.label}${day.detail ? ` · ${day.detail}` : ''}`}
              className="rounded-[3px]"
              style={{
                height: cell,
                width: cell,
                backgroundColor: day.level === 0 ? 'rgb(var(--c-hairline) / 0.07)' : colour,
                opacity: day.level === 0 ? 1 : opacity[Math.min(4, day.level)],
              }}
            />
          ))}
        </div>
      </div>
      <div className="mt-2.5 flex items-center gap-1.5 text-[10px] text-slate">
        <span>{legend[0]}</span>
        {[1, 2, 3, 4].map((level) => (
          <span
            key={level}
            className="h-2.5 w-2.5 rounded-[2px]"
            style={{ backgroundColor: colour, opacity: opacity[level] }}
          />
        ))}
        <span>{legend[legend.length - 1]}</span>
      </div>
    </div>
  );
}

/* --------------------------------------------------------- small bits */

/** A labelled macro bar: value, goal and a filled track. */
export function MacroBar({
  label,
  value,
  goal,
  unit = 'g',
  category = 'protein',
}: {
  label: string;
  value: number;
  goal?: number | null;
  unit?: string;
  category?: CategoryKey;
}) {
  const fraction = goal && goal > 0 ? Math.min(1, value / goal) : 0;
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wide text-slate">{label}</span>
        <span className="text-[12px] font-bold tabular-nums text-cream">
          {Math.round(value)}
          {goal ? <span className="font-semibold text-slate"> / {goal}</span> : null}
          <span className="ml-0.5 text-[10px] font-semibold text-slate">{unit}</span>
        </span>
      </div>
      {/* Without a target there is nothing to fill, and an empty track reads
          as a failure rather than as "no goal set". */}
      {goal && goal > 0 ? (
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-hairline/[0.08]">
          <div
            className="h-full rounded-full transition-[width] duration-500 ease-out"
            style={{ width: `${fraction * 100}%`, backgroundColor: CATEGORY[category] }}
          />
        </div>
      ) : null}
    </div>
  );
}

/** A compact number with a label, for the dense stat rows. */
export function StatTile({
  label,
  value,
  hint,
  tone = 'default',
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  tone?: 'default' | 'good' | 'warn';
}) {
  const colour =
    tone === 'good' ? 'text-mint' : tone === 'warn' ? 'text-coral' : 'text-cream';
  return (
    <div className="rounded-2xl border border-hairline/[0.08] bg-surface px-3 py-2.5">
      <div className="text-[10px] font-bold uppercase tracking-[0.1em] text-slate">{label}</div>
      <div className={`mt-0.5 text-lg font-extrabold tabular-nums leading-tight ${colour}`}>{value}</div>
      {hint ? <div className="text-[10px] leading-snug text-slate">{hint}</div> : null}
    </div>
  );
}

/* ------------------------------------------------------------ sparkline */

/**
 * A few weeks of a tracker in the space of a line of text.
 *
 * Nulls are real gaps and are drawn as gaps, not bridged — a flat line across
 * a week nobody logged would be a lie. With fewer than two real points there
 * is nothing to draw and the component renders nothing at all, which is why
 * it never invents history.
 */
export function Sparkline({
  values,
  category = 'habits',
  width = 72,
  height = 20,
  className = '',
}: {
  values: (number | null)[];
  category?: CategoryKey;
  width?: number;
  height?: number;
  className?: string;
}) {
  const real = values.filter((value): value is number => value !== null);
  if (real.length === 0) return null;

  // A single entry is a point, not a line. Drawing a line through one
  // reading, or hiding it entirely, both say something untrue about it.
  if (real.length === 1) {
    const only = values.findIndex((value) => value !== null);
    const x = values.length > 1 ? (only / (values.length - 1)) * width : width / 2;
    return (
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        className={`overflow-visible ${className}`}
        aria-hidden
      >
        <circle cx={x} cy={height / 2} r={2.5} fill={CATEGORY[category]} />
      </svg>
    );
  }

  const min = Math.min(...real);
  const max = Math.max(...real);
  const flat = max === min;
  const span = max - min || 1;
  const step = values.length > 1 ? width / (values.length - 1) : width;
  const pad = 1.5;
  const usable = height - pad * 2;
  // Every value the same draws down the middle rather than along the floor,
  // which would read as "lowest possible" instead of "unchanged".
  const yFor = (value: number) =>
    flat ? height / 2 : pad + usable - ((value - min) / span) * usable;

  // One path per unbroken run, so a gap stays a gap.
  const runs: string[] = [];
  const dots: { x: number; y: number }[] = [];
  let current: string[] = [];
  let currentPoints: { x: number; y: number }[] = [];
  const closeRun = () => {
    if (current.length > 1) runs.push(current.join(' '));
    // A reading alone between two gaps still happened: draw it as a dot
    // rather than letting it vanish.
    else if (currentPoints.length === 1) dots.push(currentPoints[0]!);
    current = [];
    currentPoints = [];
  };
  values.forEach((value, index) => {
    if (value === null) {
      closeRun();
      return;
    }
    const x = index * step;
    const y = yFor(value);
    current.push(`${current.length === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`);
    currentPoints.push({ x, y });
  });
  closeRun();
  if (runs.length === 0 && dots.length === 0) return null;

  let lastIndex = -1;
  for (let i = values.length - 1; i >= 0; i -= 1) {
    if (values[i] !== null) {
      lastIndex = i;
      break;
    }
  }
  const lastValue = values[lastIndex] as number;

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className={`overflow-visible ${className}`}
      aria-hidden
    >
      {runs.map((run) => (
        <path
          key={run}
          d={run}
          fill="none"
          stroke={CATEGORY[category]}
          strokeWidth={1.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={0.85}
        />
      ))}
      {dots.map((dot) => (
        <circle
          key={`${dot.x}-${dot.y}`}
          cx={dot.x}
          cy={dot.y}
          r={1.8}
          fill={CATEGORY[category]}
          opacity={0.85}
        />
      ))}
      <circle cx={lastIndex * step} cy={yFor(lastValue)} r={2} fill={CATEGORY[category]} />
    </svg>
  );
}
