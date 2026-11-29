import 'server-only';
import { prisma } from './prisma';
import { requireUser, type SessionUser } from './auth';
import type { FamilyRole, FamilyModule, PhotoVisibility } from '@prisma/client';

/**
 * Single source of truth for who may see or change what.
 *
 * Two rules hold everywhere:
 *   1. Only an OWNER account may write health data. Viewer accounts are
 *      read-only for life — the check is on the account type, not the UI.
 *   2. A viewer sees exactly the modules their owner granted, and exactly the
 *      photo visibility levels their role allows. Nothing is filtered only in
 *      the client.
 */

export class ForbiddenError extends Error {
  constructor(message = 'You do not have permission to do that') {
    super(message);
    this.name = 'ForbiddenError';
  }
}

/**
 * Input that parsed but is not acceptable — a reaction that is not one of the
 * offered ones, a message with nothing in it. Thrown rather than returned,
 * because returning `fail()` from inside `handler` would wrap the response in
 * another one and answer 200.
 */
export class InvalidInputError extends Error {
  constructor(message = 'That input is not valid') {
    super(message);
    this.name = 'InvalidInputError';
  }
}

/** Restricted resources 404 rather than 403 so their existence stays hidden. */
export class NotFoundError extends Error {
  constructor(message = 'Not found') {
    super(message);
    this.name = 'NotFoundError';
  }
}

/* ------------------------------------------------------------ photo rules */

const VISIBILITY_BY_ROLE: Record<FamilyRole, PhotoVisibility[]> = {
  OWNER: ['OWNER_ONLY', 'ADULTS', 'FAMILY'],
  ADULT_VIEWER: ['ADULTS', 'FAMILY'],
  FAMILY_VIEWER: ['FAMILY'],
};

export function visibilitiesFor(role: FamilyRole): PhotoVisibility[] {
  return VISIBILITY_BY_ROLE[role];
}

/* ------------------------------------------------- default permission sets */

/**
 * Weight, body measurements and progress photos are private between a person
 * and the app. There is no sharing toggle for them, no role that grants them,
 * and no administrator override — this list is the single place the rule is
 * enforced, and `resolveAccess` strips these from every scope it builds, so
 * no route, page or export can hand them out even by mistake.
 *
 * Rows granting these may still exist from before the rule; they are ignored
 * on read and swept by migration rather than trusted.
 */
export const PRIVATE_FOREVER_MODULES: FamilyModule[] = [
  'WEIGHT',
  'WEIGHT_TREND',
  'MEASUREMENTS',
  'PROGRESS_PHOTOS',
];

const PRIVATE_FOREVER = new Set<FamilyModule>(PRIVATE_FOREVER_MODULES);

export function isPrivateForever(module: FamilyModule): boolean {
  return PRIVATE_FOREVER.has(module);
}

/** Everything a person can choose to share. Deliberately excludes the above. */
export const ALL_FAMILY_MODULES: FamilyModule[] = [
  'POP_PACT',
  'WALKING',
  'RUCKING',
  'WATER',
  'FASTING',
  'TINY_WINS',
  'WORKOUTS',
  'DAILY_CHECKIN',
  'ELECTROLYTES',
  'TIMELINE',
  'MILESTONES',
];

export const FAMILY_MODULE_LABELS: Record<FamilyModule, string> = {
  POP_PACT: 'Pacts',
  // Retained so the enum stays exhaustive; never offered as a choice.
  WEIGHT: 'Weight (private)',
  WEIGHT_TREND: 'Weight trend (private)',
  WALKING: 'Walking',
  RUCKING: 'Rucking',
  WATER: 'Water',
  FASTING: 'Fasting',
  TINY_WINS: 'Tiny Wins',
  WORKOUTS: 'Workouts',
  DAILY_CHECKIN: 'Daily check-in',
  MEASUREMENTS: 'Measurements (private)',
  ELECTROLYTES: 'Electrolytes',
  PROGRESS_PHOTOS: 'Progress photos (private)',
  TIMELINE: 'Timeline',
  MILESTONES: 'Milestones',
};

/**
 * Sensible starting points. A kid gets the encouraging, non-clinical view;
 * an adult gets more. The owner can change any of it afterwards.
 */
export const DEFAULT_PERMISSIONS: Record<'ADULT_VIEWER' | 'FAMILY_VIEWER', FamilyModule[]> = {
  ADULT_VIEWER: [
    'POP_PACT',
    'WALKING',
    'RUCKING',
    'WATER',
    'FASTING',
    'TINY_WINS',
    'WORKOUTS',
    'MILESTONES',
  ],
  FAMILY_VIEWER: ['POP_PACT', 'WALKING', 'RUCKING', 'TINY_WINS', 'MILESTONES'],
};

