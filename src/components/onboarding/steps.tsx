'use client';

import { useMemo, useRef, useState } from 'react';
import { ChoiceCard, Field, PrivacyNote, StepShell } from './chrome';
import {
  ACTIVITY_LEVELS,
  assessFeasibility,
  DEFAULT_WEEKLY_LOSS_KG,
  MAX_WEEKLY_LOSS_KG,
  suggestCalories,
  caveatsFor,
  goalWeightNote,
  suggestProtein,
  suggestWaterMl,
  type Caveat,
  type Profile,
} from '@/lib/energy';
import {
  GOALS,
  GOAL_MODULE_HINTS,
  SHARING_OPTIONS,
  type OnboardingDraft,
  type SharingKey,
} from '@/lib/onboarding-types';
import { kgToDisplay, displayToKg, weightLabel, mlToDisplay, displayToMl, volumeLabel } from '@/lib/units';
import { Goblin, GOBLIN_STYLES, type GoblinStyle } from '@/components/pacts/Goblin';
import { projectSavings } from '@/lib/pact-math';
import {
  GOAL_TYPES,
  UNITS,
  UNIT_CHOICES,
  habitNounFor,
  presetFor,
  vocabularyFor,
  type UnitKey,
} from '@/lib/pact-config';
import { defaultName } from '@/lib/pact-draft';
import type { VolumeUnit, WeightUnit } from '@/lib/units';

type StepProps = {
  draft: OnboardingDraft;
  patch: (changes: Partial<OnboardingDraft>) => void;
  next: () => void;
  back?: () => void;
  skip?: () => void;
  stepNumber: number;
  totalSteps: number;
  busy: boolean;
};

const LB_PER_KG = 2.2046226218;
const CM_PER_INCH = 2.54;

/* -------------------------------------------------------------- step 1 */

export function StepWelcome({
  firstName,
  avatarUrl,
  avatarSrc,
  ...props
}: StepProps & { firstName: string; avatarUrl: string | null; avatarSrc: string }) {
  const { draft, patch, next, stepNumber, totalSteps, busy } = props;
  const fileInput = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(avatarUrl);
  const [uploading, setUploading] = useState(false);

  async function upload(file: File) {
    setUploading(true);
    const body = new FormData();
    body.append('file', file);
    const response = await fetch('/api/avatar', { method: 'POST', body });
    setUploading(false);
    if (response.ok) setPreview(`${avatarSrc}?v=${Date.now()}`);
  }

  return (
    <StepShell
      title={`Welcome, ${firstName}.`}
      intro={
        <>
          Fast Forward keeps track of the small daily things — what you eat, how you move, the
          promises you keep — and lets the people who care about you cheer you on. Nothing is
          shared unless you say so.
          <br />
          <br />
          Five minutes now and the whole app fits you instead of the other way round.
        </>
      }
      stepNumber={stepNumber}
      totalSteps={totalSteps}
      onNext={next}
      busy={busy}
      nextDisabled={!draft.role}
    >
      <div className="flex items-center gap-4">
        <button
          type="button"
          onClick={() => fileInput.current?.click()}
          className="grid h-20 w-20 shrink-0 place-items-center overflow-hidden rounded-full border-2 border-dashed border-hairline/20 bg-surface text-2xl"
          aria-label="Add a profile picture"
        >
          {preview ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} alt="" className="h-full w-full object-cover" />
          ) : uploading ? (
            '…'
          ) : (
            '📷'
          )}
        </button>
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-semibold text-cream">Profile picture</p>
          <p className="mt-0.5 text-[12px] leading-snug text-slate">
            Optional. Only people you are connected to can see it.
          </p>
        </div>
      </div>
      <input
        ref={fileInput}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void upload(file);
          e.target.value = '';
        }}
      />

      <Field label="What should we call you?">
        <input
          className="ff-input"
          value={draft.displayName ?? ''}
          onChange={(e) => patch({ displayName: e.target.value })}
          placeholder={firstName}
          autoComplete="nickname"
        />
      </Field>

      <div>
        <span className="ff-label mb-2 block">How will you use Fast Forward?</span>
        <div className="space-y-2">
          <ChoiceCard
            selected={draft.role === 'PARTICIPANT'}
            onClick={() => patch({ role: 'PARTICIPANT' })}
            title="Track my own health"
            hint="Food, movement, habits — the full app"
            icon="🎯"
          />
          <ChoiceCard
            selected={draft.role === 'BOTH'}
            onClick={() => patch({ role: 'BOTH' })}
            title="Track mine and support others"
            hint="Everything, plus following the people you care about"
            icon="🤝"
          />
          <ChoiceCard
            selected={draft.role === 'SUPPORTER'}
            onClick={() => patch({ role: 'SUPPORTER' })}
            title="Just support someone else"
            hint="No health tracking for you — we will skip all of that"
            icon="💚"
          />
        </div>
      </div>
    </StepShell>
  );
}

/* -------------------------------------------------------------- step 2 */

