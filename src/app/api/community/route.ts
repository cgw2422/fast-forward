import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { requireUser } from '@/lib/auth';
import { requireParticipant, resolveAccess, NotFoundError } from '@/lib/authz';
import { handler, fail } from '@/lib/api';
import { sendOnce } from '@/lib/push';
import { preferredName } from '@/lib/names';

/**
 * Private family accountability, not a social network: you only ever see posts
 * from people you have a live relationship with, and reactions and comments
 * are scoped to those posts.
 */

const schema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('post'),
    body: z.string().min(1).max(2000),
    visibility: z.enum(['SUPPORTERS', 'PARTICIPANTS', 'EVERYONE']).default('SUPPORTERS'),
    photoId: z.string().nullable().optional(),
  }),
  z.object({ action: z.literal('delete'), updateId: z.string() }),
  z.object({ action: z.literal('react'), updateId: z.string(), emoji: z.string().min(1).max(8) }),
  z.object({ action: z.literal('unreact'), updateId: z.string(), emoji: z.string().min(1).max(8) }),
  z.object({ action: z.literal('comment'), updateId: z.string(), body: z.string().min(1).max(1000) }),
  z.object({ action: z.literal('delete_comment'), commentId: z.string() }),
]);

/** Can the caller see this author's updates at all? */
async function canSeeAuthor(viewerId: string, authorId: string): Promise<boolean> {
  if (viewerId === authorId) return true;
  const scope = await resolveAccess(viewerId, authorId);
  return scope !== null;
}

export async function POST(request: Request) {
  const parsed = schema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return fail(parsed.error.issues[0].message, 422);

  return handler(async () => {
    const user = await requireUser();
    const input = parsed.data;

    if (input.action === 'post') {
      // Only someone tracking their own data publishes updates about it.
      await requireParticipant();

      if (input.photoId) {
        const photo = await prisma.progressPhoto.findFirst({
          where: { id: input.photoId, userId: user.id },
        });
        if (!photo) throw new NotFoundError();
      }

      const update = await prisma.participantUpdate.create({
        data: {
          authorId: user.id,
          body: input.body.trim(),
          visibility: input.visibility,
          photoId: input.photoId ?? null,
        },
      });

      // Tell the people who follow them, respecting each one's preference.
      const followers = await prisma.familyRelationship.findMany({
        where: { ownerId: user.id, enabled: true },
        select: { viewerId: true },
      });
      const firstName = preferredName(user);
      await Promise.all(
        followers.map(async (f) => {
          const pref = await prisma.notificationPreference.findUnique({ where: { userId: f.viewerId } });
          if (!pref?.enabled || !pref.sharedUpdatesEnabled) return;
          await sendOnce(f.viewerId, `update:${update.id}`, {
            kind: 'shared_update',
            title: `${firstName} posted an update`,
            body: input.body.slice(0, 160),
            url: '/community',
            tag: 'ff-update',
          });
        })
      );

      return { ok: true, updateId: update.id };
    }

    if (input.action === 'delete') {
      const deleted = await prisma.participantUpdate.deleteMany({
        where: { id: input.updateId, authorId: user.id },
      });
      if (deleted.count === 0) throw new NotFoundError();
      return { ok: true };
    }

    if (input.action === 'delete_comment') {
      // Your own comment, or any comment on your own post.
      const comment = await prisma.comment.findUnique({
        where: { id: input.commentId },
        include: { update: { select: { authorId: true } } },
      });
      if (!comment) throw new NotFoundError();
      if (comment.userId !== user.id && comment.update.authorId !== user.id) throw new NotFoundError();
      await prisma.comment.delete({ where: { id: comment.id } });
      return { ok: true };
    }

    // react / unreact / comment all need visibility of the update.
    const update = await prisma.participantUpdate.findUnique({ where: { id: input.updateId } });
    if (!update) throw new NotFoundError();
    if (!(await canSeeAuthor(user.id, update.authorId))) throw new NotFoundError();

    if (input.action === 'react') {
      await prisma.reaction.upsert({
        where: { userId_updateId_emoji: { userId: user.id, updateId: update.id, emoji: input.emoji } },
        update: {},
        create: { userId: user.id, updateId: update.id, emoji: input.emoji },
      });
      return { ok: true };
    }

    if (input.action === 'unreact') {
      await prisma.reaction.deleteMany({
        where: { userId: user.id, updateId: update.id, emoji: input.emoji },
      });
      return { ok: true };
    }

    const comment = await prisma.comment.create({
      data: { userId: user.id, updateId: update.id, body: input.body.trim() },
    });

    if (update.authorId !== user.id) {
      const pref = await prisma.notificationPreference.findUnique({ where: { userId: update.authorId } });
      if (pref?.enabled && pref.familyMessagesEnabled) {
        await sendOnce(update.authorId, `comment:${comment.id}`, {
          kind: 'comment',
          title: `${preferredName(user)} commented`,
          body: input.body.slice(0, 160),
          url: '/community',
          tag: 'ff-comment',
        });
      }
    }

    return { ok: true, commentId: comment.id };
  });
}
