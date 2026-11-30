import 'server-only';
import { prisma } from './prisma';
import { ALL_FAMILY_MODULES, DEFAULT_PERMISSIONS, NotFoundError } from './authz';
import type { ConnectionKind, FamilyModule, FamilyRole, Prisma } from '@prisma/client';

/**
 * Connecting two accounts that both already exist.
 *
 * `Invitation` brings somebody new to the app and is redeemed with a code.
 * This is the other half: two people who are already here, deciding to
 * support each other. Accepting creates the same `FamilyRelationship` rows
 * everything else reads, so there is one sharing model, not two.
 *
 * Three directions, deliberately separate:
 *   FOLLOW       I want to support you    — you decide what I may see
 *   BE_FOLLOWED  Please support me        — I decide what you may see
 *   MUTUAL       Both at once
 *
 * The rule that does not bend: the person whose data it is chooses what is
 * shared. A request never grants access by itself, and accepting one never
 * grants more than the modules named on it.
 */

export const CONNECTION_KINDS: {
  kind: ConnectionKind;
  /** What the sender is asking for, from the sender's point of view. */
  label: string;
  hint: string;
  /** Whether the sender is the one granting access. */
  senderGrants: boolean;
}[] = [
  {
    kind: 'FOLLOW',
    label: 'Request to follow',
    hint: 'You want to support their journey. They choose what you can see.',
    senderGrants: false,
  },
  {
    kind: 'BE_FOLLOWED',
    label: 'Invite to follow me',
    hint: 'You want them to support you. You choose what they can see.',
    senderGrants: true,
  },
  {
    kind: 'MUTUAL',
    label: 'Request mutual support',
    hint: 'You support each other. You each choose what the other can see.',
    senderGrants: true,
  },
];

export class ConnectionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConnectionError';
  }
}

/* -------------------------------------------------------------- blocking */

/** True when either person has blocked the other. */
export async function isBlocked(a: string, b: string): Promise<boolean> {
  const block = await prisma.block.findFirst({
    where: {
      OR: [
        { blockerId: a, blockedId: b },
        { blockerId: b, blockedId: a },
      ],
    },
    select: { id: true },
  });
  return block !== null;
}

/**
 * Blocking somebody ends everything between the two accounts: the sharing
 * relationships in both directions and any request either has open. Messages
 * already sent stay where they are — they happened.
 */
export async function blockUser(blockerId: string, blockedId: string) {
  if (blockerId === blockedId) throw new ConnectionError('You cannot block yourself');

  return prisma.$transaction(async (tx) => {
    await tx.block.upsert({
      where: { blockerId_blockedId: { blockerId, blockedId } },
      update: {},
      create: { blockerId, blockedId },
    });
    await tx.familyRelationship.deleteMany({
      where: {
        OR: [
          { ownerId: blockerId, viewerId: blockedId },
          { ownerId: blockedId, viewerId: blockerId },
        ],
      },
    });
    await tx.connectionRequest.updateMany({
      where: {
        status: 'PENDING',
        OR: [
          { fromUserId: blockerId, toUserId: blockedId },
          { fromUserId: blockedId, toUserId: blockerId },
        ],
      },
      data: { status: 'CANCELLED', respondedAt: new Date() },
    });
  });
}

export async function unblockUser(blockerId: string, blockedId: string) {
  await prisma.block.deleteMany({ where: { blockerId, blockedId } });
}

export async function blockedBy(userId: string): Promise<string[]> {
  const rows = await prisma.block.findMany({
    where: { OR: [{ blockerId: userId }, { blockedId: userId }] },
    select: { blockerId: true, blockedId: true },
  });
  return rows.map((row) => (row.blockerId === userId ? row.blockedId : row.blockerId));
}

/* ------------------------------------------------------------- requests */

