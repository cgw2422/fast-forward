import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getContext } from '@/lib/context';
import { requireUser } from '@/lib/auth';
import { handler, fail } from '@/lib/api';
import { sanitiseTracked } from '@/lib/nutrients';
import { displayToKg, displayToMl } from '@/lib/units';

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM');

const notificationSchema = z.object({
  section: z.literal('notifications'),
  enabled: z.boolean().optional(),
  nagLevel: z.number().int().min(1).max(5).optional(),
  personality: z.enum(['PROFESSIONAL', 'FRIENDLY', 'DAD_JOKES', 'UNHINGED']).optional(),
  quietStart: hhmm.optional(),
  quietEnd: hhmm.optional(),
  waterEnabled: z.boolean().optional(),
  waterIntervalMinutes: z.number().int().min(15).max(480).optional(),
  waterWindowStart: hhmm.optional(),
  waterWindowEnd: hhmm.optional(),
  waterIdleMinutes: z.number().int().min(0).max(480).optional(),
  waterStopAfterGoal: z.boolean().optional(),
  popEnabled: z.boolean().optional(),
  popTime: hhmm.optional(),
  moveEnabled: z.boolean().optional(),
  moveTime: hhmm.optional(),
  fastMilestonesEnabled: z.boolean().optional(),
  habitStackEnabled: z.boolean().optional(),
  familyMessagesEnabled: z.boolean().optional(),
  sharedUpdatesEnabled: z.boolean().optional(),
  connectionRequestsEnabled: z.boolean().optional(),
  sharedWinsEnabled: z.boolean().optional(),
  foodLogEnabled: z.boolean().optional(),
  foodLogTime: hhmm.optional(),
  weighInEnabled: z.boolean().optional(),
  weighInTime: hhmm.optional(),
  photoReminderEnabled: z.boolean().optional(),
  weeklyReportEnabled: z.boolean().optional(),
  weeklyRecapEnabled: z.boolean().optional(),
  checkInEnabled: z.boolean().optional(),
  checkInTime: hhmm.optional(),
  challengeMilestonesEnabled: z.boolean().optional(),
  eveningCheckEnabled: z.boolean().optional(),
  eveningCheckTime: hhmm.optional(),
});

const preferenceSchema = z.object({
  section: z.literal('preferences'),
  weightUnit: z.enum(['LB', 'KG']).optional(),
  volumeUnit: z.enum(['OZ', 'ML', 'L']).optional(),
  distanceUnit: z.enum(['MI', 'KM']).optional(),
  use24Hour: z.boolean().optional(),
  dailyWater: z.number().positive().optional(),
  dailyWalkMinutes: z.number().int().positive().max(1440).optional(),
  tinyWalkMinutes: z.number().int().positive().max(1440).optional(),
  dailyStepGoal: z.number().int().nonnegative().max(200000).optional(),
  // The same floor the recommendation engine enforces: a target typed here
  // cannot go lower than one the calculator would have refused to suggest.
  dailyCalorieGoal: z.number().int().min(1000).max(10000).optional(),
  dailyProteinGoal: z.number().int().min(0).max(500).nullable().optional(),
  weeklyWorkoutGoal: z.number().int().min(0).max(21).optional(),
  photoIntervalDays: z.number().int().min(0).max(90).optional(),
  weighInFrequency: z.enum(['DAILY', 'WEEKLY', 'OCCASIONALLY', 'NEVER']).optional(),
  activityLevel: z
    .enum(['SEDENTARY', 'LIGHTLY_ACTIVE', 'MODERATELY_ACTIVE', 'VERY_ACTIVE', 'EXTREMELY_ACTIVE'])
    .optional(),
  defaultFastHours: z.number().positive().nullable().optional(),
  goalWeight: z.number().positive().nullable().optional(),
  weightTrendDays: z.number().int().min(1).max(60).optional(),
  weightComparePeriodDays: z.number().int().min(1).max(365).optional(),
  safetyNoticeHours: z.number().int().min(12).max(240).optional(),
  pregnantOrNursing: z.boolean().optional(),
  /** Which nutrients to show on food cards and charts. */
  trackedNutrients: z.array(z.string().max(32)).max(40).optional(),
});

