import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { getParticipantContext, moduleOn } from '@/lib/context';
import { getTodaySnapshot } from '@/lib/queries';
import { getDayTotals, getCalorieGoal } from '@/lib/food';
import { getActiveChallenge, challengeProgress } from '@/lib/challenge';
import { getDashboardLayout } from '@/lib/dashboard';
import { getProgressSummary } from '@/lib/progress';
import { hadActivity, heatLevel, scoreTrackedDay, streaks } from '@/lib/day-score';
import { prisma } from '@/lib/prisma';
import { getTodayVitals } from '@/lib/vitals-data';
import { listPacts } from '@/lib/pacts';
import { greeting, formatDate, formatTime } from '@/lib/dates';
import { preferredName } from '@/lib/names';
import { DashboardSkeleton } from '@/components/ui/Skeleton';
import { TodayCards } from '@/components/today/TodayCards';
import { DayHero } from '@/components/today/DayHero';
import Link from 'next/link';

export const dynamic = 'force-dynamic';

export default async function TodayPage() {
  // The guard runs outside Suspense: a redirect from inside a streamed
  // boundary still works in the browser, but the response is a 200, which
  // makes "supporters cannot reach this page" harder to verify and to cache
  // correctly. Checking here keeps it a real redirect.
  const user = await getSessionUser();
  if (!user) redirect('/login');
  if (!user.isParticipant) redirect('/people');

  return (
    <Suspense fallback={<TodayFallback />}>
      <TodayContent />
    </Suspense>
  );
}

function TodayFallback() {
  return (
    <div className="pt-8">
      <div className="ff-skeleton mb-6 h-10 w-56" />
      <DashboardSkeleton />
    </div>
  );
}

