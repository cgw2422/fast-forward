import { prisma } from '@/lib/prisma';
import { requireUser } from '@/lib/auth';
import { buildFeed } from '@/lib/community';
import { encouragementReceived, mySupporters, peopleISupport } from '@/lib/support';
import { FAMILY_MODULE_LABELS } from '@/lib/authz';
import { formatDate } from '@/lib/dates';
import { preferredName } from '@/lib/names';
import { CommunityFeed } from '@/components/community/CommunityFeed';
import { SupportHub } from '@/components/community/SupportHub';
import { InvitationCentre } from '@/components/community/InvitationCentre';
import { connectionCentre } from '@/lib/connections';
import { pendingInvitationsFor } from '@/lib/invitations';

export const dynamic = 'force-dynamic';

const ROLE_LABELS: Record<string, string> = {
  OWNER: 'You',
  ADULT_VIEWER: 'Adult supporter',
  FAMILY_VIEWER: 'Family supporter',
};

export default async function CommunityPage({
  searchParams,
}: {
  searchParams: Promise<{ section?: string }>;
}) {
  const me = await requireUser();
  const { section } = await searchParams;

  // Both roles at once: a participant who also supports someone gets every
  // section that applies to them, with no mode to switch.
  const [updates, supporting, supporters, received, unreadMessages, centre, codeInvitations] =
    await Promise.all([
      buildFeed(me.id, me.isParticipant),
      peopleISupport(me.id, me.timezone),
      me.isParticipant ? mySupporters(me.id) : Promise.resolve([]),
      encouragementReceived(me.id, 12),
      prisma.familyMessage.count({ where: { ownerId: me.id, readAt: null } }),
      connectionCentre(me.id),
      pendingInvitationsFor(me.id),
    ]);

  // A request reads the same whichever side you are on; the view it is given
  // names the other person rather than "from" and "to".
  const asView = (
    request: (typeof centre.incoming)[number],
    direction: 'incoming' | 'outgoing'
  ) => {
    const person = direction === 'incoming' ? request.from : request.to;
    return {
      id: request.id,
      kind: request.kind,
      status: request.status,
      message: request.message,
      when: formatDate(request.respondedAt ?? request.createdAt, me.timezone, 'MMM d'),
      person: {
        id: person.id,
        name: preferredName(person),
        username: person.username,
        avatarKey: person.avatarKey,
      },
      // Only an offer from them to you is worth naming here.
      offers:
        direction === 'incoming' && request.kind !== 'FOLLOW'
          ? request.grantModules.map(
              (module) => FAMILY_MODULE_LABELS[module as keyof typeof FAMILY_MODULE_LABELS] ?? module
            )
          : [],
      direction,
    };
  };

  const invitationCentre = (
    <InvitationCentre
      canShare={me.isParticipant}
      incoming={centre.incoming.map((request) => asView(request, 'incoming'))}
      outgoing={centre.outgoing.map((request) => asView(request, 'outgoing'))}
      settled={centre.settled.map((request) =>
        asView(request, request.from.id === me.id ? 'outgoing' : 'incoming')
      )}
      codeInvitations={codeInvitations.map((invitation) => ({
        id: invitation.id,
        from: preferredName(invitation.createdBy).split(' ')[0] ?? invitation.createdBy.name,
        grants: invitation.grantModules.map(
          (module) => FAMILY_MODULE_LABELS[module as keyof typeof FAMILY_MODULE_LABELS] ?? module
        ),
        linksAccount: Boolean(invitation.linkToUserId),
        expires: formatDate(invitation.expiresAt, me.timezone, 'MMM d'),
      }))}
    />
  );

  const feed = (
    <CommunityFeed
      canPost={me.isParticipant}
      unreadMessages={unreadMessages}
      updates={updates.map((u) => {
        const byEmoji = new Map<string, { count: number; mine: boolean }>();
        for (const r of u.reactions) {
          const current = byEmoji.get(r.emoji) ?? { count: 0, mine: false };
          byEmoji.set(r.emoji, {
            count: current.count + 1,
            mine: current.mine || r.userId === me.id,
          });
        }
        return {
          id: u.id,
          authorId: u.authorId,
          author: preferredName(u.author),
          isMine: u.authorId === me.id,
          body: u.body,
          photoId: u.photoId,
          when: formatDate(u.createdAt, me.timezone, 'MMM d · h:mm a'),
          reactions: Array.from(byEmoji.entries()).map(([emoji, v]) => ({ emoji, ...v })),
          comments: u.comments.map((c) => ({
            id: c.id,
            author: preferredName(c.user),
            isMine: c.userId === me.id,
            body: c.body,
            when: formatDate(c.createdAt, me.timezone, 'MMM d'),
          })),
        };
      })}
    />
  );

  return (
    <>
      <header className="pb-4 pt-7 safe-top">
        <h1 className="text-2xl font-extrabold tracking-tight text-cream">Community</h1>
        <p className="mt-1 text-sm text-slate">Your people, and how it&apos;s going.</p>
      </header>
      <SupportHub
        canInvite={me.isParticipant}
        unreadMessages={unreadMessages}
        feed={feed}
        initialSection={
          section === 'invitations' ||
          section === 'find' ||
          section === 'supporting' ||
          section === 'supporters' ||
          section === 'activity'
            ? section
            : null
        }
        invitations={{
          node: invitationCentre,
          waiting: centre.incoming.length + codeInvitations.length,
        }}
        supporting={supporting.map((person) => ({
          id: person.id,
          firstName: person.name.split(' ')[0] ?? person.name,
          avatarKey: person.avatarKey,
          pacts: person.pacts.map((pact) => ({
            id: pact.id,
            name: pact.name,
            goblinName: pact.goblinName,
            goblinStyle: pact.goblinStyle,
            currentStreak: pact.currentStreak,
            longestStreak: pact.longestStreak,
            goalSentence: pact.goalSentence,
            unitOfTime: pact.unitOfTime,
            recordedToday: pact.recordedToday,
          })),
          milestones: person.pacts
            .flatMap((pact) => pact.milestones)
            .slice(0, 4)
            .map((milestone) => ({
              id: milestone.id,
              label: milestone.label,
              when: formatDate(milestone.earnedAt, me.timezone, 'MMM d'),
            })),
          achievements: person.achievements.slice(0, 4).map((achievement) => ({
            id: achievement.id,
            label: achievement.label,
            when: formatDate(achievement.unlockedAt, me.timezone, 'MMM d'),
          })),
          votes: person.votes,
          walkMinutes: person.walkMinutes,
          // Nothing shared is a normal, legitimate state — say so plainly
          // rather than showing a shell of locked cards.
          sharedNothing:
            person.pacts.length === 0 &&
            person.achievements.length === 0 &&
            person.votes === null &&
            person.walkMinutes === null,
          lastEncouraged: person.lastEncouragedAt
            ? formatDate(person.lastEncouragedAt, me.timezone, 'MMM d')
            : null,
        }))}
        supporters={supporters.map((supporter) => ({
          relationshipId: supporter.relationshipId,
          id: supporter.id,
          firstName: (supporter.displayName || supporter.name).split(' ')[0] ?? supporter.name,
          avatarKey: supporter.avatarKey,
          roleLabel: ROLE_LABELS[supporter.role] ?? 'Supporter',
          since: formatDate(supporter.since, me.timezone, 'MMM yyyy'),
          shares: supporter.modules.map((module) => FAMILY_MODULE_LABELS[module] ?? module),
          encouragementCount: supporter.encouragementCount,
          mutual: supporter.mutual,
        }))}
        received={received.map((note) => ({
          id: note.id,
          from: preferredName(note.from).split(' ')[0] ?? note.from.name,
          body: note.body,
          kind: note.kind,
          when: formatDate(note.createdAt, me.timezone, 'MMM d'),
          reaction: note.reaction,
        }))}
      />
    </>
  );
}
