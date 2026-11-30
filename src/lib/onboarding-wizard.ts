import 'server-only';
import { prisma } from './prisma';
import { todayKey } from './dates';
import { DEFAULT_MODULES } from './context';
import { seedNewUserDefaults } from './onboarding';
import { presetFor } from './pacts';
import { defaultName } from './pact-draft';
import { Prisma } from '@prisma/client';
import type { FamilyModule, TrackingModule } from '@prisma/client';
import {
  DEFAULT_SHARING,
  ONBOARDING_VERSION,
  type OnboardingDraft,
  type SharingKey,
} from './onboarding-types';
import { suggestProtein, suggestWaterMl } from './energy';

/**
 * Which family modules each sharing switch grants. The wizard speaks in terms
 * people recognise; this is the translation into the permission rows that
 * actually gate the API.
 */
const SHARING_TO_FAMILY_MODULES: Record<SharingKey, FamilyModule[]> = {
  // Challenge membership and the community feed are governed by the
  // relationship itself and by each post's visibility, not by a module grant.
  CHALLENGE: [],
  PACTS: ['POP_PACT', 'MILESTONES'],
  FOOD: ['DAILY_CHECKIN'],
  WATER: ['WATER'],
  HABITS: ['TINY_WINS'],
  ACTIVITY: ['WALKING', 'RUCKING', 'WORKOUTS'],
  UPDATES: ['TIMELINE'],
};

export function sharingToFamilyModules(sharing: SharingKey[]): FamilyModule[] {
  const out = new Set<FamilyModule>();
  for (const key of sharing) {
    for (const name of SHARING_TO_FAMILY_MODULES[key] ?? []) out.add(name);
  }
  return Array.from(out);
}

export type OnboardingState = {
  needed: boolean;
  draft: OnboardingDraft;
};

/**
 * Builds the starting draft. An existing account's answers are read out of
 * what they already have, so nobody retypes their height or loses a goal they
 * set months ago. A saved draft always wins over the derived values.
 */
export async function loadOnboarding(userId: string): Promise<OnboardingState> {
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    include: { preference: true, notificationPref: true },
  });

  const needed =
    user.onboardingCompletedAt === null || user.onboardingVersion < ONBOARDING_VERSION;

  const prefs = user.preference;
  const modules = await prisma.moduleSetting.findMany({ where: { userId } });
  const latestWeight = await prisma.weightEntry.findFirst({
    where: { userId },
    orderBy: { loggedAt: 'desc' },
    select: { weightKg: true },
  });

  const derived: OnboardingDraft = {
    step: 1,
    displayName: user.displayName ?? user.name,
    role: user.isParticipant ? 'PARTICIPANT' : 'SUPPORTER',
    birthYear: prefs?.birthYear ?? null,
    heightCm: prefs?.heightCm ?? null,
    weightKg: latestWeight?.weightKg ?? prefs?.startWeightKg ?? null,
    metabolicSex: prefs?.metabolicSex ?? null,
    activityLevel: prefs?.activityLevel ?? 'LIGHTLY_ACTIVE',
    weightUnit: prefs?.weightUnit ?? 'LB',
    volumeUnit: prefs?.volumeUnit ?? 'OZ',
    distanceUnit: prefs?.distanceUnit ?? 'MI',
    goals: prefs?.goals ?? [],
    startWeightKg: prefs?.startWeightKg ?? latestWeight?.weightKg ?? null,
    goalWeightKg: prefs?.goalWeightKg ?? null,
    goalTargetDate: prefs?.goalTargetDate ? prefs.goalTargetDate.toISOString().slice(0, 10) : null,
    weeklyWeightDeltaKg: prefs?.weeklyWeightDeltaKg ?? null,
    calorieChoice:
      prefs?.calorieGoalSource === 'NOT_TRACKED'
        ? 'SKIP'
        : prefs?.calorieGoalSource === 'CLINICIAN'
          ? 'CLINICIAN'
          : prefs?.calorieGoalSource === 'CALCULATED'
            ? 'RECOMMENDED'
            : undefined,
    calorieGoal: prefs?.dailyCalorieGoal ?? null,
    modules:
      modules.length > 0
        ? modules.filter((m) => m.enabled).map((m) => m.module)
        : DEFAULT_MODULES.filter((m) => m.enabled).map((m) => m.module),
    proteinGoal: prefs?.dailyProteinGoal ?? null,
    waterMl: prefs?.dailyWaterMl ?? null,
    stepGoal: prefs?.dailyStepGoal ?? null,
    walkMinutes: prefs?.dailyWalkMinutes ?? null,
    weeklyWorkoutGoal: prefs?.weeklyWorkoutGoal ?? null,
    sleepMinutes: prefs?.dailySleepMinutes ?? null,
    photoIntervalDays: prefs?.photoIntervalDays ?? 7,
    weighInFrequency: prefs?.weighInFrequency ?? 'DAILY',
    habits: [],
    sharing: DEFAULT_SHARING,
    remindersEnabled: user.notificationPref?.enabled ?? true,
    quietStart: user.notificationPref?.quietStart ?? '21:30',
    quietEnd: user.notificationPref?.quietEnd ?? '07:00',
    reminderTime: user.notificationPref?.eveningCheckTime ?? '20:00',
  };

  const saved = (user.onboardingDraft as OnboardingDraft | null) ?? null;
  return { needed, draft: saved ? { ...derived, ...saved } : derived };
}

