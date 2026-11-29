import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getContext } from '@/lib/context';
import { syncAutoVotesQuietly } from '@/lib/habit-sync';
import { handler, fail } from '@/lib/api';
import { NotFoundError } from '@/lib/authz';
import { logTimeline, removeTimelineFor } from '@/lib/timeline';
import { displayToKg, formatWeight } from '@/lib/units';
import { WEIGHT_COPY } from '@/lib/copy';

const schema = z.object({
  weight: z.number().positive().max(2000),
  loggedAt: z.string().datetime().optional(),
  note: z.string().max(300).optional(),
});

const editSchema = schema.extend({ id: z.string().min(1) });

export async function POST(request: Request) {
  const parsed = schema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return fail(parsed.error.issues[0].message, 422);

  return handler(async () => {
    const ctx = await getContext();
    const when = parsed.data.loggedAt ? new Date(parsed.data.loggedAt) : new Date();
    const weightKg = displayToKg(parsed.data.weight, ctx.prefs.weightUnit);

    const entry = await prisma.weightEntry.create({
      data: { userId: ctx.user.id, weightKg, loggedAt: when, note: parsed.data.note ?? null },
    });

    await logTimeline({
      userId: ctx.user.id,
      type: 'WEIGHT',
      occurredAt: when,
      title: 'Weight',
      detail: formatWeight(weightKg, ctx.prefs.weightUnit),
      refId: entry.id,
    });

    // A "log morning weight" vote should not need a second tap.
    await syncAutoVotesQuietly({
      userId: ctx.user.id,
      timezone: ctx.timezone,
      source: 'WEIGHT',
      when,
    });

    // Deliberately never comments on direction — an up day is not a failure.
    return { ok: true, entryId: entry.id, message: WEIGHT_COPY.neutral };
  });
}

/** Corrects a past weigh-in. Mistyped entries skew the trend for weeks. */
export async function PATCH(request: Request) {
  const parsed = editSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return fail(parsed.error.issues[0].message, 422);

  return handler(async () => {
    const ctx = await getContext();
    const when = parsed.data.loggedAt ? new Date(parsed.data.loggedAt) : undefined;
    const weightKg = displayToKg(parsed.data.weight, ctx.prefs.weightUnit);

    // Scoped by userId so an id from another account simply matches nothing.
    const result = await prisma.weightEntry.updateMany({
      where: { id: parsed.data.id, userId: ctx.user.id },
      data: {
        weightKg,
        note: parsed.data.note ?? null,
        ...(when ? { loggedAt: when } : {}),
      },
    });
    if (result.count === 0) throw new NotFoundError();

    // An edit can move the entry to another day, so both days are re-judged.
    const existing = await prisma.weightEntry.findUnique({
      where: { id: parsed.data.id },
      select: { loggedAt: true },
    });

    await removeTimelineFor('WEIGHT', parsed.data.id);
    await logTimeline({
      userId: ctx.user.id,
      type: 'WEIGHT',
      occurredAt: when ?? new Date(),
      title: 'Weight',
      detail: formatWeight(weightKg, ctx.prefs.weightUnit),
      refId: parsed.data.id,
    });

    for (const moment of new Set([existing?.loggedAt?.getTime(), (when ?? new Date()).getTime()])) {
      if (moment === undefined) continue;
      await syncAutoVotesQuietly({
        userId: ctx.user.id,
        timezone: ctx.timezone,
        source: 'WEIGHT',
        when: new Date(moment),
      });
    }

    return { ok: true, message: 'Updated' };
  });
}

export async function DELETE(request: Request) {
  const id = new URL(request.url).searchParams.get('id');
  if (!id) return fail('Missing id');
  return handler(async () => {
    const ctx = await getContext();
    // Read the day before the row goes, so the vote can be re-judged.
    const existing = await prisma.weightEntry.findFirst({
      where: { id, userId: ctx.user.id },
      select: { loggedAt: true },
    });
    await prisma.weightEntry.deleteMany({ where: { id, userId: ctx.user.id } });
    await removeTimelineFor('WEIGHT', id);
    if (existing) {
      await syncAutoVotesQuietly({
        userId: ctx.user.id,
        timezone: ctx.timezone,
        source: 'WEIGHT',
        when: existing.loggedAt,
      });
    }
    return { ok: true };
  });
}
