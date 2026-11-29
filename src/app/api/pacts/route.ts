import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getContext } from '@/lib/context';
import { syncAutoVotesQuietly } from '@/lib/habit-sync';
import { handler, fail } from '@/lib/api';
import { NotFoundError } from '@/lib/authz';
import { dayKey, todayKey } from '@/lib/dates';
import {
  awardMilestones,
  carryForwardDayTotal,
  presetFor,
  recomputeDay,
  recordDay,
} from '@/lib/pacts';
import { logTimeline } from '@/lib/timeline';
import { sendOnce } from '@/lib/push';
import { preferredName } from '@/lib/names';

const period = z.enum(['DAY', 'WEEK', 'MONTH']);

const createSchema = z.object({
  action: z.literal('create'),
  name: z.string().min(1).max(60),
  habitKey: z.string().min(1).max(40).default('CUSTOM'),
  goblinName: z.string().min(1).max(60),
  goblinStyle: z.string().min(1).max(20).default('CUP'),
  goblinIcon: z.string().max(8).nullable().optional(),
  motivation: z.string().max(500).nullable().optional(),
  reasons: z.array(z.string().min(1).max(200)).max(10).optional(),
  mode: z.enum(['ELIMINATE', 'REDUCE', 'BUILD']).default('ELIMINATE'),
  /** What is being counted; drives every label in the interface. */
  unit: z.string().min(1).max(20).default('ITEMS'),
  unitLabel: z.string().max(30).nullable().optional(),
  targetAmount: z.number().min(0).max(100000).nullable().optional(),
  targetPeriod: period.default('DAY'),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  limitAmount: z.number().min(0).max(1000).nullable().optional(),
  limitPeriod: period.default('DAY'),
  baselineAmount: z.number().min(0).max(1000).nullable().optional(),
  baselinePeriod: period.default('DAY'),
  costPerItem: z.number().min(0).max(10000).nullable().optional(),
  trackMoney: z.boolean().default(false),
  /** Day counts this person wants celebrated, on top of the built-in ones. */
  milestoneDays: z.array(z.number().int().min(1).max(10000)).max(20).optional(),
  shareWithSupporters: z.boolean().default(false),
});

const schema = z.discriminatedUnion('action', [
  createSchema,
  createSchema.extend({ action: z.literal('update'), id: z.string() }).partial({
    name: true,
    goblinName: true,
  }),
  z.object({
    action: z.literal('record_day'),
    id: z.string(),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    itemsConsumed: z.number().min(0).max(100000).default(0),
    note: z.string().max(300).nullable().optional(),
  }),
  // One logged amount. Several a day are normal: fifteen minutes at lunch,
  // ten more in the evening.
  z.object({
    action: z.literal('add_entry'),
    id: z.string(),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    amount: z.number().min(0).max(100000),
    note: z.string().max(300).nullable().optional(),
  }),
  z.object({
    action: z.literal('edit_entry'),
    id: z.string(),
    entryId: z.string(),
    amount: z.number().min(0).max(100000),
    note: z.string().max(300).nullable().optional(),
  }),
  z.object({ action: z.literal('delete_entry'), id: z.string(), entryId: z.string() }),
  z.object({ action: z.literal('set_status'), id: z.string(), status: z.enum(['ACTIVE', 'PAUSED', 'COMPLETED', 'ARCHIVED']) }),
  z.object({ action: z.literal('craving_resisted'), id: z.string(), note: z.string().max(300).optional() }),
  z.object({ action: z.literal('delete'), id: z.string() }),
]);