const profileSchema = z.object({
  section: z.literal('profile'),
  name: z.string().min(1).max(80).optional(),
  timezone: z.string().min(1).max(80).optional(),
  theme: z.enum(['dark', 'light']).optional(),
});

const modulesSchema = z.object({
  section: z.literal('modules'),
  modules: z.array(z.object({ module: z.string(), enabled: z.boolean() })),
});

const schema = z.discriminatedUnion('section', [
  notificationSchema,
  preferenceSchema,
  profileSchema,
  modulesSchema,
]);

export async function PATCH(request: Request) {
  const parsed = schema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return fail(parsed.error.issues[0].message, 422);

  return handler(async () => {
    const input = parsed.data;

    // Name, timezone and theme belong to the account, so supporters — who have
    // no health data and therefore no tracking context — can change theirs too.
    if (input.section === 'profile') {
      const user = await requireUser();
      await prisma.user.update({
        where: { id: user.id },
        data: {
          name: input.name ?? undefined,
          timezone: input.timezone ?? undefined,
          theme: input.theme ?? undefined,
        },
      });
      return { ok: true };
    }

    const ctx = await getContext();

    if (input.section === 'notifications') {
      const { section, ...fields } = input;
      void section;
      await prisma.notificationPreference.upsert({
        where: { userId: ctx.user.id },
        update: fields,
        create: { userId: ctx.user.id, ...fields },
      });
      return { ok: true };
    }

    if (input.section === 'preferences') {
      // Goals arrive in the user's display unit; store canonical.
      const volumeUnit = input.volumeUnit ?? ctx.prefs.volumeUnit;
      const weightUnit = input.weightUnit ?? ctx.prefs.weightUnit;

      await prisma.userPreference.update({
        where: { userId: ctx.user.id },
        data: {
          weightUnit: input.weightUnit ?? undefined,
          volumeUnit: input.volumeUnit ?? undefined,
          distanceUnit: input.distanceUnit ?? undefined,
          use24Hour: input.use24Hour ?? undefined,
          dailyWaterMl: input.dailyWater !== undefined ? displayToMl(input.dailyWater, volumeUnit) : undefined,
          dailyWalkMinutes: input.dailyWalkMinutes ?? undefined,
          tinyWalkMinutes: input.tinyWalkMinutes ?? undefined,
          dailyStepGoal: input.dailyStepGoal ?? undefined,
          dailyCalorieGoal: input.dailyCalorieGoal ?? undefined,
          // Typing a number makes it theirs, so nothing recalculates it later.
          calorieGoalSource: input.dailyCalorieGoal === undefined ? undefined : 'CUSTOM',
          dailyProteinGoal: input.dailyProteinGoal === undefined ? undefined : input.dailyProteinGoal,
          weeklyWorkoutGoal: input.weeklyWorkoutGoal ?? undefined,
          photoIntervalDays: input.photoIntervalDays ?? undefined,
          weighInFrequency: input.weighInFrequency ?? undefined,
          activityLevel: input.activityLevel ?? undefined,
          defaultFastHours: input.defaultFastHours === undefined ? undefined : input.defaultFastHours,
          goalWeightKg:
            input.goalWeight === undefined
              ? undefined
              : input.goalWeight === null
                ? null
                : displayToKg(input.goalWeight, weightUnit),
          weightTrendDays: input.weightTrendDays ?? undefined,
          weightComparePeriodDays: input.weightComparePeriodDays ?? undefined,
          safetyNoticeHours: input.safetyNoticeHours ?? undefined,
          pregnantOrNursing: input.pregnantOrNursing ?? undefined,
          // Validated against the registry so an unknown key can never be
          // stored and later crash a chart.
          trackedNutrients:
            input.trackedNutrients === undefined ? undefined : sanitiseTracked(input.trackedNutrients),
        },
      });
      return { ok: true };
    }

    await prisma.$transaction(
      input.modules.map((m) =>
        prisma.moduleSetting.updateMany({
          where: { userId: ctx.user.id, module: m.module as never },
          data: { enabled: m.enabled },
        })
      )
    );
    return { ok: true };
  });
}
