'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useToast } from '@/components/ui/Toast';
import { Goblin, GOBLIN_STYLES, type GoblinStyle } from './Goblin';
import { projectSavings, type PactPeriod } from '@/lib/pact-math';

export type HabitPreset = {
  key: string;
  label: string;
  goblinName: string;
  goblinStyle: string;
  icon: string;
  costly: boolean;
};

export type PactDraft = {
  id?: string;
  name: string;
  habitKey: string;
  goblinName: string;
  goblinStyle: string;
  motivation: string;
  mode: 'ELIMINATE' | 'REDUCE';
  startDate: string;
  endDate: string;
  limitAmount: string;
  limitPeriod: PactPeriod;
  baselineAmount: string;
  baselinePeriod: PactPeriod;
  costPerItem: string;
  trackMoney: boolean;
  shareWithSupporters: boolean;
};

export function emptyDraft(today: string): PactDraft {
  return {
    name: '',
    habitKey: '',
    goblinName: '',
    goblinStyle: 'CUP',
    motivation: '',
    mode: 'ELIMINATE',
    startDate: today,
    endDate: '',
    limitAmount: '',
    limitPeriod: 'DAY',
    baselineAmount: '',
    baselinePeriod: 'DAY',
    costPerItem: '',
    trackMoney: false,
    shareWithSupporters: false,
  };
}

const money = (value: number) =>
  value.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

