'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useToast } from '@/components/ui/Toast';

export function NewChallengeForm({
  defaultStart,
  defaultEnd,
}: {
  defaultStart: string;
  defaultEnd: string;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [form, setForm] = useState({
    name: '90-Day Challenge',
    description: '',
    startDate: defaultStart,
    endDate: defaultEnd,
    calorieGoal: '1600',
  });
  const [busy, setBusy] = useState(false);

  const dayCount = (() => {
    const a = new Date(`${form.startDate}T00:00:00Z`).getTime();
    const b = new Date(`${form.endDate}T00:00:00Z`).getTime();
    if (Number.isNaN(a) || Number.isNaN(b) || b < a) return null;
    return Math.round((b - a) / 86_400_000) + 1;
  })();

  function setPreset(days: number) {
    const start = new Date(`${form.startDate}T00:00:00Z`);
    const end = new Date(start.getTime() + (days - 1) * 86_400_000);
    setForm({ ...form, endDate: end.toISOString().slice(0, 10) });
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!form.name.trim()) {
      toast('Give the challenge a name', 'error');
      return;
    }
    setBusy(true);
    const response = await fetch('/api/challenges', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'create',
        name: form.name.trim(),
        description: form.description || null,
        startDate: form.startDate,
        endDate: form.endDate,
        calorieGoal: form.calorieGoal ? Number(form.calorieGoal) : undefined,
      }),
    });
    const data = await response.json().catch(() => ({}));
    setBusy(false);
    if (!response.ok) {
      toast(data.error ?? 'Could not create', 'error');
      return;
    }
    toast('Challenge created');
    router.push(`/challenges/${data.challengeId}`);
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="animate-fade-up space-y-3 pt-2 pb-4">
      <div className="ff-card space-y-3">
        <div>
          <label className="ff-label mb-1.5 block">Name</label>
          <input
            className="ff-input"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
        </div>
        <div>
          <label className="ff-label mb-1.5 block">Description</label>
          <textarea
            className="ff-input min-h-[4.5rem] resize-none"
            placeholder="What are you all doing, and why?"
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
          />
        </div>
      </div>

      <div className="ff-card space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="ff-label mb-1.5 block">Starts</label>
            <input
              className="ff-input"
              type="date"
              value={form.startDate}
              onChange={(e) => setForm({ ...form, startDate: e.target.value })}
            />
          </div>
          <div>
            <label className="ff-label mb-1.5 block">Ends</label>
            <input
              className="ff-input"
              type="date"
              value={form.endDate}
              onChange={(e) => setForm({ ...form, endDate: e.target.value })}
            />
          </div>
        </div>
        <div className="flex gap-2">
          {[30, 60, 90].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setPreset(d)}
              className="ff-btn-secondary flex-1 py-2 text-xs"
            >
              {d} days
            </button>
          ))}
        </div>
        {dayCount ? (
          <p className="text-xs font-semibold text-lime">{dayCount} days</p>
        ) : (
          <p className="text-xs font-semibold text-coral">End date must be on or after the start date.</p>
        )}
      </div>

      <div className="ff-card">
        <label className="ff-label mb-1.5 block">Your daily calorie goal</label>
        <input
          className="ff-input text-xl font-extrabold"
          type="number"
          inputMode="numeric"
          value={form.calorieGoal}
          onChange={(e) => setForm({ ...form, calorieGoal: e.target.value })}
        />
        <p className="mt-2 text-[11px] text-slate">
          Each participant sets their own goal — this one is just yours. You can change it any time, and
          pause it without leaving the challenge.
        </p>
      </div>

      <button disabled={busy || !dayCount} type="submit" className="ff-btn-primary w-full py-4 text-base">
        Create challenge
      </button>
    </form>
  );
}