export function StepAboutYou(props: StepProps) {
  const { draft, patch, next, back, skip, stepNumber, totalSteps, busy } = props;
  const unit: WeightUnit = draft.weightUnit ?? 'LB';
  const imperial = unit === 'LB';

  const [feet, inches] = useMemo(() => {
    if (!draft.heightCm) return ['', ''];
    const totalInches = draft.heightCm / CM_PER_INCH;
    return [String(Math.floor(totalInches / 12)), String(Math.round(totalInches % 12))];
  }, [draft.heightCm]);

  function setHeightImperial(ft: string, inch: string) {
    const f = Number(ft) || 0;
    const i = Number(inch) || 0;
    patch({ heightCm: f || i ? Math.round((f * 12 + i) * CM_PER_INCH * 10) / 10 : null });
  }

  return (
    <StepShell
      title="A little about you"
      intro="This is only used to estimate how much energy your body uses. Skip anything you would rather not share — the app still works, it just will not guess a calorie target for you."
      stepNumber={stepNumber}
      totalSteps={totalSteps}
      onNext={next}
      onBack={back}
      onSkip={skip}
      busy={busy}
    >
      <div>
        <span className="ff-label mb-2 block">Units</span>
        <div className="grid grid-cols-2 gap-2">
          <ChoiceCard
            selected={imperial}
            onClick={() => patch({ weightUnit: 'LB', volumeUnit: 'OZ', distanceUnit: 'MI' })}
            title="Pounds & miles"
          />
          <ChoiceCard
            selected={!imperial}
            onClick={() => patch({ weightUnit: 'KG', volumeUnit: 'ML', distanceUnit: 'KM' })}
            title="Kilos & km"
          />
        </div>
      </div>

      <Field label="Year you were born" hint="Used for the energy estimate, nothing else.">
        <input
          className="ff-input"
          type="number"
          inputMode="numeric"
          placeholder="1986"
          value={draft.birthYear ?? ''}
          onChange={(e) => patch({ birthYear: e.target.value ? Number(e.target.value) : null })}
        />
      </Field>

      {imperial ? (
        <Field label="Height">
          <div className="flex gap-2">
            <input
              className="ff-input"
              type="number"
              inputMode="numeric"
              placeholder="5"
              aria-label="Feet"
              value={feet}
              onChange={(e) => setHeightImperial(e.target.value, inches)}
            />
            <input
              className="ff-input"
              type="number"
              inputMode="numeric"
              placeholder="10"
              aria-label="Inches"
              value={inches}
              onChange={(e) => setHeightImperial(feet, e.target.value)}
            />
          </div>
        </Field>
      ) : (
        <Field label="Height (cm)">
          <input
            className="ff-input"
            type="number"
            inputMode="decimal"
            placeholder="178"
            value={draft.heightCm ?? ''}
            onChange={(e) => patch({ heightCm: e.target.value ? Number(e.target.value) : null })}
          />
        </Field>
      )}

      <Field label={`Current weight (${weightLabel(unit)})`}>
        <input
          className="ff-input"
          type="number"
          inputMode="decimal"
          step="any"
          placeholder={imperial ? '220' : '100'}
          value={draft.weightKg ? Number(kgToDisplay(draft.weightKg, unit).toFixed(1)) : ''}
          onChange={(e) =>
            patch({
              weightKg: e.target.value ? displayToKg(Number(e.target.value), unit) : null,
              startWeightKg: e.target.value ? displayToKg(Number(e.target.value), unit) : null,
            })
          }
        />
      </Field>

      <div>
        <span className="ff-label mb-1.5 block">Sex used for the calculation</span>
        <p className="mb-2 text-[12px] leading-snug text-slate">
          The equation that estimates energy needs was built with this term. It is not a question
          about who you are, and you can skip it — we will just not show an estimate.
        </p>
        <div className="grid grid-cols-3 gap-2">
          <ChoiceCard selected={draft.metabolicSex === 'FEMALE'} onClick={() => patch({ metabolicSex: 'FEMALE' })} title="Female" />
          <ChoiceCard selected={draft.metabolicSex === 'MALE'} onClick={() => patch({ metabolicSex: 'MALE' })} title="Male" />
          <ChoiceCard selected={draft.metabolicSex === null} onClick={() => patch({ metabolicSex: null })} title="Skip" />
        </div>
      </div>

      <div>
        <span className="ff-label mb-2 block">Typical daily activity</span>
        <div className="space-y-2">
          {ACTIVITY_LEVELS.map((level) => (
            <ChoiceCard
              key={level.value}
              selected={(draft.activityLevel ?? 'LIGHTLY_ACTIVE') === level.value}
              onClick={() => patch({ activityLevel: level.value })}
              title={level.label}
              hint={level.hint}
            />
          ))}
        </div>
      </div>

      <PrivacyNote>
        All of this is private to your account. Nobody you share with sees your age, height or the
        sex used for the calculation — not even an administrator.
      </PrivacyNote>
    </StepShell>
  );
}

/* -------------------------------------------------------------- step 3 */

