import { notFound } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { getParticipantContext } from '@/lib/context';
import { challengeProgress, participationSummary } from '@/lib/challenge';
import { formatDate } from '@/lib/dates';
import { PageHeader } from '@/components/PageHeader';
import { ChallengeDetailView } from '@/components/challenge/ChallengeDetailView';

export const dynamic = 'force-dynamic';

export default async function ChallengeDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await getParticipantContext();

  const challenge = await prisma.challenge.findUnique({
    where: { id },
    include: {
      participants: {
        include: { user: { select: { id: true, name: true } } },
        orderBy: { joinedAt: 'asc' },
      },
    },
  });
  if (!challenge) notFound();

  const me = challenge.participants.find((p) => p.userId === ctx.user.id);
  // Membership is required to see a challenge at all.
  if (!me && challenge.ownerId !== ctx.user.id) notFound();

  const progress = challengeProgress(challenge, ctx.timezone);

  // Participation counts logging and habits, never weight lost or restriction.
  const summaries = await Promise.all(
    challenge.participants.map(async (p) => {
      const stats = await participationSummary(p.userId, challenge.startDate, challenge.endDate);
      return { userId: p.userId, ...stats };
    })
  );
  const statsByUser = new Map(summaries.map((s) => [s.userId, s]));

  return (
    <>
      <PageHeader title={challenge.name} backHref="/challenges" />
      <ChallengeDetailView
        challengeId={challenge.id}
        name={challenge.name}
        description={challenge.description}
        isOwner={challenge.ownerId === ctx.user.id}
        isMember={Boolean(me)}
        myPaused={me?.paused ?? false}
        myGoals={{
          calorieGoal: me?.calorieGoal ?? null,
          proteinGoal: me?.proteinGoal ?? null,
          habitGoalPerDay: me?.habitGoalPerDay ?? null,
        }}
        range={`${formatDate(challenge.startDate, 'UTC', 'MMM d, yyyy')} – ${formatDate(challenge.endDate, 'UTC', 'MMM d, yyyy')}`}
        progress={progress}
        participants={challenge.participants.map((p) => {
          const stats = statsByUser.get(p.userId);
          return {
            id: p.id,
            userId: p.userId,
            name: p.user.name.split(' ')[0],
            isMe: p.userId === ctx.user.id,
            paused: p.paused,
            left: p.leftAt !== null,
            calorieGoal: p.calorieGoal,
            daysLogged: stats?.daysLogged ?? 0,
            habitRate: stats?.habitRate ?? 0,
            checkIns: stats?.checkIns ?? 0,
          };
        })}
      />
    </>
  );
}
