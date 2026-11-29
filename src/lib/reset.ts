import 'server-only';
import { prisma } from './prisma';
import { storage } from './storage';
import { Prisma } from '@prisma/client';

/**
 * Wipes one person's tracking data and nothing else.
 *
 * Every statement below is scoped to a single `userId`. Nothing here touches
 * another account's rows, a shared challenge, or a relationship: those belong
 * to more than one person and are not this person's to delete.
 *
 * Kept deliberately: the account and its credentials, display name, profile
 * picture, capabilities (including administrator), every relationship in both
 * directions, and challenge membership — leaving a challenge is a separate,
 * explicit choice.
 */
export type ResetSummary = {
  deleted: Record<string, number>;
  photoObjectsRemoved: number;
  photoObjectsFailed: number;
};

export async function resetPersonalData(
  userId: string,
  options: { leaveChallenges: boolean }
): Promise<ResetSummary> {
  const deleted: Record<string, number> = {};
  const note = (name: string, count: number) => {
    if (count > 0) deleted[name] = count;
  };

  // Photo bytes live outside the database, so they are collected first and
  // removed after the rows are gone: an orphaned object is recoverable, an
  // orphaned row pointing at deleted bytes is not.
  const photos = await prisma.progressPhoto.findMany({
    where: { userId },
    select: { storageKey: true },
  });

  // Scheduled pushes must not fire about data that no longer exists.
  note('notificationLogs', (await prisma.notificationLog.deleteMany({ where: { userId } })).count);

  // --- food
  note('foodLog', (await prisma.foodLogEntry.deleteMany({ where: { userId } })).count);
  note('savedMealItems', (await prisma.savedMealItem.deleteMany({ where: { meal: { userId } } })).count);
  note('savedMeals', (await prisma.savedMeal.deleteMany({ where: { userId } })).count);
  note('recipeIngredients', (await prisma.recipeIngredient.deleteMany({ where: { recipe: { userId } } })).count);
  note('recipes', (await prisma.recipe.deleteMany({ where: { userId } })).count);
  note('foodLibrary', (await prisma.foodItem.deleteMany({ where: { userId } })).count);

  // --- hydration and fasting
  note('waterEntries', (await prisma.waterEntry.deleteMany({ where: { userId } })).count);
  note('waterPresets', (await prisma.waterPreset.deleteMany({ where: { userId } })).count);
  note('electrolyteEntries', (await prisma.electrolyteEntry.deleteMany({ where: { userId } })).count);
  note('electrolytePresets', (await prisma.electrolytePreset.deleteMany({ where: { userId } })).count);
  note('refeeds', (await prisma.refeedEntry.deleteMany({ where: { userId } })).count);
  note('fastMilestones', (await prisma.fastMilestone.deleteMany({ where: { fast: { userId } } })).count);
  note('fasts', (await prisma.fast.deleteMany({ where: { userId } })).count);
  note('fastPresets', (await prisma.fastPreset.deleteMany({ where: { userId } })).count);

  // --- body
  note('weightEntries', (await prisma.weightEntry.deleteMany({ where: { userId } })).count);
  note('measurements', (await prisma.measurementEntry.deleteMany({ where: { userId } })).count);
  note('photoMeasurements', (await prisma.photoMeasurement.deleteMany({ where: { photo: { userId } } })).count);
  note('progressPhotos', (await prisma.progressPhoto.deleteMany({ where: { userId } })).count);

  // --- health readings
  note('bloodPressure', (await prisma.bloodPressureEntry.deleteMany({ where: { userId } })).count);
  note('glucose', (await prisma.glucoseEntry.deleteMany({ where: { userId } })).count);
  note('ketones', (await prisma.ketoneEntry.deleteMany({ where: { userId } })).count);
  note('sleep', (await prisma.sleepEntry.deleteMany({ where: { userId } })).count);

  // --- activity
  note('walks', (await prisma.walkEntry.deleteMany({ where: { userId } })).count);
  note('steps', (await prisma.stepEntry.deleteMany({ where: { userId } })).count);
  note('ruckSessions', (await prisma.ruckSession.deleteMany({ where: { userId } })).count);
  note('packWeights', (await prisma.packWeightEntry.deleteMany({ where: { userId } })).count);
  note('exerciseSets', (await prisma.exerciseSet.deleteMany({ where: { workoutExercise: { workout: { userId } } } })).count);
  note('workoutExercises', (await prisma.workoutExercise.deleteMany({ where: { workout: { userId } } })).count);
  note('workouts', (await prisma.workout.deleteMany({ where: { userId } })).count);
  note('workoutTemplateExercises', (await prisma.workoutTemplateExercise.deleteMany({ where: { template: { userId } } })).count);
  note('workoutTemplates', (await prisma.workoutTemplate.deleteMany({ where: { userId } })).count);
  note('exercises', (await prisma.exercise.deleteMany({ where: { userId } })).count);

  // --- habits
  note('habitCompletions', (await prisma.habitCompletion.deleteMany({ where: { habit: { userId } } })).count);
  note('habitStackRules', (await prisma.habitStackRule.deleteMany({ where: { userId } })).count);
  note('habits', (await prisma.habit.deleteMany({ where: { userId } })).count);

  // --- pacts and goblins
  note('pactDays', (await prisma.pactDay.deleteMany({ where: { pact: { userId } } })).count);
  note('pactEvents', (await prisma.pactEvent.deleteMany({ where: { pact: { userId } } })).count);
  note('pactMilestones', (await prisma.pactMilestone.deleteMany({ where: { pact: { userId } } })).count);
  note('pacts', (await prisma.pact.deleteMany({ where: { userId } })).count);
  // The superseded Pop Pact tables go too, so nothing is left to migrate back.
  note('popPactEvents', (await prisma.popPactEvent.deleteMany({ where: { pact: { userId } } })).count);
  note('popPactReasons', (await prisma.popPactReason.deleteMany({ where: { pact: { userId } } })).count);
  note('popPact', (await prisma.popPact.deleteMany({ where: { userId } })).count);

  // --- reflection and history
  note('checkIns', (await prisma.dailyCheckIn.deleteMany({ where: { userId } })).count);
  note('timeline', (await prisma.timelineEvent.deleteMany({ where: { userId } })).count);
  note('achievements', (await prisma.achievement.deleteMany({ where: { userId } })).count);

  // --- things other people can see
  // Their own posts, reactions and comments disappear from everyone's feed.
  note('reactions', (await prisma.reaction.deleteMany({ where: { userId } })).count);
  note('commentsByMe', (await prisma.comment.deleteMany({ where: { userId } })).count);
  note('commentsOnMyUpdates', (await prisma.comment.deleteMany({ where: { update: { authorId: userId } } })).count);
  note('reactionsOnMyUpdates', (await prisma.reaction.deleteMany({ where: { update: { authorId: userId } } })).count);
  note('updates', (await prisma.participantUpdate.deleteMany({ where: { authorId: userId } })).count);

  // --- challenge progress
  if (options.leaveChallenges) {
    note('challengeMemberships', (await prisma.challengeParticipant.deleteMany({ where: { userId } })).count);
  } else {
    // Stay in, but drop the personal goals attached to the membership.
    await prisma.challengeParticipant.updateMany({
      where: { userId },
      data: { calorieGoal: null, proteinGoal: null },
    });
  }

  // --- preferences and configuration
  note('dashboardCards', (await prisma.dashboardCard.deleteMany({ where: { userId } })).count);
  note('moduleSettings', (await prisma.moduleSetting.deleteMany({ where: { userId } })).count);
  note('preferences', (await prisma.userPreference.deleteMany({ where: { userId } })).count);
  note('notificationPreferences', (await prisma.notificationPreference.deleteMany({ where: { userId } })).count);

  // Back to the beginning: the next sign-in opens the setup wizard.
  await prisma.user.update({
    where: { id: userId },
    data: {
      onboardingCompletedAt: null,
      onboardingVersion: 0,
      onboardingDraft: Prisma.DbNull,
    },
  });

  // Finally the photo bytes.
  const driver = storage();
  let removed = 0;
  let failed = 0;
  for (const photo of photos) {
    try {
      await driver.delete(photo.storageKey);
      removed += 1;
    } catch {
      failed += 1;
    }
  }

  return { deleted, photoObjectsRemoved: removed, photoObjectsFailed: failed };
}