export function StepGoals(props: StepProps & { challengeDays: number | null }) {
  const { draft, patch, next, back, stepNumber, totalSteps, busy, challengeDays } = props;
  const unit: WeightUnit = draft.weightUnit ?? 'LB';
  const goals = draft.goals ?? [];
  const wantsLoss = goals.includes('LOSE_WEIGHT');

  function toggleGoal(value: string) {
    const nextGoals = goals.includes(value) ? goals.filter((g) => g !== value) : [...goals, value];
    // Pre-tick the modules each goal obviously needs; they are still free to
    // change every one of them on the tracking step.
    const hinted = new Set(draft.modules ?? []);
    for (const hint of GOAL_MODULE_HINTS[value] ?? []) {
      if (!goals.includes(value)) hinted.add(hint);
    }
    patch({ goals: nextGoals, modules: Array.from(hinted) });
  }

  const lowGoalNote = goalWeightNote(draft.heightCm ?? null, draft.goalWeightKg ?? null);
  const weekly = draft.weeklyWeightDeltaKg ?? DEFAULT_WEEKLY_LOSS_KG;
  const feasibility = assessFeasibility(
    draft.weightKg ?? null,
    draft.goalWeightKg ?? null,
    weekly,
    draft.goalTargetDate ? new Date(`${draft.goalTargetDate}T00:00:00.000Z`) : null
  );

  const RATES = [
    { kg: 0.23, label: 'Gentle', detail: '~0.5 lb a week' },
    { kg: 0.45, label: 'Steady', detail: '~1 lb a week' },
    { kg: MAX_WEEKLY_LOSS_KG, label: 'Faster', detail: '~2 lb a week' },
  ];

  return (
    <StepShell
      title="What are you hoping for?"
      intro="Pick as many as you like. These shape what the app suggests — they are never shown as a score."
      stepNumber={stepNumber}
      totalSteps={totalSteps}
      onNext={next}
      onBack={back}
      busy={busy}
    >
      <div className="space-y-2">
        {GOALS.map((goal) => (
          <ChoiceCard
            key={goal.value}
            selected={goals.includes(goal.value)}
            onClick={() => toggleGoal(goal.value)}
            title={goal.label}
            icon={goal.icon}
          />
        ))}
      </div>

      {wantsLoss ? (
        <div className="space-y-4 rounded-2xl border border-hairline/[0.08] bg-surface p-4">
          <p className="text-[13px] font-bold text-cream">About that weight goal</p>

          <Field label={`Starting weight (${weightLabel(unit)})`}>
            <input
              className="ff-input"
              type="number"
              inputMode="decimal"
              step="any"
              value={draft.startWeightKg ? Number(kgToDisplay(draft.startWeightKg, unit).toFixed(1)) : ''}
              onChange={(e) =>
                patch({ startWeightKg: e.target.value ? displayToKg(Number(e.target.value), unit) : null })
              }
            />
          </Field>

          <Field
            label={`Goal weight (${weightLabel(unit)})`}
            hint="Optional. Leave it blank if you would rather just build the habits."
          >
            <input
              className="ff-input"
              type="number"
              inputMode="decimal"
              step="any"
              value={draft.goalWeightKg ? Number(kgToDisplay(draft.goalWeightKg, unit).toFixed(1)) : ''}
              onChange={(e) =>
                patch({ goalWeightKg: e.target.value ? displayToKg(Number(e.target.value), unit) : null })
              }
            />
          </Field>

          {lowGoalNote ? (
            <p className="rounded-xl border border-coral/25 bg-coral/[0.06] px-3 py-2.5 text-[12px] leading-relaxed text-cream">
              {lowGoalNote}
            </p>
          ) : null}

          {draft.startWeightKg && draft.goalWeightKg && draft.startWeightKg > draft.goalWeightKg ? (
            <p className="text-[12px] text-slate">
              That is{' '}
              <span className="font-bold text-cream">
                {(kgToDisplay(draft.startWeightKg - draft.goalWeightKg, unit)).toFixed(1)}{' '}
                {weightLabel(unit)}
              </span>{' '}
              in total.
            </p>
          ) : null}

          <Field label="Target date" hint="Optional. We will tell you honestly if it is too soon.">
            <input
              className="ff-input"
              type="date"
              value={draft.goalTargetDate ?? ''}
              onChange={(e) => patch({ goalTargetDate: e.target.value || null })}
            />
          </Field>

          <div>
            <span className="ff-label mb-2 block">Pace</span>
            <div className="space-y-2">
              {RATES.map((rate) => (
                <ChoiceCard
                  key={rate.kg}
                  selected={Math.abs(weekly - rate.kg) < 0.01}
                  onClick={() => patch({ weeklyWeightDeltaKg: rate.kg })}
                  title={rate.label}
                  hint={rate.detail}
                />
              ))}
            </div>
          </div>

          {feasibility.message ? (
            <p className="rounded-xl border border-electric/30 bg-electric/[0.08] p-3 text-[12px] leading-relaxed text-cream/90">
              {feasibility.message}
            </p>
          ) : null}

          {challengeDays ? (
            <PrivacyNote>
              The challenge you are in runs {challengeDays} days. That is a separate thing from this
              goal — the challenge is about showing up every day, and your weight goal can take as
              long as it takes.
            </PrivacyNote>
          ) : null}
        </div>
      ) : null}
    </StepShell>
  );
}

/* -------------------------------------------------------------- step 4 */

