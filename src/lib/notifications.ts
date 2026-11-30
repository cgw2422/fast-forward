import 'server-only';
import { prisma } from './prisma';
import { preferredName } from './names';
import { pendingConnectionCount } from './connections';

/**
 * One place for everything that wants your attention.
 *
 * Cheers, encouragement, messages, connection requests, shared wins and a
 * new weekly recap were scattered across three cards and two tabs. They are
 * gathered here, each with a link to wherever it actually lives.
 *
 * Two kinds of item meet here and they behave differently:
 *   - *Live* items are derived from the thing itself (an unread message, a
 *     request still pending). They stop being unread when the thing is dealt
 *     with, not when the list is opened.
 *   - *Logged* items are rows in NotificationLog, which is also what push
 *     sends from. Opening the centre marks those read.
 */

export type NotificationItem = {
  id: string;
  kind: 'message' | 'encouragement' | 'cheer' | 'connection' | 'win' | 'recap' | 'other';
  title: string;
  body: string | null;
  at: Date;
  href: string;
  unread: boolean;
  /** Who it came from, when it came from a person. */
  from?: { id: string; name: string; avatarKey: string | null } | null;
};

const LOOKBACK_DAYS = 30;

export async function notificationCentre(userId: string, limit = 40) {
  const since = new Date(Date.now() - LOOKBACK_DAYS * 86_400_000);

  const [messages, reactions, comments, requests, logs, recap] = await Promise.all([
    // Encouragement and messages sent to this person.
    prisma.familyMessage.findMany({
      where: { ownerId: userId, createdAt: { gte: since } },
      select: {
        id: true,
        body: true,
        kind: true,
        createdAt: true,
        readAt: true,
        sender: { select: { id: true, name: true, displayName: true, avatarKey: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: limit,
    }),
    // Cheers: a reaction or a comment on something they posted.
    prisma.reaction.findMany({
      where: { update: { authorId: userId }, userId: { not: userId }, createdAt: { gte: since } },
      select: {
        id: true,
        emoji: true,
        createdAt: true,
        user: { select: { id: true, name: true, displayName: true, avatarKey: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: limit,
    }),
    prisma.comment.findMany({
      where: { update: { authorId: userId }, userId: { not: userId }, createdAt: { gte: since } },
      select: {
        id: true,
        body: true,
        createdAt: true,
        user: { select: { id: true, name: true, displayName: true, avatarKey: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: limit,
    }),
    prisma.connectionRequest.findMany({
      where: { toUserId: userId, status: 'PENDING' },
      select: {
        id: true,
        kind: true,
        createdAt: true,
        from: { select: { id: true, name: true, displayName: true, avatarKey: true } },
      },
      orderBy: { createdAt: 'desc' },
    }),
    // Everything push has sent, which is where shared wins and reminders are.
    prisma.notificationLog.findMany({
      where: { userId, sentAt: { gte: since } },
      orderBy: { sentAt: 'desc' },
      take: limit,
    }),
    prisma.weeklyRecap.findFirst({
      where: { userId, finalisedAt: { not: null }, seenAt: null },
      orderBy: { weekStart: 'desc' },
      select: { id: true, weekStart: true, generatedAt: true },
    }),
  ]);

  const items: NotificationItem[] = [];

  for (const message of messages) {
    items.push({
      id: `message:${message.id}`,
      kind: message.kind === 'ENCOURAGEMENT' ? 'encouragement' : 'message',
      title:
        message.kind === 'ENCOURAGEMENT'
          ? `${preferredName(message.sender).split(' ')[0]} cheered you on`
          : `${preferredName(message.sender).split(' ')[0]} sent you a message`,
      body: message.body,
      at: message.createdAt,
      href: '/family-messages',
      unread: message.readAt === null,
      from: {
        id: message.sender.id,
        name: preferredName(message.sender),
        avatarKey: message.sender.avatarKey,
      },
    });
  }

  for (const reaction of reactions) {
    items.push({
      id: `reaction:${reaction.id}`,
      kind: 'cheer',
      title: `${preferredName(reaction.user).split(' ')[0]} cheered you ${reaction.emoji}`,
      body: null,
      at: reaction.createdAt,
      href: '/community?section=activity',
      // A cheer is not something to clear; it is just recent.
      unread: false,
      from: {
        id: reaction.user.id,
        name: preferredName(reaction.user),
        avatarKey: reaction.user.avatarKey,
      },
    });
  }

  for (const comment of comments) {
    items.push({
      id: `comment:${comment.id}`,
      kind: 'cheer',
      title: `${preferredName(comment.user).split(' ')[0]} replied`,
      body: comment.body,
      at: comment.createdAt,
      href: '/community?section=activity',
      unread: false,
      from: {
        id: comment.user.id,
        name: preferredName(comment.user),
        avatarKey: comment.user.avatarKey,
      },
    });
  }

  for (const request of requests) {
    const name = preferredName(request.from).split(' ')[0];
    items.push({
      id: `request:${request.id}`,
      kind: 'connection',
      title: `${name} wants to connect`,
      body:
        request.kind === 'MUTUAL'
          ? 'They have asked to support each other.'
          : request.kind === 'FOLLOW'
            ? 'They have asked to support you.'
            : 'They have asked you to support them.',
      at: request.createdAt,
      href: '/community?section=invitations',
      // Still waiting on an answer, so it stays unread until it is answered.
      unread: true,
      from: {
        id: request.from.id,
        name: preferredName(request.from),
        avatarKey: request.from.avatarKey,
      },
    });
  }

  for (const log of logs) {
    // A push about a message or a request is already here as the thing
    // itself; showing both would double every line.
    if (log.kind === 'family_message' || log.kind === 'connection') continue;
    items.push({
      id: `log:${log.id}`,
      kind: log.kind === 'shared_win' ? 'win' : log.kind === 'recap' ? 'recap' : 'other',
      title: log.title,
      body: log.body,
      at: log.sentAt,
      href: log.url ?? '/today',
      unread: log.readAt === null,
    });
  }

  if (recap) {
    items.push({
      id: `recap:${recap.id}`,
      kind: 'recap',
      title: 'Your weekly recap is ready',
      body: 'How last week actually went.',
      at: recap.generatedAt,
      href: `/recap/${recap.weekStart.toISOString().slice(0, 10)}`,
      unread: true,
    });
  }

  items.sort((a, b) => b.at.getTime() - a.at.getTime());
  return items.slice(0, limit);
}

/**
 * The number on the bell.
 *
 * Counted from the things themselves rather than from a stored tally, so it
 * cannot drift: an unread message, a request nobody has answered, a win or
 * reminder not yet seen, and a recap waiting to be opened.
 */
export async function unreadCount(userId: string): Promise<number> {
  const since = new Date(Date.now() - LOOKBACK_DAYS * 86_400_000);
  const [messages, requests, logs, recap] = await Promise.all([
    prisma.familyMessage.count({ where: { ownerId: userId, readAt: null } }),
    pendingConnectionCount(userId),
    prisma.notificationLog.count({
      where: {
        userId,
        readAt: null,
        sentAt: { gte: since },
        kind: { notIn: ['family_message', 'connection'] },
      },
    }),
    prisma.weeklyRecap.count({
      where: { userId, finalisedAt: { not: null }, seenAt: null },
    }),
  ]);
  return messages + requests + logs + recap;
}

/** Opening the centre clears the logged notifications it showed. */
export async function markLogsRead(userId: string) {
  await prisma.notificationLog.updateMany({
    where: { userId, readAt: null },
    data: { readAt: new Date() },
  });
}
