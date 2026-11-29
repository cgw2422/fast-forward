import { prisma } from '@/lib/prisma';
import { getParticipantContext } from '@/lib/context';
import { PageHeader } from '@/components/PageHeader';
import { WeightView } from '@/components/move/WeightView';
import { formatDate, localDateTimeInputValue } from '@/lib/dates';
import { displayToKg, kgToDisplay } from '@/lib/units';
import {
  milestones as buildMilestones,
  nextMilestone,
  projectGoal,
  rollingAverage,
  weightStats,
} from '@/lib/weight-math';

export const dynamic = 'force-dynamic';

export default async function WeightPage() {
  const ctx = await getParticipantContext();
  const unit = ctx.prefs.weightUnit;
  const show = (kg: number) => Number(kgToDisplay(kg, unit).toFixed(1));

  const rows = await prisma.weightEntry.findMany({
    where: { userId: ctx.user.id },
    orderBy: { loggedAt: 'asc' },
    take: 1000,
  });

  // Canonical kilograms for the maths, display units only on the way out.
  const points = rows.map((row) => ({ t: row.loggedAt.getTime(), kg: row.weightKg }));
  const goalKg = ctx.prefs.goalWeightKg ?? null;

  const stats = weightStats(points, goalKg, ctx.prefs.weightTrendDays || 7);
  const trend = rollingAverage(points, ctx.prefs.weightTrendDays || 7);

  // Milestones in round numbers of whichever unit the user reads.
  const stepKg = unit === 'LB' ? displayToKg(5, 'LB') : 2.5;
  const milestones = buildMilestones(points, stepKg, goalKg);
  const upcoming = nextMilestone(milestones);
  const projection = projectGoal(points, goalKg);

  const series = points.map((point, index) => ({
    t: point.t,
    value: show(point.kg),
    trend: trend[index] === null ? null : show(trend[index] as number),
    label: formatDate(new Date(point.t), ctx.timezone, 'MMM d'),
    full: formatDate(new Date(point.t), ctx.timezone, 'EEE, MMM d yyyy'),
  }));

  return (
    <>
      <PageHeader title="Weight" subtitle="Trend over noise." backHref="/today" />
      <WeightView
        weightUnit={unit}
        series={series}
        stats={{
          start: stats.startKg !== null ? show(stats.startKg) : null,
          startOn: stats.startAt ? formatDate(new Date(stats.startAt), ctx.timezone, 'MMM d, yyyy') : null,
          current: stats.currentKg !== null ? show(stats.currentKg) : null,
          currentOn: stats.currentAt
            ? formatDate(new Date(stats.currentAt), ctx.timezone, 'MMM d, yyyy')
            : null,
          goal: goalKg !== null ? show(goalKg) : null,
          // Reported as a positive number of units lost; negative means gained.
          lost: stats.lostKg !== null ? Number(kgToDisplay(stats.lostKg, unit).toFixed(1)) : null,
          remaining: stats.remainingKg !== null ? show(stats.remainingKg) : null,
          goalPercent: stats.goalFraction !== null ? Math.round(stats.goalFraction * 100) : null,
          average: stats.averageKg !== null ? show(stats.averageKg) : null,
          averageDays: ctx.prefs.weightTrendDays || 7,
          weekChange:
            stats.weekChangeKg !== null ? Number(kgToDisplay(stats.weekChangeKg, unit).toFixed(1)) : null,
          monthChange:
            stats.monthChangeKg !== null ? Number(kgToDisplay(stats.monthChangeKg, unit).toFixed(1)) : null,
          lowest: stats.lowestKg !== null ? show(stats.lowestKg) : null,
          count: stats.count,
        }}
        milestones={milestones.map((milestone) => ({
          lost: Number(kgToDisplay(milestone.lostKg, unit).toFixed(1)),
          at: show(milestone.atKg),
          reached: milestone.reached,
          reachedOn: milestone.reachedAt
            ? formatDate(new Date(milestone.reachedAt), ctx.timezone, 'MMM d')
            : null,
          // Matches the chart's x-axis key so the marker lands on the right day.
          label: milestone.reachedAt
            ? formatDate(new Date(milestone.reachedAt), ctx.timezone, 'MMM d')
            : null,
        }))}
        upcoming={
          upcoming && stats.currentKg !== null && stats.startKg !== null
            ? {
                at: show(upcoming.atKg),
                lost: Number(kgToDisplay(upcoming.lostKg, unit).toFixed(1)),
                toGo: Number(kgToDisplay(Math.max(0, stats.currentKg - upcoming.atKg), unit).toFixed(1)),
                // How far through the gap between the last milestone and this one.
                fraction: Math.max(
                  0,
                  Math.min(1, (stats.startKg - stats.currentKg) / Math.max(1e-9, upcoming.lostKg))
                ),
              }
            : null
        }
        projection={
          projection.kind === 'estimate'
            ? {
                kind: 'estimate' as const,
                on: formatDate(new Date(projection.at), ctx.timezone, 'MMM d, yyyy'),
                weeks: Math.round(projection.days / 7),
                weekly: Number(kgToDisplay(projection.weeklyKg, unit).toFixed(1)),
                fasterThanSafe: projection.fasterThanSafe,
              }
            : { kind: projection.kind }
        }
        nowInput={localDateTimeInputValue(new Date(), ctx.timezone)}
        entries={[...rows]
          .reverse()
          .slice(0, 60)
          .map((row) => ({
            id: row.id,
            value: show(row.weightKg),
            when: formatDate(row.loggedAt, ctx.timezone, 'MMM d, yyyy · h:mm a'),
            input: localDateTimeInputValue(row.loggedAt, ctx.timezone),
            note: row.note,
          }))}
      />
    </>
  );
}
