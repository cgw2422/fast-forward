import 'server-only';
import { createHash, randomBytes } from 'crypto';
import { prisma } from './prisma';
import { ALL_FAMILY_MODULES, DEFAULT_PERMISSIONS } from './authz';
import type { FamilyModule, FamilyRole, InvitationKind, Prisma } from '@prisma/client';

/**
 * Registration is invitation-only. Codes are shown once at creation and only
 * their SHA-256 hash is stored, so a database read cannot reveal a usable
 * invite.
 */

const INVITE_TTL_DAYS = 14;
const RESET_TTL_MINUTES = 60;

export function hashToken(raw: string): string {
  return createHash('sha256').update(raw.trim().toUpperCase()).digest('hex');
}

function newCode(): string {
  // 12 base32-ish chars: unguessable, still readable aloud.
  return randomBytes(9).toString('base64url').toUpperCase().replace(/[-_]/g, '').slice(0, 12);
}

export type CreateInvitationInput = {
  createdById: string;
  kind: InvitationKind;
  name: string;
  email?: string | null;
  /** Invite someone who already has an account — they accept or decline in-app. */
  targetUserId?: string | null;
  /** On acceptance, link them as a viewer of this participant. */
  linkToUserId?: string | null;
  /** On acceptance, join this challenge. */
  challengeId?: string | null;
  /** Modules to grant. Defaults by role; never silently widened. */
  grantModules?: FamilyModule[];
  role?: FamilyRole;
};

export async function createInvitation(input: CreateInvitationInput) {
  const code = newCode();
  const role: FamilyRole = input.role ?? (input.kind === 'PARTICIPANT' ? 'ADULT_VIEWER' : 'FAMILY_VIEWER');
  const modules = input.grantModules ?? DEFAULT_PERMISSIONS[role as 'ADULT_VIEWER' | 'FAMILY_VIEWER'] ?? [];

  const invitation = await prisma.invitation.create({
    data: {
      createdById: input.createdById,
      kind: input.kind,
      tokenHash: hashToken(code),
      name: input.name.trim(),
      email: input.email?.toLowerCase() ?? null,
      targetUserId: input.targetUserId ?? null,
      linkToUserId: input.linkToUserId ?? null,
      challengeId: input.challengeId ?? null,
      grantModules: modules,
      role,
      expiresAt: new Date(Date.now() + INVITE_TTL_DAYS * 86_400_000),
    },
  });

  // The raw code is returned exactly once.
  return { invitation, code };
}

export async function peekInvitation(code: string) {
  const invitation = await prisma.invitation.findUnique({
    where: { tokenHash: hashToken(code) },
    include: { createdBy: { select: { name: true, displayName: true } } },
  });
  if (!invitation) return null;
  if (invitation.status !== 'PENDING') return null;
  if (invitation.expiresAt.getTime() < Date.now()) return null;
  return {
    kind: invitation.kind,
    name: invitation.name,
    invitedBy: invitation.createdBy.name,
    forExistingUser: Boolean(invitation.targetUserId),
  };
}

/**
 * Applies an accepted invitation: sets the capability, links the sharing
 * relationship with exactly the granted modules, and joins the challenge if
 * one was attached. Runs in a transaction so a code cannot be half-redeemed.
 */
export async function acceptInvitation(code: string, userId: string) {
  return applyInvitation({ tokenHash: hashToken(code) }, userId);
}

/**
 * Accepting an invitation sent to an account that already exists. The raw code
 * was never shown to them — it went to whoever sent it — so acceptance is by
 * id, scoped to the person it was addressed to.
 */
export async function acceptPendingInvitation(invitationId: string, userId: string) {
  return applyInvitation({ id: invitationId, targetUserId: userId }, userId);
}

