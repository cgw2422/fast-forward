'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useToast } from '@/components/ui/Toast';
import { StepShell } from './chrome';
import {
  StepAboutYou,
  StepCalories,
  StepDailyGoals,
  StepGoals,
  StepGoblin,
  StepModules,
  StepSharing,
  StepWelcome,
} from './steps';
import {
  GOALS,
  SHARING_OPTIONS,
  stepsFor,
  type OnboardingDraft,
} from '@/lib/onboarding-types';
import { kgToDisplay, weightLabel } from '@/lib/units';
import type { WeightUnit } from '@/lib/units';

export function OnboardingWizard({
  initialDraft,
  firstName,
  avatarUrl,
  avatarSrc,
  catalogue,
  challengeDays,
  hasChallenge,
  pendingInvitations,
  habitPresets,
}: {
  initialDraft: OnboardingDraft;
  firstName: string;
  avatarUrl: string | null;
  avatarSrc: string;
  catalogue: { module: string; label: string; group: string; hint?: string }[];
  challengeDays: number | null;
  hasChallenge: boolean;
  pendingInvitations: { id: string; from: string; kind: string; challenge: string | null }[];
  habitPresets: { key: string; label: string; goblinName: string; goblinStyle: string; icon: string; costly: boolean }[];
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [draft, setDraft] = useState<OnboardingDraft>(initialDraft);
  const [step, setStep] = useState(initialDraft.step ?? 1);
  const [busy, setBusy] = useState(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const order = stepsFor(draft.role);
  const position = Math.max(1, order.indexOf(step) + 1);

  /** Autosave, debounced: leaving mid-setup must never lose answers. */
  const scheduleSave = useCallback((next: OnboardingDraft) => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      void fetch('/api/onboarding', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'save', draft: next }),
      }).catch(() => undefined);
    }, 700);
  }, []);

  useEffect(() => () => void (saveTimer.current && clearTimeout(saveTimer.current)), []);

  const patch = useCallback(
    (changes: Partial<OnboardingDraft>) => {
      setDraft((current) => {
        const next = { ...current, ...changes };
        scheduleSave(next);
        return next;
      });
    },
    [scheduleSave]
  );

  function goTo(target: number) {
    const next = { ...draft, step: target };
    setDraft(next);
    setStep(target);
    scheduleSave(next);
    if (typeof window !== 'undefined') window.scrollTo({ top: 0 });
  }

  function next() {
    const index = order.indexOf(step);
    goTo(order[Math.min(index + 1, order.length - 1)]!);
  }

  function back() {
    const index = order.indexOf(step);
    if (index > 0) goTo(order[index - 1]!);
  }

  async function finish() {
    setBusy(true);
    const response = await fetch('/api/onboarding', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'complete', draft }),
    });
    setBusy(false);
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      toast(data?.error ?? 'Could not finish setup', 'error');
      return;
    }
    router.replace(draft.role === 'SUPPORTER' ? '/people' : '/today');
    router.refresh();
  }

  const shared = { draft, patch, next, back, busy, stepNumber: position, totalSteps: order.length };

  if (step === 1) {
    return (
      <StepWelcome
        {...shared}
        back={undefined}
        firstName={firstName}
        avatarUrl={avatarUrl}
        avatarSrc={avatarSrc}
      />
    );
  }
  if (step === 2) return <StepAboutYou {...shared} skip={next} />;
  if (step === 3) return <StepGoals {...shared} challengeDays={challengeDays} />;
  if (step === 4) return <StepCalories {...shared} />;
  if (step === 5) return <StepModules {...shared} catalogue={catalogue} />;
  if (step === 6) return <StepDailyGoals {...shared} />;
  if (step === 9) return <StepGoblin {...shared} skip={next} presets={habitPresets} />;
  if (step === 7) {
    return (
      <StepSharing
        {...shared}
        hasChallenge={hasChallenge}
        isSupporter={draft.role === 'SUPPORTER'}
        pendingInvitations={pendingInvitations}
      />
    );
  }

  return (
    <Summary
      draft={draft}
      catalogue={catalogue}
      stepNumber={position}
      totalSteps={order.length}
      onBack={back}
      onFinish={finish}
      busy={busy}
    />
  );
}

