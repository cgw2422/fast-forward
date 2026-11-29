import { z } from 'zod';
import { requireUser } from '@/lib/auth';
import { handler, fail } from '@/lib/api';
import { acceptInvitation, acceptPendingInvitation, declineInvitation } from '@/lib/invitations';
import { NotFoundError } from '@/lib/authz';

const schema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('accept'), code: z.string().min(1).max(64) }),
  z.object({ action: z.literal('accept_pending'), invitationId: z.string() }),
  z.object({ action: z.literal('decline'), invitationId: z.string() }),
]);

export async function POST(request: Request) {
  const parsed = schema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return fail(parsed.error.issues[0].message, 422);

  return handler(async () => {
    const user = await requireUser();
    const input = parsed.data;

    if (input.action === 'decline') {
      const ok = await declineInvitation(input.invitationId, user.id);
      if (!ok) throw new NotFoundError();
      return { ok: true };
    }

    const result =
      input.action === 'accept_pending'
        ? await acceptPendingInvitation(input.invitationId, user.id)
        : await acceptInvitation(input.code, user.id);
    if (!result.ok) {
      throw new Error(
        result.reason === 'expired'
          ? 'That invitation has expired'
          : result.reason === 'used'
            ? 'That invitation has already been used'
            : 'That invitation is not valid for this account'
      );
    }
    return { ok: true, kind: result.invitation.kind };
  });
}
