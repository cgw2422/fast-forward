import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getContext } from '@/lib/context';
import { requireParticipant, NotFoundError, ForbiddenError } from '@/lib/authz';
import { handler, fail } from '@/lib/api';
import { createInvitation } from '@/lib/invitations';

const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use yyyy-mm-dd');

const schema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('create'),
    name: z.string().min(1).max(100),
    description: z.string().max(1000).nullable().optional(),
    startDate: dateString,
    endDate: dateString,
    calorieGoal: z.number().int().positive().max(20000).optional(),
  }),
  z.object({
    action: z.literal('update'),
    id: z.string(),
    name: z.string().min(1).max(100).optional(),
    description: z.string().max(1000).nullable().optional(),
    startDate: dateString.optional(),
    endDate: dateString.optional(),
    status: z.enum(['DRAFT', 'ACTIVE', 'COMPLETED', 'CANCELLED']).optional(),
  }),
  z.object({ action: z.literal('join'), id: z.string() }),
  z.object({ action: z.literal('leave'), id: z.string() }),
  z.object({ action: z.literal('set_paused'), id: z.string(), paused: z.boolean() }),
  z.object({
    action: z.literal('set_goals'),
    id: z.string(),
    /** Omitted when an owner adjusts someone else's goals. */
    userId: z.string().optional(),
    calorieGoal: z.number().int().positive().max(20000).nullable().optional(),
    proteinGoal: z.number().int().positive().max(1000).nullable().optional(),
    waterGoalMl: z.number().positive().max(20000).nullable().optional(),
    habitGoalPerDay: z.number().int().positive().max(50).nullable().optional(),
    startWeightKg: z.number().positive().max(900).nullable().optional(),
    goalWeightKg: z.number().positive().max(900).nullable().optional(),
  }),
  z.object({
    action: z.literal('invite'),
    id: z.string(),
    name: z.string().min(1).max(80),
    email: z.string().email().optional(),
    kind: z.enum(['PARTICIPANT', 'SUPPORTER']),
    targetUserId: z.string().optional(),
  }),
]);

export async function POST(request: Request) {
  const parsed = schema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return fail(parsed.error.issues[0].message, 422);

  return handler(async () => {
    const ctx = await getContext();
    const input = parsed.data;

    if (input.action === 'create') {
      const start = new Date(`${input.startDate}T00:00:00.000Z`);
      const end = new Date(`${input.endDate}T00:00:00.000Z`);
      if (end.getTime() < start.getTime()) throw new Error('The end date must be after the start date');

      const challenge = await prisma.challenge.create({
        data: {
          ownerId: ctx.user.id,
          name: input.name.trim(),
          description: input.description ?? null,
          startDate: start,
          endDate: end,
          participants: {
            create: { userId: ctx.user.id, calorieGoal: input.calorieGoal ?? null },
          },
        },
      });
      return { ok: true, challengeId: challenge.id };
    }

    // Everything below acts on a challenge; load it and establish the caller's standing.
    const challenge = await prisma.challenge.findUnique({
      where: { id: input.id },
      include: { participants: { where: { userId: ctx.user.id } } },
    });
    if (!challenge) throw new NotFoundError();

    const isOwner = challenge.ownerId === ctx.user.id;
    const isMember = challenge.participants.length > 0;

    // Someone with no standing in this challenge should not learn it exists,
    // so they get the same 404 as a wrong id. Joining is the exception: that
    // is how an invited participant gets their standing in the first place.
    if (!isOwner && !isMember && input.action !== 'join') throw new NotFoundError();

    switch (input.action) {
      case 'update': {
        if (!isOwner) throw new ForbiddenError('Only the challenge owner can change it');
        await prisma.challenge.update({
          where: { id: challenge.id },
          data: {
            name: input.name ?? undefined,
            description: input.description === undefined ? undefined : input.description,
            startDate: input.startDate ? new Date(`${input.startDate}T00:00:00.000Z`) : undefined,
            endDate: input.endDate ? new Date(`${input.endDate}T00:00:00.000Z`) : undefined,
            status: input.status ?? undefined,
          },
        });
        return { ok: true };
      }

      case 'join': {
        // Joining late is explicitly allowed.
        await prisma.challengeParticipant.upsert({
          where: { challengeId_userId: { challengeId: challenge.id, userId: ctx.user.id } },
          update: { leftAt: null, paused: false },
          create: { challengeId: challenge.id, userId: ctx.user.id },
        });
        return { ok: true };
      }

      case 'leave': {
        if (!isMember) throw new NotFoundError();
        // Soft leave: history is kept.
        await prisma.challengeParticipant.updateMany({
          where: { challengeId: challenge.id, userId: ctx.user.id },
          data: { leftAt: new Date() },
        });
        return { ok: true };
      }

      case 'set_paused': {
        if (!isMember) throw new NotFoundError();
        await prisma.challengeParticipant.updateMany({
          where: { challengeId: challenge.id, userId: ctx.user.id },
          data: { paused: input.paused },
        });
        return { ok: true };
      }

      case 'set_goals': {
        // You may always set your own goals; an owner may adjust anyone's.
        const targetUserId = input.userId ?? ctx.user.id;
        if (targetUserId !== ctx.user.id && !isOwner) {
          throw new ForbiddenError('Only the challenge owner can change another participant’s goals');
        }
        const membership = await prisma.challengeParticipant.findUnique({
          where: { challengeId_userId: { challengeId: challenge.id, userId: targetUserId } },
        });
        if (!membership) throw new NotFoundError();

        await prisma.challengeParticipant.update({
          where: { id: membership.id },
          data: {
            calorieGoal: input.calorieGoal === undefined ? undefined : input.calorieGoal,
            proteinGoal: input.proteinGoal === undefined ? undefined : input.proteinGoal,
            waterGoalMl: input.waterGoalMl === undefined ? undefined : input.waterGoalMl,
            habitGoalPerDay: input.habitGoalPerDay === undefined ? undefined : input.habitGoalPerDay,
            startWeightKg: input.startWeightKg === undefined ? undefined : input.startWeightKg,
            goalWeightKg: input.goalWeightKg === undefined ? undefined : input.goalWeightKg,
          },
        });
        return { ok: true };
      }

      case 'invite': {
        if (!isOwner) throw new ForbiddenError('Only the challenge owner can invite');
        await requireParticipant();
        const { code } = await createInvitation({
          createdById: ctx.user.id,
          kind: input.kind,
          name: input.name,
          email: input.email ?? null,
          targetUserId: input.targetUserId ?? null,
          // A supporter invite links them to the inviter; a participant invite
          // does not auto-share anyone's data.
          linkToUserId: input.kind === 'SUPPORTER' ? ctx.user.id : null,
          challengeId: input.kind === 'PARTICIPANT' ? challenge.id : null,
        });
        return { ok: true, code };
      }
    }
  });
}