export function StepCalories(props: StepProps) {
  const { draft, patch, next, back, stepNumber, totalSteps, busy } = props;
  const [customValue, setCustomValue] = useState(String(draft.calorieGoal ?? 1600));

  const profile: Profile = {
    birthYear: draft.birthYear ?? null,
    heightCm: draft.heightCm ?? null,
    weightKg: draft.weightKg ?? null,
    metabolicSex: draft.metabolicSex ?? null,
    activityLevel: draft.activityLevel ?? 'LIGHTLY_ACTIVE',
  };

  // Derived in one place so the same rules apply here and when the target is
  // recalculated later: the two declared answers, plus age and BMI.
  const caveats: Caveat[] = caveatsFor(profile, {
    declaredMinor: draft.isMinor,
    pregnantOrNursing: draft.isPregnantOrNursing,
  });

  const wantsLoss = (draft.goals ?? []).includes('LOSE_WEIGHT');
  const estimate = suggestCalories(
    profile,
    wantsLoss ? { desiredWeeklyLossKg: draft.weeklyWeightDeltaKg ?? DEFAULT_WEEKLY_LOSS_KG } : null,
    caveats
  );

  const unit: WeightUnit = draft.weightUnit ?? 'LB';
  const weeklyDisplay =
    estimate.impliedWeeklyKg === null
      ? null
      : Math.abs(kgToDisplay(estimate.impliedWeeklyKg, unit)).toFixed(1);

  return (
    <StepShell
      title="Your calorie target"
      intro="An estimate, not a prescription. You can take it, change it, or skip calories entirely."
      stepNumber={stepNumber}
      totalSteps={totalSteps}
      onNext={next}
      onBack={back}
      busy={busy}
      nextDisabled={!draft.calorieChoice}
    >
      <div className="space-y-2">
        <label className="flex items-start gap-3 rounded-2xl border border-hairline/[0.08] bg-surface p-3.5">
          <input
            type="checkbox"
            className="mt-0.5 h-5 w-5 accent-lime"
            checked={draft.isMinor ?? false}
            onChange={(e) => patch({ isMinor: e.target.checked })}
          />
          <span className="text-[13px] leading-snug text-cream">I am under 18</span>
        </label>
        <label className="flex items-start gap-3 rounded-2xl border border-hairline/[0.08] bg-surface p-3.5">
          <input
            type="checkbox"
            className="mt-0.5 h-5 w-5 accent-lime"
            checked={draft.isPregnantOrNursing ?? false}
            onChange={(e) => patch({ isPregnantOrNursing: e.target.checked })}
          />
          <span className="text-[13px] leading-snug text-cream">I am pregnant or breastfeeding</span>
        </label>
      </div>

      {estimate.suggested !== null ? (
        <div className="rounded-2xl border border-lime/25 bg-lime/[0.06] p-4">
          <div className="ff-label text-lime">Suggested daily target</div>
          <div className="mt-1 text-4xl font-extrabold tracking-tight text-cream">
            {estimate.suggested}
            <span className="ml-1.5 text-base font-bold text-slate">cal</span>
          </div>
          {weeklyDisplay && estimate.impliedWeeklyKg && estimate.impliedWeeklyKg > 0.01 ? (
            <p className="mt-1 text-[13px] text-cream">
              About {weeklyDisplay} {weightLabel(unit)} a week, if everything else holds steady.
            </p>
          ) : null}

          <dl className="mt-4 space-y-1.5 border-t border-lime/15 pt-3 text-[12px]">
            <div className="flex justify-between">
              <dt className="text-slate">At rest, your body uses</dt>
              <dd className="font-bold tabular-nums text-cream">{estimate.bmr} cal</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate">With your activity, about</dt>
              <dd className="font-bold tabular-nums text-cream">{estimate.maintenance} cal</dd>
            </div>
          </dl>

          <details className="mt-3">
            <summary className="cursor-pointer text-[12px] font-bold text-lime">
              How this was worked out
            </summary>
            <p className="mt-2 text-[12px] leading-relaxed text-cream/90">
              Your resting energy comes from the Mifflin-St Jeor equation, using your age, height,
              weight and the sex you chose for the calculation. That is multiplied by a factor for
              your activity level to estimate what you burn in a day. Any deficit is taken from
              there.
            </p>
          </details>
        </div>
      ) : null}

      {estimate.notes.length > 0 ? (
        <div className="space-y-2">
          {estimate.notes.map((note) => (
            <p
              key={note}
              className={`rounded-xl border p-3 text-[12px] leading-relaxed ${
                estimate.adjusted || estimate.suggested === null
                  ? 'border-electric/30 bg-electric/[0.08] text-cream/90'
                  : 'border-hairline/[0.08] bg-surface/60 text-slate'
              }`}
            >
              {note}
            </p>
          ))}
        </div>
      ) : null}

      <div className="space-y-2">
        {estimate.suggested !== null ? (
          <ChoiceCard
            selected={draft.calorieChoice === 'RECOMMENDED'}
            onClick={() => patch({ calorieChoice: 'RECOMMENDED', calorieGoal: estimate.suggested })}
            title={`Use ${estimate.suggested} calories`}
            hint="The suggestion above"
            icon="✅"
          />
        ) : null}

        <ChoiceCard
          selected={draft.calorieChoice === 'CUSTOM'}
          onClick={() => patch({ calorieChoice: 'CUSTOM', calorieGoal: Number(customValue) || 1600 })}
          title="I have my own number"
          hint="For example, the 1,600 the challenge suggests"
          icon="✏️"
        />
        {draft.calorieChoice === 'CUSTOM' ? (
          <input
            className="ff-input"
            type="number"
            inputMode="numeric"
            aria-label="Your calorie goal"
            value={customValue}
            onChange={(e) => {
              setCustomValue(e.target.value);
              const value = Number(e.target.value);
              if (value >= 1000 && value <= 10000) patch({ calorieGoal: value });
            }}
          />
        ) : null}

        <ChoiceCard
          selected={draft.calorieChoice === 'CLINICIAN'}
          onClick={() => patch({ calorieChoice: 'CLINICIAN', calorieGoal: Number(customValue) || 1600 })}
          title="My doctor or dietitian gave me one"
          hint="We will never change it on our own"
          icon="🩺"
        />
        {draft.calorieChoice === 'CLINICIAN' ? (
          <input
            className="ff-input"
            type="number"
            inputMode="numeric"
            aria-label="Target from your healthcare professional"
            value={customValue}
            onChange={(e) => {
              setCustomValue(e.target.value);
              const value = Number(e.target.value);
              if (value >= 1000 && value <= 10000) patch({ calorieGoal: value });
            }}
          />
        ) : null}

        <ChoiceCard
          selected={draft.calorieChoice === 'SKIP'}
          onClick={() => patch({ calorieChoice: 'SKIP' })}
          title="Skip calorie tracking"
          hint="Plenty of people do better without it"
          icon="🙅"
        />
      </div>

      <PrivacyNote>
        Your target stays where you put it. If your weight changes, the app will offer to
        recalculate and wait for you to say yes — it never quietly lowers it.
      </PrivacyNote>
    </StepShell>
  );
}

/* -------------------------------------------------------------- step 5 */

export function StepModules(
  props: StepProps & { catalogue: { module: string; label: string; group: string; hint?: string }[] }
) {
  const { draft, patch, next, back, stepNumber, totalSteps, busy, catalogue } = props;
  const selected = new Set(draft.modules ?? []);
  const groups = Array.from(new Set(catalogue.map((m) => m.group)));

  function toggle(key: string) {
    const nextSet = new Set(selected);
    if (nextSet.has(key)) nextSet.delete(key);
    else nextSet.add(key);
    patch({ modules: Array.from(nextSet) });
  }

  return (
    <StepShell
      title="What do you want to track?"
      intro="Everything here is optional. Whatever you switch off disappears from your dashboard, your quick-log buttons, your reminders and your reports — you can change any of it later."
      stepNumber={stepNumber}
      totalSteps={totalSteps}
      onNext={next}
      onBack={back}
      busy={busy}
    >
      {groups.map((group) => (
        <section key={group}>
          <h2 className="ff-label mb-2 mt-2">{group}</h2>
          <div className="space-y-2">
            {catalogue
              .filter((m) => m.group === group)
              .map((m) => (
                <ChoiceCard
                  key={m.module}
                  selected={selected.has(m.module)}
                  onClick={() => toggle(m.module)}
                  title={m.label}
                  hint={m.hint}
                />
              ))}
          </div>
        </section>
      ))}

      <PrivacyNote>
        Switching something off never deletes what you already logged. Turn it back on and your
        history is exactly where you left it.
      </PrivacyNote>
    </StepShell>
  );
}

/* -------------------------------------------------------------- step 6 */

