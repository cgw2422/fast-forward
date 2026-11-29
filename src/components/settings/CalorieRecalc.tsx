'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useToast } from '@/components/ui/Toast';

/**
 * The app never lowers a calorie target on its own. When weight has moved far
 * enough that the old estimate no longer matches the body it was calculated
 * for, it offers — and waits.
 */
export function CalorieRecalc({
  currentGoal,
  suggested,
  reason,
}: {
  currentGoal: number;
  suggested: number;
  reason: string;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  if (dismissed) return null;

  async function accept() {
    setBusy(true);
    const response = await fetch('/api/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ section: 'preferences', dailyCalorieGoal: suggested }),
    });
    setBusy(false);
    if (!response.ok) {
      toast('Could not update', 'error');
      return;
    }
    toast('Target updated');
    router.refresh();
  }

  return (
    <div className="ff-card border-electric/25 bg-electric/[0.06]">
      <div className="ff-label text-electric">Recalculate your target?</div>
      <p className="mt-1.5 text-[13px] leading-relaxed text-cream/90">{reason}</p>
      <p className="mt-2 text-[13px] text-cream">
        <span className="font-bold">{currentGoal}</span> →{' '}
        <span className="font-bold text-lime">{suggested}</span> calories a day.
      </p>
      <div className="mt-3 flex gap-2">
        <button type="button" disabled={busy} onClick={accept} className="ff-btn-primary flex-1 py-2.5 text-xs">
          Update it
        </button>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          className="ff-btn-secondary flex-1 py-2.5 text-xs"
        >
          Keep {currentGoal}
        </button>
      </div>
    </div>
  );
}
