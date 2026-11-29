import 'server-only';
import { prisma } from './prisma';
import { resolveAccess } from './authz';
import type { AccessScope } from './authz';

/**
 * Builds a personalised feed: the caller's own updates plus those of everyone
 * they have a live relationship with. A post's visibility then narrows it
 * further, so a participants-only post never reaches a supporter.
 */
export async function buildFeed(userId: string, isParticipant: boolean, limit = 40) {
  const relationships = await prisma.familyRelationship.findMany({
    where: { OR: [{ viewerId: userId }, { ownerId: userId }], enabled: true },
    select: { ownerId: true, viewerId: true },
  });

  const authorIds = new Set<string>([userId]);
  for (const rel of relationships) {
    authorIds.add(rel.ownerId);
    authorIds.add(rel.viewerId);
  }

  const updates = await prisma.participantUpdate.findMany({
    where: {
      authorId: { in: Array.from(authorIds) },
      OR: [
        { visibility: 'EVERYONE' },
        { visibility: 'SUPPORTERS' },
        ...(isParticipant ? [{ visibility: 'PARTICIPANTS' as const }] : []),
      ],
    },
    include: {
      author: { select: { id: true, name: true, displayName: true } },
      reactions: { select: { emoji: true, userId: true } },
      comments: {
        include: { user: { select: { id: true, name: true, displayName: true } } },
        orderBy: { createdAt: 'asc' },
        take: 20,
      },
    },
    orderBy: { createdAt: 'desc' },
    take: limit,
  });

  // A post by someone else is only visible if the relationship still allows it.
  const visible = [];
  for (const update of updates) {
    if (update.authorId === userId) {
      visible.push(update);
      continue;
    }
    const scope = await resolveAccess(userId, update.authorId);
    if (scope) visible.push(update);
  }
  return visible;
}

/** The people a viewer follows, with the modules each has shared. */
export async function followedParticipants(userId: string): Promise<AccessScope[]> {
  const relationships = await prisma.familyRelationship.findMany({
    where: { viewerId: userId, enabled: true },
    select: { ownerId: true },
  });
  const scopes = await Promise.all(relationships.map((r) => resolveAccess(userId, r.ownerId)));
  return scopes.filter((s): s is AccessScope => s !== null);
}
