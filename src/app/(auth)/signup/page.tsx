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
  const user = await getSessionUser();
  if (user) redirect(user.isParticipant ? '/today' : '/family');

  const { invite: code } = await searchParams;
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
