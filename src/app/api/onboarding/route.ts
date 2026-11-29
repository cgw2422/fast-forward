import { z } from 'zod';
import { requireUser } from '@/lib/auth';
import { handler, fail } from '@/lib/api';
import { completeOnboarding, loadOnboarding, saveDraft } from '@/lib/onboarding-wizard';
import type { OnboardingDraft } from '@/lib/onboarding-types';

/**
 * Loose on purpose: the wizard autosaves partial answers constantly, and a
 * half-filled draft is the normal case. Everything is validated properly when
 * it is applied, and the draft itself is only ever read back to its owner.
 */
const draftSchema = z
  .object({
    step: z.number().int().min(1).max(9).optional(),
    displayName: z.string().max(80).optional(),
    role: z.enum(['PARTICIPANT', 'SUPPORTER', 'BOTH']).optional(),
    birthYear: z.number().int().min(1900).max(2100).nullable().optional(),
    heightCm: z.number().positive().max(300).nullable().optional(),
    weightKg: z.number().positive().max(500).nullable().optional(),
    metabolicSex: z.enum(['FEMALE', 'MALE']).nullable().optional(),
    activityLevel: z
      .enum(['SEDENTARY', 'LIGHTLY_ACTIVE', 'MODERATELY_ACTIVE', 'VERY_ACTIVE', 'EXTREMELY_ACTIVE'])
      .optional(),
    weightUnit: z.enum(['LB', 'KG']).optional(),
    volumeUnit: z.enum(['OZ', 'ML', 'L']).optional(),
    distanceUnit: z.enum(['MI', 'KM']).optional(),
    goals: z.array(z.string().max(40)).max(20).optional(),
    startWeightKg: z.number().positive().max(500).nullable().optional(),
    goalWeightKg: z.number().positive().max(500).nullable().optional(),
    goalTargetDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
    weeklyWeightDeltaKg: z.number().min(0).max(2).nullable().optional(),
    calorieChoice: z.enum(['RECOMMENDED', 'CUSTOM', 'CLINICIAN', 'SKIP']).optional(),
    // The floor is enforced again here: a typed number cannot smuggle in an
    // unsafe target that the recommendation engine would have refused.
    calorieGoal: z.number().int().min(1000).max(10000).nullable().optional(),
    isMinor: z.boolean().optional(),
    isPregnantOrNursing: z.boolean().optional(),
    modules: z.array(z.string().max(40)).max(60).optional(),
    proteinGoal: z.number().int().min(0).max(500).nullable().optional(),
    waterMl: z.number().min(0).max(10000).nullable().optional(),
    stepGoal: z.number().int().min(0).max(200000).nullable().optional(),
    walkMinutes: z.number().int().min(0).max(1440).nullable().optional(),
    weeklyWorkoutGoal: z.number().int().min(0).max(21).nullable().optional(),
    sleepMinutes: z.number().int().min(0).max(1440).nullable().optional(),
    photoIntervalDays: z.number().int().min(0).max(90).nullable().optional(),
    weighInFrequency: z.enum(['DAILY', 'WEEKLY', 'OCCASIONALLY', 'NEVER']).optional(),
    habits: z.array(z.string().max(80)).max(12).optional(),
    pactHabitKey: z.string().max(40).optional(),
    pactName: z.string().max(60).optional(),
    goblinName: z.string().max(60).optional(),
    goblinStyle: z.string().max(20).optional(),
    pactMode: z.enum(['ELIMINATE', 'REDUCE', 'BUILD']).optional(),
    pactUnit: z.string().min(1).max(20).optional(),
    pactUnitLabel: z.string().max(30).optional(),
    pactTargetPeriod: z.enum(['DAY', 'WEEK']).optional(),
    pactLimitAmount: z.number().min(0).max(1000).nullable().optional(),
    pactBaselineAmount: z.number().min(0).max(1000).nullable().optional(),
    pactBaselinePeriod: z.enum(['DAY', 'WEEK', 'MONTH']).optional(),
    pactCostPerItem: z.number().min(0).max(10000).nullable().optional(),
    pactTrackMoney: z.boolean().optional(),
    pactMotivation: z.string().max(500).optional(),
    pactShare: z.boolean().optional(),
    sharing: z.array(z.string().max(32)).max(20).optional(),
    remindersEnabled: z.boolean().optional(),
    quietStart: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
    quietEnd: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
    reminderTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
  })
  .strict();

const bodySchema = z.object({
  action: z.enum(['save', 'complete']).default('save'),
  draft: draftSchema,
});

export async function GET() {
  return handler(async () => {
    const user = await requireUser();
    return loadOnboarding(user.id);
  });
}

export async function POST(request: Request) {
  const parsed = bodySchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return fail(parsed.error.issues[0].message, 422);

  return handler(async () => {
    const user = await requireUser();
    const draft = parsed.data.draft as OnboardingDraft;

    if (parsed.data.action === 'complete') {
      await completeOnboarding(user.id, draft, user.timezone);
      return { ok: true, completed: true };
    }

    await saveDraft(user.id, draft);
    return { ok: true };
  });
}