export async function POST(request: Request) {
  const parsed = schema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return fail(parsed.error.issues[0].message, 422);

  return handler(async () => {
    const ctx = await getContext();
    const input = parsed.data;

    if (input.action === 'create') {
      const preset = presetFor(input.habitKey);
      const start = input.startDate ? new Date(`${input.startDate}T00:00:00.000Z`) : todayKey(ctx.timezone);
      const pact = await prisma.pact.create({
        data: {
          userId: ctx.user.id,
          name: input.name.trim(),
          habitKey: input.habitKey,
          goblinName: input.goblinName.trim(),
          goblinStyle: input.goblinStyle || preset.goblinStyle,
          goblinIcon: input.goblinIcon ?? preset.icon,
          motivation: input.motivation ?? null,
          reasons: input.reasons ?? [],
          mode: input.mode,
          startDate: start,
          endDate: input.endDate ? new Date(`${input.endDate}T00:00:00.000Z`) : null,
          streakStart: start,
          limitAmount: input.targetAmount ?? input.limitAmount ?? null,
          limitPeriod: input.targetPeriod ?? input.limitPeriod,
          targetAmount: input.targetAmount ?? input.limitAmount ?? null,
          targetPeriod: input.targetPeriod ?? input.limitPeriod,
          unit: input.unit,
          unitLabel: input.unitLabel ?? null,
          baselineAmount: input.baselineAmount ?? null,
          baselinePeriod: input.baselinePeriod,
          costPerItem: input.costPerItem ?? null,
          trackMoney: input.trackMoney,
          milestoneDays: input.milestoneDays ?? [],
          shareWithSupporters: input.shareWithSupporters,
        },
      });
      return { ok: true, pactId: pact.id };
    }

    // Everything below acts on one pact, and only ever the caller's own.
    const pact = await prisma.pact.findFirst({ where: { id: input.id, userId: ctx.user.id } });
    if (!pact) throw new NotFoundError();

    if (input.action === 'update') {
      const updated = await prisma.pact.update({
        where: { id: pact.id },
        data: {
          name: input.name?.trim(),
          goblinName: input.goblinName?.trim(),
          goblinStyle: input.goblinStyle ?? undefined,
          goblinIcon: input.goblinIcon === undefined ? undefined : input.goblinIcon,
          motivation: input.motivation === undefined ? undefined : input.motivation,
          reasons: input.reasons ?? undefined,
          mode: input.mode ?? undefined,
          startDate: input.startDate
            ? new Date(`${input.startDate}T00:00:00.000Z`)
            : undefined,
          endDate:
            input.endDate === undefined
              ? undefined
              : input.endDate
                ? new Date(`${input.endDate}T00:00:00.000Z`)
                : null,
          // Renaming, re-skinning or re-targeting a pact never touches its
          // history: PactDay rows keep the snapshot they were saved with, so
          // a day already judged stays judged the way it was.
          limitAmount: input.targetAmount === undefined ? undefined : input.targetAmount,
          limitPeriod: input.targetPeriod ?? undefined,
          targetAmount: input.targetAmount === undefined ? undefined : input.targetAmount,
          targetPeriod: input.targetPeriod ?? undefined,
          unit: input.unit ?? undefined,
          unitLabel: input.unitLabel === undefined ? undefined : input.unitLabel,
          // Changing the baseline or price only affects days recorded from
          // now on; past days keep the snapshot they were saved with.
          baselineAmount: input.baselineAmount === undefined ? undefined : input.baselineAmount,
          baselinePeriod: input.baselinePeriod ?? undefined,
          costPerItem: input.costPerItem === undefined ? undefined : input.costPerItem,
          trackMoney: input.trackMoney ?? undefined,
          milestoneDays: input.milestoneDays ?? undefined,
          shareWithSupporters: input.shareWithSupporters ?? undefined,
        },
      });
      return { ok: true, pactId: updated.id };
    }

    /* ---- entries: several a day, each editable on its own ---- */

    if (input.action === 'add_entry') {
      const day = input.date
        ? new Date(`${input.date}T00:00:00.000Z`)
        : dayKey(new Date(), ctx.timezone);
      // A day recorded as a bare total, from before entries existed, becomes
      // an entry first so adding to it does not replace it.
      await carryForwardDayTotal(pact, day);
      await prisma.pactEntry.create({
        data: { pactId: pact.id, date: day, amount: input.amount, note: input.note ?? null },
      });
      await recomputeDay(pact, day, ctx.timezone);
      const refreshed = await prisma.pact.findFirstOrThrow({ where: { id: pact.id } });
      const milestones = await awardMilestones(refreshed, ctx.timezone);
      await syncAutoVotesQuietly({
        userId: ctx.user.id,
        timezone: ctx.timezone,
        source: 'PACT',
        when: day,
        pactId: pact.id,
      });
      return {
        ok: true,
        milestones: milestones.map((m) => ({ key: m.key, label: m.label, message: m.message })),
      };
    }

    if (input.action === 'edit_entry' || input.action === 'delete_entry') {
      const entry = await prisma.pactEntry.findFirst({
        where: { id: input.entryId, pactId: pact.id },
      });
      if (!entry) throw new NotFoundError();

      if (input.action === 'delete_entry') {
        await prisma.pactEntry.delete({ where: { id: entry.id } });
      } else {
        await prisma.pactEntry.update({
          where: { id: entry.id },
          data: { amount: input.amount, note: input.note ?? null },
        });
      }

      await recomputeDay(pact, entry.date, ctx.timezone);
      await syncAutoVotesQuietly({
        userId: ctx.user.id,
        timezone: ctx.timezone,
        source: 'PACT',
        when: entry.date,
        pactId: pact.id,
      });
      return { ok: true };
    }

    if (input.action === 'record_day') {
      // recordDay takes a day key, so the conversion happens exactly once.
      const date = input.date
        ? new Date(`${input.date}T00:00:00.000Z`)
        : todayKey(ctx.timezone);
      const result = await recordDay(
        pact,
        date,
        input.itemsConsumed,
        input.note ?? null,
        ctx.timezone
      );

      await logTimeline({
        userId: ctx.user.id,
        type: 'POP_PACT',
        occurredAt: new Date(),
        title: pact.name,
        detail:
          result.status === 'CLEAN'
            ? 'Kept the pact'
            : result.status === 'WITHIN_LIMIT'
              ? 'Stayed within the limit'
              : 'Recorded a setback',
        refId: pact.id,
      });

      // Supporters hear about milestones, and only if this pact is shared.
      if (pact.shareWithSupporters && result.newMilestones.length > 0) {
        const followers = await prisma.familyRelationship.findMany({
          where: { ownerId: ctx.user.id, enabled: true },
          select: { viewerId: true },
        });
        const who = preferredName(ctx.user);
        for (const milestone of result.newMilestones) {
          await Promise.all(
            followers.map(async (follower) => {
              const pref = await prisma.notificationPreference.findUnique({
                where: { userId: follower.viewerId },
              });
              if (!pref?.enabled || !pref.sharedUpdatesEnabled) return;
              await sendOnce(follower.viewerId, `pact:${pact.id}:${milestone.key}`, {
                kind: 'pact_milestone',
                title: `${who} hit a milestone`,
                body: `${milestone.label} — ${pact.name}`,
                url: '/community',
                tag: 'ff-pact',
              });
            })
          );
        }
      }

      // Keeping the pact ticks any vote that stands for it. A slip withdraws
      // the automatic tick, because the day was not kept.
      await syncAutoVotesQuietly({
        userId: ctx.user.id,
        timezone: ctx.timezone,
        source: 'PACT',
        when: date,
        pactId: pact.id,
      });

      return {
        ok: true,
        status: result.status,
        milestones: result.newMilestones.map((m) => ({ key: m.key, label: m.label, message: m.message })),
      };
    }

    if (input.action === 'craving_resisted') {
      await prisma.pactEvent.create({
        data: { pactId: pact.id, type: 'CRAVING_RESISTED', note: input.note ?? null },
      });
      return { ok: true };
    }

    if (input.action === 'set_status') {
      await prisma.pact.update({ where: { id: pact.id }, data: { status: input.status } });
      // Pausing or completing never touches history; the rows stay exactly
      // where they are and come back if the pact is reactivated.
      await awardMilestones(pact, ctx.timezone);
      return { ok: true };
    }

    await prisma.pact.delete({ where: { id: pact.id } });
    return { ok: true };
  });
}

export async function GET() {
  return handler(async () => {
    const ctx = await getContext();
    const pacts = await prisma.pact.findMany({
      where: { userId: ctx.user.id },
      orderBy: { createdAt: 'asc' },
      select: { id: true, name: true, goblinName: true, status: true, habitKey: true },
    });
    return { pacts };
  });
}

/** Used by the dashboard to mark today without opening the pact. */
export async function PATCH(request: Request) {
  const body = z
    .object({ id: z.string(), itemsConsumed: z.number().min(0).max(1000).default(0) })
    .safeParse(await request.json().catch(() => ({})));
  if (!body.success) return fail(body.error.issues[0].message, 422);

  return handler(async () => {
    const ctx = await getContext();
    const pact = await prisma.pact.findFirst({ where: { id: body.data.id, userId: ctx.user.id } });
    if (!pact) throw new NotFoundError();
    const result = await recordDay(
      pact,
      todayKey(ctx.timezone),
      body.data.itemsConsumed,
      null,
      ctx.timezone
    );
    return { ok: true, status: result.status };
  });
}
