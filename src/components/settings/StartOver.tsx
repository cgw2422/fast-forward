'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useToast } from '@/components/ui/Toast';
import { Sheet } from '@/components/ui/Sheet';

const WILL_GO = [
  'Weight history, starting weight and goal weight',
  'Food logs, saved foods, meals and recipes',
  'Water, electrolytes and fasting history',
  'Progress photos and the image files behind them',
  'Body measurements, blood pressure, glucose, ketones and sleep',
  'Walks, steps, rucks and workouts',
  'Habits and every completion',
  'Pacts, goblins, streaks, savings and milestones',
  'Daily check-ins and journal entries',
  'Achievements and your timeline',
  'Personal goals, tracking preferences and dashboard layout',
  'Updates you posted, and the reactions and comments on them',
];

const WILL_STAY = [
  'Your account and password',
  'Your display name and profile picture',
  'Your permissions, including administrator',
  'Everyone you are connected to, in both directions',
  'Your challenge membership, unless you choose to leave',
];

export function StartOver({ inChallenge }: { inChallenge: boolean }) {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [stage, setStage] = useState<1 | 2>(1);
  const [confirmText, setConfirmText] = useState('');
  const [password, setPassword] = useState('');
  const [leaveChallenges, setLeaveChallenges] = useState(false);
  const [busy, setBusy] = useState(false);

  async function reset() {
    setBusy(true);
    const response = await fetch('/api/reset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ confirm: confirmText, password, leaveChallenges }),
    });
    setBusy(false);
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      toast(data?.error ?? 'Could not reset', 'error');
      return;
    }
    // Straight back to the beginning, like a brand-new account.
    window.location.href = '/welcome';
  }

  return (
    <div className="animate-fade-up space-y-4 pb-8 pt-2">
      <section className="ff-card">
        <div className="ff-label">Run setup again</div>
        <p className="mt-1.5 text-[13px] leading-relaxed text-slate">
          Walk through the whole setup wizard again — goals, calorie target, what you track, daily
          habits, pacts, reminders and your dashboard. Nothing you have logged is touched.
        </p>
        <Link href="/welcome?again=1" className="ff-btn-primary mt-3 w-full py-3.5">
          Restart setup
        </Link>
      </section>

      <section className="ff-card border-coral/25">
        <div className="ff-label text-coral">Reset all my data</div>
        <p className="mt-1.5 text-[13px] leading-relaxed text-cream/90">
          Start completely fresh. Everything you have tracked is permanently deleted and the app
          greets you as if it were your first day. This cannot be undone.
        </p>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="rounded-2xl border border-coral/20 bg-coral/[0.05] p-3">
            <div className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-coral">
              Deleted
            </div>
            <ul className="space-y-1 text-[12px] leading-snug text-cream/85">
              {WILL_GO.map((item) => (
                <li key={item}>· {item}</li>
              ))}
            </ul>
          </div>
          <div className="rounded-2xl border border-mint/20 bg-mint/[0.05] p-3">
            <div className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-mint">Kept</div>
            <ul className="space-y-1 text-[12px] leading-snug text-cream/85">
              {WILL_STAY.map((item) => (
                <li key={item}>· {item}</li>
              ))}
            </ul>
          </div>
        </div>

        <a href="/api/export" download className="ff-btn-secondary mt-4 w-full py-3.5">
          Download everything first
        </a>
        <p className="mt-2 text-[11px] leading-relaxed text-slate">
          Anything you already downloaded or shared outside Fast Forward stays where it is — we
          cannot reach into someone else&apos;s phone and take it back.
        </p>

        <button
          type="button"
          onClick={() => {
            setStage(1);
            setConfirmText('');
            setPassword('');
            setOpen(true);
          }}
          className="ff-btn-danger mt-3 w-full py-3.5"
        >
          Reset all my data
        </button>
      </section>

      <Sheet open={open} onClose={() => setOpen(false)} title="Reset everything">
        {stage === 1 ? (
          <div className="space-y-4">
            <p className="text-sm leading-relaxed text-cream/90">
              This deletes every entry, photo, streak and milestone on your account. Your login,
              your name, your picture and the people you are connected to all stay.
            </p>
            {inChallenge ? (
              <label className="flex items-start gap-3 rounded-2xl border border-hairline/[0.1] bg-surface p-3.5">
                <input
                  type="checkbox"
                  className="mt-0.5 h-5 w-5 accent-coral"
                  checked={leaveChallenges}
                  onChange={(e) => setLeaveChallenges(e.target.checked)}
                />
                <span className="text-[13px] leading-snug text-cream">
                  Also leave my challenges
                  <span className="mt-0.5 block text-[11px] text-slate">
                    Off by default — you stay in, just with a clean slate.
                  </span>
                </span>
              </label>
            ) : null}
            <input
              className="ff-input"
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              placeholder="Type RESET"
              aria-label="Type RESET to confirm"
            />
            <input
              className="ff-input"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Your password"
              aria-label="Password"
            />
            <button
              type="button"
              disabled={confirmText !== 'RESET' || password.length === 0}
              onClick={() => setStage(2)}
              className="ff-btn-danger w-full py-3.5"
            >
              Continue
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-[15px] font-semibold leading-relaxed text-cream">
              Last check. Everything you have tracked will be gone the moment you tap this.
            </p>
            <p className="text-[13px] leading-relaxed text-slate">
              There is no undo and no copy kept on our side. If you want one, close this and
              download your export first.
            </p>
            <button type="button" disabled={busy} onClick={reset} className="ff-btn-danger w-full py-4">
              {busy ? 'Resetting…' : 'Yes, erase everything'}
            </button>
            <button
              type="button"
              onClick={() => setStage(1)}
              className="ff-btn-ghost w-full py-2 text-xs"
            >
              Go back
            </button>
          </div>
        )}
      </Sheet>
    </div>
  );
}
