import { prisma } from '@/lib/prisma';
import { requireUser } from '@/lib/auth';
import { pendingInvitationsFor } from '@/lib/invitations';
import { formatDate } from '@/lib/dates';
import { PageHeader } from '@/components/PageHeader';
import { EmptyState } from '@/components/ui/Card';
import { InvitationList } from '@/components/InvitationList';

export const dynamic = 'force-dynamic';

export default async function InvitationsPage() {
  const user = await requireUser();
  const invitations = await pendingInvitationsFor(user.id);

  const challengeNames = new Map<string, string>();
  const challengeIds = invitations.map((i) => i.challengeId).filter((id): id is string => Boolean(id));
  if (challengeIds.length > 0) {
    const challenges = await prisma.challenge.findMany({
      where: { id: { in: challengeIds } },
      select: { id: true, name: true },
    });
    for (const challenge of challenges) challengeNames.set(challenge.id, challenge.name);
  }

  return (
    <>
      <PageHeader title="Invitations" subtitle="Yours to accept or decline" backHref="/profile" />
      {invitations.length === 0 ? (
        <EmptyState icon="✉️" message="Nothing waiting for you right now." />
      ) : (
        <InvitationList
          invitations={invitations.map((invitation) => ({
            id: invitation.id,
            kind: invitation.kind,
            from: invitation.createdBy.name.split(' ')[0],
            challenge: invitation.challengeId
              ? (challengeNames.get(invitation.challengeId) ?? null)
              : null,
            /** Named so nobody accepts access they did not mean to grant. */
            grants: invitation.grantModules,
            linksAccount: Boolean(invitation.linkToUserId),
            expires: formatDate(invitation.expiresAt, user.timezone, 'MMM d'),
          }))}
        />
      )}
    </>
  );
}
