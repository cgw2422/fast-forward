import 'server-only';
import { prisma } from './prisma';
import { preferredName } from './names';

export type Cheer = {
  id: string;
  who: string;
  what: string;
  at: Date;
};

/**
 * Encouragement aimed at this person: reactions and comments on their own
 * updates, newest first.
 *
 * Only their own posts are considered, so this is always "someone cheered
 * you", never "someone cheered somebody".
 */
export async function recentCheers(userId: string, since: Date, limit = 10): Promise<Cheer[]> {
  const [reactions, comments] = await Promise.all([
    prisma.reaction.findMany({
      where: { update: { authorId: userId }, userId: { not: userId }, createdAt: { gte: since } },
      include: { user: { select: { name: true, displayName: true } } },
      orderBy: { createdAt: 'desc' },
      take: limit,
    }),
    prisma.comment.findMany({
      where: { update: { authorId: userId }, userId: { not: userId }, createdAt: { gte: since } },
      include: { user: { select: { name: true, displayName: true } } },
      orderBy: { createdAt: 'desc' },
      take: limit,
    }),
  ]);

  const cheers: Cheer[] = [
    ...reactions.map((row) => ({
      id: row.id,
      who: preferredName(row.user),
      what: `cheered you ${row.emoji}`,
      at: row.createdAt,
    })),
    ...comments.map((row) => ({
      id: row.id,
      who: preferredName(row.user),
      what: `said "${row.body.slice(0, 60)}${row.body.length > 60 ? '…' : ''}"`,
      at: row.createdAt,
    })),
  ];

  return cheers.sort((a, b) => b.at.getTime() - a.at.getTime()).slice(0, limit);
}

/** Counts for the weekly recap: what came in, and what was given out. */
export async function cheerCounts(
  userId: string,
  from: Date,
  to: Date
): Promise<{ received: number; given: number; from: string[] }> {
  const [receivedReactions, receivedComments, givenReactions, givenComments] = await Promise.all([
    prisma.reaction.findMany({
      where: { update: { authorId: userId }, userId: { not: userId }, createdAt: { gte: from, lt: to } },
      include: { user: { select: { name: true, displayName: true } } },
    }),
    prisma.comment.findMany({
      where: { update: { authorId: userId }, userId: { not: userId }, createdAt: { gte: from, lt: to } },
      include: { user: { select: { name: true, displayName: true } } },
    }),
    prisma.reaction.count({
      where: { userId, update: { authorId: { not: userId } }, createdAt: { gte: from, lt: to } },
    }),
    prisma.comment.count({
      where: { userId, update: { authorId: { not: userId } }, createdAt: { gte: from, lt: to } },
    }),
  ]);

  const names = new Set<string>();
  for (const row of [...receivedReactions, ...receivedComments]) names.add(preferredName(row.user));

  return {
    received: receivedReactions.length + receivedComments.length,
    given: givenReactions + givenComments,
    from: Array.from(names),
  };
}
