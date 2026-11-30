import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { getSessionUser } from '@/lib/auth';
import { getParticipantContext, moduleOn } from '@/lib/context';
import { getTodaySnapshot } from '@/lib/queries';
import { getDayTotals, getCalorieGoal } from '@/lib/food';
import { getActiveChallenge, challengeProgress } from '@/lib/challenge';
import { DASHBOARD_CARDS, getDashboardLayout } from '@/lib/dashboard';
import { getProgressSummary } from '@/lib/progress';
import { getTodayVitals } from '@/lib/vitals-data';
import { listPacts } from '@/lib/pacts';
import { supportStrip } from '@/lib/support';
import { unreadCount } from '@/lib/notifications';
import { progressFor, vocabularyFor } from '@/lib/pact-config';
import { recentCheers } from '@/lib/cheers';
import { availableRecap } from '@/lib/recap-store';
import {
  completionForDay,
  hadActivity,
  heatLevel,
  scoreTrackedDay,
} from '@/lib/day-score';
import { greeting, formatDate, ymd } from '@/lib/dates';
import { firstName } from '@/lib/names';
import { prisma } from '@/lib/prisma';
import { DashboardSkeleton } from '@/components/ui/Skeleton';
import { TodayDashboard } from '@/components/today/TodayDashboard';
import { DashboardSwitcher } from '@/components/today/DashboardSwitcher';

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

const DAY_INITIALS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

