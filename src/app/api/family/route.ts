import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { requireUser } from '@/lib/auth';
import { requireOwnerUser, ALL_FAMILY_MODULES, NotFoundError } from '@/lib/authz';
import { createInvitation } from '@/lib/invitations';
import { handler, fail } from '@/lib/api';
import type { FamilyModule } from '@prisma/client';

const viewerRole = z.enum(['ADULT_VIEWER', 'FAMILY_VIEWER']);

const schema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('invite'),
    name: z.string().min(1).max(80),
    email: z.string().email().optional(),
    role: viewerRole,
    /**
     * What the invitation is for: someone to support you, someone to track
     * alongside you, or both at once. "Both" is one invitation, not two.
     */
    invite: z.enum(['SUPPORT_ME', 'PARTICIPATE', 'BOTH']).default('SUPPORT_ME'),
  }),
  z.object({ action: z.literal('revoke_invite'), inviteId: z.string() }),
  z.object({ action: z.literal('set_role'), relationshipId: z.string(), role: viewerRole }),
  z.object({ action: z.literal('set_enabled'), relationshipId: z.string(), enabled: z.boolean() }),
  z.object({
    action: z.literal('set_permissions'),
    relationshipId: z.string(),
    permissions: z.array(z.object({ module: z.enum(ALL_FAMILY_MODULES as [string, ...string[]]), enabled: z.boolean() })),
  }),
  z.object({ action: z.literal('remove'), relationshipId: z.string() }),
  // The other side of the same relationship: stopping supporting someone.
  // Available to anybody, because supporting does not require tracking.
  z.object({ action: z.literal('stop_supporting'), ownerId: z.string() }),
]);

/** Every branch scopes by ownerId, so an owner can only ever touch their own family. */
export async function POST(request: Request) {
  const parsed = schema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return fail(parsed.error.issues[0].message, 422);

  return handler(async () => {
    const input = parsed.data;

    // Leaving a relationship you are the viewer of. Not gated on tracking:
    // a supporter who never logs anything can still walk away.
    if (input.action === 'stop_supporting') {
      const me = await requireUser();
      const deleted = await prisma.familyRelationship.deleteMany({
        where: { ownerId: input.ownerId, viewerId: me.id },
      });
      if (deleted.count === 0) throw new NotFoundError();
      return { ok: true };
    }

    const owner = await requireOwnerUser();

    switch (input.action) {
      case 'invite': {
        // One invitation system for the whole app: the same hashed, single-use
        // token the admin and challenge invites issue. Acceptance links the
        // supporter to this owner with exactly the modules their role grants.
        // PARTICIPANT grants the tracking capability; linkToUserId makes
        // them a supporter of this account. "Both" is simply both.
        const { invitation, code } = await createInvitation({
          createdById: owner.id,
          kind: input.invite === 'SUPPORT_ME' ? 'SUPPORTER' : 'PARTICIPANT',
          name: input.name.trim(),
          email: input.email,
          role: input.role,
          linkToUserId: input.invite === 'PARTICIPATE' ? null : owner.id,
        });
        return { ok: true, code, inviteId: invitation.id };
      }

      case 'revoke_invite': {
        const deleted = await prisma.invitation.deleteMany({
          where: { id: input.inviteId, createdById: owner.id, status: 'PENDING' },
        });
        if (deleted.count === 0) throw new NotFoundError();
        return { ok: true };
      }

      case 'set_role': {
        const relationship = await prisma.familyRelationship.findFirst({
          where: { id: input.relationshipId, ownerId: owner.id },
        });
        if (!relationship) throw new NotFoundError();
        await prisma.familyRelationship.update({
          where: { id: relationship.id },
          data: { role: input.role },
        });
        return { ok: true };
      }

      case 'set_enabled': {
        const relationship = await prisma.familyRelationship.findFirst({
          where: { id: input.relationshipId, ownerId: owner.id },
        });
        if (!relationship) throw new NotFoundError();
        await prisma.familyRelationship.update({
          where: { id: relationship.id },
          data: { enabled: input.enabled },
        });
        return { ok: true };
      }

      case 'set_permissions': {
        const relationship = await prisma.familyRelationship.findFirst({
          where: { id: input.relationshipId, ownerId: owner.id },
        });
        if (!relationship) throw new NotFoundError();

        await prisma.$transaction(
          input.permissions.map((p) =>
            prisma.viewerModulePermission.upsert({
              where: {
                relationshipId_module: {
                  relationshipId: relationship.id,
                  module: p.module as FamilyModule,
                },
              },
              update: { enabled: p.enabled },
              create: {
                relationshipId: relationship.id,
                module: p.module as FamilyModule,
                enabled: p.enabled,
              },
            })
          )
        );
        return { ok: true };
      }

      case 'remove': {
        const deleted = await prisma.familyRelationship.deleteMany({
          where: { id: input.relationshipId, ownerId: owner.id },
        });
        if (deleted.count === 0) throw new NotFoundError();
        return { ok: true };
      }
    }
  });
}