export function PactForm({
  presets,
  initial,
  mode,
}: {
  presets: HabitPreset[];
  initial: PactDraft;
  mode: 'create' | 'edit';
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [draft, setDraft] = useState(initial);
  const [busy, setBusy] = useState(false);

  const patch = (changes: Partial<PactDraft>) => setDraft((d) => ({ ...d, ...changes }));

  function choosePreset(preset: HabitPreset) {
    patch({
      habitKey: preset.key,
      name: preset.key === 'CUSTOM' ? draft.name : `No ${preset.label.toLowerCase()}`,
      goblinName: preset.goblinName,
      goblinStyle: preset.goblinStyle,
      trackMoney: preset.costly,
    });
  }

  const projection = projectSavings(
    Number(draft.baselineAmount) || 0,
    draft.baselinePeriod,
    Number(draft.costPerItem) || 0,
    draft.mode,
    Number(draft.limitAmount) || 0,
    draft.limitPeriod
  );

  async function save() {
    if (!draft.name.trim() || !draft.goblinName.trim()) {
      toast('Give it a name and name your goblin', 'error');
      return;
    }
    setBusy(true);
    const payload = {
      action: mode === 'create' ? 'create' : 'update',
      ...(draft.id ? { id: draft.id } : {}),
      name: draft.name.trim(),
      habitKey: draft.habitKey || 'CUSTOM',
      goblinName: draft.goblinName.trim(),
      goblinStyle: draft.goblinStyle,
      motivation: draft.motivation.trim() || null,
      mode: draft.mode,
      startDate: draft.startDate,
      endDate: draft.endDate || null,
      limitAmount: draft.mode === 'REDUCE' && draft.limitAmount ? Number(draft.limitAmount) : null,
      limitPeriod: draft.limitPeriod,
      baselineAmount: draft.baselineAmount ? Number(draft.baselineAmount) : null,
      baselinePeriod: draft.baselinePeriod,
      costPerItem: draft.trackMoney && draft.costPerItem ? Number(draft.costPerItem) : null,
      trackMoney: draft.trackMoney,
      shareWithSupporters: draft.shareWithSupporters,
    };
    const response = await fetch('/api/pacts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    setBusy(false);
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      toast(data?.error ?? 'Could not save that', 'error');
      return;
    }
    toast(mode === 'create' ? 'Pact created' : 'Saved');
    router.push(`/pacts/${data.pactId ?? draft.id}`);
    router.refresh();
  }

  return (
    <div className="animate-fade-up space-y-5 pt-2 pb-8">
      <section>
        <h2 className="ff-label mb-2">What do you want to conquer?</h2>
        <div className="grid grid-cols-2 gap-2">
          {presets.map((preset) => (
            <button
              key={preset.key}
              type="button"
              onClick={() => choosePreset(preset)}
              aria-pressed={draft.habitKey === preset.key}
              className={`flex items-center gap-2 rounded-2xl border p-3 text-left transition active:scale-[0.99] ${
                draft.habitKey === preset.key
                  ? 'border-lime bg-lime/[0.09]'
                  : 'border-hairline/[0.1] bg-surface'
              }`}
            >
              <span className="text-lg">{preset.icon}</span>
              <span className="min-w-0 text-[13px] font-bold text-cream">{preset.label}</span>
            </button>
          ))}
        </div>
      </section>

      {draft.habitKey ? (
        <>
          <section className="space-y-3">
            <h2 className="ff-label">Your goblin</h2>
            <div className="ff-card flex items-center gap-4">
              <Goblin size={72} style={draft.goblinStyle as GoblinStyle} mood="smug" />
              <div className="min-w-0 flex-1">
                <input
                  className="ff-input"
                  placeholder="Name your goblin"
                  aria-label="Goblin name"
                  value={draft.goblinName}
                  onChange={(e) => patch({ goblinName: e.target.value })}
                />
                <p className="mt-1.5 text-[11px] text-slate">
                  Giving it a name makes it something to beat rather than something you lack.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {GOBLIN_STYLES.map((style) => (
                <button
                  key={style.value}
                  type="button"
                  onClick={() => patch({ goblinStyle: style.value })}
                  aria-label={`Goblin style: ${style.label}`}
                  aria-pressed={draft.goblinStyle === style.value}
                  className={`rounded-xl border p-1.5 transition ${
                    draft.goblinStyle === style.value ? 'border-lime bg-lime/10' : 'border-hairline/[0.1]'
                  }`}
                >
                  <Goblin size={34} style={style.value} mood="smug" />
                </button>
              ))}
            </div>
          </section>

          <section className="space-y-3">
            <h2 className="ff-label">The pact</h2>
            <input
              className="ff-input"
              placeholder="Name your pact"
              aria-label="Pact name"
              value={draft.name}
              onChange={(e) => patch({ name: e.target.value })}
            />
            <textarea
              className="ff-input min-h-[5rem] resize-none"
              placeholder="Why does this matter to you? You will see this when a craving hits."
              aria-label="Your motivation"
              value={draft.motivation}
              onChange={(e) => patch({ motivation: e.target.value })}
            />
            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className="ff-label mb-1.5 block">Starts</span>
                <input
                  className="ff-input"
                  type="date"
                  value={draft.startDate}
                  onChange={(e) => patch({ startDate: e.target.value })}
                />
              </label>
              <label className="block">
                <span className="ff-label mb-1.5 block">Ends (optional)</span>
                <input
                  className="ff-input"
                  type="date"
                  value={draft.endDate}
                  onChange={(e) => patch({ endDate: e.target.value })}
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => patch({ mode: 'ELIMINATE' })}
                aria-pressed={draft.mode === 'ELIMINATE'}
                className={`rounded-2xl border p-3 text-left transition ${
                  draft.mode === 'ELIMINATE' ? 'border-lime bg-lime/[0.09]' : 'border-hairline/[0.1] bg-surface'
                }`}
              >
                <span className="block text-[14px] font-bold text-cream">Cut it out</span>
                <span className="block text-[11px] text-slate">None at all</span>
              </button>
              <button
                type="button"
                onClick={() => patch({ mode: 'REDUCE' })}
                aria-pressed={draft.mode === 'REDUCE'}
                className={`rounded-2xl border p-3 text-left transition ${
                  draft.mode === 'REDUCE' ? 'border-lime bg-lime/[0.09]' : 'border-hairline/[0.1] bg-surface'
                }`}
              >
                <span className="block text-[14px] font-bold text-cream">Cut it down</span>
                <span className="block text-[11px] text-slate">Stay under a limit</span>
              </button>
            </div>

            {draft.mode === 'REDUCE' ? (
              <div className="flex gap-2">
                <input
                  className="ff-input flex-1"
                  type="number"
                  inputMode="decimal"
                  placeholder="1"
                  aria-label="Limit amount"
                  value={draft.limitAmount}
                  onChange={(e) => patch({ limitAmount: e.target.value })}
                />
                <select
                  className="ff-input w-32"
                  aria-label="Limit period"
                  value={draft.limitPeriod}
                  onChange={(e) => patch({ limitPeriod: e.target.value as PactPeriod })}
                >
                  <option value="DAY">a day</option>
                  <option value="WEEK">a week</option>
                  <option value="MONTH">a month</option>
                </select>
              </div>
            ) : null}
          </section>

          <section className="space-y-3">
            <h2 className="ff-label">Before the pact</h2>
            <p className="text-[12px] leading-relaxed text-slate">
              How much were you having? This is only used to estimate what you avoid — leave it
              blank if you would rather not guess.
            </p>
            <div className="flex gap-2">
              <input
                className="ff-input flex-1"
                type="number"
                inputMode="decimal"
                placeholder="2"
                aria-label="Typical amount"
                value={draft.baselineAmount}
                onChange={(e) => patch({ baselineAmount: e.target.value })}
              />
              <select
                className="ff-input w-32"
                aria-label="Baseline period"
                value={draft.baselinePeriod}
                onChange={(e) => patch({ baselinePeriod: e.target.value as PactPeriod })}
              >
                <option value="DAY">a day</option>
                <option value="WEEK">a week</option>
                <option value="MONTH">a month</option>
              </select>
            </div>

            <label className="flex items-center justify-between rounded-2xl border border-hairline/[0.1] bg-surface px-4 py-3">
              <span>
                <span className="block text-[14px] font-bold text-cream">Track money saved</span>
                <span className="block text-[11px] text-slate">Skip this if it does not cost anything</span>
              </span>
              <input
                type="checkbox"
                className="h-5 w-5 accent-lime"
                checked={draft.trackMoney}
                onChange={(e) => patch({ trackMoney: e.target.checked })}
              />
            </label>

            {draft.trackMoney ? (
              <label className="block">
                <span className="ff-label mb-1.5 block">Average cost each</span>
                <input
                  className="ff-input"
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  placeholder="3.00"
                  value={draft.costPerItem}
                  onChange={(e) => patch({ costPerItem: e.target.value })}
                />
              </label>
            ) : null}

            {draft.trackMoney && projection.perDay > 0 ? (
              <div className="rounded-2xl border border-lime/25 bg-lime/[0.07] p-4">
                <div className="ff-label text-lime">If this holds, you would save</div>
                <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 text-[13px]">
                  {[
                    ['A day', projection.perDay],
                    ['A week', projection.perWeek],
                    ['30 days', projection.days30],
                    ['90 days', projection.days90],
                    ['A year', projection.perYear],
                  ].map(([label, value]) => (
                    <div key={label as string} className="flex justify-between">
                      <span className="text-slate">{label}</span>
                      <span className="font-bold tabular-nums text-cream">{money(value as number)}</span>
                    </div>
                  ))}
                </div>
                <p className="mt-3 text-[11px] leading-relaxed text-slate">
                  A projection, not a promise. What you actually bank is counted from the days you
                  record.
                </p>
              </div>
            ) : null}
          </section>

          <section>
            <label className="flex items-center justify-between rounded-2xl border border-hairline/[0.1] bg-surface px-4 py-3">
              <span>
                <span className="block text-[14px] font-bold text-cream">Share with supporters</span>
                <span className="block text-[11px] text-slate">
                  Streak, milestones and goblin — never your weight or photos
                </span>
              </span>
              <input
                type="checkbox"
                className="h-5 w-5 accent-lime"
                checked={draft.shareWithSupporters}
                onChange={(e) => patch({ shareWithSupporters: e.target.checked })}
              />
            </label>
          </section>

          <button type="button" disabled={busy} onClick={save} className="ff-btn-primary w-full py-4 text-base">
            {busy ? 'Saving…' : mode === 'create' ? 'Start this pact' : 'Save changes'}
          </button>
        </>
      ) : null}
    </div>
  );
}
