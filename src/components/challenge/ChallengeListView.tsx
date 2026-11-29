'use client';

import Link from 'next/link';
import { ProgressBar } from '@/components/ui/ProgressRing';

type Row = {
  id: string;
  name: string;
  status: string;
  paused: boolean;
  left: boolean;
  participantCount: number;
  range: string;
  totalDays: number;
  dayNumber: number;
  daysRemaining: number;
  progress: number;
  hasStarted: boolean;
  hasEnded: boolean;
};

export function ChallengeListView({ challenges }: { challenges: Row[] }) {
  const active = challenges.filter((c) => c.status === 'ACTIVE' && !c.left);
  const past = challenges.filter((c) => c.status !== 'ACTIVE' || c.left);

  return (
    <div className="animate-fade-up space-y-3 pt-2 pb-4">
      {challenges.length === 0 ? (
        <div className="ff-card py-10 text-center">
          <div className="text-3xl">🏁</div>
          <p className="mx-auto mt-3 max-w-[18rem] text-sm text-slate">
            No challenges yet. A challenge is a shared window with its own goals — your personal tracking
            carries on regardless.
          </p>
          <Link href="/challenges/new" className="ff-btn-primary mt-4 inline-block px-5 py-2.5">
            Create one
          </Link>
        </div>
      ) : null}

      {active.map((c) => (
        <Link key={c.id} href={`/challenges/${c.id}`} className="ff-card ff-pressable block">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="ff-label text-lime">
                {c.hasEnded ? 'Finished' : c.hasStarted ? `Day ${c.dayNumber} of ${c.totalDays}` : 'Starts soon'}
              </div>
              <h2 className="mt-1 truncate text-lg font-extrabold text-cream">{c.name}</h2>
              <p className="text-xs text-slate">{c.range}</p>
            </div>
            {c.paused ? (
              <span className="shrink-0 rounded-full bg-white/[0.06] px-2 py-0.5 text-[9px] font-bold text-slate">
                PAUSED
              </span>
            ) : null}
          </div>
          <ProgressBar value={c.progress} className="mt-3" />
          <p className="mt-2 text-xs text-slate">
            {c.hasEnded
              ? 'Complete'
              : c.hasStarted
                ? `${c.daysRemaining} days remaining`
                : 'Not started yet'}{' '}
            · {c.participantCount} participant{c.participantCount === 1 ? '' : 's'}
          </p>
        </Link>
      ))}

      {past.length > 0 ? (
        <>
          <h2 className="ff-label mt-6 px-1">Past challenges</h2>
          {past.map((c) => (
            <Link key={c.id} href={`/challenges/${c.id}`} className="ff-card ff-pressable block opacity-70">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-sm font-bold text-cream">{c.name}</span>
                <span className="text-[11px] text-slate">{c.range}</span>
              </div>
            </Link>
          ))}
        </>
      ) : null}
    </div>
  );
}
