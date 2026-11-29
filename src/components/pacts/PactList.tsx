'use client';

import Link from 'next/link';
import { Goblin, type GoblinMood, type GoblinStyle } from './Goblin';
import { Card, EmptyState } from '@/components/ui/Card';

export type PactRow = {
  id: string;
  name: string;
  goblinName: string;
  goblinStyle: string;
  status: string;
  mood: GoblinMood;
  currentStreak: number;
  longestStreak: number;
  savedTotal: number;
  itemsAvoided: number;
  trackMoney: boolean;
  milestones: number;
  recordedToday: boolean;
  /** "Up to 30 minutes a day", in this pact's own words. */
  goalSentence: string;
  /** Whether the streak counts days or weeks. */
  unitOfTime: 'day' | 'week';
  /** Today so far, where there is an amount worth showing. */
  todayLabel: string | null;
};

const money = (value: number) =>
  value.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 });

export function PactList({
  pacts,
  combined,
}: {
  pacts: PactRow[];
  combined: { savedTotal: number; itemsAvoided: number; overlapping: boolean };
}) {
  const active = pacts.filter((p) => p.status === 'ACTIVE');
  const past = pacts.filter((p) => p.status !== 'ACTIVE');

  return (
    <div className="animate-fade-up space-y-3 pt-2 pb-4">
      {active.length > 0 && combined.savedTotal > 0 ? (
        <div className="ff-card border-lime/25 bg-lime/[0.06] text-center">
          <div className="ff-label text-lime">Estimated saved so far</div>
          <div className="mt-1 text-5xl font-extrabold tracking-tight tabular-nums text-cream">
            {money(combined.savedTotal)}
          </div>
          <p className="mt-1 text-[12px] text-slate">
            Counted from the days you recorded, across the pacts you gave a price.
          </p>
          {combined.overlapping ? (
            <p className="mt-2 text-[11px] leading-relaxed text-slate">
              Two of your pacts cover the same habit, so the overlap is counted once rather than
              twice.
            </p>
          ) : null}
        </div>
      ) : null}

      {pacts.length === 0 ? (
        <EmptyState
          icon="👾"
          message="No pacts yet. Pick a habit you want to beat and give it a face."
          action={
            <Link href="/pacts/new" className="ff-btn-primary px-5 py-2.5 text-xs">
              Choose your goblin
            </Link>
          }
        />
      ) : null}

      {active.map((pact) => (
        <Card key={pact.id} href={`/pacts/${pact.id}`} className="flex items-center gap-3">
          <Goblin size={56} mood={pact.mood} style={pact.goblinStyle as GoblinStyle} />
          <div className="min-w-0 flex-1">
            <div className="ff-label text-lime">{pact.name}</div>
            <div className="text-2xl font-extrabold tabular-nums text-cream">
              {pact.currentStreak}
              <span className="ml-1 text-sm font-bold text-slate">
                {pact.unitOfTime}
                {pact.currentStreak === 1 ? '' : 's'}
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-slate">
              {pact.todayLabel ?? pact.goalSentence}
            </p>
            <p className="text-[11px] text-slate">
              Best {pact.longestStreak} · {pact.milestones} milestone{pact.milestones === 1 ? '' : 's'}
              {pact.trackMoney && pact.savedTotal > 0 ? ` · ${money(pact.savedTotal)} saved` : ''}
            </p>
          </div>
          {!pact.recordedToday ? (
            <span className="shrink-0 rounded-full bg-lime/15 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-lime">
              Log today
            </span>
          ) : null}
        </Card>
      ))}

      {past.length > 0 ? (
        <>
          <h2 className="ff-label mt-6 px-1">Paused, archived and finished</h2>
          {past.map((pact) => (
            <Card key={pact.id} href={`/pacts/${pact.id}`} className="flex items-center gap-3 opacity-75">
              <Goblin size={40} mood="defeated" style={pact.goblinStyle as GoblinStyle} />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-bold text-cream">{pact.name}</div>
                <p className="text-[11px] text-slate">
                  {pact.status.toLowerCase()} · best {pact.longestStreak} {pact.unitOfTime}
                  {pact.longestStreak === 1 ? '' : 's'} ·{' '}
                  {pact.milestones} milestone{pact.milestones === 1 ? '' : 's'} kept
                </p>
              </div>
            </Card>
          ))}
        </>
      ) : null}

      {pacts.length > 0 ? (
        <Link href="/pacts/new" className="ff-btn-secondary w-full py-3.5">
          + Another pact
        </Link>
      ) : null}
    </div>
  );
}
