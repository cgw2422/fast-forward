'use client';

import Link from 'next/link';
import { StatRing } from '@/components/charts';
import { Goblin, type GoblinStyle } from '@/components/pacts/Goblin';

export type WeekDay = {
  date: string;
  /** Single letter for the column header. */
  initial: string;
  label: string;
  percent: number;
  level: number;
  isToday: boolean;
  isFuture: boolean;
};

/**
 * The top of the dashboard: how much of today is done, how long the run is,
 * and the last seven days at a glance. One card instead of four.
 */
export function DayHero({
  percent,
  met,
  total,
  week,
  currentStreak,
  longestStreak,
  savedLabel,
  goblin,
}: {
  percent: number;
  met: number;
  total: number;
  week: WeekDay[];
  currentStreak: number;
  longestStreak: number;
  savedLabel: string | null;
  goblin: { href: string; style: string; mood: 'smug' | 'angry' | 'defeated' } | null;
}) {
  return (
    <section className="ff-card sm:flex sm:items-center sm:gap-6">
      <div className="flex items-center gap-4 sm:flex-1">
        <StatRing
          value={total > 0 ? percent / 100 : 0}
          label="Today"
          primary={total > 0 ? `${percent}%` : '—'}
          secondary={total > 0 ? `${met}/${total}` : 'No trackers'}
          category="habits"
          size={96}
          stroke={8}
        />

        <div className="min-w-0 flex-1">
          <div className="grid grid-cols-2 gap-x-3 gap-y-2">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-[0.1em] text-slate">Streak</div>
              <div className="text-xl font-extrabold leading-tight tabular-nums text-cream">
                {currentStreak}
                <span className="ml-1 text-[11px] font-bold text-slate">
                  {currentStreak === 1 ? 'day' : 'days'}
                </span>
              </div>
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase tracking-[0.1em] text-slate">Longest</div>
              <div className="text-xl font-extrabold leading-tight tabular-nums text-cream">
                {longestStreak}
                <span className="ml-1 text-[11px] font-bold text-slate">
                  {longestStreak === 1 ? 'day' : 'days'}
                </span>
              </div>
            </div>
          </div>
          {savedLabel ? (
            <div className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-lime/25 bg-lime/[0.07] px-2.5 py-1">
              <span className="text-[11px] font-bold text-lime">{savedLabel}</span>
            </div>
          ) : null}
        </div>

        {goblin ? (
          <Link href={goblin.href} aria-label="Your pact" className="shrink-0">
            <Goblin size={52} mood={goblin.mood} style={goblin.style as GoblinStyle} />
          </Link>
        ) : null}
      </div>

      {/* Seven days, newest last. An empty square means nothing logged, which
          is information rather than a mark against the day. */}
      <div className="mt-4 grid grid-cols-7 gap-1.5 sm:mt-0 sm:w-[260px] sm:shrink-0">
        {week.map((day) => (
          <div
            key={day.date}
            title={`${day.label}: ${day.isFuture ? 'not yet' : `${day.percent}% complete`}`}
            className="flex flex-col items-center gap-1"
          >
            <span
              className={`text-[9px] font-bold uppercase ${day.isToday ? 'text-lime' : 'text-slate'}`}
            >
              {day.initial}
            </span>
            <span
              className={`h-7 w-full rounded-lg transition-colors ${
                day.isToday ? 'ring-1 ring-lime/40' : ''
              }`}
              style={{
                backgroundColor:
                  day.isFuture || day.level === 0
                    ? 'rgb(var(--c-hairline) / 0.07)'
                    : 'rgb(var(--c-lime))',
                opacity: day.isFuture || day.level === 0 ? 1 : 0.25 + day.level * 0.1875,
              }}
            />
          </div>
        ))}
      </div>
    </section>
  );
}
