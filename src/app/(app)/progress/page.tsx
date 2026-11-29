import { getParticipantContext } from '@/lib/context';
import { getProgressSummary } from '@/lib/progress';
import { kgToDisplay, mlToDisplay, volumeLabel, weightLabel } from '@/lib/units';
import { ProgressView } from '@/components/progress/ProgressView';

export const dynamic = 'force-dynamic';

const ALLOWED_WINDOWS = [7, 30, 90];

export default async function ProgressPage({
  searchParams,
}: {
  searchParams: Promise<{ days?: string }>;
}) {
  const ctx = await getParticipantContext();
  const { days } = await searchParams;
  const requested = Number(days);
  const windowDays = ALLOWED_WINDOWS.includes(requested) ? requested : 30;

  const summary = await getProgressSummary(ctx, windowDays);
  const weightUnit = ctx.prefs.weightUnit;
  const volumeUnit = ctx.prefs.volumeUnit;

  return (
    <>
      <header className="pb-4 pt-7 safe-top">
        <h1 className="text-2xl font-extrabold tracking-tight text-cream">Progress</h1>
        <p className="mt-1 text-sm text-slate">
          Consistency first. The trends are there when you want them.
        </p>
      </header>
      <ProgressView
        windowDays={windowDays}
        calorieGoal={summary.calorieGoal}
        waterGoal={Math.round(mlToDisplay(summary.waterGoalMl, volumeUnit))}
        weightUnit={weightLabel(weightUnit)}
        volumeUnit={volumeLabel(volumeUnit)}
        participation={summary.participation}
        weightChange={
          summary.weight.changeKg === null
            ? null
            : Math.round(kgToDisplay(summary.weight.changeKg, weightUnit) * 10) / 10
        }
        modules={{
          calories: ctx.modules.has('CALORIES'),
          water: ctx.modules.has('WATER'),
          weight: ctx.modules.has('WEIGHT'),
          habits: ctx.modules.has('HABITS'),
          fasting: ctx.modules.has('FASTING'),
          walking: ctx.modules.has('WALKING'),
        }}
        points={summary.days.map((d) => ({
          date: d.date,
          label: d.label,
          calories: d.calories === null ? null : Math.round(d.calories),
          waterMl: d.waterMl === null ? null : Math.round(mlToDisplay(d.waterMl, volumeUnit)),
          weight: d.weightKg === null ? null : Math.round(kgToDisplay(d.weightKg, weightUnit) * 10) / 10,
          habitPercent:
            d.habitsPossible === 0 ? null : Math.round((d.habitsDone / d.habitsPossible) * 100),
          fastingHours: d.fastingHours,
          walkMinutes: d.walkMinutes,
          steps: d.steps,
        }))}
      />
    </>
  );
}