export function StepDailyGoals(props: StepProps) {
  const { draft, patch, next, back, stepNumber, totalSteps, busy } = props;
  const selected = new Set(draft.modules ?? []);
  const unit: WeightUnit = draft.weightUnit ?? 'LB';
  const volumeUnit: VolumeUnit = draft.volumeUnit ?? 'OZ';
  const [habitText, setHabitText] = useState((draft.habits ?? []).join('\n'));

  const suggestedProtein = suggestProtein(draft.weightKg ?? null, draft.goalWeightKg ?? null);
  const suggestedWater = suggestWaterMl(draft.weightKg ?? null, draft.goalWeightKg ?? null);

  const anything =
    selected.has('CALORIES') ||
    selected.has('PROTEIN') ||
    selected.has('WATER') ||
    selected.has('STEPS') ||
    selected.has('WALKING') ||
    selected.has('WORKOUTS') ||
    selected.has('SLEEP') ||
    selected.has('PHOTOS') ||
    selected.has('WEIGHT') ||
    selected.has('HABITS');

  return (
    <StepShell
      title="Your daily targets"
      intro={
        anything
          ? 'Starting points, not promises. Change any of them whenever you like.'
          : 'You switched off everything that has a daily target, so there is nothing to set here.'
      }
      stepNumber={stepNumber}
      totalSteps={totalSteps}
      onNext={next}
      onBack={back}
      busy={busy}
    >
      {selected.has('CALORIES') && draft.calorieChoice !== 'SKIP' ? (
        <Field label="Daily calories">
          <input
            className="ff-input"
            type="number"
            inputMode="numeric"
            value={draft.calorieGoal ?? ''}
            onChange={(e) => patch({ calorieGoal: e.target.value ? Number(e.target.value) : null })}
          />
        </Field>
      ) : null}

      {selected.has('PROTEIN') ? (
        <Field
          label="Daily protein (g)"
          hint={suggestedProtein ? `Around ${suggestedProtein} g suits your weight.` : undefined}
        >
          <input
            className="ff-input"
            type="number"
            inputMode="numeric"
            placeholder={suggestedProtein ? String(suggestedProtein) : '120'}
            value={draft.proteinGoal ?? ''}
            onChange={(e) => patch({ proteinGoal: e.target.value ? Number(e.target.value) : null })}
          />
        </Field>
      ) : null}

      {selected.has('WATER') ? (
        <Field label={`Daily water (${volumeLabel(volumeUnit)})`}>
          <input
            className="ff-input"
            type="number"
            inputMode="numeric"
            placeholder={String(Math.round(mlToDisplay(suggestedWater, volumeUnit)))}
            value={draft.waterMl ? Math.round(mlToDisplay(draft.waterMl, volumeUnit)) : ''}
            onChange={(e) =>
              patch({ waterMl: e.target.value ? displayToMl(Number(e.target.value), volumeUnit) : null })
            }
          />
        </Field>
      ) : null}

      {selected.has('STEPS') ? (
        <Field label="Daily steps">
          <input
            className="ff-input"
            type="number"
            inputMode="numeric"
            placeholder="7000"
            value={draft.stepGoal ?? ''}
            onChange={(e) => patch({ stepGoal: e.target.value ? Number(e.target.value) : null })}
          />
        </Field>
      ) : null}

      {selected.has('WALKING') ? (
        <Field label="Minutes walking a day">
          <input
            className="ff-input"
            type="number"
            inputMode="numeric"
            placeholder="30"
            value={draft.walkMinutes ?? ''}
            onChange={(e) => patch({ walkMinutes: e.target.value ? Number(e.target.value) : null })}
          />
        </Field>
      ) : null}

      {selected.has('WORKOUTS') ? (
        <Field label="Workouts a week">
          <input
            className="ff-input"
            type="number"
            inputMode="numeric"
            placeholder="3"
            value={draft.weeklyWorkoutGoal ?? ''}
            onChange={(e) =>
              patch({ weeklyWorkoutGoal: e.target.value ? Number(e.target.value) : null })
            }
          />
        </Field>
      ) : null}

      {selected.has('SLEEP') ? (
        <Field label="Hours of sleep">
          <input
            className="ff-input"
            type="number"
            inputMode="decimal"
            step="0.5"
            placeholder="8"
            value={draft.sleepMinutes ? draft.sleepMinutes / 60 : ''}
            onChange={(e) =>
              patch({ sleepMinutes: e.target.value ? Math.round(Number(e.target.value) * 60) : null })
            }
          />
        </Field>
      ) : null}

      {selected.has('PHOTOS') ? (
        <div>
          <span className="ff-label mb-2 block">Progress photo reminders</span>
          <div className="grid grid-cols-3 gap-2">
            {[
              { days: 7, label: 'Weekly' },
              { days: 30, label: 'Monthly' },
              { days: 0, label: 'Never' },
            ].map((option) => (
              <ChoiceCard
                key={option.days}
                selected={(draft.photoIntervalDays ?? 7) === option.days}
                onClick={() => patch({ photoIntervalDays: option.days })}
                title={option.label}
              />
            ))}
          </div>
        </div>
      ) : null}

      {selected.has('WEIGHT') ? (
        <div>
          <span className="ff-label mb-2 block">How often will you weigh in?</span>
          <div className="space-y-2">
            {(
              [
                ['DAILY', 'Every day', 'The trend line smooths out the noise'],
                ['WEEKLY', 'Once a week', 'Less noise, fewer reminders'],
                ['OCCASIONALLY', 'Now and then', 'No reminders at all'],
                ['NEVER', 'I would rather not', 'Keeps the scale out of it'],
              ] as const
            ).map(([value, label, hint]) => (
              <ChoiceCard
                key={value}
                selected={(draft.weighInFrequency ?? 'DAILY') === value}
                onClick={() => patch({ weighInFrequency: value })}
                title={label}
                hint={hint}
              />
            ))}
          </div>
        </div>
      ) : null}

      {selected.has('HABITS') ? (
        <Field
          label="Daily habits"
          hint="One per line. Small and specific beats ambitious — “walk after dinner” works."
        >
          <textarea
            className="ff-input min-h-[6rem] resize-none"
            value={habitText}
            onChange={(e) => {
              setHabitText(e.target.value);
              patch({ habits: e.target.value.split('\n').map((h) => h.trim()).filter(Boolean) });
            }}
            placeholder={'Walk after dinner\nDrink water before coffee'}
          />
        </Field>
      ) : null}

      {selected.has('WEIGHT') && draft.goalWeightKg ? (
        <PrivacyNote>
          Your goal of {kgToDisplay(draft.goalWeightKg, unit).toFixed(1)} {weightLabel(unit)} is
          saved separately from any challenge, and nothing here changes it.
        </PrivacyNote>
      ) : null}
    </StepShell>
  );
}

