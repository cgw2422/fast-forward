import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { AuthForm } from '@/components/AuthForm';
import { peekInvitation } from '@/lib/invitations';

export const dynamic = 'force-dynamic';

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ invite?: string }>;
}) {
  const { invite: code } = await searchParams;
  const user = await getSessionUser();
  // Already signed in: the code is what they came for, so take them to it
  // rather than dropping them on a dashboard and losing it.
  if (user) {
    redirect(
      code ? `/invitations?code=${encodeURIComponent(code)}` : user.isParticipant ? '/today' : '/community'
    );
  }

  const invitation = code ? await peekInvitation(code) : null;

  return (
    <AuthForm
      mode="signup"
      invite={
        invitation && !invitation.forExistingUser
          ? {
              code: code as string,
              ownerName: invitation.invitedBy,
              name: invitation.name,
              role: invitation.kind === 'PARTICIPANT' ? 'ADULT_VIEWER' : 'FAMILY_VIEWER',
              kind: invitation.kind,
            }
          : null
      }
      inviteProblem={code && !invitation ? 'That invitation is invalid, expired, or already used.' : null}
    />
  );
}