/** What already exists between two people, in both directions. */
export async function connectionState(viewerId: string, otherId: string) {
  const [relationships, requests, blocked] = await Promise.all([
    prisma.familyRelationship.findMany({
      where: {
        OR: [
          { ownerId: viewerId, viewerId: otherId },
          { ownerId: otherId, viewerId },
        ],
      },
      select: { id: true, ownerId: true, viewerId: true, enabled: true },
    }),
    prisma.connectionRequest.findMany({
      where: {
        status: 'PENDING',
        OR: [
          { fromUserId: viewerId, toUserId: otherId },
          { fromUserId: otherId, toUserId: viewerId },
        ],
      },
      select: { id: true, kind: true, fromUserId: true, createdAt: true },
    }),
    isBlocked(viewerId, otherId),
  ]);

  const iFollow = relationships.some((r) => r.viewerId === viewerId && r.enabled);
  const theyFollow = relationships.some((r) => r.ownerId === viewerId && r.enabled);

  return {
    /** I can see what they share. */
    iFollow,
    /** They can see what I share. */
    theyFollow,
    mutual: iFollow && theyFollow,
    blocked,
    outgoing: requests.filter((r) => r.fromUserId === viewerId),
    incoming: requests.filter((r) => r.fromUserId === otherId),
  };
}

/** The directions that would actually change anything, given what exists. */
export function availableKinds(state: {
  iFollow: boolean;
  theyFollow: boolean;
  outgoing: { kind: ConnectionKind }[];
  incoming: { kind: ConnectionKind }[];
}): ConnectionKind[] {
  const pending = new Set<ConnectionKind>([
    ...state.outgoing.map((r) => r.kind),
    // An incoming request is answered, not duplicated in reverse.
    ...state.incoming.map((r) => (r.kind === 'FOLLOW' ? 'BE_FOLLOWED' : r.kind === 'BE_FOLLOWED' ? 'FOLLOW' : 'MUTUAL')),
  ]);

  const kinds: ConnectionKind[] = [];
  if (!state.iFollow && !pending.has('FOLLOW') && !pending.has('MUTUAL')) kinds.push('FOLLOW');
  if (!state.theyFollow && !pending.has('BE_FOLLOWED') && !pending.has('MUTUAL')) {
    kinds.push('BE_FOLLOWED');
  }
  // Mutual is only offered when it would add both halves or complete the
  // missing one; it is never a way to re-send what already exists.
  if ((!state.iFollow || !state.theyFollow) && !pending.has('MUTUAL')) kinds.push('MUTUAL');
  return kinds;
}

export type SendInput = {
  fromUserId: string;
  toUserId: string;
  kind: ConnectionKind;
  message?: string | null;
  /** Only read where the sender is the one granting access. */
  grantModules?: FamilyModule[];
  role?: FamilyRole;
};

/**
 * Asks somebody to connect. Refuses to duplicate anything: an existing
 * relationship, an open request either way, or a block.
 */
export async function sendRequest(input: SendInput) {
  const { fromUserId, toUserId, kind } = input;
  if (fromUserId === toUserId) throw new ConnectionError('That is you');

  const target = await prisma.user.findUnique({
    where: { id: toUserId },
    select: { id: true, isActive: true },
  });
  // Not found rather than "they blocked you": an account's existence is not
  // something a stranger gets to confirm.
  if (!target || !target.isActive) throw new NotFoundError();
  if (await isBlocked(fromUserId, toUserId)) throw new NotFoundError();

  const state = await connectionState(fromUserId, toUserId);
  if (state.incoming.length > 0) {
    throw new ConnectionError('They have already asked you — answer that instead');
  }
  if (!availableKinds(state).includes(kind)) {
    if (kind === 'FOLLOW' && state.iFollow) throw new ConnectionError('You already follow them');
    if (kind === 'BE_FOLLOWED' && state.theyFollow) {
      throw new ConnectionError('They already follow you');
    }
    if (kind === 'MUTUAL' && state.mutual) throw new ConnectionError('You already support each other');
    throw new ConnectionError('You have already asked — give them a moment');
  }

  const role: FamilyRole = input.role ?? 'ADULT_VIEWER';
  const grants = input.grantModules ?? DEFAULT_PERMISSIONS[role as 'ADULT_VIEWER' | 'FAMILY_VIEWER'] ?? [];

  return prisma.connectionRequest.create({
    data: {
      fromUserId,
      toUserId,
      kind,
      message: input.message?.trim() || null,
      // Only meaningful when the sender is granting; stored either way so the
      // record says what was offered.
      grantModules: kind === 'FOLLOW' ? [] : grants,
      role,
    },
  });
}

