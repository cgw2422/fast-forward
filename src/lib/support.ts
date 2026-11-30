import 'server-only';
import { prisma } from './prisma';
import { resolveAccess, type AccessScope } from './authz';
import { getFamilySnapshot } from './family-data';
import type { FamilyModule } from '@prisma/client';

/**
 * Support, read from both directions.
 *
 * The two roles are capabilities, not account types, so somebody can be a
 * participant and a supporter at once — and support can run both ways between
 * the same two people. Nothing here assumes otherwise.
 *
 * Every figure comes through `resolveAccess` and `getFamilySnapshot`, so a
 * supporter only ever sees what the participant granted. Weight, photos,
 * food, vitals and journals are not in these payloads at all.
 */

export type SupportedPerson = {
  id: string;
  name: string;
  avatarKey: string | null;
  role: AccessScope['role'];
  /** What they have chosen to share, for the "what you can see" line. */
  modules: FamilyModule[];
  pacts: {
    id: string;
    name: string;
    goblinName: string;
    goblinStyle: string;
    currentStreak: number;
    longestStreak: number;
    goalSentence: string;
    unitOfTime: 'day' | 'week';
    recordedToday: boolean;
    milestones: { id: string; label: string; earnedAt: Date }[];
  }[];
  /** Recent achievements, where milestones are shared. */
  achievements: { id: string; label: string; unlockedAt: Date }[];
  /** Today's tiny wins, where those are shared. */
  votes: { cast: number; total: number } | null;
  walkMinutes: number | null;
  /** Encouragement this viewer has sent them, most recent first. */
  encouragementSent: Encouragement[];
  lastEncouragedAt: Date | null;
};

export type Encouragement = {
  id: string;
  body: string;
  preset: string | null;
  kind: 'MESSAGE' | 'ENCOURAGEMENT';
  createdAt: Date;
  readAt: Date | null;
  acknowledgedAt: Date | null;
  reaction: string | null;
  from: { id: string; name: string; displayName: string | null };
  to: { id: string; name: string; displayName: string | null };
};

export type Supporter = {
  relationshipId: string;
  id: string;
  name: string;
  displayName: string | null;
  avatarKey: string | null;
  role: AccessScope['role'];
  since: Date;
  /** What this supporter can currently see. */
  modules: FamilyModule[];
  encouragementCount: number;
  lastEncouragement: Encouragement | null;
  /** True when this person is also someone the viewer supports. */
  mutual: boolean;
};

const ENCOURAGEMENT_SELECT = {
  id: true,
  body: true,
  preset: true,
  kind: true,
  createdAt: true,
  readAt: true,
  acknowledgedAt: true,
  reaction: true,
  sender: { select: { id: true, name: true, displayName: true } },
  owner: { select: { id: true, name: true, displayName: true } },
} as const;

type MessageRow = {
  id: string;
  body: string;
  preset: string | null;
  kind: 'MESSAGE' | 'ENCOURAGEMENT';
  createdAt: Date;
  readAt: Date | null;
  acknowledgedAt: Date | null;
  reaction: string | null;
  sender: { id: string; name: string; displayName: string | null };
  owner: { id: string; name: string; displayName: string | null };
};

function toEncouragement(row: MessageRow): Encouragement {
  return {
    id: row.id,
    body: row.body,
    preset: row.preset,
    kind: row.kind,
    createdAt: row.createdAt,
    readAt: row.readAt,
    acknowledgedAt: row.acknowledgedAt,
    reaction: row.reaction,
    from: row.sender,
    to: row.owner,
  };
}

/**
 * The people this account supports, each with exactly what they shared.
 *
 * Works the same whether the viewer tracks anything themselves: being a
 * participant neither adds to nor subtracts from what they may see here.
 */
