'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useToast } from '@/components/ui/Toast';
import { Goblin, GOBLIN_STYLES, type GoblinStyle } from './Goblin';
import { projectSavings } from '@/lib/pact-math';
import {
  GOAL_TYPES,
  UNITS,
  UNIT_CHOICES,
  presetFor,
  vocabularyFor,
  type GoalType,
  type PactPeriod,
  type UnitKey,
} from '@/lib/pact-config';
import {
  applyPreset,
  draftPayload,
  draftProblem,
  draftToConfig,
  relevantSteps,
  type PactDraft,
  type StepKey,
} from '@/lib/pact-draft';

export type HabitPreset = {
  key: string;
  label: string;
  goblinName: string;
  goblinStyle: string;
  icon: string;
  costly: boolean;
};

const money = (value: number) =>
  value.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

const PERIODS: { value: PactPeriod; label: string }[] = [
  { value: 'DAY', label: 'a day' },
  { value: 'WEEK', label: 'a week' },
];

/** Milestones worth offering, in days. The person can add their own number. */
const MILESTONE_SUGGESTIONS = [7, 14, 30, 60, 90, 180, 365];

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
  const [step, setStep] = useState(0);

  const patch = (changes: Partial<PactDraft>) => setDraft((d) => ({ ...d, ...changes }));

  const config = useMemo(() => draftToConfig(draft), [draft]);
  const vocab = useMemo(() => vocabularyFor(config), [config]);
  const spec = UNITS[draft.unit] ?? UNITS.CUSTOM;

  // Only the questions this pact needs, so nobody is asked for a price on
  // reading or a limit on quitting.
  const steps = useMemo(() => relevantSteps(draft), [draft]);
  const current = steps[Math.min(step, steps.length - 1)] as StepKey;

  async function save() {
    const problem = draftProblem(draft);
    if (problem) {
      toast(problem, 'error');
      return;
    }
    setBusy(true);
    const response = await fetch('/api/pacts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(draftPayload(draft, mode)),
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

  /* ------------------------------------------------------- the questions */

  const questions: Record<StepKey, { title: string; body: React.ReactNode }> = {
    habit: {
      title: 'What do you want to work on?',
      body: (
        <div className="grid grid-cols-2 gap-2">
          {presets.map((preset) => (
            <button
              key={preset.key}
              type="button"
              onClick={() => setDraft((d) => applyPreset(d, presetFor(preset.key)))}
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
      ),
    },

    goal: {
      title: 'What does a good day look like?',
      body: (
        <div className="space-y-2">
          {GOAL_TYPES.map((goal) => (
            <button
              key={goal.key}
              type="button"
              onClick={() => patch({ goalType: goal.key as GoalType })}
              aria-pressed={draft.goalType === goal.key}
              className={`block w-full rounded-2xl border p-4 text-left transition ${
                draft.goalType === goal.key
                  ? 'border-lime bg-lime/[0.09]'
                  : 'border-hairline/[0.1] bg-surface'
              }`}
            >
              <span className="block text-[15px] font-bold text-cream">{goal.label}</span>
              <span className="mt-0.5 block text-[12px] leading-relaxed text-slate">{goal.hint}</span>
              <span className="mt-1 block text-[11px] text-slate">{goal.example}</span>
            </button>
          ))}
        </div>
      ),
    },

    unit: {
      title: 'How do you want to measure it?',
      body: (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            {UNIT_CHOICES.map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => patch({ unit: key })}
                aria-pressed={draft.unit === key}
                className={`rounded-xl border px-3 py-2 text-[13px] font-semibold transition ${
                  draft.unit === key
                    ? 'border-lime bg-lime/[0.09] text-cream'
                    : 'border-hairline/[0.1] bg-surface text-slate'
                }`}
              >
                {key === 'DONE' ? 'Just done or not' : UNITS[key].many}
              </button>
            ))}
          </div>
          {draft.unit === 'CUSTOM' ? (
            <label className="block">
              <span className="ff-label mb-1.5 block">What are you counting?</span>
              <input
                className="ff-input"
                placeholder="episodes, chapters, laps…"
                aria-label="Unit name"
                value={draft.unitLabel}
                onChange={(e) => patch({ unitLabel: e.target.value })}
              />
            </label>
          ) : null}
          <p className="text-[12px] leading-relaxed text-slate">
            {draft.unit === 'DONE'
              ? 'Each day is simply done or not done — nothing to count.'
              : `You will be logging ${vocab.unitName(2)}.`}
          </p>
        </div>
      ),
    },

    target: {
      title: draft.goalType === 'REDUCE' ? 'What is your limit?' : 'What is your target?',
      body: (
        <div className="space-y-3">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <input
                className="ff-input pr-16"
                type="number"
                inputMode="decimal"
                min="0"
                step={spec.integer ? '1' : 'any'}
                placeholder={draft.goalType === 'REDUCE' ? '30' : '20'}
                aria-label={draft.goalType === 'REDUCE' ? 'Limit amount' : 'Target amount'}
                value={draft.targetAmount}
                onChange={(e) => patch({ targetAmount: e.target.value })}
              />
              {spec.short ? (
                <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-[12px] font-semibold text-slate">
                  {spec.short}
                </span>
              ) : null}
            </div>
            <select
              className="ff-input w-32"
              aria-label="Goal period"
              value={draft.targetPeriod}
              onChange={(e) => patch({ targetPeriod: e.target.value as PactPeriod })}
            >
              {PERIODS.map((period) => (
                <option key={period.value} value={period.value}>
                  {period.label}
                </option>
              ))}
            </select>
          </div>
          <p className="rounded-2xl border border-hairline/[0.1] bg-surface px-4 py-3 text-[13px] leading-relaxed text-cream">
            {vocab.targetSentence}
          </p>
        </div>
      ),
    },

    baseline: {
      title: 'How much were you doing before?',
      body: (
        <div className="space-y-3">
          <p className="text-[12px] leading-relaxed text-slate">
            Only used to work out how much you have{' '}
            {draft.goalType === 'BUILD' ? 'added' : 'reclaimed'}. Leave it blank if you would
            rather not guess — nothing else depends on it.
          </p>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <input
                className="ff-input pr-16"
                type="number"
                inputMode="decimal"
                min="0"
                step={spec.integer ? '1' : 'any'}
                placeholder="60"
                aria-label="Typical amount before"
                value={draft.baselineAmount}
                onChange={(e) => patch({ baselineAmount: e.target.value })}
              />
              {spec.short ? (
                <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-[12px] font-semibold text-slate">
                  {spec.short}
                </span>
              ) : null}
            </div>
            <select
              className="ff-input w-32"
              aria-label="Baseline period"
              value={draft.baselinePeriod}
              onChange={(e) => patch({ baselinePeriod: e.target.value as PactPeriod })}
            >
              {PERIODS.map((period) => (
                <option key={period.value} value={period.value}>
                  {period.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      ),
    },

    cost: {
      title: 'Does it cost money?',
      body: (
        <div className="space-y-3">
          <label className="flex items-center justify-between rounded-2xl border border-hairline/[0.1] bg-surface px-4 py-3">
            <span>
              <span className="block text-[14px] font-bold text-cream">Track money saved</span>
              <span className="block text-[11px] text-slate">
                Skip this and no money will appear anywhere
              </span>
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
              <span className="ff-label mb-1.5 block">
                Average cost per {vocab.unitName(1)}
              </span>
              <input
                className="ff-input"
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0"
                placeholder="3.00"
                aria-label="Cost per unit"
                value={draft.costPerUnit}
                onChange={(e) => patch({ costPerUnit: e.target.value })}
              />
            </label>
          ) : null}

          <Projection draft={draft} />
        </div>
      ),
    },

    goblin: {
      title: 'Name your goblin',
      body: (
        <div className="space-y-3">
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
              <p className="mt-1.5 text-[11px] leading-relaxed text-slate">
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
                  draft.goblinStyle === style.value
                    ? 'border-lime bg-lime/10'
                    : 'border-hairline/[0.1]'
                }`}
              >
                <Goblin size={34} style={style.value} mood="smug" />
              </button>
            ))}
          </div>
          <label className="block">
            <span className="ff-label mb-1.5 block">What do you call this pact?</span>
            <input
              className="ff-input"
              placeholder="Name your pact"
              aria-label="Pact name"
              value={draft.name}
              onChange={(e) => patch({ name: e.target.value })}
            />
          </label>
        </div>
      ),
    },

    why: {
      title: 'Why does this matter?',
      body: (
        <div className="space-y-3">
          <textarea
            className="ff-input min-h-[5rem] resize-none"
            placeholder="You will see this when it gets hard."
            aria-label="Your motivation"
            value={draft.motivation}
            onChange={(e) => patch({ motivation: e.target.value })}
          />
          <Dates draft={draft} patch={patch} />
          <Milestones draft={draft} patch={patch} />
          <Sharing draft={draft} patch={patch} />
        </div>
      ),
    },
  };

  /* ------------------------------------------------------------- editing */

  if (mode === 'edit') {
    return (
      <div className="animate-fade-up space-y-5 pt-2 pb-8">
        <p className="rounded-2xl border border-hairline/[0.1] bg-surface px-4 py-3 text-[12px] leading-relaxed text-slate">
          Everything here can change. Renaming your pact or swapping your goblin keeps every day
          you have recorded; a new goal applies from today onwards and leaves your history as it
          was recorded.
        </p>
        {steps.map((key) => (
          <section key={key} className="space-y-3">
            <h2 className="ff-label">{questions[key].title}</h2>
            {questions[key].body}
          </section>
        ))}
        <button
          type="button"
          disabled={busy}
          onClick={save}
          className="ff-btn-primary w-full py-4 text-base"
        >
          {busy ? 'Saving…' : 'Save changes'}
        </button>
      </div>
    );
  }

  /* ------------------------------------------------------------ creating */

  const last = step >= steps.length - 1;
  const blocked =
    (current === 'habit' && !draft.habitKey) ||
    (current === 'unit' && draft.unit === 'CUSTOM' && !draft.unitLabel.trim()) ||
    (current === 'target' && !draft.targetAmount.trim()) ||
    (current === 'goblin' && (!draft.goblinName.trim() || !draft.name.trim()));

  return (
    <div className="animate-fade-up space-y-5 pt-2 pb-8">
      <div className="flex items-center gap-1.5" aria-hidden>
        {steps.map((key, index) => (
          <span
            key={key}
            className={`h-1 flex-1 rounded-full transition ${
              index <= step ? 'bg-lime' : 'bg-hairline/[0.18]'
            }`}
          />
        ))}
      </div>
      <p className="ff-label">
        Step {Math.min(step + 1, steps.length)} of {steps.length}
      </p>

      <section className="space-y-3">
        <h2 className="text-[19px] font-black leading-tight text-cream">
          {questions[current].title}
        </h2>
        {questions[current].body}
      </section>

      <div className="flex gap-2">
        {step > 0 ? (
          <button
            type="button"
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            className="ff-btn-secondary flex-1 py-3.5"
          >
            Back
          </button>
        ) : null}
        {last ? (
          <button
            type="button"
            disabled={busy}
            onClick={save}
            className="ff-btn-primary flex-[2] py-3.5"
          >
            {busy ? 'Saving…' : 'Start this pact'}
          </button>
        ) : (
          <button
            type="button"
            disabled={blocked}
            onClick={() => setStep((s) => Math.min(steps.length - 1, s + 1))}
            className="ff-btn-primary flex-[2] py-3.5 disabled:opacity-40"
          >
            Next
          </button>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------- fragments */

function Dates({
  draft,
  patch,
}: {
  draft: PactDraft;
  patch: (changes: Partial<PactDraft>) => void;
}) {
  return (
    <div className="grid grid-cols-2 gap-2">
      <label className="block">
        <span className="ff-label mb-1.5 block">Starts</span>
        <input
          className="ff-input"
          type="date"
          aria-label="Start date"
          value={draft.startDate}
          onChange={(e) => patch({ startDate: e.target.value })}
        />
      </label>
      <label className="block">
        <span className="ff-label mb-1.5 block">Ends (optional)</span>
        <input
          className="ff-input"
          type="date"
          aria-label="End date"
          value={draft.endDate}
          onChange={(e) => patch({ endDate: e.target.value })}
        />
      </label>
    </div>
  );
}

function Milestones({
  draft,
  patch,
}: {
  draft: PactDraft;
  patch: (changes: Partial<PactDraft>) => void;
}) {
  const [custom, setCustom] = useState('');
  const toggle = (day: number) =>
    patch({
      milestoneDays: draft.milestoneDays.includes(day)
        ? draft.milestoneDays.filter((d) => d !== day)
        : [...draft.milestoneDays, day].sort((a, b) => a - b),
    });

  return (
    <div className="space-y-2">
      <span className="ff-label block">Days worth celebrating (optional)</span>
      <div className="flex flex-wrap gap-2">
        {[...new Set([...MILESTONE_SUGGESTIONS, ...draft.milestoneDays])]
          .sort((a, b) => a - b)
          .map((day) => (
            <button
              key={day}
              type="button"
              onClick={() => toggle(day)}
              aria-pressed={draft.milestoneDays.includes(day)}
              className={`rounded-xl border px-3 py-2 text-[13px] font-semibold transition ${
                draft.milestoneDays.includes(day)
                  ? 'border-lime bg-lime/[0.09] text-cream'
                  : 'border-hairline/[0.1] bg-surface text-slate'
              }`}
            >
              {day} days
            </button>
          ))}
      </div>
      <div className="flex gap-2">
        <input
          className="ff-input flex-1"
          type="number"
          inputMode="numeric"
          min="1"
          placeholder="Another number of days"
          aria-label="Custom milestone in days"
          value={custom}
          onChange={(e) => setCustom(e.target.value)}
        />
        <button
          type="button"
          className="ff-btn-secondary px-4"
          onClick={() => {
            const day = Math.round(Number(custom));
            if (!Number.isFinite(day) || day <= 0) return;
            if (!draft.milestoneDays.includes(day)) toggle(day);
            setCustom('');
          }}
        >
          Add
        </button>
      </div>
    </div>
  );
}

function Sharing({
  draft,
  patch,
}: {
  draft: PactDraft;
  patch: (changes: Partial<PactDraft>) => void;
}) {
  return (
    <label className="flex items-center justify-between rounded-2xl border border-hairline/[0.1] bg-surface px-4 py-3">
      <span>
        <span className="block text-[14px] font-bold text-cream">Share with supporters</span>
        <span className="block text-[11px] text-slate">
          Streak, milestones and goblin — never your weight, photos or health data
        </span>
      </span>
      <input
        type="checkbox"
        className="h-5 w-5 accent-lime"
        checked={draft.shareWithSupporters}
        onChange={(e) => patch({ shareWithSupporters: e.target.checked })}
      />
    </label>
  );
}

/** Only ever shown where a price has actually been configured. */
function Projection({ draft }: { draft: PactDraft }) {
  if (!draft.trackMoney) return null;
  const projection = projectSavings(
    Number(draft.baselineAmount) || 0,
    draft.baselinePeriod,
    Number(draft.costPerUnit) || 0,
    draft.goalType === 'ABSTAIN' ? 'ELIMINATE' : draft.goalType,
    Number(draft.targetAmount) || 0,
    draft.targetPeriod
  );
  if (projection.perDay <= 0) return null;

  return (
    <div className="rounded-2xl border border-lime/25 bg-lime/[0.07] p-4">
      <div className="ff-label text-lime">If this holds, you would save</div>
      <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 text-[13px]">
        {([
          ['A day', projection.perDay],
          ['A week', projection.perWeek],
          ['30 days', projection.days30],
          ['90 days', projection.days90],
          ['A year', projection.perYear],
        ] as [string, number][]).map(([label, value]) => (
          <div key={label} className="flex justify-between">
            <span className="text-slate">{label}</span>
            <span className="font-bold tabular-nums text-cream">{money(value)}</span>
          </div>
        ))}
      </div>
      <p className="mt-3 text-[11px] leading-relaxed text-slate">
        A projection, not a promise. What you actually bank is counted from the days you record.
      </p>
    </div>
  );
}
