'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Goblin, type GoblinMood, type GoblinStyle } from './Goblin';
import { ProgressBar } from '@/components/ui/ProgressRing';
import { Sheet } from '@/components/ui/Sheet';
import { useToast } from '@/components/ui/Toast';

export type DashboardPact = {
  id: string;
  name: string;
  goblinName: string;
  goblinStyle: string;
  motivation: string | null;
  reasons: string[];
  mode: 'ELIMINATE' | 'REDUCE';
  status: string;
  trackMoney: boolean;
  limitLabel: string | null;
  shareWithSupporters: boolean;
};

export type DashboardData = {
  currentStreak: number;
  longestStreak: number;
  successfulDays: number;
  daysSinceStart: number;
  savedTotal: number;
  savedToday: number;
  savedThisWeek: number;
  savedThisMonth: number;
  itemsAvoided: number;
  daysRecorded: number;
  projection: { perDay: number; days30: number; days60: number; days90: number; perYear: number };
  goblin: { name: string; mood: GoblinMood; blurb: string; level: number };
  unlockedGoblins: { name: string; mood: GoblinMood; atDays: number; level: number }[];
  next: { label: string; current: number; remaining: number; fraction: number; kind: string } | null;
  milestones: { id: string; key: string; label: string; message: string; when: string }[];
  calendar: { date: string; status: string | null; label: string }[];
  recordedToday: boolean;
};

const money = (value: number) =>
  value.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 });