async function TodayContent() {
  const ctx = await getParticipantContext();
  const now = new Date();
  const [snapshot, food, calorieGoal, membership, layout, vitals, pacts, history, waterPresets] =
    await Promise.all([
      getTodaySnapshot(ctx),
      getDayTotals(ctx.user.id, now, ctx.timezone),
      getCalorieGoal(ctx.user.id),
      getActiveChallenge(ctx.user.id),
      getDashboardLayout(ctx),
      getTodayVitals(ctx),
      listPacts(ctx.user.id, ctx.timezone),
      // Ninety days is enough for a meaningful longest streak without making
      // the dashboard pay for a full year of rows.
      getProgressSummary(ctx, 90),
      prisma.waterPreset.findMany({
        where: { userId: ctx.user.id },
        orderBy: { sortOrder: 'asc' },
        take: 4,
      }),
    ]);

  // The card shows one pact: the active one with the longest run going.
  const primary = pacts.summaries
    .filter((s) => s.pact.status === 'ACTIVE')
    .sort((a, b) => b.streak.currentStreak - a.streak.currentStreak)[0];

  // Which trackers count toward "today is done" — only the ones switched on.
  const enabled = {
    calories: moduleOn(ctx, 'CALORIES'),
    water: moduleOn(ctx, 'WATER'),
    walking: moduleOn(ctx, 'WALKING'),
    steps: moduleOn(ctx, 'STEPS'),
    weight: moduleOn(ctx, 'WEIGHT'),
    habits: moduleOn(ctx, 'HABITS'),
    checkIn: moduleOn(ctx, 'DAILY_CHECKIN'),
  };
  const goals = {
    calorieGoal: calorieGoal.calories,
    proteinGoal: calorieGoal.protein,
    waterGoalMl: snapshot.water.goalMl,
    walkGoalMinutes: snapshot.walk.goalMinutes,
    stepGoal: snapshot.walk.stepGoal,
  };

  const scored = history.days.map((day) => {
    const score = scoreTrackedDay(day, goals, enabled);
    const active = hadActivity(day);
    return {
      date: day.date,
      label: day.label,
      percent: score.percent,
      level: heatLevel(score.fraction, active),
      // Showing up is the streak. Perfection is not the bar.
      qualified: active,
    };
  });

  const run = streaks(scored, true);
  const todayScore = scoreTrackedDay(
    {
      calories: food.totals.calories || null,
      protein: food.totals.protein,
      waterMl: snapshot.water.totalMl || null,
      weightKg: snapshot.weight.current,
      habitsDone: snapshot.votesCast,
      habitsPossible: snapshot.votesTotal,
      walkMinutes: snapshot.walk.minutes || null,
      steps: snapshot.walk.steps || null,
      checkedIn: Boolean(snapshot.checkIn),
    },
    goals,
    enabled
  );

  const todayIso = scored.length > 0 ? scored[scored.length - 1].date : '';
  const week = scored.slice(-7).map((day) => ({
    date: day.date,
    initial: formatDate(new Date(`${day.date}T12:00:00.000Z`), 'UTC', 'EEEEE'),
    label: formatDate(new Date(`${day.date}T12:00:00.000Z`), 'UTC', 'EEE, MMM d'),
    percent: day.date === todayIso ? todayScore.percent : day.percent,
    level: day.date === todayIso ? heatLevel(todayScore.fraction, todayScore.met > 0) : day.level,
    isToday: day.date === todayIso,
    isFuture: false,
  }));

  // Savings only count days that were actually recorded, so this stays honest.
  const savedTotal = pacts.summaries
    .filter((summary) => summary.pact.trackMoney)
    .reduce((sum, summary) => sum + summary.savings.savedTotal, 0);

  const progress = membership ? challengeProgress(membership.challenge, ctx.timezone) : null;
  const challenge =
    membership && progress?.hasStarted && !progress.hasEnded
      ? {
          name: membership.challenge.name,
          day: progress.dayNumber,
          totalDays: progress.totalDays,
          daysRemaining: progress.daysRemaining,
        }
      : null;
  const firstName = preferredName(ctx.user);

  return (
    <div className="animate-fade-up">
      <header className="flex items-start justify-between pb-3 pt-6 safe-top">
        <div>
          <h1 className="text-[26px] font-extrabold leading-tight tracking-tight text-cream">
            {greeting(now, ctx.timezone)}, {firstName}.
          </h1>
          <p className="mt-1 text-sm font-semibold text-slate">
            Let&apos;s move this thing forward. <span className="text-lime">⏩</span>
          </p>
        </div>
        <Link
          href="/settings/profile"
          aria-label="Profile"
          className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-white/10 bg-raised text-sm font-bold text-lime"
        >
          {firstName.slice(0, 1).toUpperCase()}
        </Link>
      </header>

      <p className="ff-label mb-3">{formatDate(now, ctx.timezone).toUpperCase()}</p>

      <div className="mb-2.5">
        <DayHero
          percent={todayScore.percent}
          met={todayScore.met}
          total={todayScore.total}
          week={week}
          currentStreak={run.current}
          longestStreak={run.longest}
          savedLabel={
            savedTotal > 0
              ? `${savedTotal.toLocaleString('en-US', {
                  style: 'currency',
                  currency: 'USD',
                  maximumFractionDigits: 0,
                })} saved`
              : null
          }
          goblin={
            primary
              ? {
                  href: `/pacts/${primary.pact.id}`,
                  style: primary.pact.goblinStyle,
                  mood: primary.goblin.mood,
                }
              : null
          }
        />
      </div>

      <TodayCards
        waterPresets={waterPresets.map((preset) => ({
          id: preset.id,
          label: preset.label,
          volumeMl: preset.volumeMl,
        }))}
        layout={layout.filter((card) => card.visible).map((card) => card.key)}
        snapshot={{
          ...serialize(snapshot),
          calories: {
            total: food.totals.calories,
            goal: calorieGoal.calories,
            entries: food.entries.length,
            protein: food.totals.protein,
            proteinGoal: calorieGoal.protein,
          },
          challenge,
          vitals,
          pact: primary
            ? {
                id: primary.pact.id,
                name: primary.pact.name,
                goblinStyle: primary.pact.goblinStyle,
                mood: primary.goblin.mood,
                currentStreak: primary.streak.currentStreak,
                longestStreak: primary.streak.longestStreak,
                recordedToday: primary.recordedToday,
                savedLabel:
                  primary.pact.trackMoney && primary.savings.savedTotal > 0
                    ? `${primary.savings.savedTotal.toLocaleString('en-US', {
                        style: 'currency',
                        currency: 'USD',
                        maximumFractionDigits: 0,
                      })} saved so far.`
                    : null,
              }
            : null,
        }}
        prefs={{
          volumeUnit: ctx.prefs.volumeUnit,
          weightUnit: ctx.prefs.weightUnit,
          distanceUnit: ctx.prefs.distanceUnit,
          use24Hour: ctx.prefs.use24Hour,
        }}
        modules={{
          fasting: moduleOn(ctx, 'FASTING'),
          water: moduleOn(ctx, 'WATER'),
          walking: moduleOn(ctx, 'WALKING'),
          steps: moduleOn(ctx, 'STEPS'),
          weight: moduleOn(ctx, 'WEIGHT'),
          popPact: moduleOn(ctx, 'POP_PACT'),
          habits: moduleOn(ctx, 'HABITS'),
          checkIn: moduleOn(ctx, 'DAILY_CHECKIN'),
          electrolytes: moduleOn(ctx, 'ELECTROLYTES'),
          calories: moduleOn(ctx, 'CALORIES'),
          rucking: moduleOn(ctx, 'RUCKING'),
          vitals:
            moduleOn(ctx, 'BLOOD_PRESSURE') ||
            moduleOn(ctx, 'SLEEP') ||
            moduleOn(ctx, 'BLOOD_GLUCOSE') ||
            moduleOn(ctx, 'KETONES'),
        }}
        lastWaterLabel={
          snapshot.water.lastAt ? formatTime(snapshot.water.lastAt, ctx.timezone, ctx.prefs.use24Hour) : null
        }
      />
    </div>
  );
}

/** Dates cross the server/client boundary as ISO strings. */
function serialize(snapshot: Awaited<ReturnType<typeof getTodaySnapshot>>) {
  return {
    fast: snapshot.activeFast
      ? {
          id: snapshot.activeFast.id,
          startIso: snapshot.activeFast.startAt.toISOString(),
          targetHours: snapshot.activeFast.targetHours,
          presetLabel: snapshot.activeFast.presetLabel,
        }
      : null,
    popStreakDays: snapshot.popStreakDays,
    unreadMessages: snapshot.unreadMessages,
    pinnedMessage: snapshot.pinnedMessage,
    photoReminderDue: snapshot.photoReminderDue,
    hasPhotos: snapshot.hasPhotos,
    ruck: snapshot.ruck
      ? {
          packWeightKg: snapshot.ruck.packWeightKg,
          distanceMeters: snapshot.ruck.distanceMeters,
          durationMinutes: snapshot.ruck.durationMinutes,
        }
      : null,
    packCurrentKg: snapshot.packCurrentKg,
    lostKg: snapshot.lostKg,
    percentOfLoss: snapshot.percentOfLoss,
    popStartIso: snapshot.popPact ? snapshot.popPact.startDate.toISOString() : null,
    water: snapshot.water,
    walk: snapshot.walk,
    weight: snapshot.weight,
    electrolyteCount: snapshot.electrolyteCount,
    habits: snapshot.habits,
    votesCast: snapshot.votesCast,
    votesTotal: snapshot.votesTotal,
    hasCheckIn: Boolean(snapshot.checkIn),
  };
}