/** Creates or re-enables one side of the sharing, with exactly these modules. */
async function link(
  tx: Prisma.TransactionClient,
  ownerId: string,
  viewerId: string,
  role: FamilyRole,
  modules: FamilyModule[]
) {
  const relationship = await tx.familyRelationship.upsert({
    where: { ownerId_viewerId: { ownerId, viewerId } },
    update: { enabled: true },
    create: { ownerId, viewerId, role },
  });

  const granted = new Set(modules);
  // Every module gets a row, so the owner's settings screen shows the full
  // list and an ungranted module is explicitly off rather than missing.
  for (const name of ALL_FAMILY_MODULES) {
    await tx.viewerModulePermission.upsert({
      where: { relationshipId_module: { relationshipId: relationship.id, module: name } },
      update: { enabled: granted.has(name) },
      create: { relationshipId: relationship.id, module: name, enabled: granted.has(name) },
    });
  }
  return relationship;
}

/**
 * Accepting. The person answering chooses what they share of their own data;
 * what the sender offered of theirs is applied as the sender set it.
 */
export async function acceptRequest(
  requestId: string,
  userId: string,
  options: { grantModules?: FamilyModule[]; role?: FamilyRole } = {}
) {
  const request = await prisma.connectionRequest.findFirst({
    where: { id: requestId, toUserId: userId, status: 'PENDING' },
  });
  if (!request) throw new NotFoundError();
  if (await isBlocked(request.fromUserId, userId)) throw new NotFoundError();

  const myRole: FamilyRole = options.role ?? request.role ?? 'ADULT_VIEWER';
  const myGrants =
    options.grantModules ?? DEFAULT_PERMISSIONS[myRole as 'ADULT_VIEWER' | 'FAMILY_VIEWER'] ?? [];
  const theirGrants = (request.grantModules as FamilyModule[]) ?? [];
  const theirRole: FamilyRole = request.role ?? 'ADULT_VIEWER';

  await prisma.$transaction(async (tx) => {
    // FOLLOW: they asked to support me, so I grant.
    if (request.kind === 'FOLLOW' || request.kind === 'MUTUAL') {
      await link(tx, userId, request.fromUserId, myRole, myGrants);
    }
    // BE_FOLLOWED: they asked me to support them, so they granted.
    if (request.kind === 'BE_FOLLOWED' || request.kind === 'MUTUAL') {
      await link(tx, request.fromUserId, userId, theirRole, theirGrants);
    }
    await tx.connectionRequest.update({
      where: { id: request.id },
      data: { status: 'ACCEPTED', respondedAt: new Date() },
    });
  });

  return request;
}

export async function declineRequest(requestId: string, userId: string) {
  const updated = await prisma.connectionRequest.updateMany({
    where: { id: requestId, toUserId: userId, status: 'PENDING' },
    data: { status: 'DECLINED', respondedAt: new Date() },
  });
  if (updated.count === 0) throw new NotFoundError();
}

export async function cancelRequest(requestId: string, userId: string) {
  const updated = await prisma.connectionRequest.updateMany({
    where: { id: requestId, fromUserId: userId, status: 'PENDING' },
    data: { status: 'CANCELLED', respondedAt: new Date() },
  });
  if (updated.count === 0) throw new NotFoundError();
}

/**
 * Adding the missing half of an existing relationship, without touching the
 * half that already works.
 */
export async function requestMutual(fromUserId: string, toUserId: string, grants: FamilyModule[]) {
  const state = await connectionState(fromUserId, toUserId);
  if (state.mutual) throw new ConnectionError('You already support each other');
  return sendRequest({ fromUserId, toUserId, kind: 'MUTUAL', grantModules: grants });
}

/* ------------------------------------------------------- reading them back */

const REQUEST_SELECT = {
  id: true,
  kind: true,
  status: true,
  message: true,
  grantModules: true,
  createdAt: true,
  respondedAt: true,
  from: { select: { id: true, name: true, displayName: true, username: true, avatarKey: true } },
  to: { select: { id: true, name: true, displayName: true, username: true, avatarKey: true } },
} as const;

