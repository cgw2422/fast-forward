import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { requireAdmin, NotFoundError, ForbiddenError } from '@/lib/authz';
import { handler, fail } from '@/lib/api';
import { createInvitation, createPasswordReset } from '@/lib/invitations';

/**
 * Administration is account and instance management only. Nothing here reads
 * another person's health data — an admin who wants to see someone's weight
 * still needs that person to share it.
 */

const schema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('invite'),
    kind: z.enum(['PARTICIPANT', 'SUPPORTER']),
    name: z.string().min(1).max(80),
    email: z.string().email().optional(),
    linkToUserId: z.string().optional(),
    challengeId: z.string().optional(),
  }),
  z.object({ action: z.literal('revoke_invite'), id: z.string() }),
  z.object({ action: z.literal('set_active'), userId: z.string(), isActive: z.boolean() }),
  z.object({ action: z.literal('set_admin'), userId: z.string(), isAdmin: z.boolean() }),
  z.object({ action: z.literal('set_participant'), userId: z.string(), isParticipant: z.boolean() }),
  z.object({ action: z.literal('reset_password'), userId: z.string() }),
  z.object({ action: z.literal('set_registration'), open: z.boolean() }),
]);

export async function POST(request: Request) {
  const parsed = schema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return fail(parsed.error.issues[0].message, 422);

  return handler(async () => {
    const admin = await requireAdmin();
    const input = parsed.data;

    switch (input.action) {
      case 'invite': {
        // If the address already has an account, address the invitation to it:
        // they then accept or decline in the app rather than signing up again,
        // which is how a supporter becomes a participant without losing
        // anything they already have.
        const existing = input.email
          ? await prisma.user.findUnique({
              where: { email: input.email.toLowerCase() },
              select: { id: true },
            })
          : null;

        const { code } = await createInvitation({
          createdById: admin.id,
          kind: input.kind,
          name: input.name,
          email: input.email ?? null,
          targetUserId: existing?.id ?? null,
          linkToUserId: input.linkToUserId ?? null,
          challengeId: input.challengeId ?? null,
        });

        // A link is no use to someone who already has an account.
        return existing ? { ok: true, forExistingAccount: true } : { ok: true, code };
      }

      case 'revoke_invite': {
        const updated = await prisma.invitation.updateMany({
          where: { id: input.id, status: 'PENDING' },
          data: { status: 'REVOKED' },
        });
        if (updated.count === 0) throw new NotFoundError();
        return { ok: true };
      }

      case 'set_active': {
        if (input.userId === admin.id && !input.isActive) {
          throw new ForbiddenError('You cannot deactivate your own account');
        }
        await prisma.user.update({ where: { id: input.userId }, data: { isActive: input.isActive } });
        // Deactivating signs them out everywhere immediately.
        if (!input.isActive) await prisma.session.deleteMany({ where: { userId: input.userId } });
        return { ok: true };
      }

      case 'set_admin': {
        if (input.userId === admin.id && !input.isAdmin) {
          const otherAdmins = await prisma.user.count({ where: { isAdmin: true, id: { not: admin.id } } });
          if (otherAdmins === 0) throw new ForbiddenError('Promote someone else before standing down');
        }
        await prisma.user.update({ where: { id: input.userId }, data: { isAdmin: input.isAdmin } });
        return { ok: true };
      }

      case 'set_participant': {
        // Upgrading a supporter keeps every existing relationship intact.
        await prisma.user.update({
          where: { id: input.userId },
          data: { isParticipant: input.isParticipant },
        });
        return { ok: true };
      }

      case 'reset_password': {
        // No paid email service is configured, so the admin delivers the link.
        const token = await createPasswordReset(input.userId);
        return { ok: true, token };
      }

      case 'set_registration': {
        await prisma.appConfig.upsert({
          where: { key: 'open_registration' },
          update: { value: String(input.open) },
          create: { key: 'open_registration', value: String(input.open) },
        });
        return { ok: true };
      }
    }
  });
}
