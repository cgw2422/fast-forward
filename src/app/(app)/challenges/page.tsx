import Link from 'next/link';
import { getParticipantContext } from '@/lib/context';
import { listChallengesFor, challengeProgress } from '@/lib/challenge';
import { formatDate } from '@/lib/dates';
import { PageHeader } from '@/components/PageHeader';
import { ChallengeListView } from '@/components/challenge/ChallengeListView';

export const dynamic = 'force-dynamic';

export default async function ChallengesPage() {
  const ctx = await getParticipantContext();
  const memberships = await listChallengesFor(ctx.user.id);

  return (
    <>
      <PageHeader
        title="Challenges"
        subtitle="Shared goals, over a set window."
        backHref="/profile"
        action={
          <Link href="/challenges/new" className="text-xs font-bold text-lime">
            New
          </Link>
        }
      />
      <ChallengeListView
        challenges={memberships.map((m) => {
          const p = challengeProgress(m.challenge, ctx.timezone);
          return {
            id: m.challenge.id,
            name: m.challenge.name,
            status: m.challenge.status,
            paused: m.paused,
            left: m.leftAt !== null,
            participantCount: m.challenge._count.participants,
            range: `${formatDate(m.challenge.startDate, 'UTC', 'MMM d')} – ${formatDate(m.challenge.endDate, 'UTC', 'MMM d, yyyy')}`,
            ...p,
          };
        })}
      />
    </>
  );
}
