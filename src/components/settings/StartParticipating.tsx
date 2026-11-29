'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useToast } from '@/components/ui/Toast';

/**
 * For a supporter who decides they want to track something themselves.
 *
 * The two roles are separate capabilities, so this adds one without touching
 * the other: they keep supporting whoever they support, keep every message
 * they have sent, and simply gain their own private tracking.
 */
export function StartParticipating() {
  const router = useRouter();
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);

  async function start() {
    setBusy(true);
    const response = await fetch('/api/account/participate', { method: 'POST' });
    setBusy(false);
    if (!response.ok) {
      toast('Could not do that just now', 'error');
      return;
    }
    toast('Your own tracking is on');
    router.push('/welcome');
    router.refresh();
  }

  return (
    <section className="ff-card mb-5 border-lime/30 bg-lime/[0.06]">
      <div className="ff-label text-lime">Want to track too?</div>
      <p className="mt-1.5 text-[13px] leading-relaxed text-cream">
        You can start your own tracking whenever you like, without a new account. Everyone you
        support stays exactly as they are, and so does everything you have sent them.
      </p>
      <button
        type="button"
        disabled={busy}
        onClick={start}
        className="ff-btn-primary mt-3 w-full py-3.5"
      >
        {busy ? 'Setting up…' : 'Start tracking as well'}
      </button>
      <p className="mt-2 text-[11px] leading-relaxed text-slate">
        Your own figures are private to you. Nobody you support sees them unless you choose to
        share, and your weight, photos, food, vitals and journal are never shareable at all.
      </p>
    </section>
  );
}