/* -------------------------------------------------------------- step 7 */

export function StepSharing(
  props: StepProps & {
    hasChallenge: boolean;
    isSupporter: boolean;
    pendingInvitations: { id: string; from: string; kind: string; challenge: string | null }[];
  }
) {
  const {
    draft,
    patch,
    next,
    back,
    stepNumber,
    totalSteps,
    busy,
    hasChallenge,
    isSupporter,
    pendingInvitations,
  } = props;
  const sharing = new Set<SharingKey>(draft.sharing ?? []);
  const [invitations, setInvitations] = useState(pendingInvitations);
  const [inviteName, setInviteName] = useState('');
  const [inviteLink, setInviteLink] = useState<string | null>(null);
  const [inviteBusy, setInviteBusy] = useState(false);

  async function acceptInvitation(id: string) {
    const response = await fetch('/api/invitations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'accept_pending', invitationId: id }),
    });
    if (response.ok) setInvitations((list) => list.filter((i) => i.id !== id));
  }

  async function createInvite() {
    if (!inviteName.trim()) return;
    setInviteBusy(true);
    const response = await fetch('/api/family', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'invite', name: inviteName.trim(), role: 'ADULT_VIEWER' }),
    });
    setInviteBusy(false);
    const data = await response.json().catch(() => ({}));
    if (response.ok && data?.code) {
      setInviteLink(`${window.location.origin}/signup?invite=${data.code}`);
      setInviteName('');
    }
  }

  function toggle(key: SharingKey) {
    const nextSet = new Set(sharing);
    if (nextSet.has(key)) nextSet.delete(key);
    else nextSet.add(key);
    patch({ sharing: Array.from(nextSet) });
  }

  return (
    <StepShell
      title={isSupporter ? 'Reminders' : 'Sharing and reminders'}
      intro={
        isSupporter
          ? 'Choose when Fast Forward is allowed to nudge you.'
          : 'Everything starts private. Switch on only what you actually want your people to see.'
      }
      stepNumber={stepNumber}
      totalSteps={totalSteps}
      onNext={next}
      onBack={back}
      busy={busy}
      nextLabel="Review"
    >
      {invitations.length > 0 ? (
        <div className="rounded-2xl border border-lime/25 bg-lime/[0.07] p-4">
          <div className="ff-label text-lime">Waiting for you</div>
          {invitations.map((invitation) => (
            <div key={invitation.id} className="mt-2">
              <p className="text-[14px] font-semibold text-cream">
                {invitation.from}{' '}
                {invitation.challenge
                  ? `invited you to ${invitation.challenge}`
                  : invitation.kind === 'PARTICIPANT'
                    ? 'invited you to track alongside them'
                    : 'invited you to follow their progress'}
              </p>
              <button
                type="button"
                onClick={() => acceptInvitation(invitation.id)}
                className="ff-btn-primary mt-2 w-full py-2.5 text-xs"
              >
                Accept
              </button>
            </div>
          ))}
        </div>
      ) : null}

      {!isSupporter ? (
        <>
          <div>
            <span className="ff-label mb-2 block">What can your people see?</span>
            <div className="space-y-2">
              {SHARING_OPTIONS.map((option) => (
                <ChoiceCard
                  key={option.value}
                  selected={sharing.has(option.value)}
                  onClick={() => toggle(option.value)}
                  title={option.label}
                  hint={option.hint}
                />
              ))}
            </div>
          </div>

          <PrivacyNote>
            Nothing above is on by default, and nothing applies to someone you have not connected
            with. You can change any of it later, per person, in Settings. Progress photos always
            keep their own per-photo setting on top of this.
          </PrivacyNote>

          {!hasChallenge ? (
            <PrivacyNote>
              Not in a challenge? That is fine — personal tracking works on its own. If someone
              sends you a challenge invitation it will be waiting under Profile → Invitations.
            </PrivacyNote>
          ) : null}

          <div className="rounded-2xl border border-hairline/[0.08] bg-surface p-4">
            <div className="ff-label mb-1.5">Invite someone to cheer you on</div>
            <p className="mb-3 text-[12px] leading-relaxed text-slate">
              Optional, and you can do it later. They see only what you switched on above.
            </p>
            {inviteLink ? (
              <>
                <code className="block select-all break-all rounded-xl bg-midnight px-3 py-2.5 text-[11px] font-bold text-lime">
                  {inviteLink}
                </code>
                <p className="mt-2 text-[11px] text-slate">
                  Send them this link. It works once and it is only shown now.
                </p>
                <button
                  type="button"
                  onClick={() => setInviteLink(null)}
                  className="ff-btn-ghost mt-1 w-full py-2 text-xs"
                >
                  Invite someone else
                </button>
              </>
            ) : (
              <div className="flex gap-2">
                <input
                  className="ff-input flex-1"
                  placeholder="Their name"
                  aria-label="Name of the person to invite"
                  value={inviteName}
                  onChange={(e) => setInviteName(e.target.value)}
                />
                <button
                  type="button"
                  disabled={inviteBusy || !inviteName.trim()}
                  onClick={createInvite}
                  className="ff-btn-secondary shrink-0 px-4"
                >
                  Invite
                </button>
              </div>
            )}
          </div>
        </>
      ) : null}

      <div>
        <span className="ff-label mb-2 block">Reminders</span>
        <div className="space-y-2">
          <ChoiceCard
            selected={draft.remindersEnabled !== false}
            onClick={() => patch({ remindersEnabled: true })}
            title="Yes, nudge me"
            hint="Only for the things you track, and never during quiet hours"
          />
          <ChoiceCard
            selected={draft.remindersEnabled === false}
            onClick={() => patch({ remindersEnabled: false })}
            title="No reminders"
            hint="You can switch them on any time"
          />
        </div>
      </div>

      {draft.remindersEnabled !== false ? (
        <>
          <Field label="Best time for a daily nudge">
            <input
              className="ff-input"
              type="time"
              value={draft.reminderTime ?? '20:00'}
              onChange={(e) => patch({ reminderTime: e.target.value })}
            />
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Quiet from">
              <input
                className="ff-input"
                type="time"
                value={draft.quietStart ?? '21:30'}
                onChange={(e) => patch({ quietStart: e.target.value })}
              />
            </Field>
            <Field label="Until">
              <input
                className="ff-input"
                type="time"
                value={draft.quietEnd ?? '07:00'}
                onChange={(e) => patch({ quietEnd: e.target.value })}
              />
            </Field>
          </div>
        </>
      ) : null}
    </StepShell>
  );
}

