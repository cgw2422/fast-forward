import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { AuthForm } from '@/components/AuthForm';
import { peekInvitation } from '@/lib/invitations';

export const dynamic = 'force-dynamic';

/**
 * Signing in, optionally holding an invitation.
 *
 * Somebody who already has an account and opens an invitation link lands
 * here with the code in the URL. It survives the sign-in and is redeemed
 * afterwards — no second account, no second onboarding.
 */
export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ invite?: string }>;
}) {
  const { invite: code } = await searchParams;
  const user = await getSessionUser();
  if (user) {
    redirect(code ? `/invitations?code=${encodeURIComponent(code)}` : user.isParticipant ? '/today' : '/community');
  }

  const invitation = code ? await peekInvitation(code) : null;

  return (
    <AuthForm
      mode="login"
      invite={
        invitation
          ? {
              code: code as string,
              ownerName: invitation.invitedBy,
              name: invitation.name,
              role: invitation.kind === 'PARTICIPANT' ? 'ADULT_VIEWER' : 'FAMILY_VIEWER',
              kind: invitation.kind,
            }
          : null
      }
      inviteProblem={
        code && !invitation ? 'That invitation is invalid, expired, or already used.' : null
      }
    />
  );
}
