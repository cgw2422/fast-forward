'use client';

import Link from 'next/link';
import { Goblin, type GoblinStyle } from '@/components/pacts/Goblin';
import { Icon } from '@/components/ui/Icon';

export type PactCardData = {
  id: string;
  name: string;
  goblinName: string;
  goblinStyle: string;
  mood: 'smug' | 'angry' | 'defeated';
  currentStreak: number;
  longestStreak: number;
  recordedToday: boolean;
  /** What a good day means here, so the card can offer the right buttons. */
  goalType: 'ABSTAIN' | 'REDUCE' | 'BUILD';
  /** Whether the streak counts days or weeks. */
  unitOfTime: 'day' | 'week';
  /** "15 of 30 minutes" — only where there is an amount to show. */
  todayLabel: string | null;
  /** The sentence describing the goal, in the person's own words. */
  goalSentence: string;
  /** One-tap amounts for a pact with something to count. */
  quickAdd: { amount: number; label: string }[];
  /** Money saved across every pact that tracks it, already formatted. */
  savedLabel: string | null;
  savedWeekLabel: string | null;
  /** Seven days of this pact, oldest first. */
  week: { date: string; initial: string; status: 'kept' | 'limit' | 'slip' | 'none' }[];
};

const DOT: Record<string, string> = {
  kept: 'rgb(var(--c-lime))',
  limit: 'rgb(var(--c-mint))',
  slip: 'rgb(var(--c-coral))',
  none: 'rgb(var(--c-hairline) / 0.08)',
};

/**
 * Everything about the pact in one place: the Goblin, both streaks, what the
 * promise has saved, and the week at a glance.
 *
 * It used to be split between the dashboard header and a tracker tile, which
 * meant two different streaks sitting on one screen looking like the same
 * number.
 */
export function GoblinCard({
  pact,
  onRecord,
  busy,
  collapsed,
}: {
  pact: PactCardData;
  /** null records a clear day; a number logs that amount. */
  onRecord: (amount: number | null) => void;
  busy: boolean;
  collapsed: boolean;
}) {
  // An abstinence pact has one honest button. Anything with an amount gets
  // the amounts themselves, because "Record" would be a guess.
  const counting = pact.goalType !== 'ABSTAIN' && pact.quickAdd.length > 0;
  return (
    <div>
      <div className="flex items-center gap-3">
        <Link href={`/pacts/${pact.id}`} className="shrink-0" aria-label={pact.goblinName}>
          <Goblin size={collapsed ? 34 : 46} mood={pact.mood} style={pact.goblinStyle as GoblinStyle} />
        </Link>

        <div className="min-w-0 flex-1">
          <Link href={`/pacts/${pact.id}`} className="block">
            <div className="truncate text-[13px] font-extrabold text-cream">{pact.name}</div>
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
              <span className="text-[11px] text-slate">
                <span className="text-[15px] font-extrabold tabular-nums text-cream">
                  {pact.currentStreak}
                </span>{' '}
                {pact.unitOfTime}
                {pact.currentStreak === 1 ? '' : 's'}
              </span>
              <span className="text-[11px] text-slate">
                best{' '}
                <span className="font-bold tabular-nums text-cream">{pact.longestStreak}</span>
              </span>
              {pact.savedLabel ? (
                <span className="text-[11px] font-bold text-lime">{pact.savedLabel} saved</span>
              ) : null}
            </div>
          </Link>
        </div>

        {counting ? (
          <div className="flex shrink-0 gap-1">
            {pact.quickAdd.slice(0, 2).map((option) => (
              <button
                key={option.amount}
                onClick={() => onRecord(option.amount)}
                disabled={busy}
                className="rounded-lg border border-lime/40 bg-lime/10 px-2.5 py-1.5 text-[11px] font-bold text-lime transition active:scale-[0.97] disabled:opacity-50"
              >
                {option.label}
              </button>
            ))}
          </div>
        ) : pact.recordedToday ? (
          <span
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-mint/30 bg-mint/10 text-mint"
            title="Today is recorded"
          >
            <Icon name="check" size={16} />
          </span>
        ) : (
          <button
            onClick={() => onRecord(null)}
            disabled={busy}
            className="shrink-0 rounded-lg border border-lime bg-lime px-3 py-1.5 text-[11px] font-bold text-midnight transition active:scale-[0.97] disabled:opacity-50"
          >
            Record
          </button>
        )}
      </div>

      {!collapsed ? (
        <>
          <p className="mt-1.5 text-[10px] text-slate">
            {pact.todayLabel ?? pact.goalSentence}
          </p>
          <div className="mt-2 grid grid-cols-7 gap-1">
            {pact.week.map((day) => (
              <div key={day.date} className="flex flex-col items-center gap-0.5">
                <span className="text-[8px] font-bold uppercase text-slate">{day.initial}</span>
                <span
                  className="h-3.5 w-full rounded"
                  style={{ backgroundColor: DOT[day.status] }}
                  title={`${day.date}: ${
                    day.status === 'none' ? 'nothing recorded' : day.status
                  }`}
                />
              </div>
            ))}
          </div>
          {pact.savedWeekLabel ? (
            <p className="mt-2 text-[10px] text-slate">{pact.savedWeekLabel} saved this week.</p>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