/* -------------------------------------------------------------- step 9 */

/**
 * "Choose your goblin." Optional by design: plenty of people have nothing
 * they want to quit, and the step says so rather than inventing a habit.
 */
export function StepGoblin(
  props: StepProps & { presets: { key: string; label: string; goblinName: string; goblinStyle: string; icon: string; costly: boolean }[] }
) {
  const { draft, patch, next, back, skip, stepNumber, totalSteps, busy, presets } = props;
  const chosen = draft.pactHabitKey;
  const preset = presets.find((p) => p.key === chosen);

  const projection = projectSavings(
    draft.pactBaselineAmount ?? 0,
    draft.pactBaselinePeriod ?? 'DAY',
    draft.pactCostPerItem ?? 0,
    draft.pactMode ?? 'ELIMINATE',
    draft.pactLimitAmount ?? 0,
    'DAY'
  );

  function choose(key: string) {
    const found = presets.find((p) => p.key === key);
    if (!found) return;
    // The preset brings its whole configuration with it — goal, unit and
    // target — rather than only a name and a goblin.
    const config = presetFor(key);
    patch({
      pactHabitKey: key,
      pactName: key === 'CUSTOM' ? (draft.pactName ?? '') : defaultName(config),
      goblinName: found.goblinName,
      goblinStyle: found.goblinStyle,
      pactTrackMoney: config.trackMoney,
      pactCostPerItem: draft.pactCostPerItem ?? config.costPerUnit ?? null,
      pactMode: config.goalType === 'ABSTAIN' ? 'ELIMINATE' : config.goalType,
      pactUnit: config.unit,
      pactLimitAmount: config.target,
      pactTargetPeriod: config.targetPeriod,
    });
  }

  const goalType =
    draft.pactMode === 'BUILD' ? 'BUILD' : draft.pactMode === 'REDUCE' ? 'REDUCE' : 'ABSTAIN';
  const unitKey = (draft.pactUnit ?? 'TIMES') as UnitKey;
  const unitSpec = UNITS[unitKey] ?? UNITS.CUSTOM;
  const vocab = vocabularyFor({
    name: draft.pactName || 'it',
    habitNoun: habitNounFor(chosen ?? 'CUSTOM', draft.pactName || 'it'),
    goblinName: draft.goblinName || 'your goblin',
    goalType,
    unit: unitKey,
    unitLabel: draft.pactUnitLabel ?? null,
    target: draft.pactLimitAmount ?? null,
    targetPeriod: draft.pactTargetPeriod ?? 'DAY',
    baseline: draft.pactBaselineAmount ?? null,
    baselinePeriod: (draft.pactBaselinePeriod === 'WEEK' ? 'WEEK' : 'DAY') as 'DAY' | 'WEEK',
    costPerUnit: draft.pactCostPerItem ?? null,
    trackMoney: draft.pactTrackMoney ?? false,
  });

  return (
    <StepShell
      title="What habit do you want to conquer?"
      intro="Give it a name and a face and it becomes something to beat. Entirely optional — skip it and you can start one any time."
      stepNumber={stepNumber}
      totalSteps={totalSteps}
      onNext={next}
      onBack={back}
      onSkip={skip}
      busy={busy}
      nextLabel={chosen ? 'Continue' : 'Not right now'}
    >
      <div className="grid grid-cols-2 gap-2">
        {presets.map((option) => (
          <button
            key={option.key}
            type="button"
            onClick={() => choose(option.key)}
            aria-pressed={chosen === option.key}
            className={`flex items-center gap-2 rounded-2xl border p-3 text-left transition active:scale-[0.99] ${
              chosen === option.key ? 'border-lime bg-lime/[0.09]' : 'border-hairline/[0.1] bg-surface'
            }`}
          >
            <span className="text-lg">{option.icon}</span>
            <span className="min-w-0 text-[13px] font-bold text-cream">{option.label}</span>
          </button>
        ))}
      </div>

      {chosen ? (
        <>
          <div className="ff-card flex items-center gap-4">
            <Goblin size={72} mood="smug" style={(draft.goblinStyle ?? 'CUP') as GoblinStyle} />
            <div className="min-w-0 flex-1">
              <Field label="Name your goblin">
                <input
                  className="ff-input"
                  value={draft.goblinName ?? ''}
                  onChange={(e) => patch({ goblinName: e.target.value })}
                  placeholder={preset?.goblinName ?? 'My Goblin'}
                />
              </Field>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {GOBLIN_STYLES.map((style) => (
              <button
                key={style.value}
                type="button"
                onClick={() => patch({ goblinStyle: style.value })}
                aria-label={`Goblin style: ${style.label}`}
                aria-pressed={(draft.goblinStyle ?? 'CUP') === style.value}
                className={`rounded-xl border p-1.5 transition ${
                  (draft.goblinStyle ?? 'CUP') === style.value
                    ? 'border-lime bg-lime/10'
                    : 'border-hairline/[0.1]'
                }`}
              >
                <Goblin size={34} style={style.value} mood="smug" />
              </button>
            ))}
          </div>

          <Field label="Name your pact">
            <input
              className="ff-input"
              value={draft.pactName ?? ''}
              onChange={(e) => patch({ pactName: e.target.value })}
              placeholder="No energy drinks"
            />
          </Field>

          <div className="space-y-2">
            {GOAL_TYPES.map((goal) => (
              <ChoiceCard
                key={goal.key}
                selected={goalType === goal.key}
                onClick={() =>
                  patch({ pactMode: goal.key === 'ABSTAIN' ? 'ELIMINATE' : goal.key })
                }
                title={goal.label}
                hint={goal.hint}
              />
            ))}
          </div>

          {goalType !== 'ABSTAIN' ? (
            <>
              <Field label="What are you counting?">
                <div className="flex flex-wrap gap-2">
                  {UNIT_CHOICES.map((key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => patch({ pactUnit: key })}
                      aria-pressed={unitKey === key}
                      className={`rounded-xl border px-3 py-2 text-[13px] font-semibold transition ${
                        unitKey === key
                          ? 'border-lime bg-lime/[0.09] text-cream'
                          : 'border-hairline/[0.1] bg-surface text-slate'
                      }`}
                    >
                      {key === 'DONE' ? 'Just done or not' : UNITS[key].many}
                    </button>
                  ))}
                </div>
              </Field>

              {unitKey === 'CUSTOM' ? (
                <Field label="What is one of them called?">
                  <input
                    className="ff-input"
                    placeholder="episodes, chapters, laps…"
                    value={draft.pactUnitLabel ?? ''}
                    onChange={(e) => patch({ pactUnitLabel: e.target.value })}
                  />
                </Field>
              ) : null}

              <Field label={goalType === 'REDUCE' ? 'Your limit' : 'Your target'}>
                <div className="flex gap-2">
                  <input
                    className="ff-input flex-1"
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step={unitSpec.integer ? '1' : 'any'}
                    placeholder={goalType === 'REDUCE' ? '30' : '20'}
                    aria-label={goalType === 'REDUCE' ? 'Limit amount' : 'Target amount'}
                    value={draft.pactLimitAmount ?? ''}
                    onChange={(e) =>
                      patch({ pactLimitAmount: e.target.value ? Number(e.target.value) : null })
                    }
                  />
                  <select
                    className="ff-input w-32"
                    aria-label="Goal period"
                    value={draft.pactTargetPeriod ?? 'DAY'}
                    onChange={(e) =>
                      patch({ pactTargetPeriod: e.target.value as 'DAY' | 'WEEK' })
                    }
                  >
                    <option value="DAY">a day</option>
                    <option value="WEEK">a week</option>
                  </select>
                </div>
                <p className="mt-1.5 text-[11px] text-slate">{vocab.targetSentence}</p>
              </Field>
            </>
          ) : null}

          <Field
            label={
              goalType === 'BUILD'
                ? 'How much were you managing before?'
                : 'How much were you having?'
            }
            hint="Only used to estimate what you avoid. Leave it blank if you would rather not guess."
          >
            <div className="flex gap-2">
              <input
                className="ff-input flex-1"
                type="number"
                inputMode="decimal"
                placeholder="2"
                value={draft.pactBaselineAmount ?? ''}
                onChange={(e) =>
                  patch({ pactBaselineAmount: e.target.value ? Number(e.target.value) : null })
                }
              />
              <select
                className="ff-input w-32"
                aria-label="Baseline period"
                value={draft.pactBaselinePeriod ?? 'DAY'}
                onChange={(e) =>
                  patch({ pactBaselinePeriod: e.target.value as 'DAY' | 'WEEK' | 'MONTH' })
                }
              >
                <option value="DAY">a day</option>
                <option value="WEEK">a week</option>
                <option value="MONTH">a month</option>
              </select>
            </div>
          </Field>

          <label
            className={`flex items-center justify-between rounded-2xl border border-hairline/[0.1] bg-surface px-4 py-3 ${
              goalType === 'BUILD' || unitKey === 'DONE' || unitKey === 'DOLLARS' ? 'hidden' : ''
            }`}
          >
            <span className="text-[14px] font-bold text-cream">Track money saved</span>
            <input
              type="checkbox"
              className="h-5 w-5 accent-lime"
              checked={draft.pactTrackMoney ?? false}
              onChange={(e) => patch({ pactTrackMoney: e.target.checked })}
            />
          </label>

          {draft.pactTrackMoney && goalType !== 'BUILD' ? (
            <Field label={`Average cost per ${vocab.unitName(1)}`}>
              <input
                className="ff-input"
                type="number"
                inputMode="decimal"
                step="0.01"
                placeholder="3.00"
                value={draft.pactCostPerItem ?? ''}
                onChange={(e) =>
                  patch({ pactCostPerItem: e.target.value ? Number(e.target.value) : null })
                }
              />
            </Field>
          ) : null}

          {draft.pactTrackMoney && goalType !== 'BUILD' && projection.perDay > 0 ? (
            <div className="rounded-2xl border border-lime/25 bg-lime/[0.07] p-4">
              <div className="ff-label text-lime">If this holds, you would save</div>
              <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1.5 text-[13px]">
                {[
                  ['A week', projection.perWeek],
                  ['30 days', projection.days30],
                  ['90 days', projection.days90],
                  ['A year', projection.perYear],
                ].map(([label, value]) => (
                  <div key={label as string} className="flex justify-between">
                    <span className="text-slate">{label}</span>
                    <span className="font-bold tabular-nums text-cream">
                      {(value as number).toLocaleString('en-US', {
                        style: 'currency',
                        currency: 'USD',
                        maximumFractionDigits: 0,
                      })}
                    </span>
                  </div>
                ))}
              </div>
              <p className="mt-2 text-[11px] leading-relaxed text-slate">
                A projection. What you actually bank is counted from the days you record.
              </p>
            </div>
          ) : null}

          <Field label="Why does this matter?" hint="You will see this when a craving hits.">
            <textarea
              className="ff-input min-h-[4.5rem] resize-none"
              value={draft.pactMotivation ?? ''}
              onChange={(e) => patch({ pactMotivation: e.target.value })}
              placeholder="So I can keep up with my kids."
            />
          </Field>

          <label className="flex items-center justify-between rounded-2xl border border-hairline/[0.1] bg-surface px-4 py-3">
            <span>
              <span className="block text-[14px] font-bold text-cream">Share with supporters</span>
              <span className="block text-[11px] text-slate">Streak and milestones only</span>
            </span>
            <input
              type="checkbox"
              className="h-5 w-5 accent-lime"
              checked={draft.pactShare ?? false}
              onChange={(e) => patch({ pactShare: e.target.checked })}
            />
          </label>
        </>
      ) : (
        <PrivacyNote>
          Nothing you want to quit right now? That is a perfectly good answer. You can start a pact
          later from My Pacts whenever something comes to mind.
        </PrivacyNote>
      )}
    </StepShell>
  );
}