export function PactDashboard({ pact, data }: { pact: DashboardPact; data: DashboardData }) {
  const router = useRouter();
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const [slipOpen, setSlipOpen] = useState(false);
  const [amount, setAmount] = useState('1');
  const [note, setNote] = useState('');
  const [celebrating, setCelebrating] = useState<{ label: string; message: string } | null>(null);

  async function post(body: Record<string, unknown>, success?: string) {
    setBusy(true);
    const response = await fetch('/api/pacts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...body, id: pact.id }),
    });
    setBusy(false);
    const data_ = await response.json().catch(() => ({}));
    if (!response.ok) {
      toast(data_?.error ?? 'Could not save that', 'error');
      return null;
    }
    if (success) toast(success);
    router.refresh();
    return data_;
  }

  async function markKept() {
    const result = await post({ action: 'record_day', itemsConsumed: 0 }, 'Day logged');
    const earned = result?.milestones?.[0];
    if (earned) setCelebrating(earned);
  }

  async function recordSetback() {
    const result = await post(
      { action: 'record_day', itemsConsumed: Number(amount) || 1, note: note || null },
      'Recorded. Tomorrow is day one again.'
    );
    if (result) {
      setSlipOpen(false);
      setNote('');
      setAmount('1');
    }
  }

  return (
    <div className="animate-fade-up space-y-3 pt-2 pb-4">
      {/* ------------------------------------------------- goblin + streak */}
      <div className="ff-card flex items-center gap-4">
        <Goblin size={86} mood={data.goblin.mood} style={pact.goblinStyle as GoblinStyle} />
        <div className="min-w-0 flex-1">
          <div className="ff-label text-lime">{pact.goblinName}</div>
          <div className="text-[2.6rem] font-black leading-none tracking-tight tabular-nums text-cream">
            {data.currentStreak}
          </div>
          <p className="text-sm font-semibold text-slate">
            day{data.currentStreak === 1 ? '' : 's'} running
          </p>
          <p className="mt-1 text-[12px] leading-snug text-cream/80">{data.goblin.blurb}</p>
        </div>
      </div>

      {/* ------------------------------------------------------- check-in */}
      {pact.status === 'ACTIVE' ? (
        <div className="ff-card">
          <div className="ff-label mb-2">
            {data.recordedToday ? 'Today is recorded' : 'How did today go?'}
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={markKept}
              className="ff-btn-primary flex-1 py-3.5"
            >
              {pact.mode === 'ELIMINATE' ? 'Kept it' : 'Stayed under'}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => setSlipOpen(true)}
              className="ff-btn-secondary flex-1 py-3.5"
            >
              Had some
            </button>
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-slate">
            Only days you record count towards savings. A blank day is not held against you — it
            just is not counted either.
          </p>
        </div>
      ) : null}

      {/* -------------------------------------------------------- savings */}
      {pact.trackMoney ? (
        <div className="ff-card text-center">
          <div className="ff-label text-lime">Estimated saved</div>
          <div className="mt-1 text-5xl font-extrabold tracking-tight tabular-nums text-cream">
            {money(data.savedTotal)}
          </div>
          <p className="mt-1 text-[12px] text-slate">
            {Math.round(data.itemsAvoided).toLocaleString('en-US')} avoided over{' '}
            {data.daysRecorded} recorded day{data.daysRecorded === 1 ? '' : 's'}
          </p>
          <dl className="mt-4 grid grid-cols-3 gap-2 border-t border-hairline/[0.07] pt-3 text-center">
            {[
              ['Today', data.savedToday],
              ['This week', data.savedThisWeek],
              ['This month', data.savedThisMonth],
            ].map(([label, value]) => (
              <div key={label as string}>
                <dt className="text-[10px] font-bold uppercase tracking-wide text-slate">{label}</dt>
                <dd className="mt-0.5 text-sm font-bold tabular-nums text-cream">
                  {money(value as number)}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      ) : null}

      {pact.trackMoney && data.projection.perDay > 0 ? (
        <div className="ff-card">
          <div className="ff-label">If it holds — projected</div>
          <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1.5 text-[13px]">
            {[
              ['30 days', data.projection.days30],
              ['60 days', data.projection.days60],
              ['90 days', data.projection.days90],
              ['A year', data.projection.perYear],
            ].map(([label, value]) => (
              <div key={label as string} className="flex justify-between">
                <span className="text-slate">{label}</span>
                <span className="font-bold tabular-nums text-cream">{money(value as number)}</span>
              </div>
            ))}
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-slate">
            A forecast from your baseline, not money you have banked. The figure above is the real
            one.
          </p>
        </div>
      ) : null}

      {/* ------------------------------------------------------ the numbers */}
      <div className="grid grid-cols-2 gap-2">
        {[
          ['Longest run', `${data.longestStreak} days`],
          ['Days kept', String(data.successfulDays)],
          ['Since starting', `${data.daysSinceStart} days`],
          ['Milestones', String(data.milestones.length)],
        ].map(([label, value]) => (
          <div key={label} className="ff-card py-3">
            <div className="ff-label">{label}</div>
            <div className="mt-0.5 text-xl font-extrabold tabular-nums text-cream">{value}</div>
          </div>
        ))}
      </div>

      {/* -------------------------------------------------------- next up */}
      {data.next ? (
        <div className="ff-card">
          <div className="flex items-center justify-between">
            <div className="ff-label">Next milestone</div>
            <span className="text-[11px] font-bold text-slate">
              {data.next.kind === 'MONEY'
                ? `${money(data.next.remaining)} to go`
                : `${Math.ceil(data.next.remaining)} to go`}
            </span>
          </div>
          <div className="mt-1 text-sm font-bold text-cream">{data.next.label}</div>
          <ProgressBar value={data.next.fraction} color="#C7F43D" className="mt-2.5" />
        </div>
      ) : null}

      {/* ------------------------------------------------------ motivation */}
      {pact.motivation ? (
        <div className="ff-card border-lime/25 bg-lime/[0.05]">
          <div className="ff-label mb-1.5 text-lime">Why you started</div>
          <p className="text-[15px] font-semibold leading-relaxed text-cream">{pact.motivation}</p>
        </div>
      ) : null}

      {/* -------------------------------------------------------- calendar */}
      <div className="ff-card">
        <div className="ff-label mb-3">The last 8 weeks</div>
        <div className="grid grid-cols-7 gap-1.5">
          {data.calendar.map((day) => (
            <div
              key={day.date}
              title={`${day.label}: ${day.status ? day.status.toLowerCase().replace('_', ' ') : 'nothing recorded'}`}
              className={`aspect-square rounded-md ${
                day.status === 'CLEAN'
                  ? 'bg-lime'
                  : day.status === 'WITHIN_LIMIT'
                    ? 'bg-mint/70'
                    : day.status === 'SLIP'
                      ? 'bg-coral/60'
                      : 'bg-hairline/[0.07]'
              }`}
            />
          ))}
        </div>
        <div className="mt-3 flex flex-wrap gap-3 text-[10px] text-slate">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-lime" /> kept
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-mint/70" /> under the limit
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-coral/60" /> had some
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-hairline/[0.07]" /> not recorded
          </span>
        </div>
      </div>

      {/* ------------------------------------------------------ milestones */}
      {data.milestones.length > 0 ? (
        <div className="ff-card">
          <div className="ff-label mb-3">Earned, and kept</div>
          <ul className="space-y-2.5">
            {data.milestones.map((milestone) => (
              <li key={milestone.id} className="flex items-start gap-3">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-lime/12 text-base">
                  🏅
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-bold text-cream">{milestone.label}</div>
                  <p className="text-[11px] leading-snug text-slate">{milestone.message}</p>
                </div>
                <div className="shrink-0 text-right">
                  <div className="text-[10px] text-slate">{milestone.when}</div>
                  <Link
                    href={`/share?kind=pact_milestone&pact=${pact.id}&milestone=${milestone.key}`}
                    className="text-[10px] font-bold text-lime"
                  >
                    Share
                  </Link>
                </div>
              </li>
            ))}
          </ul>
          <p className="mt-3 border-t border-hairline/[0.07] pt-3 text-[11px] text-slate">
            A setback resets the streak, never these.
          </p>
        </div>
      ) : null}

      {/* -------------------------------------------------- goblin stages */}
      <div className="ff-card">
        <div className="ff-label mb-3">Your goblin so far</div>
        <div className="flex flex-wrap gap-3">
          {data.unlockedGoblins.map((stage) => (
            <div key={stage.level} className="text-center">
              <Goblin size={44} mood={stage.mood} style={pact.goblinStyle as GoblinStyle} />
              <div className="mt-1 text-[10px] font-bold text-cream">{stage.name}</div>
              <div className="text-[9px] text-slate">day {stage.atDays}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Link href={`/pacts/${pact.id}/edit`} className="ff-btn-secondary py-3">
          Edit pact
        </Link>
        <Link href={`/share?kind=pact&pact=${pact.id}`} className="ff-btn-secondary py-3">
          Share my win
        </Link>
      </div>

      {pact.status === 'ACTIVE' ? (
        <button
          type="button"
          disabled={busy}
          onClick={() => post({ action: 'set_status', status: 'PAUSED' }, 'Paused')}
          className="ff-btn-ghost w-full py-2 text-xs"
        >
          Pause this pact
        </button>
      ) : (
        <button
          type="button"
          disabled={busy}
          onClick={() => post({ action: 'set_status', status: 'ACTIVE' }, 'Back on')}
          className="ff-btn-secondary w-full py-3"
        >
          Restart this pact
        </button>
      )}

      {/* ----------------------------------------------------- slip sheet */}
      <Sheet open={slipOpen} onClose={() => setSlipOpen(false)} title="How many?">
        <div className="space-y-4">
          <p className="text-sm leading-relaxed text-cream/85">
            No lecture. Recording it honestly is what makes the rest of the numbers mean anything,
            and everything you have already earned stays exactly where it is.
          </p>
          <input
            className="ff-input"
            type="number"
            inputMode="decimal"
            min="0"
            aria-label="How many"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
          <textarea
            className="ff-input min-h-[4rem] resize-none"
            placeholder="What was going on? (optional)"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          <button type="button" disabled={busy} onClick={recordSetback} className="ff-btn-primary w-full py-3.5">
            Record it
          </button>
        </div>
      </Sheet>

      {/* -------------------------------------------------- celebration */}
      <Sheet open={celebrating !== null} onClose={() => setCelebrating(null)} title="Milestone">
        {celebrating ? (
          <div className="space-y-4 text-center">
            <div className="animate-pop-in text-5xl">🏅</div>
            <h3 className="text-xl font-extrabold tracking-tight text-cream">{celebrating.label}</h3>
            <p className="text-sm leading-relaxed text-slate">{celebrating.message}</p>
            <Link
              href={`/share?kind=pact&pact=${pact.id}`}
              className="ff-btn-primary w-full py-3.5"
              onClick={() => setCelebrating(null)}
            >
              Share this
            </Link>
            <button
              type="button"
              onClick={() => setCelebrating(null)}
              className="ff-btn-ghost w-full py-2 text-xs"
            >
              Later
            </button>
          </div>
        ) : null}
      </Sheet>
    </div>
  );
}
