import Link from 'next/link';
import { prisma } from '@/lib/prisma';
import { getParticipantContext, moduleOn } from '@/lib/context';
import { getProgressSummary } from '@/lib/progress';
import { listPacts } from '@/lib/pacts';
import { formatDate } from '@/lib/dates';
import { kgToDisplay, mlToDisplay, volumeLabel, weightLabel } from '@/lib/units';
import { hadActivity, heatLevel, scoreTrackedDay, streaks } from '@/lib/day-score';
import { weightStats } from '@/lib/weight-math';
import { ProgressDashboard } from '@/components/progress/ProgressDashboard';
import { lastCompleteWeek, weekLabel } from '@/lib/recap-week';
import { ymd } from '@/lib/dates';
import type { Recap } from '@/lib/recap';

export const dynamic = 'force-dynamic';

const WINDOW_DAYS = 90;

export default async function ProgressPage() {
  const ctx = await getParticipantContext();
  const weightUnit = ctx.prefs.weightUnit;
  const volumeUnit = ctx.prefs.volumeUnit;

  const enabled = {
    calories: moduleOn(ctx, 'CALORIES'),
    protein: moduleOn(ctx, 'PROTEIN'),
    water: moduleOn(ctx, 'WATER'),
    walking: moduleOn(ctx, 'WALKING'),
    steps: moduleOn(ctx, 'STEPS'),
    weight: moduleOn(ctx, 'WEIGHT'),
    habits: moduleOn(ctx, 'HABITS'),
    checkIn: moduleOn(ctx, 'DAILY_CHECKIN'),
    pacts: moduleOn(ctx, 'POP_PACT'),
    photos: moduleOn(ctx, 'PHOTOS'),
    fasting: moduleOn(ctx, 'FASTING'),
  };

  const [summary, pacts, achievements, photoCount, latestPhoto, allWeights, recaps] = await Promise.all([
    getProgressSummary(ctx, WINDOW_DAYS),
    enabled.pacts ? listPacts(ctx.user.id, ctx.timezone) : Promise.resolve(null),
    prisma.achievement.findMany({
      where: { userId: ctx.user.id },
      orderBy: { unlockedAt: 'desc' },
      take: 40,
    }),
    // Photos stay private: this page only ever counts the owner's own.
    enabled.photos
      ? prisma.progressPhoto.count({ where: { userId: ctx.user.id } })
      : Promise.resolve(0),
    enabled.photos
      ? prisma.progressPhoto.findFirst({
          where: { userId: ctx.user.id },
          orderBy: { capturedAt: 'desc' },
          select: { capturedAt: true },
        })
      : Promise.resolve(null),
    // Start weight and total lost come from the whole history, so this page
    // agrees with the weight page instead of restarting at the window edge.
    enabled.weight
      ? prisma.weightEntry.findMany({
          where: { userId: ctx.user.id },
          orderBy: { loggedAt: 'asc' },
          select: { loggedAt: true, weightKg: true },
          take: 2000,
        })
      : Promise.resolve([]),
    prisma.weeklyRecap.findMany({
      where: { userId: ctx.user.id },
      orderBy: { weekStart: 'desc' },
      take: 12,
      select: { weekStart: true, data: true, seenAt: true, intention: true },
    }),
  ]);

  const todayIso = ymd(new Date(), ctx.timezone);
  const newestWeek = lastCompleteWeek(todayIso);
  const recapList = recaps.map((row) => {
    const iso = row.weekStart.toISOString().slice(0, 10);
    const data = row.data as unknown as Recap | null;
    return {
      weekStart: iso,
      label: weekLabel(iso),
      headline: data?.headline ?? 'Your week',
      activeDays: data?.activeDays ?? 0,
      votePercent:
        data?.sections.find((section) => section.kind === 'votes')?.kind === 'votes'
          ? ((data.sections.find((section) => section.kind === 'votes') as { data: { percent: number | null } })
              .data.percent ?? null)
          : null,
      unread: !row.seenAt,
      intention: row.intention,
      isNewest: iso === newestWeek,
    };
  });

  const goals = {
    calorieGoal: summary.calorieGoal,
    proteinGoal: summary.proteinGoal,
    waterGoalMl: summary.waterGoalMl,
    walkGoalMinutes: ctx.prefs.dailyWalkMinutes,
    stepGoal: ctx.prefs.dailyStepGoal,
  };

  const scored = summary.days.map((day) => {
    const score = scoreTrackedDay(day, goals, enabled);
    const active = hadActivity(day);
    return {
      date: day.date,
      label: day.label,
      percent: score.percent,
      level: heatLevel(score.fraction, active),
      qualified: active,
    };
  });
  const run = streaks(scored, true);
  const averageCompletion =
    scored.length > 0
      ? Math.round(scored.reduce((sum, day) => sum + day.percent, 0) / scored.length)
      : 0;

  // Weight is read in display units; it never leaves this page.
  const weightPoints = allWeights.map((row) => ({ t: row.loggedAt.getTime(), kg: row.weightKg }));
  const body = weightStats(weightPoints, ctx.prefs.goalWeightKg ?? null, ctx.prefs.weightTrendDays || 7);
  const show = (kg: number | null) => (kg === null ? null : Number(kgToDisplay(kg, weightUnit).toFixed(1)));

  const series = (pick: (day: (typeof summary.days)[number]) => number | null) =>
    summary.days.map((day) => ({ date: day.date, label: day.label, value: pick(day) }));

  return (
    <>
      <header className="pb-3 pt-7 safe-top">
        <h1 className="text-2xl font-extrabold tracking-tight text-cream">Progress</h1>
        <p className="mt-1 text-[13px] text-slate">
          Ninety days of your own numbers. Nobody else can see this page.
        </p>
      </header>

      <ProgressDashboard
        windowDays={WINDOW_DAYS}
        enabled={enabled}
        overall={{
          averageCompletion,
          currentStreak: run.current,
          longestStreak: run.longest,
          activeDays: scored.filter((day) => day.qualified).length,
          totalDays: scored.length,
        }}
        heatmap={scored.map((day) => ({
          date: day.date,
          label: day.label,
          level: day.level,
          detail: `${day.percent}% complete`,
        }))}
        participation={summary.participation}
        body={{
          start: show(body.startKg),
          current: show(body.currentKg),
          goal: show(body.goalKg),
          lost: body.lostKg === null ? null : Number(kgToDisplay(body.lostKg, weightUnit).toFixed(1)),
          remaining: show(body.remainingKg),
          percent: body.goalFraction === null ? null : Math.round(body.goalFraction * 100),
          unit: weightLabel(weightUnit),
          points: summary.days.map((day) => ({
            label: day.label,
            value: day.weightKg === null ? null : show(day.weightKg),
          })),
        }}
        nutrition={{
          calories: series((day) => (day.calories === null ? null : Math.round(day.calories))),
          protein: series((day) => (day.protein === null ? null : Math.round(day.protein))),
          calorieGoal: summary.calorieGoal,
          proteinGoal: summary.proteinGoal,
        }}
        hydration={{
          days: series((day) =>
            day.waterMl === null ? null : Number(mlToDisplay(day.waterMl, volumeUnit).toFixed(1))
          ),
          goal: Number(mlToDisplay(summary.waterGoalMl, volumeUnit).toFixed(0)),
          unit: volumeLabel(volumeUnit),
        }}
        activity={{
          minutes: series((day) => day.walkMinutes),
          steps: series((day) => day.steps),
          minutesGoal: ctx.prefs.dailyWalkMinutes,
          stepGoal: ctx.prefs.dailyStepGoal,
        }}
        habits={{
          days: series((day) =>
            day.habitsPossible === 0 ? null : Math.round((day.habitsDone / day.habitsPossible) * 100)
          ),
        }}
        pacts={
          pacts
            ? pacts.summaries.map((item) => ({
                id: item.pact.id,
                name: item.pact.name,
                currentStreak: item.streak.currentStreak,
                longestStreak: item.streak.longestStreak,
                successfulDays: item.streak.successfulDays,
                recordedDays: item.savings.daysRecorded,
                savedTotal: item.pact.trackMoney ? item.savings.savedTotal : null,
                milestones: item.milestones.length,
                status: item.pact.status,
              }))
            : []
        }
        achievements={achievements.map((item) => ({
          id: item.id,
          label: item.label,
          category: item.category,
          when: formatDate(item.unlockedAt, ctx.timezone, 'MMM d, yyyy'),
        }))}
        recaps={recapList}
        photos={{
          count: photoCount,
          latest: latestPhoto ? formatDate(latestPhoto.capturedAt, ctx.timezone, 'MMM d, yyyy') : null,
        }}
      />

      <p className="mt-4 px-1 text-center text-[11px] leading-relaxed text-slate">
        Weight, measurements and progress photos are yours alone. No supporter, family member or
        administrator can see them.{' '}
        <Link href="/settings/data" className="font-bold text-lime">
          Export or delete your data
        </Link>
      </p>
    </>
  );
}