async function TodayContent() {
  const ctx = await getParticipantContext();
  const now = new Date();

  const [
    snapshot,
    food,
    calorieGoal,
    membership,
    layout,
    vitals,
    pacts,
    history,
    waterPresets,
    cheers,
    recap,
    unread,
    supporting,
  ] = await Promise.all([
      getTodaySnapshot(ctx),
      getDayTotals(ctx.user.id, now, ctx.timezone),
      getCalorieGoal(ctx.user.id),
      getActiveChallenge(ctx.user.id),
      getDashboardLayout(ctx),
      getTodayVitals(ctx),
      listPacts(ctx.user.id, ctx.timezone),
      // Fourteen days covers the sparklines; the week strip needs seven.
      getProgressSummary(ctx, 14),
      prisma.waterPreset.findMany({
        where: { userId: ctx.user.id },
        orderBy: { sortOrder: 'asc' },
        take: 4,
      }),
      recentCheers(ctx.user.id, new Date(now.getTime() - 7 * 86_400_000), 5),
      availableRecap(ctx.user.id, ctx.timezone),
      // What the bell shows: counted from the things themselves, so it
      // cannot drift away from what the centre lists.
      unreadCount(ctx.user.id),
      // Anyone can support someone, whether or not they track anything
      // themselves, so this is not behind a module.
      supportStrip(ctx.user.id, ctx.timezone),
    ]);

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

  /* ---- today's figure, which must agree with the vote list below it ---- */
  const trackerScore = scoreTrackedDay(
    {
      calories: food.totals.calories || null,
      protein: food.totals.protein ?? null,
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
  const completion = completionForDay(
    { done: snapshot.votesCast, possible: snapshot.votesTotal },
    trackerScore
  );

  /* ---- the week strip, and the sparkline series ---- */
  const todayIso = ymd(now, ctx.timezone);
  const scored = history.days.map((day) => {
    const score = scoreTrackedDay(day, goals, enabled);
    const active = hadActivity(day);
    const votes =
      day.habitsPossible > 0
        ? completionForDay({ done: day.habitsDone, possible: day.habitsPossible }, score)
        : null;
    const percent = votes ? votes.percent : score.percent;
    return {
      date: day.date,
      percent: day.date === todayIso ? completion.percent : percent,
      level:
        day.date === todayIso
          ? heatLevel(completion.fraction, completion.met > 0)
          : heatLevel(percent / 100, active),
    };
  });

  const week = scored.slice(-7).map((day) => {
    const when = new Date(`${day.date}T12:00:00.000Z`);
    return {
      date: day.date,
      initial: DAY_INITIALS[when.getUTCDay()],
      label: formatDate(when, 'UTC', 'EEE, MMM d'),
      percent: day.percent,
      level: day.level,
      isToday: day.date === todayIso,
      // A finished day with nothing on it is a different thing from today
      // with nothing on it yet, and the strip says which.
      isPast: day.date < todayIso,
    };
  });

  // Sparklines only ever draw what was recorded; a day with no entry is null.
  const trends = {
    calories: history.days.map((day) => day.calories),
    water: history.days.map((day) => day.waterMl),
    walk: history.days.map((day) => day.walkMinutes),
    weight: history.days.map((day) => day.weightKg),
    steps: history.days.map((day) => day.steps),
  };

  /* ---- the pact card ---- */
  const primary = pacts.summaries
    .filter((summary) => summary.pact.status === 'ACTIVE')
    .sort((a, b) => b.streak.currentStreak - a.streak.currentStreak)[0];

  const money = (value: number) =>
    value.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

  const savedTotal = pacts.summaries
    .filter((summary) => summary.pact.trackMoney)
    .reduce((sum, summary) => sum + summary.savings.savedTotal, 0);
  const savedWeek = pacts.summaries
    .filter((summary) => summary.pact.trackMoney)
    .reduce((sum, summary) => sum + summary.savings.savedThisWeek, 0);

  const pactVocab = primary ? vocabularyFor(primary.config) : null;
  const pactProgress = primary
    ? progressFor(primary.config, primary.periodAmount, { isToday: true })
    : null;
  const pactCard = primary && pactVocab
    ? {
        id: primary.pact.id,
        name: primary.pact.name,
        goblinName: primary.pact.goblinName,
        goblinStyle: primary.pact.goblinStyle,
        mood: primary.goblin.mood,
        currentStreak: primary.streak.currentStreak,
        longestStreak: primary.streak.longestStreak,
        recordedToday: primary.recordedToday,
        goalType: primary.config.goalType,
        unitOfTime: primary.stats.unitOfTime,
        goalSentence: pactVocab.targetSentence,
        todayLabel: pactVocab.yesNo
          ? primary.periodAmount !== null && primary.periodAmount > 0
            ? `Done ${pactVocab.periodNoun}`
            : null
          : pactProgress &&
              pactProgress.target !== null &&
              pactProgress.target > 0 &&
              primary.periodAmount !== null
            ? `${pactVocab.amount(pactProgress.used)} of ${pactVocab.amount(
                pactProgress.target
              )} ${pactVocab.periodNoun}`
            : null,
        // One-tap amounts, in this pact's unit. An abstinence pact has none:
        // there is nothing to add up to.
        quickAdd:
          primary.config.goalType === 'ABSTAIN' || pactVocab.yesNo
            ? []
            : pactVocab.quickAdd.slice(0, 2).map((amount) => ({
                amount,
                // The short unit, so two buttons do not crowd out the name.
                label: `+${amount}${pactVocab.unitShort ? ` ${pactVocab.unitShort}` : ''}`,
              })),
        savedLabel: savedTotal > 0 ? money(savedTotal) : null,
        savedWeekLabel: savedWeek > 0 ? money(savedWeek) : null,
        week: lastSevenPactDays(primary.days, todayIso),
      }
    : null;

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

  const visible = layout.filter((card) => card.visible);
  const labels = new Map(DASHBOARD_CARDS.map((card) => [card.key, card]));

  return (
    <div className="animate-fade-up">
      <TodayDashboard
        header={{
          greeting: greeting(now, ctx.timezone),
          firstName: firstName(ctx.user),
          dateLabel: formatDate(now, ctx.timezone).toUpperCase(),
          user: { id: ctx.user.id, name: firstName(ctx.user), avatarKey: ctx.user.avatarKey },
          unread,
        }}
        switcher={
          supporting.length > 0 ? (
            <DashboardSwitcher
              me={{ id: ctx.user.id, name: firstName(ctx.user), avatarKey: ctx.user.avatarKey }}
              people={supporting.map((person) => ({
                id: person.id,
                name: person.name,
                avatarKey: person.avatarKey,
                goblinStyle: person.goblinStyle,
                hasNews: person.hasNews,
                newsLabel: person.newsLabel,
              }))}
            />
          ) : null
        }
        hero={{
          percent: completion.percent,
          met: completion.met,
          total: completion.total,
          basis: completion.basis,
          week,
          challenge,
          pact: pactCard
            ? {
                id: pactCard.id,
                name: pactCard.name,
                goblinName: pactCard.goblinName,
                goblinStyle: pactCard.goblinStyle,
                mood: pactCard.mood,
                currentStreak: pactCard.currentStreak,
                unitOfTime: pactCard.unitOfTime,
                recordedToday: pactCard.recordedToday,
                statusLine: pactCard.todayLabel ?? pactCard.goalSentence,
                quickAdd: pactCard.quickAdd,
              }
            : null,
        }}
        cards={visible.map((card) => ({
          key: card.key,
          pinned: card.pinned,
          collapsed: card.collapsed,
          inMore: card.inMore,
        }))}
        arrange={layout.map((card) => ({
          key: card.key,
          label: labels.get(card.key)?.label ?? card.key,
          hint: labels.get(card.key)?.hint ?? '',
          visible: card.visible,
          pinned: card.pinned,
          collapsed: card.collapsed,
          inMore: card.inMore,
        }))}
        trends={trends}
        waterPresets={waterPresets.map((preset) => ({
          id: preset.id,
          label: preset.label,
          volumeMl: preset.volumeMl,
        }))}
        prefs={{
          volumeUnit: ctx.prefs.volumeUnit,
          weightUnit: ctx.prefs.weightUnit,
          distanceUnit: ctx.prefs.distanceUnit,
          use24Hour: ctx.prefs.use24Hour,
        }}
        modules={{
          fasting: moduleOn(ctx, 'FASTING'),
          water: enabled.water,
          walking: enabled.walking,
          steps: enabled.steps,
          weight: enabled.weight,
          popPact: moduleOn(ctx, 'POP_PACT'),
          habits: enabled.habits,
          checkIn: enabled.checkIn,
          electrolytes: moduleOn(ctx, 'ELECTROLYTES'),
          calories: enabled.calories,
          rucking: moduleOn(ctx, 'RUCKING'),
          vitals:
            moduleOn(ctx, 'BLOOD_PRESSURE') ||
            moduleOn(ctx, 'SLEEP') ||
            moduleOn(ctx, 'BLOOD_GLUCOSE') ||
            moduleOn(ctx, 'KETONES'),
        }}
        snapshot={{
          fast: snapshot.activeFast
            ? {
                id: snapshot.activeFast.id,
                startIso: snapshot.activeFast.startAt.toISOString(),
                targetHours: snapshot.activeFast.targetHours,
                presetLabel: snapshot.activeFast.presetLabel,
              }
            : null,
          pact: pactCard,
          water: snapshot.water,
          walk: snapshot.walk,
          weight: snapshot.weight,
          electrolyteCount: snapshot.electrolyteCount,
          habits: snapshot.habits,
          votesCast: snapshot.votesCast,
          votesTotal: snapshot.votesTotal,
          hasCheckIn: Boolean(snapshot.checkIn),
          unreadMessages: snapshot.unreadMessages,
          pinnedMessage: snapshot.pinnedMessage,
          cheers: cheers.map((cheer) => ({
            id: cheer.id,
            who: cheer.who,
            what: cheer.what,
            when: formatDate(cheer.at, ctx.timezone, 'MMM d'),
          })),
          photoReminderDue: snapshot.photoReminderDue,
          hasPhotos: snapshot.hasPhotos,
          ruck: snapshot.ruck,
          packCurrentKg: snapshot.packCurrentKg,
          lostKg: snapshot.lostKg,
          percentOfLoss: snapshot.percentOfLoss,
          calories: {
            total: food.totals.calories,
            goal: calorieGoal.calories,
            entries: food.entries.length,
            protein: food.totals.protein ?? null,
            proteinGoal: calorieGoal.protein,
          },
          challenge,
          vitals,
          supporting: supporting.map((person) => ({
            id: person.id,
            name: person.name,
            streak: person.streak,
            unitOfTime: person.unitOfTime,
            goblinStyle: person.goblinStyle,
            latest: person.latest,
          })),
          recap: recap
            ? {
                weekLabel: recap.label,
                href: `/recap/${recap.weekStart}`,
                weekStart: recap.weekStart,
              }
            : null,
        }}
      />
    </div>
  );
}

/** Seven columns of pact history ending today, oldest first. */
function lastSevenPactDays(
  days: { date: string; status: string }[],
  todayIso: string
): { date: string; initial: string; status: 'kept' | 'limit' | 'slip' | 'none' }[] {
  const byDate = new Map(days.map((day) => [day.date, day.status]));
  const end = new Date(`${todayIso}T00:00:00.000Z`);
  const out = [];
  for (let offset = 6; offset >= 0; offset -= 1) {
    const when = new Date(end.getTime() - offset * 86_400_000);
    const key = when.toISOString().slice(0, 10);
    const status = byDate.get(key);
    out.push({
      date: key,
      initial: DAY_INITIALS[when.getUTCDay()],
      status:
        status === 'SLIP'
          ? ('slip' as const)
          : status === 'WITHIN_LIMIT'
            ? ('limit' as const)
            : status
              ? ('kept' as const)
              : ('none' as const),
    });
  }
  return out;
}
