import { z } from 'zod';
import { requireUser } from '@/lib/auth';
import { handler, fail } from '@/lib/api';
import { ALL_FAMILY_MODULES, InvalidInputError } from '@/lib/authz';
import {
  ConnectionError,
  acceptRequest,
  blockUser,
  cancelRequest,
  connectionState,
  declineRequest,
  findPeople,
  removeRelationship,
  sendRequest,
  setUsername,
  unblockUser,
} from '@/lib/connections';
import { notifyConnection } from '@/lib/connection-notify';
import type { FamilyModule } from '@prisma/client';

const modules = z.array(z.enum(ALL_FAMILY_MODULES as [string, ...string[]])).max(20);
const role = z.enum(['ADULT_VIEWER', 'FAMILY_VIEWER']);

const schema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('request'),
    userId: z.string(),
    kind: z.enum(['FOLLOW', 'BE_FOLLOWED', 'MUTUAL']),
    message: z.string().max(300).optional(),
    /** What the sender offers, where the sender is the one granting. */
    grantModules: modules.optional(),
    role: role.optional(),
  }),
  z.object({
    action: z.literal('accept'),
    requestId: z.string(),
    /** What the person answering chooses to share of their own data. */
    grantModules: modules.optional(),
    role: role.optional(),
  }),
  z.object({ action: z.literal('decline'), requestId: z.string() }),
  z.object({ action: z.literal('cancel'), requestId: z.string() }),
  z.object({ action: z.literal('block'), userId: z.string() }),
  z.object({ action: z.literal('unblock'), userId: z.string() }),
  z.object({ action: z.literal('unfollow'), userId: z.string() }),
  z.object({ action: z.literal('remove_follower'), userId: z.string() }),
  z.object({ action: z.literal('set_username'), username: z.string().max(40).nullable() }),
  z.object({
    action: z.literal('set_discoverability'),
    discoverable: z.boolean().optional(),
    findableByEmail: z.boolean().optional(),
  }),
]);

/**
 * Everything two existing accounts can do to each other, in one place.
 *
 * Every branch is scoped to the signed-in account on both sides: you can only
 * answer a request addressed to you, cancel one you sent, and remove a
 * relationship you are part of.
 */
export async function POST(request: Request) {
  const parsed = schema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return fail(parsed.error.issues[0].message, 422);

  return handler(async () => {
    const me = await requireUser();
    const input = parsed.data;

    try {
      switch (input.action) {
        case 'request': {
          const created = await sendRequest({
            fromUserId: me.id,
            toUserId: input.userId,
            kind: input.kind,
            message: input.message,
            grantModules: input.grantModules as FamilyModule[] | undefined,
            role: input.role,
          });
          await notifyConnection('request', created.id);
          return { ok: true, requestId: created.id };
        }

        case 'accept': {
          const accepted = await acceptRequest(input.requestId, me.id, {
            grantModules: input.grantModules as FamilyModule[] | undefined,
            role: input.role,
          });
          await notifyConnection('accepted', accepted.id);
          return { ok: true };
        }

        case 'decline':
          await declineRequest(input.requestId, me.id);
          return { ok: true };

        case 'cancel':
          await cancelRequest(input.requestId, me.id);
          return { ok: true };

        case 'block':
          await blockUser(me.id, input.userId);
          return { ok: true };

        case 'unblock':
          await unblockUser(me.id, input.userId);
          return { ok: true };

        case 'unfollow':
          await removeRelationship(me.id, input.userId, 'following');
          return { ok: true };

        case 'remove_follower':
          await removeRelationship(me.id, input.userId, 'follower');
          return { ok: true };

        case 'set_username': {
          const username = await setUsername(me.id, input.username);
          return { ok: true, username };
        }

        case 'set_discoverability': {
          const { prisma } = await import('@/lib/prisma');
          await prisma.user.update({
            where: { id: me.id },
            data: {
              discoverable: input.discoverable ?? undefined,
              findableByEmail: input.findableByEmail ?? undefined,
            },
          });
          return { ok: true };
        }
      }
    } catch (error) {
      // A refusal the person can act on, rather than a 500.
      if (error instanceof ConnectionError) throw new InvalidInputError(error.message);
      throw error;
    }
  });
}

/** Searching for somebody who is already here. */
export async function GET(request: Request) {
  const query = new URL(request.url).searchParams.get('q') ?? '';

  return handler(async () => {
    const me = await requireUser();
    const people = await findPeople(me.id, query);

    // Each result carries what already exists between us, so the buttons on
    // it are the ones that would actually do something.
    const withState = await Promise.all(
      people.map(async (person) => ({
        ...person,
        state: await connectionState(me.id, person.id),
      }))
    );

    return {
      ok: true,
      people: withState.map((person) => ({
        id: person.id,
        name: person.displayName || person.name,
        username: person.username,
        avatarKey: person.avatarKey,
        matchedBy: person.matchedBy,
        iFollow: person.state.iFollow,
        theyFollow: person.state.theyFollow,
        mutual: person.state.mutual,
        outgoing: person.state.outgoing.map((r) => r.kind),
        incoming: person.state.incoming.map((r) => r.kind),
      })),
    };
  });
}