/* --------------------------------------------------------- owner contexts */

/**
 * Gate for every write to a person's own health data, and for every
 * participant-only page. Supporters are rejected here, which is why the
 * individual mutation routes don't each repeat the check.
 *
 * Keyed on the `isParticipant` capability rather than a permanent account
 * type, so a supporter who later starts tracking passes this gate without a
 * new account and without losing any relationship.
 */
export async function requireOwnerUser(): Promise<SessionUser> {
  const user = await requireUser();
  if (!user.isParticipant) {
    throw new ForbiddenError('This account is not tracking health data yet.');
  }
  return user;
}

/** Alias that reads better at new call sites. */
export const requireParticipant = requireOwnerUser;

/**
 * Administration is deliberately separate from data access: an administrator
 * can manage accounts, invitations and challenges but gains no automatic
 * visibility of anyone's private health information. Reading another person's
 * data still requires an explicit sharing relationship.
 */
export async function requireAdmin(): Promise<SessionUser> {
  const user = await requireUser();
  if (!user.isAdmin) throw new NotFoundError();
  return user;
}

export async function isAdminUser(): Promise<boolean> {
  try {
    const user = await requireUser();
    return user.isAdmin;
  } catch {
    return false;
  }
}

/* -------------------------------------------------------- viewer contexts */

export type AccessScope = {
  viewerId: string;
  ownerId: string;
  ownerName: string;
  role: FamilyRole;
  canWrite: boolean;
  modules: Set<FamilyModule>;
  visibilities: Set<PhotoVisibility>;
  /** True only when someone is looking at their own data. */
  isSelf: boolean;
};

/**
 * Resolves what `viewerId` may see of `ownerId`. Returns null when there is no
 * usable relationship — callers turn that into a 404, never a 403.
 */
export async function resolveAccess(viewerId: string, ownerId: string): Promise<AccessScope | null> {
  if (viewerId === ownerId) {
    const owner = await prisma.user.findUnique({ where: { id: ownerId }, select: { name: true } });
    if (!owner) return null;
    return {
      viewerId,
      ownerId,
      ownerName: owner.name,
      role: 'OWNER',
      canWrite: true,
      modules: new Set(ALL_FAMILY_MODULES),
      visibilities: new Set(visibilitiesFor('OWNER')),
      isSelf: true,
    };
  }

  const relationship = await prisma.familyRelationship.findUnique({
    where: { ownerId_viewerId: { ownerId, viewerId } },
    include: { permissions: true, owner: { select: { name: true } } },
  });

  if (!relationship || !relationship.enabled) return null;

  return {
    viewerId,
    ownerId,
    ownerName: relationship.owner.name,
    role: relationship.role,
    // A viewer never writes health data, whatever their role.
    canWrite: false,
    // Permanently private modules are filtered out here rather than trusted
    // to be absent: a stale grant row from before this rule cannot leak.
    modules: new Set(
      relationship.permissions
        .filter((p) => p.enabled && !PRIVATE_FOREVER.has(p.module))
        .map((p) => p.module)
    ),
    // Someone else's photos are never visible at any level.
    visibilities: new Set<PhotoVisibility>(),
    isSelf: false,
  };
}

/** The owners a signed-in viewer is currently allowed to watch. */
export async function listWatchableOwners(viewerId: string) {
  const relationships = await prisma.familyRelationship.findMany({
    where: { viewerId, enabled: true },
    include: { owner: { select: { id: true, name: true } } },
    orderBy: { createdAt: 'asc' },
  });
  return relationships.map((r) => ({ ownerId: r.owner.id, ownerName: r.owner.name, role: r.role }));
}

/**
 * Read gate for family-facing pages and APIs. Throws NotFoundError when the
 * relationship is missing, disabled, or the module was never granted — the
 * caller cannot tell those cases apart, which is the point.
 */
export async function requireViewAccess(ownerId: string, module?: FamilyModule): Promise<AccessScope> {
  const user = await requireUser();
  const scope = await resolveAccess(user.id, ownerId);
  if (!scope) throw new NotFoundError();
  if (module && !scope.modules.has(module)) throw new NotFoundError();
  return scope;
}

export function canSee(scope: AccessScope, module: FamilyModule): boolean {
  if (PRIVATE_FOREVER.has(module)) return scope.isSelf;
  return scope.modules.has(module);
}

/**
 * Only the owner of a photo can ever see it. The visibility levels still
 * exist on each photo and still govern what appears in that person's own
 * exported graphics, but no second account passes this check.
 */
export function canSeePhoto(scope: AccessScope, visibility: PhotoVisibility): boolean {
  void visibility;
  return scope.isSelf;
}