function Summary({
  draft,
  catalogue,
  stepNumber,
  totalSteps,
  onBack,
  onFinish,
  busy,
}: {
  draft: OnboardingDraft;
  catalogue: { module: string; label: string; group: string }[];
  stepNumber: number;
  totalSteps: number;
  onBack: () => void;
  onFinish: () => void;
  busy: boolean;
}) {
  const unit: WeightUnit = draft.weightUnit ?? 'LB';
  const isSupporter = draft.role === 'SUPPORTER';
  const selected = new Set(draft.modules ?? []);
  const chosenModules = catalogue.filter((m) => selected.has(m.module));
  const chosenGoals = GOALS.filter((g) => (draft.goals ?? []).includes(g.value));
  const sharing = draft.sharing ?? [];

  const rows: { label: string; value: string }[] = [];

  if (chosenGoals.length > 0) {
    rows.push({ label: 'What you are after', value: chosenGoals.map((g) => g.label).join(', ') });
  }
  if (!isSupporter && draft.startWeightKg) {
    rows.push({
      label: 'Starting weight',
      value: `${kgToDisplay(draft.startWeightKg, unit).toFixed(1)} ${weightLabel(unit)}`,
    });
  }
  if (!isSupporter && draft.goalWeightKg) {
    rows.push({
      label: 'Goal weight',
      value: `${kgToDisplay(draft.goalWeightKg, unit).toFixed(1)} ${weightLabel(unit)}`,
    });
  }
  if (!isSupporter) {
    rows.push({
      label: 'Daily calories',
      value:
        draft.calorieChoice === 'SKIP'
          ? 'Not tracking calories'
          : draft.calorieGoal
            ? `${draft.calorieGoal} cal`
            : 'Not set',
    });
  }
  if (!isSupporter && (draft.habits ?? []).length > 0) {
    rows.push({ label: 'Daily habits', value: (draft.habits ?? []).join(', ') });
  }
  rows.push({
    label: 'Reminders',
    value:
      draft.remindersEnabled === false
        ? 'Off'
        : `On, quiet ${draft.quietStart ?? '21:30'}–${draft.quietEnd ?? '07:00'}`,
  });
  if (!isSupporter) {
    rows.push({
      label: 'Sharing',
      value:
        sharing.length === 0
          ? 'Nothing shared yet'
          : SHARING_OPTIONS.filter((o) => sharing.includes(o.value))
              .map((o) => o.label)
              .join(', '),
    });
  }

  return (
    <StepShell
      title="That's everything."
      intro="Here is what Fast Forward will look like for you. Nothing here is permanent — all of it lives in Settings."
      stepNumber={stepNumber}
      totalSteps={totalSteps}
      onBack={onBack}
      onNext={onFinish}
      nextLabel="Finish setup"
      busy={busy}
    >
      <dl className="divide-y divide-hairline/[0.07] overflow-hidden rounded-2xl border border-hairline/[0.08] bg-surface">
        {rows.map((row) => (
          <div key={row.label} className="flex items-start justify-between gap-3 px-4 py-3">
            <dt className="text-[13px] text-slate">{row.label}</dt>
            <dd className="max-w-[60%] text-right text-[13px] font-semibold text-cream">{row.value}</dd>
          </div>
        ))}
      </dl>

      {!isSupporter ? (
        <div>
          <span className="ff-label mb-2 block">You will be tracking</span>
          {chosenModules.length === 0 ? (
            <p className="text-[13px] text-slate">
              Nothing yet — you can switch modules on whenever you are ready.
            </p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {chosenModules.map((m) => (
                <span
                  key={m.module}
                  className="rounded-full border border-lime/30 bg-lime/[0.08] px-3 py-1.5 text-[12px] font-semibold text-cream"
                >
                  {m.label}
                </span>
              ))}
            </div>
          )}
        </div>
      ) : null}
    </StepShell>
  );
}