export async function peopleISupport(
  viewerId: string,
  timezone: string
): Promise<SupportedPerson[]> {
  const relationships = await prisma.familyRelationship.findMany({
    where: { viewerId, enabled: true },
    include: { owner: { select: { id: true, name: true, avatarKey: true } } },
    orderBy: { createdAt: 'asc' },
  });

  const people: SupportedPerson[] = [];
  for (const relationship of relationships) {
    const scope = await resolveAccess(viewerId, relationship.ownerId);
    if (!scope) continue;

    const [snapshot, sent] = await Promise.all([
      getFamilySnapshot(scope, timezone),
      prisma.familyMessage.findMany({
        where: { ownerId: relationship.ownerId, senderId: viewerId },
        select: ENCOURAGEMENT_SELECT,
        orderBy: { createdAt: 'desc' },
        take: 5,
      }),
    ]);

    const encouragementSent = sent.map(toEncouragement);
    people.push({
      id: relationship.owner.id,
      name: relationship.owner.name,
      avatarKey: relationship.owner.avatarKey,
      role: scope.role,
      modules: [...scope.modules],
      pacts: snapshot.pacts,
      achievements: snapshot.achievements,
      votes:
        snapshot.votesTotal > 0 ? { cast: snapshot.votesCast, total: snapshot.votesTotal } : null,
      walkMinutes: snapshot.walkMinutes,
      encouragementSent,
      lastEncouragedAt: encouragementSent[0]?.createdAt ?? null,
    });
  }
  return people;
}

/** The people supporting this account, and what each of them can see. */
export async function mySupporters(ownerId: string): Promise<Supporter[]> {
  const [relationships, supporting] = await Promise.all([
    prisma.familyRelationship.findMany({
      where: { ownerId, enabled: true },
      include: {
        viewer: { select: { id: true, name: true, displayName: true, avatarKey: true } },
        permissions: true,
      },
      orderBy: { createdAt: 'asc' },
    }),
    // Who this person supports in turn, so mutual support can be shown as
    // what it is rather than as two unrelated rows.
    prisma.familyRelationship.findMany({
      where: { viewerId: ownerId, enabled: true },
      select: { ownerId: true },
    }),
  ]);

  const mutualIds = new Set(supporting.map((r) => r.ownerId));

  return Promise.all(
    relationships.map(async (relationship) => {
      const [count, last] = await Promise.all([
        prisma.familyMessage.count({
          where: { ownerId, senderId: relationship.viewerId },
        }),
        prisma.familyMessage.findFirst({
          where: { ownerId, senderId: relationship.viewerId },
          select: ENCOURAGEMENT_SELECT,
          orderBy: { createdAt: 'desc' },
        }),
      ]);

      return {
        relationshipId: relationship.id,
        id: relationship.viewer.id,
        name: relationship.viewer.name,
        displayName: relationship.viewer.displayName,
        avatarKey: relationship.viewer.avatarKey,
        role: relationship.role,
        since: relationship.createdAt,
        modules: relationship.permissions
          .filter((permission) => permission.enabled)
          .map((permission) => permission.module),
        encouragementCount: count,
        lastEncouragement: last ? toEncouragement(last) : null,
        mutual: mutualIds.has(relationship.viewer.id),
      };
    })
  );
}

/** Encouragement this account has received, newest first. */
export async function encouragementReceived(ownerId: string, limit = 20): Promise<Encouragement[]> {
  const rows = await prisma.familyMessage.findMany({
    where: { ownerId },
    select: ENCOURAGEMENT_SELECT,
    orderBy: { createdAt: 'desc' },
    take: limit,
  });
  return rows.map(toEncouragement);
}

/**
 * Everything the supporter-facing dashboard shows about one person.
 *
 * Built from the same `resolveAccess` scope as everywhere else, so a section
 * they did not share is not fetched, not returned and not rendered. Weight,
 * photos, food, vitals and journals have no branch here at all.
 */
