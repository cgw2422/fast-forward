import Link from 'next/link';
import { prisma } from '@/lib/prisma';
import { requireUser } from '@/lib/auth';
import { listWatchableOwners, resolveAccess } from '@/lib/authz';
import { getFamilySnapshot } from '@/lib/family-data';
import { getActiveChallenge, challengeProgress } from '@/lib/challenge';
import { FamilyDashboard } from '@/components/family/FamilyDashboard';
import { formatDate } from '@/lib/dates';
import { preferredName } from '@/lib/names';

export const dynamic = 'force-dynamic';

export default async function FamilyPage({
  searchParams,
}: {
  searchParams: Promise<{ owner?: string }>;
}) {
  const user = await requireUser();
  const owners = await listWatchableOwners(user.id);

  // Nothing shared with them yet: say so instead of showing an empty shell.
  if (owners.length === 0) return <NoAccess isParticipant={user.isParticipant} />;

  const { owner: requested } = await searchParams;
  const selected = owners.find((o) => o.ownerId === requested) ?? owners[0];
  const scope = await resolveAccess(user.id, selected.ownerId);
  if (!scope) return <NoAccess isParticipant={user.isParticipant} />;

  const [snapshot, prefs, unreadFromMe, membership] = await Promise.all([
    getFamilySnapshot(scope, user.timezone),
    prisma.userPreference.findUnique({ where: { userId: selected.ownerId } }),
    prisma.familyMessage.count({ where: { ownerId: selected.ownerId, senderId: user.id } }),
    getActiveChallenge(selected.ownerId),
  ]);

  // The challenge day is common knowledge among everyone in it, so it is shown
  // without needing a module permission.
  const progress = membership ? challengeProgress(membership.challenge, user.timezone) : null;
  const challengeDay =
    progress?.hasStarted && !progress.hasEnded
      ? `Day ${progress.dayNumber} of ${progress.totalDays}`
      : null;

  const firstName = selected.ownerName.split(' ')[0];

  return (
    <FamilyDashboard
      ownerId={selected.ownerId}
      ownerName={firstName}
      viewerName={preferredName(user)}
      role={scope.role}
      owners={owners.map((o) => ({ id: o.ownerId, name: o.ownerName.split(' ')[0] }))}
      messagesSent={unreadFromMe}
      challengeDay={challengeDay}
      units={{
        weight: prefs?.weightUnit ?? 'LB',
        distance: prefs?.distanceUnit ?? 'MI',
      }}
      snapshot={{
        popStreak: snapshot.popStreak,
        promiseKeptToday: snapshot.promiseKeptToday,
        walkMinutes: snapshot.walkMinutes,
        walkMeters: snapshot.walkMeters,
        latestRuck: snapshot.latestRuck
          ? {
              packWeightKg: snapshot.latestRuck.packWeightKg,
              distanceMeters: snapshot.latestRuck.distanceMeters,
              durationMinutes: snapshot.latestRuck.durationMinutes,
              when: formatDate(snapshot.latestRuck.startedAt, user.timezone, 'MMM d'),
            }
          : null,
        // Weight, the comparison derived from it, and progress photos are
        // private to their owner, so they are not part of this payload at all.
        packCurrentKg: snapshot.packStats?.currentKg ?? null,
        pacts: snapshot.pacts.map((pact) => ({
          id: pact.id,
          name: pact.name,
          goblinName: pact.goblinName,
          goblinStyle: pact.goblinStyle,
          currentStreak: pact.currentStreak,
          longestStreak: pact.longestStreak,
          milestones: pact.milestones.map((m) => ({
            id: m.id,
            label: m.label,
            when: formatDate(m.earnedAt, user.timezone, 'MMM d'),
          })),
        })),
        habits: snapshot.habits,
        votesCast: snapshot.votesCast,
        votesTotal: snapshot.votesTotal,
        achievements: snapshot.achievements.map((a) => ({
          id: a.id,
          label: a.label,
          when: formatDate(a.unlockedAt, user.timezone, 'MMM d'),
        })),
      }}
    />
  );
}

function NoAccess({ isParticipant }: { isParticipant: boolean }) {
  return (
    <div className="flex flex-col items-center justify-center gap-4 px-6 py-24 text-center">
      <div className="text-4xl">⏩</div>
      <h1 className="text-xl font-extrabold tracking-tight text-cream">Nothing shared yet</h1>
      <p className="max-w-xs text-sm text-slate">
        {isParticipant
          ? "Nobody has shared their tracking with you yet. When they do, their dashboard shows up here."
          : "Your access hasn't been set up, or it was paused. Ask them to check Family View in their settings."}
      </p>
      {isParticipant ? (
        <Link href="/today" className="ff-btn-secondary mt-2 px-5 py-2.5 text-xs">
          Back to today
        </Link>
      ) : (
        <Link href="/community" className="ff-btn-secondary mt-2 px-5 py-2.5 text-xs">
          Open community
        </Link>
      )}
    </div>
  );
}
