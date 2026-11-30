import { prisma } from '@/lib/prisma';
import { requireUser } from '@/lib/auth';
import { peekInvitation, pendingInvitationsFor } from '@/lib/invitations';
import { RedeemInvite } from '@/components/RedeemInvite';
import { formatDate } from '@/lib/dates';
import { PageHeader } from '@/components/PageHeader';
import { EmptyState } from '@/components/ui/Card';
import { InvitationList } from '@/components/InvitationList';

export const dynamic = 'force-dynamic';

export default async function InvitationsPage({
  searchParams,
}: {
  searchParams: Promise<{ code?: string }>;
}) {
  const user = await requireUser();
  const { code } = await searchParams;

  const [invitations, link] = await Promise.all([
    pendingInvitationsFor(user.id),
    // A link somebody followed here, redeemable against this account.
    code ? peekInvitation(code) : null,
  ]);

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
      <PageHeader title="Invitations" subtitle="Yours to accept or decline" backHref="/community" />

      {link ? (
        <div className="pb-3">
          <RedeemInvite
            code={code as string}
            from={link.invitedBy.split(' ')[0] ?? link.invitedBy}
            kind={link.kind}
            grants={[]}
          />
        </div>
      ) : code ? (
        <div className="ff-card mb-3 border-coral/30 bg-coral/[0.06]">
          <p className="text-sm font-semibold text-coral">
            That invitation is invalid, expired, or already used.
          </p>
          <p className="mt-1 text-xs text-slate">Ask whoever sent it for a fresh link.</p>
        </div>
      ) : null}

      {invitations.length === 0 && !link ? (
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
