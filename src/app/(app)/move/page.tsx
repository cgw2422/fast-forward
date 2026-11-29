import Link from 'next/link';
import { prisma } from '@/lib/prisma';
import { getParticipantContext, moduleOn } from '@/lib/context';
import { dayRange, formatTime, formatInTimeZone } from '@/lib/dates';
import { PageHeader } from '@/components/PageHeader';
import { MoveView } from '@/components/move/MoveView';
import { TrackerAnalytics } from '@/components/charts/TrackerAnalytics';
import { StatTile } from '@/components/charts';
import { activitySeries } from '@/lib/tracker-series';
import { formatDistance, metersToDisplay } from '@/lib/units';

export const dynamic = 'force-dynamic';

export default async function MovePage() {
  const ctx = await getParticipantContext();
  const now = new Date();
  const { start, end } = dayRange(now, ctx.timezone);
  const weekStart = new Date(start.getTime() - 6 * 86_400_000);

  const showSteps = moduleOn(ctx, 'STEPS');
  const [todayWalks, weekWalks, steps, history] = await Promise.all([
    prisma.walkEntry.findMany({
      where: { userId: ctx.user.id, loggedAt: { gte: start, lt: end } },
      orderBy: { loggedAt: 'desc' },
    }),
    prisma.walkEntry.findMany({
      where: { userId: ctx.user.id, loggedAt: { gte: weekStart, lt: end } },
      select: { minutes: true, distanceMeters: true, loggedAt: true },
    }),
    prisma.stepEntry.findFirst({ where: { userId: ctx.user.id }, orderBy: { date: 'desc' } }),
    activitySeries(ctx, 90),
  ]);

  const records = history.records;
  const hasRecords =
    records.longestWalkMinutes !== null ||
    records.mostSteps !== null ||
    records.furthestMeters !== null;

  const minutes = todayWalks.reduce((sum, w) => sum + w.minutes, 0);
  const meters = todayWalks.reduce((sum, w) => sum + (w.distanceMeters ?? 0), 0);

  // Seven buckets, oldest first, keyed by weekday letter.
  const buckets = Array.from({ length: 7 }, (_, i) => {
    const dayStart = new Date(weekStart.getTime() + i * 86_400_000);
    const dayEnd = new Date(dayStart.getTime() + 86_400_000);
    const dayWalks = weekWalks.filter(
      (w) => w.loggedAt >= dayStart && w.loggedAt < dayEnd
    );
    return {
      label: formatInTimeZone(dayStart, ctx.timezone, 'EEEEE'),
      minutes: dayWalks.reduce((sum, w) => sum + w.minutes, 0),
      meters: dayWalks.reduce((sum, w) => sum + (w.distanceMeters ?? 0), 0),
      isToday: i === 6,
    };
  });

  const weekMeters = buckets.reduce((sum, b) => sum + b.meters, 0);

  return (
    <>
      <PageHeader
        title="Walk This Weigh"
        subtitle="Steps today. A stronger tomorrow."
        backHref="/today"
        action={
          <Link href="/ruck" className="text-xs font-bold text-lime">
            Ruck
          </Link>
        }
      />
      <MoveView
        minutes={minutes}
        goalMinutes={ctx.prefs.dailyWalkMinutes}
        tinyMinutes={ctx.prefs.tinyWalkMinutes}
        meters={meters}
        weekMiles={metersToDisplay(weekMeters, ctx.prefs.distanceUnit)}
        week={buckets}
        distanceUnit={ctx.prefs.distanceUnit}
        stepsEnabled={moduleOn(ctx, 'STEPS')}
        stepsToday={steps && steps.date.getTime() === new Date(formatInTimeZone(now, ctx.timezone, 'yyyy-MM-dd') + 'T00:00:00.000Z').getTime() ? steps.steps : 0}
        stepGoal={ctx.prefs.dailyStepGoal}
        entries={todayWalks.map((w) => ({
          id: w.id,
          minutes: w.minutes,
          meters: w.distanceMeters,
          time: formatTime(w.loggedAt, ctx.timezone, ctx.prefs.use24Hour),
        }))}
      />

      <div className="mt-3 space-y-3">
        <TrackerAnalytics
          title="Movement history"
          days={history.minutes}
          goal={ctx.prefs.dailyWalkMinutes}
          unit="min"
          category="activity"
          name="Minutes"
          emptyMessage="No movement logged in this range yet. Even ten minutes puts a bar on this chart."
        />

        {showSteps && ctx.prefs.dailyStepGoal > 0 ? (
          <TrackerAnalytics
            title="Step history"
            days={history.steps}
            goal={ctx.prefs.dailyStepGoal}
            unit="steps"
            category="steps"
            name="Steps"
            emptyMessage="No steps recorded in this range."
          />
        ) : null}

        {hasRecords ? (
          <section className="ff-card">
            <div className="ff-label mb-2.5">Personal records</div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              <StatTile
                label="Longest walk"
                value={records.longestWalkMinutes !== null ? `${records.longestWalkMinutes}` : '—'}
                hint="minutes"
              />
              <StatTile
                label="Furthest"
                value={
                  records.furthestMeters !== null
                    ? formatDistance(records.furthestMeters, ctx.prefs.distanceUnit)
                    : '—'
                }
                hint="in one walk"
              />
              {showSteps ? (
                <StatTile
                  label="Most steps"
                  value={records.mostSteps !== null ? records.mostSteps.toLocaleString() : '—'}
                  hint="in one entry"
                />
              ) : null}
            </div>
            <p className="mt-2.5 text-[11px] text-slate">
              Your own best, all time. Nobody else sees these.
            </p>
          </section>
        ) : null}
      </div>
    </>
  );
}