export async function supporterView(viewerId: string, ownerId: string, timezone: string) {
  const scope = await resolveAccess(viewerId, ownerId);
  if (!scope || scope.isSelf) return null;

  const [person, snapshot, sent, received, relationship] = await Promise.all([
    prisma.user.findUnique({
      where: { id: ownerId },
      select: { id: true, name: true, displayName: true, username: true, avatarKey: true },
    }),
    getFamilySnapshot(scope, timezone),
    prisma.familyMessage.findMany({
      where: { ownerId, senderId: viewerId },
      select: ENCOURAGEMENT_SELECT,
      orderBy: { createdAt: 'desc' },
      take: 6,
    }),
    // What they have sent back, so a conversation reads as one.
    prisma.familyMessage.findMany({
      where: { ownerId: viewerId, senderId: ownerId },
      select: ENCOURAGEMENT_SELECT,
      orderBy: { createdAt: 'desc' },
      take: 3,
    }),
    prisma.familyRelationship.findFirst({
      where: { ownerId, viewerId },
      select: { id: true, createdAt: true, viewerSeenAt: true },
    }),
  ]);
  if (!person) return null;

  // Their shared updates, honouring the visibility they chose for each.
  const updates = scope.modules.has('TIMELINE')
    ? await prisma.participantUpdate.findMany({
        where: { authorId: ownerId, visibility: { in: ['EVERYONE', 'SUPPORTERS'] } },
        select: { id: true, body: true, createdAt: true },
        orderBy: { createdAt: 'desc' },
        take: 5,
      })
    : [];

  return {
    person,
    scope,
    modules: [...scope.modules],
    pacts: snapshot.pacts,
    achievements: snapshot.achievements,
    habits: snapshot.habits,
    votes: snapshot.votesTotal > 0 ? { cast: snapshot.votesCast, total: snapshot.votesTotal } : null,
    walkMinutes: snapshot.walkMinutes,
    latestRuck: snapshot.latestRuck,
    updates,
    encouragementSent: sent.map(toEncouragement),
    encouragementReceived: received.map(toEncouragement),
    since: relationship?.createdAt ?? null,
    lastSeen: relationship?.viewerSeenAt ?? null,
    relationshipId: relationship?.id ?? null,
  };
}

/** Marks this person's dashboard as seen, so the switcher dot can clear. */
export async function markSupporterViewSeen(viewerId: string, ownerId: string) {
  await prisma.familyRelationship.updateMany({
    where: { ownerId, viewerId },
    data: { viewerSeenAt: new Date() },
  });
}

/**
 * A compact version for the Today dashboard: the people supported, whether
 * each has anything new, and nothing else. Kept deliberately small so the
 * dashboard does not grow another full section.
 */
export async function supportStrip(viewerId: string, timezone: string) {
  const [people, seen] = await Promise.all([
    peopleISupport(viewerId, timezone),
    prisma.familyRelationship.findMany({
      where: { viewerId, enabled: true },
      select: { ownerId: true, viewerSeenAt: true },
    }),
  ]);
  const seenAt = new Map(seen.map((row) => [row.ownerId, row.viewerSeenAt]));

  return people.map((person) => {
    const pact = person.pacts[0] ?? null;
    const latestMilestone = person.pacts
      .flatMap((p) => p.milestones)
      .sort((a, b) => b.earnedAt.getTime() - a.earnedAt.getTime())[0];
    const latestAchievement = person.achievements[0] ?? null;

    // Something new since this supporter last looked. Never "new" on a first
    // visit for things that happened before they were connected.
    const lastSeen = seenAt.get(person.id) ?? null;
    const newestWin = [
      ...person.pacts.flatMap((p) => p.milestones.map((m) => m.earnedAt)),
      ...person.achievements.map((a) => a.unlockedAt),
    ].sort((a, b) => b.getTime() - a.getTime())[0];
    const hasNews = Boolean(newestWin && (!lastSeen || newestWin > lastSeen));

    return {
      id: person.id,
      name: person.name.split(' ')[0] ?? person.name,
      avatarKey: person.avatarKey,
      hasNews,
      newsLabel: hasNews ? 'A new shared win' : null,
      streak: pact ? pact.currentStreak : null,
      unitOfTime: pact ? pact.unitOfTime : ('day' as const),
      goblinStyle: pact ? pact.goblinStyle : null,
      // Whichever of their shared wins is most recent; null when they have
      // shared nothing, which is a perfectly normal state.
      latest:
        latestMilestone && latestAchievement
          ? latestMilestone.earnedAt > latestAchievement.unlockedAt
            ? latestMilestone.label
            : latestAchievement.label
          : (latestMilestone?.label ?? latestAchievement?.label ?? null),
      lastEncouragedAt: person.lastEncouragedAt,
    };
  });
}