/** Everything in the invitation centre, in one query each way. */
export async function connectionCentre(userId: string) {
  const [incoming, outgoing, settled] = await Promise.all([
    prisma.connectionRequest.findMany({
      where: { toUserId: userId, status: 'PENDING' },
      select: REQUEST_SELECT,
      orderBy: { createdAt: 'desc' },
    }),
    prisma.connectionRequest.findMany({
      where: { fromUserId: userId, status: 'PENDING' },
      select: REQUEST_SELECT,
      orderBy: { createdAt: 'desc' },
    }),
    prisma.connectionRequest.findMany({
      where: {
        status: { in: ['ACCEPTED', 'DECLINED', 'CANCELLED'] },
        OR: [{ fromUserId: userId }, { toUserId: userId }],
      },
      select: REQUEST_SELECT,
      orderBy: { respondedAt: 'desc' },
      take: 20,
    }),
  ]);

  return { incoming, outgoing, settled };
}

/** How many answers are waiting, for the tab badge. */
export async function pendingConnectionCount(userId: string): Promise<number> {
  return prisma.connectionRequest.count({ where: { toUserId: userId, status: 'PENDING' } });
}

/* ---------------------------------------------------------------- search */

export type FoundPerson = {
  id: string;
  name: string;
  displayName: string | null;
  username: string | null;
  avatarKey: string | null;
  /** Never the address itself — only that this was an email match. */
  matchedBy: 'username' | 'name' | 'email';
};

/**
 * Finding somebody who is already here.
 *
 * Three ways, and each respects a different setting: a handle or a display
 * name only finds people who chose to be discoverable, and an email address
 * has to be exact — a partial match would turn this into an address
 * harvester. Email addresses are never returned, only used to match.
 */
export async function findPeople(viewerId: string, rawQuery: string): Promise<FoundPerson[]> {
  const query = rawQuery.trim();
  if (query.length < 2) return [];

  const hidden = await blockedBy(viewerId);
  const exclude = [viewerId, ...hidden];
  const looksLikeEmail = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(query);

  const [byEmail, byHandle] = await Promise.all([
    looksLikeEmail
      ? prisma.user.findFirst({
          where: {
            email: query.toLowerCase(),
            isActive: true,
            findableByEmail: true,
            id: { notIn: exclude },
          },
          select: { id: true, name: true, displayName: true, username: true, avatarKey: true },
        })
      : null,
    looksLikeEmail
      ? []
      : prisma.user.findMany({
          where: {
            isActive: true,
            discoverable: true,
            id: { notIn: exclude },
            OR: [
              { username: { contains: query.toLowerCase(), mode: 'insensitive' } },
              { displayName: { contains: query, mode: 'insensitive' } },
              { name: { contains: query, mode: 'insensitive' } },
            ],
          },
          select: { id: true, name: true, displayName: true, username: true, avatarKey: true },
          orderBy: { name: 'asc' },
          take: 20,
        }),
  ]);

  const found: FoundPerson[] = [];
  if (byEmail) found.push({ ...byEmail, matchedBy: 'email' });
  for (const person of byHandle) {
    found.push({
      ...person,
      matchedBy: person.username?.toLowerCase().includes(query.toLowerCase()) ? 'username' : 'name',
    });
  }
  return found;
}

/** A handle, normalised. Null when what they typed cannot be one. */
export function normaliseUsername(raw: string): string | null {
  const clean = raw.trim().toLowerCase().replace(/^@/, '');
  if (!/^[a-z0-9][a-z0-9._-]{1,29}$/.test(clean)) return null;
  return clean;
}

export async function setUsername(userId: string, raw: string | null) {
  if (raw === null || raw.trim() === '') {
    await prisma.user.update({ where: { id: userId }, data: { username: null } });
    return null;
  }
  const username = normaliseUsername(raw);
  if (!username) {
    throw new ConnectionError(
      'A handle is 2–30 characters: letters, numbers, dots, dashes or underscores'
    );
  }
  const taken = await prisma.user.findFirst({
    where: { username, id: { not: userId } },
    select: { id: true },
  });
  if (taken) throw new ConnectionError('That handle is taken');
  await prisma.user.update({ where: { id: userId }, data: { username } });
  return username;
}

/** Stopping following somebody, or removing somebody who follows you. */
export async function removeRelationship(userId: string, otherId: string, side: 'following' | 'follower') {
  const where =
    side === 'following'
      ? { ownerId: otherId, viewerId: userId }
      : { ownerId: userId, viewerId: otherId };
  const deleted = await prisma.familyRelationship.deleteMany({ where });
  if (deleted.count === 0) throw new NotFoundError();
}
