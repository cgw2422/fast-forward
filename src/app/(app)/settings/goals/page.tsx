import { prisma } from '@/lib/prisma';
import { getParticipantContext } from '@/lib/context';
import { PageHeader } from '@/components/PageHeader';
import { GoalSettings } from '@/components/settings/GoalSettings';
import { CalorieRecalc } from '@/components/settings/CalorieRecalc';
import { mlToDisplay, kgToDisplay, weightLabel } from '@/lib/units';
import { suggestCalories, caveatsFor, DEFAULT_WEEKLY_LOSS_KG, type Profile } from '@/lib/energy';

export const dynamic = 'force-dynamic';

export default async function GoalSettingsPage() {
  const ctx = await getParticipantContext();

  // An offer, never an action. The estimate is only recomputed here to see
  // whether it has drifted; the stored target is not touched unless the
  // person taps the button, and a clinician's number is left alone entirely.
  const latestWeight = await prisma.weightEntry.findFirst({
    where: { userId: ctx.user.id },
    orderBy: { loggedAt: 'desc' },
    select: { weightKg: true },
  });

  const profile: Profile = {
    birthYear: ctx.prefs.birthYear,
    heightCm: ctx.prefs.heightCm,
    weightKg: latestWeight?.weightKg ?? null,
    metabolicSex: ctx.prefs.metabolicSex,
    activityLevel: ctx.prefs.activityLevel,
  };

  const wantsLoss = ctx.prefs.goals.includes('LOSE_WEIGHT');
  // The same caveats onboarding applied. Without these the recalculation
  // offer would hand a deficit to someone the wizard had rightly refused one.
  const estimate = suggestCalories(
    profile,
    wantsLoss
      ? { desiredWeeklyLossKg: ctx.prefs.weeklyWeightDeltaKg ?? DEFAULT_WEEKLY_LOSS_KG }
      : null,
    caveatsFor(profile, { pregnantOrNursing: ctx.prefs.pregnantOrNursing })
  );

  const recalcEligible =
    ctx.prefs.calorieGoalSource === 'CALCULATED' &&
    estimate.suggested !== null &&
    Math.abs(estimate.suggested - ctx.prefs.dailyCalorieGoal) >= 75;

  const movedKg =
    ctx.prefs.startWeightKg && latestWeight
      ? ctx.prefs.startWeightKg - latestWeight.weightKg
      : null;

  return (
    <>
      <PageHeader title="Goals & Fasting" backHref="/profile" />
      {recalcEligible && estimate.suggested !== null ? (
        <div className="pt-2">
          <CalorieRecalc
            currentGoal={ctx.prefs.dailyCalorieGoal}
            suggested={estimate.suggested}
            reason={
              movedKg && Math.abs(movedKg) >= 1
                ? `You have moved about ${Math.abs(kgToDisplay(movedKg, ctx.prefs.weightUnit)).toFixed(1)} ${weightLabel(ctx.prefs.weightUnit)} since you set this, so the estimate has shifted. Only change it if you want to.`
                : 'Your details have changed since this target was worked out. Only change it if you want to.'
            }
          />
        </div>
      ) : null}
      <GoalSettings
        volumeUnit={ctx.prefs.volumeUnit}
        weightUnit={ctx.prefs.weightUnit}
        dailyWater={Math.round(mlToDisplay(ctx.prefs.dailyWaterMl, ctx.prefs.volumeUnit))}
        dailyWalkMinutes={ctx.prefs.dailyWalkMinutes}
        tinyWalkMinutes={ctx.prefs.tinyWalkMinutes}
        dailyStepGoal={ctx.prefs.dailyStepGoal}
        defaultFastHours={ctx.prefs.defaultFastHours}
        goalWeight={
          ctx.prefs.goalWeightKg !== null
            ? Number(kgToDisplay(ctx.prefs.goalWeightKg, ctx.prefs.weightUnit).toFixed(1))
            : null
        }
        heightCm={ctx.prefs.heightCm}
        weightTrendDays={ctx.prefs.weightTrendDays}
        weightComparePeriodDays={ctx.prefs.weightComparePeriodDays}
        safetyNoticeHours={ctx.prefs.safetyNoticeHours}
        pregnantOrNursing={ctx.prefs.pregnantOrNursing}
      />
    </>
  );
}