export async function saveDraft(userId: string, draft: OnboardingDraft): Promise<void> {
  await prisma.user.update({
    where: { id: userId },
    data: { onboardingDraft: draft as unknown as Prisma.InputJsonValue },
  });
}

/** Habits the wizard can create from a tick box rather than a form. */
const SUGGESTED_HABITS: Record<string, { name: string; identity: string }> = {
  PRAYER: { name: 'Pray', identity: 'I am someone who starts the day grounded.' },
  BIBLE_READING: { name: 'Read scripture', identity: 'I am someone who feeds more than his body.' },
};

/**
 * Applies the finished wizard.
 *
 * Deliberately additive: it writes preferences, module switches, habits and
 * sharing grants, and it never deletes a log entry, a photo or a relationship.
 * Re-running setup later therefore cannot cost anyone their history.
 */
export async function completeOnboarding(
  userId: string,
  draft: OnboardingDraft,
  timezone = 'America/Chicago'
): Promise<void> {
  const role = draft.role ?? 'PARTICIPANT';
  const isParticipant = role !== 'SUPPORTER';

  // Setup is marked complete at the very end, once everything it promised has
  // actually been applied. If any step below fails, the person is returned to
  // the wizard with their draft intact rather than dropped into a half-set-up
  // app that believes it is finished.
  await prisma.user.update({
    where: { id: userId },
    data: { displayName: draft.displayName?.trim() || null, isParticipant },
  });

  if (!isParticipant) {
    // A supporter has no health setup to apply, and no modules to switch on.
    await markComplete(userId);
    return;
  }

  await seedNewUserDefaults(userId);

  const selected = new Set((draft.modules ?? []).filter(Boolean));
  const calorieSource =
    draft.calorieChoice === 'SKIP'
      ? 'NOT_TRACKED'
      : draft.calorieChoice === 'CLINICIAN'
        ? 'CLINICIAN'
        : draft.calorieChoice === 'CUSTOM'
          ? 'CUSTOM'
          : draft.calorieChoice === 'RECOMMENDED'
            ? 'CALCULATED'
            : 'DEFAULT';

  // Opting out of calorie tracking means the module goes off too, rather than
  // leaving a food screen that nags for a number they declined to set.
  if (draft.calorieChoice === 'SKIP') selected.delete('CALORIES');

  await prisma.userPreference.upsert({
    where: { userId },
    create: { userId },
    update: {},
  });

  await prisma.userPreference.update({
    where: { userId },
    data: {
      weightUnit: draft.weightUnit ?? undefined,
      volumeUnit: draft.volumeUnit ?? undefined,
      distanceUnit: draft.distanceUnit ?? undefined,
      birthYear: draft.birthYear ?? null,
      heightCm: draft.heightCm ?? null,
      metabolicSex: draft.metabolicSex ?? null,
      activityLevel: draft.activityLevel ?? undefined,
      goals: draft.goals ?? [],
      startWeightKg: draft.startWeightKg ?? draft.weightKg ?? null,
      goalWeightKg: draft.goalWeightKg ?? null,
      goalTargetDate: draft.goalTargetDate ? new Date(`${draft.goalTargetDate}T00:00:00.000Z`) : null,
      weeklyWeightDeltaKg: draft.weeklyWeightDeltaKg ?? null,
      calorieGoalSource: calorieSource,
      pregnantOrNursing: draft.isPregnantOrNursing ?? false,
      dailyCalorieGoal: draft.calorieGoal && draft.calorieChoice !== 'SKIP' ? draft.calorieGoal : undefined,
      dailyProteinGoal: selected.has('PROTEIN')
        ? (draft.proteinGoal ?? suggestProtein(draft.weightKg ?? null, draft.goalWeightKg ?? null))
        : null,
      dailyWaterMl: selected.has('WATER')
        ? (draft.waterMl ?? suggestWaterMl(draft.weightKg ?? null, draft.goalWeightKg ?? null))
        : undefined,
      dailyStepGoal: draft.stepGoal ?? undefined,
      dailyWalkMinutes: draft.walkMinutes ?? undefined,
      weeklyWorkoutGoal: draft.weeklyWorkoutGoal ?? undefined,
      dailySleepMinutes: draft.sleepMinutes ?? undefined,
      photoIntervalDays: draft.photoIntervalDays ?? undefined,
      weighInFrequency: draft.weighInFrequency ?? undefined,
    },
  });

  // Module switches. Every known module gets a row so nothing is ambiguous,
  // and historical data is untouched either way.
  for (const definition of DEFAULT_MODULES) {
    await prisma.moduleSetting.upsert({
      where: { userId_module: { userId, module: definition.module } },
      create: {
        userId,
        module: definition.module,
        enabled: selected.has(definition.module),
        sortOrder: DEFAULT_MODULES.indexOf(definition),
      },
      update: { enabled: selected.has(definition.module) },
    });
  }

  // The pact from "Choose your goblin", if they made one. Skipping the step
  // leaves them with no pact at all rather than a soda one they never asked
  // for; the module stays on so they can start one whenever.
  if (draft.pactHabitKey) {
    const preset = presetFor(draft.pactHabitKey);
    const existing = await prisma.pact.findFirst({
      where: { userId, habitKey: draft.pactHabitKey },
    });
    if (!existing) {
      const start = todayKey(timezone);
      await prisma.pact.create({
        data: {
          userId,
          name: draft.pactName?.trim() || defaultName(preset),
          habitKey: draft.pactHabitKey,
          goblinName: draft.goblinName?.trim() || preset.goblinName,
          goblinStyle: draft.goblinStyle || preset.goblinStyle,
          goblinIcon: preset.icon,
          motivation: draft.pactMotivation?.trim() || null,
          mode: draft.pactMode ?? (preset.goalType === 'ABSTAIN' ? 'ELIMINATE' : preset.goalType),
          startDate: start,
          streakStart: start,
          // Both columns are written: the old one for anything still reading
          // it, the new one because that is what the engine judges by.
          limitAmount: draft.pactLimitAmount ?? preset.target ?? null,
          limitPeriod: draft.pactTargetPeriod ?? preset.targetPeriod,
          targetAmount: draft.pactLimitAmount ?? preset.target ?? null,
          targetPeriod: draft.pactTargetPeriod ?? preset.targetPeriod,
          unit: draft.pactUnit ?? preset.unit,
          unitLabel: draft.pactUnitLabel?.trim() || null,
          baselineAmount: draft.pactBaselineAmount ?? null,
          baselinePeriod: draft.pactBaselinePeriod ?? 'DAY',
          costPerItem: draft.pactTrackMoney ? (draft.pactCostPerItem ?? null) : null,
          trackMoney: draft.pactTrackMoney ?? false,
          shareWithSupporters: draft.pactShare ?? false,
        },
      });
    }
  }

  // Habits: the ones they typed, plus the two that are modules of their own.
  const wanted = [...(draft.habits ?? []).map((h) => h.trim()).filter(Boolean)];
  for (const [module, habit] of Object.entries(SUGGESTED_HABITS)) {
    if (selected.has(module as TrackingModule)) wanted.push(habit.name);
  }
  for (const name of wanted) {
    const existing = await prisma.habit.findFirst({ where: { userId, name } });
    if (existing) {
      if (!existing.active) await prisma.habit.update({ where: { id: existing.id }, data: { active: true } });
      continue;
    }
    const preset = Object.values(SUGGESTED_HABITS).find((h) => h.name === name);
    await prisma.habit.create({
      data: { userId, name, identityStatement: preset?.identity ?? null },
    });
  }

  // Reminder preferences.
  await prisma.notificationPreference.upsert({
    where: { userId },
    create: {
      userId,
      enabled: draft.remindersEnabled ?? true,
      quietStart: draft.quietStart ?? '21:30',
      quietEnd: draft.quietEnd ?? '07:00',
      eveningCheckTime: draft.reminderTime ?? '20:00',
    },
    update: {
      enabled: draft.remindersEnabled ?? true,
      quietStart: draft.quietStart ?? undefined,
      quietEnd: draft.quietEnd ?? undefined,
      eveningCheckTime: draft.reminderTime ?? undefined,
      // Reminders for modules they switched off would be noise.
      waterEnabled: selected.has('WATER') ? undefined : false,
      popEnabled: selected.has('POP_PACT') ? undefined : false,
      moveEnabled: selected.has('WALKING') ? undefined : false,
      fastMilestonesEnabled: selected.has('FASTING') ? undefined : false,
      foodLogEnabled: selected.has('CALORIES') ? undefined : false,
      weighInEnabled: selected.has('WEIGHT') ? undefined : false,
      photoReminderEnabled: selected.has('PHOTOS') ? undefined : false,
      checkInEnabled: selected.has('DAILY_CHECKIN') ? undefined : false,
    },
  });

  // Sharing: apply to every live relationship this person owns. Switches left
  // off remove nothing that was granted before, and grant nothing new.
  const sharing = draft.sharing ?? [];
  if (sharing.length > 0) {
    const grants = sharingToFamilyModules(sharing);
    const relationships = await prisma.familyRelationship.findMany({
      where: { ownerId: userId, enabled: true },
      select: { id: true },
    });
    for (const relationship of relationships) {
      for (const grant of grants) {
        await prisma.viewerModulePermission.upsert({
          where: { relationshipId_module: { relationshipId: relationship.id, module: grant } },
          create: { relationshipId: relationship.id, module: grant, enabled: true },
          update: { enabled: true },
        });
      }
    }
  }

  await markComplete(userId);
}

/** The last thing to happen, and the only thing that clears the draft. */
async function markComplete(userId: string): Promise<void> {
  await prisma.user.update({
    where: { id: userId },
    data: {
      onboardingCompletedAt: new Date(),
      onboardingVersion: ONBOARDING_VERSION,
      onboardingDraft: Prisma.DbNull,
    },
  });
}
