import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { requireUser } from '@/lib/auth';
import { resolveAccess, InvalidInputError, NotFoundError } from '@/lib/authz';
import {
  encouragementNotification,
  isAcknowledgement,
  prepareEncouragement,
} from '@/lib/encouragement';
import { handler, fail } from '@/lib/api';
import { sendOnce } from '@/lib/push';

const MAX_LENGTH = 500;

const sendSchema = z.object({
  ownerId: z.string(),
  body: z.string().min(1).max(MAX_LENGTH),
  /** Encouragement is the same row with a kind, so one inbox holds both. */
  kind: z.enum(['MESSAGE', 'ENCOURAGEMENT']).default('MESSAGE'),
});

/**
 * The one write a viewer may perform. Scoped hard: a sender can only address an
 * owner they have a live relationship with, so this can't become general chat.
 */
export async function POST(request: Request) {
  const parsed = sendSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return fail(parsed.error.issues[0].message, 422);

  return handler(async () => {
    const sender = await requireUser();
    const { ownerId, body, kind } = parsed.data;

    if (sender.id === ownerId) throw new NotFoundError();

    // A live relationship is the whole permission: you may write to someone
    // who has chosen to let you see them, and to nobody else.
    const scope = await resolveAccess(sender.id, ownerId);
    if (!scope || scope.role === 'OWNER') throw new NotFoundError();

    const prepared = prepareEncouragement(body);
    if (!prepared) throw new InvalidInputError('Write something first');
    const trimmed = kind === 'ENCOURAGEMENT' ? prepared.body : body.trim();

    const message = await prisma.familyMessage.create({
      data: {
        ownerId,
        senderId: sender.id,
        body: trimmed,
        kind,
        preset: kind === 'ENCOURAGEMENT' ? prepared.preset : null,
      },
    });

    // Notify the owner right away. Deliberately not held for quiet hours: this
    // is a person reaching out, not the app nagging, and it is rare by nature.
    // Owners can switch it off entirely in notification settings.
    const pref = await prisma.notificationPreference.findUnique({ where: { userId: ownerId } });
    if (pref?.enabled && pref.familyMessagesEnabled) {
      const firstName = sender.name.split(' ')[0] ?? sender.name;
      const copy =
        kind === 'ENCOURAGEMENT'
          ? encouragementNotification(firstName, trimmed)
          : {
              title: `${firstName} sent you a message`,
              // Long messages get trimmed for the notification shade.
              body: trimmed.length > 160 ? `${trimmed.slice(0, 157)}…` : trimmed,
            };
      await sendOnce(ownerId, `family_message:${message.id}`, {
        kind: 'family_message',
        title: copy.title,
        body: copy.body,
        url: kind === 'ENCOURAGEMENT' ? '/community' : '/family-messages',
        tag: 'ff-family-message',
        renotify: true,
      });
    }

    return { ok: true, messageId: message.id };
  });
}

const ownerActionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('mark_read'), messageId: z.string() }),
  z.object({ action: z.literal('mark_all_read') }),
  z.object({ action: z.literal('set_pinned'), messageId: z.string(), pinned: z.boolean() }),
  // Saying thank you back, with a heart or a word.
  z.object({ action: z.literal('acknowledge'), messageId: z.string(), reaction: z.string().max(8) }),
  z.object({ action: z.literal('unacknowledge'), messageId: z.string() }),
  z.object({ action: z.literal('delete'), messageId: z.string() }),
]);

/**
 * Recipient-side inbox management, scoped to messages addressed to this
 * account. Not gated on tracking anything: someone who stops participating
 * can still read and answer what was sent to them.
 */
export async function PATCH(request: Request) {
  const parsed = ownerActionSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return fail(parsed.error.issues[0].message, 422);

  return handler(async () => {
    const owner = await requireUser();
    const input = parsed.data;

    if (input.action === 'mark_all_read') {
      await prisma.familyMessage.updateMany({
        where: { ownerId: owner.id, readAt: null },
        data: { readAt: new Date() },
      });
      return { ok: true };
    }

    const message = await prisma.familyMessage.findFirst({
      where: { id: input.messageId, ownerId: owner.id },
    });
    if (!message) throw new NotFoundError();

    if (input.action === 'mark_read') {
      await prisma.familyMessage.update({
        where: { id: message.id },
        data: { readAt: message.readAt ?? new Date() },
      });
    } else if (input.action === 'set_pinned') {
      await prisma.familyMessage.update({ where: { id: message.id }, data: { pinned: input.pinned } });
    } else if (input.action === 'acknowledge') {
      if (!isAcknowledgement(input.reaction)) {
        throw new InvalidInputError('Not one of the reactions');
      }
      await prisma.familyMessage.update({
        where: { id: message.id },
        data: {
          acknowledgedAt: message.acknowledgedAt ?? new Date(),
          reaction: input.reaction,
          readAt: message.readAt ?? new Date(),
        },
      });
    } else if (input.action === 'unacknowledge') {
      await prisma.familyMessage.update({
        where: { id: message.id },
        data: { acknowledgedAt: null, reaction: null },
      });
    } else {
      await prisma.familyMessage.delete({ where: { id: message.id } });
    }

    return { ok: true };
  });
}
