import 'server-only';
import { prisma } from './prisma';
import { sendOnce } from './push';
import { preferredName } from './names';

/**
 * Telling somebody a connection request arrived, or that theirs was accepted.
 *
 * Push is best effort and respects the person's own switches; the request
 * itself is already in the invitation centre either way, so a missed
 * notification never loses anything.
 */
export async function notifyConnection(event: 'request' | 'accepted', requestId: string) {
  const request = await prisma.connectionRequest.findUnique({
    where: { id: requestId },
    include: {
      from: { select: { id: true, name: true, displayName: true } },
      to: { select: { id: true, name: true, displayName: true } },
    },
  });
  if (!request) return;

  // A request goes to the person being asked; an acceptance goes back to
  // whoever asked.
  const recipientId = event === 'request' ? request.toUserId : request.fromUserId;
  const other = event === 'request' ? request.from : request.to;
  const otherName = preferredName(other).split(' ')[0] ?? other.name;

  const pref = await prisma.notificationPreference.findUnique({
    where: { userId: recipientId },
  });
  if (!pref?.enabled || !pref.connectionRequestsEnabled) return;

  const copy =
    event === 'accepted'
      ? {
          title: `${otherName} said yes`,
          body:
            request.kind === 'MUTUAL'
              ? 'You are supporting each other now.'
              : request.kind === 'FOLLOW'
                ? `You can see what ${otherName} shares.`
                : `${otherName} can see what you share.`,
        }
      : {
          title: `${otherName} wants to connect`,
          body:
            request.kind === 'MUTUAL'
              ? 'They have asked to support each other.'
              : request.kind === 'FOLLOW'
                ? 'They have asked to support you.'
                : 'They have asked you to support them.',
        };

  await sendOnce(recipientId, `connection:${event}:${request.id}`, {
    kind: 'connection',
    title: copy.title,
    body: copy.body,
    url: '/community?section=invitations',
    tag: 'ff-connection',
    renotify: true,
  });
}

/**
 * A milestone somebody chose to share, told to the people who follow them.
 *
 * Only where the pact is shared and the supporter was granted pacts: this
 * reads the same permissions the dashboard does, so a notification can never
 * announce something the person could not already see.
 */
export async function notifySharedWin(
  ownerId: string,
  win: { label: string; message: string; key: string }
) {
  // A pact milestone rides on the pacts permission; an achievement on the
  // milestones one. Either way the permission is checked, not assumed.
  const gate = win.key.startsWith('achievement:') ? 'MILESTONES' : 'POP_PACT';
  const [owner, relationships] = await Promise.all([
    prisma.user.findUnique({ where: { id: ownerId }, select: { name: true, displayName: true } }),
    prisma.familyRelationship.findMany({
      where: {
        ownerId,
        enabled: true,
        permissions: { some: { module: gate, enabled: true } },
      },
      select: { viewerId: true },
    }),
  ]);
  if (!owner || relationships.length === 0) return;

  const name = preferredName(owner).split(' ')[0] ?? owner.name;
  for (const relationship of relationships) {
    const pref = await prisma.notificationPreference.findUnique({
      where: { userId: relationship.viewerId },
    });
    if (!pref?.enabled || !pref.sharedWinsEnabled) continue;

    await sendOnce(relationship.viewerId, `shared-win:${ownerId}:${win.key}`, {
      kind: 'shared_win',
      title: win.key.startsWith('achievement:')
        ? `${name} unlocked something`
        : `${name} hit a milestone`,
      body: win.label,
      url: '/community',
      tag: 'ff-shared-win',
      renotify: false,
    });
  }
}
