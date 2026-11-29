'use client';

import { StatRing } from '@/components/charts';

export type WeekDay = {
  date: string;
  /** Single letter for the column header. */
  initial: string;
  label: string;
  percent: number;
  level: number;
  isToday: boolean;
};

/**
 * How much of today is done, and the week so far.
 *
 * Deliberately narrow: streaks, savings and the Goblin all live on the pact
 * card now, so nothing here repeats what is shown further down.
 */
export function DayHero({
  percent,
  met,
  total,
  basis,
  week,
}: {
  percent: number;
  met: number;
  total: number;
  /** Whether the figure came from the vote list or from the trackers. */
  basis: 'votes' | 'trackers' | 'none';
  week: WeekDay[];
}) {
  const unit = basis === 'votes' ? (total === 1 ? 'vote' : 'votes') : 'trackers';

  return (
    <section className="ff-card flex items-center gap-3 !p-3">
      <StatRing
        value={total > 0 ? percent / 100 : 0}
        label=""
        primary={total > 0 ? `${percent}%` : '—'}
        secondary={total > 0 ? `${met}/${total}` : null}
        category="habits"
        size={74}
        stroke={7}
      />

      <div className="min-w-0 flex-1 sm:flex sm:items-center sm:gap-4">
        <div className="text-[11px] font-bold text-cream sm:flex-1">
          {total === 0
            ? 'Nothing to tick off today'
            : met === total
              ? `All ${total} ${unit} done`
              : `${met} of ${total} ${unit}`}
        </div>

        {/* Seven days, newest last. An empty square means nothing recorded,
            which is information rather than a mark against the day. */}
        <div className="mt-2 grid grid-cols-7 gap-1 sm:mt-0 sm:w-[240px] sm:shrink-0">
          {week.map((day) => (
            <div
              key={day.date}
              title={`${day.label}: ${day.percent}% complete`}
              className="flex flex-col items-center gap-0.5"
            >
              <span
                className={`text-[8px] font-bold uppercase ${day.isToday ? 'text-lime' : 'text-slate'}`}
              >
                {day.initial}
              </span>
              <span
                className={`h-4 w-full rounded ${day.isToday ? 'ring-1 ring-lime/50' : ''}`}
                style={{
                  backgroundColor:
                    day.level === 0 ? 'rgb(var(--c-hairline) / 0.08)' : 'rgb(var(--c-lime))',
                  opacity: day.level === 0 ? 1 : 0.3 + day.level * 0.175,
                }}
              />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
