'use client';

import Link from 'next/link';
import { StatRing } from '@/components/charts';
import { Goblin, type GoblinStyle } from '@/components/pacts/Goblin';
import { Icon } from '@/components/ui/Icon';

export type WeekDay = {
  date: string;
  /** Single letter for the column header. */
  initial: string;
  label: string;
  percent: number;
  level: number;
  isToday: boolean;
  /** Whether the day is over, so an empty square can mean two things. */
  isPast: boolean;
};

export type HeroChallenge = {
  name: string;
  day: number;
  totalDays: number;
  daysRemaining: number;
};

export type HeroPact = {
  id: string;
  name: string;
  goblinName: string;
  goblinStyle: string;
  mood: 'smug' | 'angry' | 'defeated';
  currentStreak: number;
  unitOfTime: 'day' | 'week';
  recordedToday: boolean;
  /** "15 of 30 minutes today", or the goal when nothing is logged yet. */
  statusLine: string;
  /** One-tap amounts, already worded. Empty for an abstinence pact. */
  quickAdd: { amount: number; label: string }[];
};

/**
 * The top of the day, as one thing.
 *
 * It used to be three cards that each repeated a little of the others: a
 * completion ring, a challenge counter, and the pact with its own header,
 * its own week strip and its own streak. They are one card now, in the order
 * a person actually asks: how is today going, where am I in the challenge,
 * and what about the promise I made.
 */
export function DayHero({
  percent,
  met,
  total,
  basis,
  week,
  challenge,
  pact,
  onRecord,
  busy = false,
}: {
  percent: number;
  met: number;
  total: number;
  /** Whether the figure came from the vote list or from the trackers. */
  basis: 'votes' | 'trackers' | 'none';
  week: WeekDay[];
  challenge: HeroChallenge | null;
  pact: HeroPact | null;
  /** null records a clear day; a number logs that amount. */
  onRecord?: (amount: number | null) => void;
  busy?: boolean;
}) {
  const unit = basis === 'votes' ? (total === 1 ? 'vote' : 'votes') : 'trackers';

  return (
    <section className="ff-card !p-3">
      {/* ------------------------------------------------ today, and the week */}
      <div className="flex items-center gap-3">
        <StatRing
          value={total > 0 ? percent / 100 : 0}
          label=""
          primary={total > 0 ? `${percent}%` : '—'}
          secondary={total > 0 ? `${met}/${total}` : null}
          category="habits"
          size={68}
          stroke={7}
        />

        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-2">
            <span className="min-w-0 flex-1 truncate text-[12px] font-bold text-cream">
              {total === 0
                ? 'Nothing to tick off today'
                : met === total
                  ? `All ${total} ${unit} done`
                  : `${met} of ${total} ${unit}`}
            </span>
            {challenge ? (
              <Link
                href="/challenges"
                className="shrink-0 rounded-full bg-lime/12 px-2 py-0.5 text-[10px] font-black uppercase tracking-wide text-lime"
              >
                Day {challenge.day}/{challenge.totalDays}
              </Link>
            ) : null}
          </div>

          {/* Seven days, newest last. An empty square on a finished day means
              nothing was recorded; today's is simply not finished yet. */}
          <div className="mt-2 grid grid-cols-7 gap-1">
            {week.map((day) => (
              <div
                key={day.date}
                title={`${day.label}: ${
                  day.level === 0 && day.isPast
                    ? 'nothing recorded'
                    : day.isToday
                      ? `${day.percent}% so far`
                      : `${day.percent}% complete`
                }`}
                className="flex flex-col items-center gap-0.5"
              >
                <span
                  className={`text-[8px] font-bold uppercase ${
                    day.isToday ? 'text-lime' : 'text-slate'
                  }`}
                >
                  {day.initial}
                </span>
                <span
                  className={`h-3.5 w-full rounded ${
                    day.isToday ? 'ring-1 ring-lime/50' : ''
                  } ${day.level === 0 && day.isPast ? 'border border-dashed border-hairline/25' : ''}`}
                  style={{
                    backgroundColor:
                      day.level === 0 ? 'rgb(var(--c-hairline) / 0.06)' : 'rgb(var(--c-lime))',
                    opacity: day.level === 0 ? 1 : 0.3 + day.level * 0.175,
                  }}
                />
              </div>
            ))}
          </div>
        </div>
      </div>

      {challenge && challenge.totalDays > 0 ? (
        <div className="mt-2.5 h-1 w-full overflow-hidden rounded-full bg-hairline/[0.1]">
          <div
            className="h-full rounded-full bg-lime/70 transition-[width] duration-700"
            style={{ width: `${Math.min(100, (challenge.day / challenge.totalDays) * 100)}%` }}
          />
        </div>
      ) : null}

      {/* ------------------------------------------------------------- the pact */}
      {pact ? (
        <div className="mt-3 border-t border-hairline/[0.08] pt-3">
          <div className="flex items-center gap-3">
            <Link href={`/pacts/${pact.id}`} aria-label={pact.goblinName} className="shrink-0">
              <Goblin size={42} mood={pact.mood} style={pact.goblinStyle as GoblinStyle} />
            </Link>

            <Link href={`/pacts/${pact.id}`} className="min-w-0 flex-1">
              <span className="block truncate text-[10px] font-black uppercase tracking-wide text-coral">
                {pact.goblinName}
              </span>
              <span className="block text-[19px] font-black leading-none tabular-nums text-cream">
                {pact.currentStreak}
                <span className="ml-1 text-[11px] font-bold text-slate">
                  {pact.unitOfTime}
                  {pact.currentStreak === 1 ? '' : 's'} running
                </span>
              </span>
              <span className="mt-0.5 block truncate text-[11px] text-slate">{pact.statusLine}</span>
            </Link>

            {pact.quickAdd.length > 0 ? (
              <div className="flex shrink-0 gap-1">
                {pact.quickAdd.slice(0, 2).map((option) => (
                  <button
                    key={option.amount}
                    disabled={busy}
                    onClick={() => onRecord?.(option.amount)}
                    className="rounded-lg border border-lime/40 bg-lime/10 px-2 py-2 text-[11px] font-bold tabular-nums text-lime transition active:scale-[0.97] disabled:opacity-50"
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            ) : pact.recordedToday ? (
              <span
                className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-mint/30 bg-mint/10 text-mint"
                title="Recorded today"
              >
                <Icon name="check" size={16} />
              </span>
            ) : (
              <button
                disabled={busy}
                onClick={() => onRecord?.(null)}
                className="shrink-0 rounded-lg border border-lime bg-lime px-3 py-2 text-[11px] font-bold text-midnight transition active:scale-[0.97] disabled:opacity-50"
              >
                Record
              </button>
            )}
          </div>
        </div>
      ) : (
        <Link
          href="/pacts/new"
          className="mt-3 flex items-center gap-2 border-t border-hairline/[0.08] pt-3"
        >
          <span className="text-lg">👾</span>
          <span className="min-w-0 flex-1">
            <span className="block text-[12px] font-bold text-cream">Pick a goblin to beat</span>
            <span className="block text-[11px] text-slate">Anything you can measure</span>
          </span>
          <Icon name="chevronRight" size={14} className="text-slate" />
        </Link>
      )}
    </section>
  );
}
