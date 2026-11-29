import { prisma } from '@/lib/prisma';
import { requireUser } from '@/lib/auth';
import { PageHeader } from '@/components/PageHeader';
import { StartOver } from '@/components/settings/StartOver';

export const dynamic = 'force-dynamic';

export default async function StartOverPage() {
  const user = await requireUser();
  const memberships = await prisma.challengeParticipant.count({
    where: { userId: user.id, leftAt: null },
  });

  return (
    <>
      <PageHeader title="Start Over" subtitle="Two different fresh starts" backHref="/profile" />
      <StartOver inChallenge={memberships > 0} />
    </>
  );
}