async function applyInvitation(
  where: { tokenHash: string } | { id: string; targetUserId: string },
  userId: string
) {
  return prisma.$transaction(async (tx) => {
    const invitation =
      'tokenHash' in where
        ? await tx.invitation.findUnique({ where: { tokenHash: where.tokenHash } })
        : await tx.invitation.findFirst({ where });
    if (!invitation) return { ok: false as const, reason: 'invalid' as const };
    if (invitation.status !== 'PENDING') return { ok: false as const, reason: 'used' as const };
    if (invitation.expiresAt.getTime() < Date.now()) return { ok: false as const, reason: 'expired' as const };
    if (invitation.targetUserId && invitation.targetUserId !== userId) {
      return { ok: false as const, reason: 'invalid' as const };
    }
    if (invitation.linkToUserId === userId) return { ok: false as const, reason: 'invalid' as const };

    await tx.invitation.update({
      where: { id: invitation.id },
      data: { status: 'ACCEPTED', acceptedAt: new Date(), acceptedById: userId },
    });

    // A participant invitation grants the tracking capability. A supporter
    // invitation never removes one someone already has.
    if (invitation.kind === 'PARTICIPANT') {
      await tx.user.update({ where: { id: userId }, data: { isParticipant: true } });
    }

    if (invitation.linkToUserId) {
      const role: FamilyRole =
        invitation.role ?? (invitation.kind === 'PARTICIPANT' ? 'ADULT_VIEWER' : 'FAMILY_VIEWER');
      const relationship = await tx.familyRelationship.upsert({
        where: { ownerId_viewerId: { ownerId: invitation.linkToUserId, viewerId: userId } },
        update: { enabled: true },
        create: { ownerId: invitation.linkToUserId, viewerId: userId, role },
      });

      const granted = new Set(invitation.grantModules as FamilyModule[]);
      await tx.viewerModulePermission.createMany({
        data: ALL_FAMILY_MODULES.map((module) => ({
          relationshipId: relationship.id,
          module,
          enabled: granted.has(module),
        })),
        skipDuplicates: true,
      });
    }

    if (invitation.challengeId) {
      await tx.challengeParticipant.upsert({
        where: { challengeId_userId: { challengeId: invitation.challengeId, userId } },
        update: { leftAt: null },
        create: { challengeId: invitation.challengeId, userId },
      });
    }

    return { ok: true as const, invitation };
  });
}

export async function declineInvitation(invitationId: string, userId: string) {
  const invitation = await prisma.invitation.findFirst({
    where: { id: invitationId, targetUserId: userId, status: 'PENDING' },
  });
  if (!invitation) return false;
  await prisma.invitation.update({ where: { id: invitation.id }, data: { status: 'DECLINED' } });
  return true;
}

/** Invitations awaiting a decision from an account that already exists. */
export async function pendingInvitationsFor(userId: string) {
  return prisma.invitation.findMany({
    where: { targetUserId: userId, status: 'PENDING', expiresAt: { gt: new Date() } },
    include: { createdBy: { select: { name: true, displayName: true } } },
    orderBy: { createdAt: 'desc' },
  });
}

/* ------------------------------------------------------------ password reset */

/**
 * No paid email service is configured, so an administrator generates the link
 * and delivers it however they like. The raw token is returned once and only
 * its hash is stored.
 */
export async function createPasswordReset(userId: string) {
  const raw = randomBytes(32).toString('base64url');
  await prisma.passwordResetToken.deleteMany({ where: { userId, usedAt: null } });
  await prisma.passwordResetToken.create({
    data: {
      userId,
      tokenHash: createHash('sha256').update(raw).digest('hex'),
      expiresAt: new Date(Date.now() + RESET_TTL_MINUTES * 60_000),
    },
  });
  return raw;
}

export async function consumePasswordReset(rawToken: string, newPasswordHash: string) {
  const tokenHash = createHash('sha256').update(rawToken).digest('hex');
  return prisma.$transaction(async (tx) => {
    const token = await tx.passwordResetToken.findUnique({ where: { tokenHash } });
    if (!token || token.usedAt || token.expiresAt.getTime() < Date.now()) return false;
    await tx.passwordResetToken.update({ where: { id: token.id }, data: { usedAt: new Date() } });
    await tx.user.update({ where: { id: token.userId }, data: { passwordHash: newPasswordHash } });
    // Signing out everywhere is the point of a reset.
    await tx.session.deleteMany({ where: { userId: token.userId } });
    return true;
  });
}

export type InvitationWithCreator = Prisma.InvitationGetPayload<{
  include: { createdBy: { select: { name: true, displayName: true } } };
}>;
