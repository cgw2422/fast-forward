'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useToast } from '@/components/ui/Toast';

/**
 * An invitation link opened by somebody who already has an account.
 *
 * They do not need a second account and they do not repeat onboarding: the
 * code is redeemed against the account they are already signed in to.
 */
export function RedeemInvite({
  code,
  from,
  kind,
  grants,
}: {
  code: string;
  from: string;
  kind: 'PARTICIPANT' | 'SUPPORTER';
  grants: string[];
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);

  async function accept() {
    setBusy(true);
    const response = await fetch('/api/invitations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'accept', code }),
    });
    setBusy(false);
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      toast(data?.error ?? 'That invitation could not be used', 'error');
      return;
    }
    toast('Connected');
    router.push('/community');
    router.refresh();
  }

  return (
    <section className="ff-card border-lime/30 bg-lime/[0.06]">
      <div className="ff-label text-lime">An invitation from {from}</div>
      <p className="mt-1.5 text-[15px] font-semibold leading-relaxed text-cream">
        {kind === 'PARTICIPANT'
          ? `${from} invited you to track alongside them.`
          : `${from} invited you to follow their progress.`}
      </p>
      {grants.length > 0 ? (
        <p className="mt-2 text-[12px] leading-relaxed text-slate">
          You would see: {grants.join(', ')}. Never their weight, photos, food, vitals or journal.
        </p>
      ) : null}
      <p className="mt-2 text-[12px] leading-relaxed text-slate">
        You are already signed in, so accepting adds this to the account you have. Nothing is
        created again and nothing you have is changed.
      </p>
      <button
        type="button"
        disabled={busy}
        onClick={accept}
        className="ff-btn-primary mt-3 w-full py-3.5"
      >
        {busy ? 'Accepting…' : 'Accept invitation'}
      </button>
    </section>
  );
}
