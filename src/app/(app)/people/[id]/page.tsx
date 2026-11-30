import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { markSupporterViewSeen, supportStrip, supporterView } from '@/lib/support';
import { summarisePact } from '@/lib/pacts';
import { prisma } from '@/lib/prisma';
import { judgeDays } from '@/lib/pact-stats';
import { vocabularyFor } from '@/lib/pact-config';
import { FAMILY_MODULE_LABELS } from '@/lib/authz';
import { formatDate, todayKey, ymd } from '@/lib/dates';
import { preferredName } from '@/lib/names';
import { getActiveChallenge, challengeProgress } from '@/lib/challenge';
import { kgToDisplay, weightLabel, metersToDisplay, distanceLabel } from '@/lib/units';
import { DashboardSwitcher } from '@/components/today/DashboardSwitcher';
import { SupporterDashboard } from '@/components/community/SupporterDashboard';

export const dynamic = 'force-dynamic';

const WEEKDAY = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

/**
 * Somebody else's dashboard, for a supporter.
 *
 * A view, not an account switch: there is no write path on this page, and
 * everything rendered comes from `supporterView`, which resolves the same
 * permission scope the rest of the app uses. No relationship means a 404,
 * not a 403 — a stranger does not get to learn the account exists.
 */
export default async function PersonDashboardPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const me = await requireUser();
  const { id } = await params;

  const view = await supporterView(me.id, id, me.timezone);
  if (!view) notFound();

  // Their pacts, judged the way their own dashboard judges them.
  const today = todayKey(me.timezone);
  const week = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(today.getTime() - (6 - index) * 86_400_000);
    return { key: ymd(date, 'UTC'), label: WEEKDAY[date.getUTCDay()] ?? '' };
  });
  const fourWeeksAgo = ymd(new Date(today.getTime() - 27 * 86_400_000), 'UTC');

  const shared = view.scope.modules.has('POP_PACT')
    ? await prisma.pact.findMany({
        where: { userId: id, status: 'ACTIVE', shareWithSupporters: true },
        orderBy: { createdAt: 'asc' },
      })
    : [];

  const pacts = await Promise.all(
    shared.map(async (pact) => {
      const summary = await summarisePact(pact, me.timezone);
      const byDate = new Map(summary.days.map((day) => [day.date, day.status]));
      const judged = judgeDays(
        summary.config,
        summary.days.map((day) => ({
          date: day.date,
          amount: day.itemsConsumed,
          status: day.status,
        })),
        fourWeeksAgo,
        ymd(today, 'UTC')
      );
      const recorded = judged.filter((day) => day.outcome !== 'UNRECORDED' && day.outcome !== 'IN_PROGRESS');

      return {
        id: pact.id,
        name: pact.name,
        goblinName: pact.goblinName,
        goblinStyle: pact.goblinStyle,
        currentStreak: summary.stats.currentStreak,
        longestStreak: summary.stats.longestStreak,
        // The same sentence their own dashboard shows, units and all.
        goalSentence: vocabularyFor(summary.config).targetSentence,
        unitOfTime: summary.stats.unitOfTime,
        recordedToday: summary.recordedToday,
        week: week.map((day) => {
          const status = byDate.get(day.key);
          return {
            label: day.label,
            state:
              status === 'SLIP'
                ? ('slip' as const)
                : status === 'WITHIN_LIMIT'
                  ? ('limit' as const)
                  : status
                    ? ('kept' as const)
                    : ('none' as const),
          };
        }),
        consistency: {
          met: recorded.filter((day) => day.outcome === 'SUCCESS').length,
          recorded: recorded.length,
        },
        milestones: summary.milestones.slice(-3).map((milestone) => ({
          id: milestone.id,
          label: milestone.label,
          when: formatDate(milestone.earnedAt, me.timezone, 'MMM d'),
        })),
      };
    })
  );

  // Their challenge day is common knowledge among everyone in it, and this
  // viewer's own units decide how a pack weight reads.
  const [membership, units] = await Promise.all([
    getActiveChallenge(id),
    prisma.userPreference.findUnique({ where: { userId: me.id } }),
  ]);
  const progress = membership ? challengeProgress(membership.challenge, me.timezone) : null;
  const challengeDay =
    progress?.hasStarted && !progress.hasEnded
      ? `Day ${progress.dayNumber} of ${progress.totalDays}`
      : null;

  // Opening their dashboard is what clears the "something new" dot.
  await markSupporterViewSeen(me.id, id);
  const strip = await supportStrip(me.id, me.timezone);

  return (
    <div className="pt-6 safe-top">
      <DashboardSwitcher
        viewing={id}
        me={{ id: me.id, name: preferredName(me), avatarKey: me.avatarKey }}
        people={strip.map((person) => ({
          id: person.id,
          name: person.name,
          avatarKey: person.avatarKey,
          goblinStyle: person.goblinStyle,
          hasNews: person.hasNews,
          newsLabel: person.newsLabel,
        }))}
      />

      <div className="mt-3">
        <SupporterDashboard
          data={{
            person: {
              id: view.person.id,
              name: preferredName(view.person),
              firstName: preferredName(view.person).split(' ')[0] ?? view.person.name,
              username: view.person.username,
              avatarKey: view.person.avatarKey,
            },
            pacts,
            achievements: view.achievements.map((achievement) => ({
              id: achievement.id,
              label: achievement.label,
              when: formatDate(achievement.unlockedAt, me.timezone, 'MMM d'),
            })),
            votes: view.votes,
            habits: view.habits,
            walkMinutes: view.walkMinutes,
            ruck: view.latestRuck
              ? {
                  pack: `${Math.round(
                    kgToDisplay(view.latestRuck.packWeightKg, units?.weightUnit ?? 'LB')
                  )} ${weightLabel(units?.weightUnit ?? 'LB')}`,
                  distance: view.latestRuck.distanceMeters
                    ? `${metersToDisplay(
                        view.latestRuck.distanceMeters,
                        units?.distanceUnit ?? 'MI'
                      ).toFixed(2)} ${distanceLabel(units?.distanceUnit ?? 'MI')}`
                    : null,
                  duration: view.latestRuck.durationMinutes,
                  when: formatDate(view.latestRuck.startedAt, me.timezone, 'MMM d'),
                }
              : null,
            challengeDay,
            updates: view.updates.map((update) => ({
              id: update.id,
              body: update.body,
              when: formatDate(update.createdAt, me.timezone, 'MMM d'),
            })),
            sent: view.encouragementSent.map((note) => ({
              id: note.id,
              body: note.body,
              when: formatDate(note.createdAt, me.timezone, 'MMM d'),
              acknowledged: note.reaction,
            })),
            theySent: view.encouragementReceived.map((note) => ({
              id: note.id,
              body: note.body,
              when: formatDate(note.createdAt, me.timezone, 'MMM d'),
            })),
            shares: view.modules.map((module) => FAMILY_MODULE_LABELS[module] ?? module),
            since: view.since ? formatDate(view.since, me.timezone, 'MMM yyyy') : null,
          }}
        />
      </div>
    </div>
  );
}
