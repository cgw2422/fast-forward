import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getContext } from '@/lib/context';
import { handler, fail } from '@/lib/api';
import { NotFoundError } from '@/lib/authz';
import { logTimeline, removeTimelineFor } from '@/lib/timeline';
import { dayKey } from '@/lib/dates';

/**
 * One endpoint for the modules that were previously decorative toggles:
 * blood pressure, sleep, glucose, ketones and body measurements.
 */

const schema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('blood_pressure'),
    systolic: z.number().int().min(40).max(300),
    diastolic: z.number().int().min(20).max(200),
    pulse: z.number().int().min(20).max(250).nullable().optional(),
    loggedAt: z.string().datetime().optional(),
    note: z.string().max(300).optional(),
  }),
  z.object({
    kind: z.literal('sleep'),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    bedtime: z.string().datetime().nullable().optional(),
    wakeTime: z.string().datetime().nullable().optional(),
    minutes: z.number().int().min(0).max(1440),
    quality: z.number().int().min(1).max(5).nullable().optional(),
    note: z.string().max(300).optional(),
  }),
  z.object({
    kind: z.literal('glucose'),
    value: z.number().positive().max(2000),
    unit: z.enum(['MGDL', 'MMOL']).default('MGDL'),
    context: z.string().max(40).nullable().optional(),
    loggedAt: z.string().datetime().optional(),
    note: z.string().max(300).optional(),
  }),
  z.object({
    kind: z.literal('ketones'),
    mmol: z.number().nonnegative().max(20),
    method: z.string().max(30).nullable().optional(),
    loggedAt: z.string().datetime().optional(),
    note: z.string().max(300).optional(),
  }),
  z.object({
    kind: z.literal('measurement'),
    name: z.string().min(1).max(40),
    value: z.number().positive().max(500),
    unit: z.string().min(1).max(10),
    loggedAt: z.string().datetime().optional(),
    note: z.string().max(300).optional(),
  }),
]);

/** mmol/L -> mg/dL. Storage is canonical mg/dL; display converts back. */
const MMOL_TO_MGDL = 18.0182;

export async function POST(request: Request) {
  const parsed = schema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return fail(parsed.error.issues[0].message, 422);

  return handler(async () => {
    const ctx = await getContext();
    const input = parsed.data;
    const when = 'loggedAt' in input && input.loggedAt ? new Date(input.loggedAt) : new Date();

    if (input.kind === 'blood_pressure') {
      const entry = await prisma.bloodPressureEntry.create({
        data: {
          userId: ctx.user.id,
          systolic: input.systolic,
          diastolic: input.diastolic,
          pulse: input.pulse ?? null,
          loggedAt: when,
          note: input.note ?? null,
        },
      });
      await logTimeline({
        userId: ctx.user.id,
        type: 'BLOOD_PRESSURE',
        occurredAt: when,
        title: 'Blood pressure',
        detail: `${input.systolic}/${input.diastolic}${input.pulse ? ` · ${input.pulse} bpm` : ''}`,
        refId: entry.id,
      });
      return { ok: true, entryId: entry.id };
    }

    if (input.kind === 'sleep') {
      const date = input.date ? new Date(`${input.date}T00:00:00.000Z`) : dayKey(new Date(), ctx.timezone);
      const entry = await prisma.sleepEntry.upsert({
        where: { userId_date: { userId: ctx.user.id, date } },
        update: {
          bedtime: input.bedtime ? new Date(input.bedtime) : null,
          wakeTime: input.wakeTime ? new Date(input.wakeTime) : null,
          minutes: input.minutes,
          quality: input.quality ?? null,
          note: input.note ?? null,
        },
        create: {
          userId: ctx.user.id,
          date,
          bedtime: input.bedtime ? new Date(input.bedtime) : null,
          wakeTime: input.wakeTime ? new Date(input.wakeTime) : null,
          minutes: input.minutes,
          quality: input.quality ?? null,
          note: input.note ?? null,
        },
      });
      await removeTimelineFor('SLEEP', entry.id);
      await logTimeline({
        userId: ctx.user.id,
        type: 'SLEEP',
        occurredAt: when,
        title: 'Sleep',
        detail: `${Math.floor(input.minutes / 60)}h ${input.minutes % 60}m${input.quality ? ` · quality ${input.quality}/5` : ''}`,
        refId: entry.id,
      });
      return { ok: true, entryId: entry.id };
    }

    if (input.kind === 'glucose') {
      const mgdl = input.unit === 'MMOL' ? input.value * MMOL_TO_MGDL : input.value;
      const entry = await prisma.glucoseEntry.create({
        data: {
          userId: ctx.user.id,
          mgdl,
          context: input.context ?? null,
          loggedAt: when,
          note: input.note ?? null,
        },
      });
      await logTimeline({
        userId: ctx.user.id,
        type: 'GLUCOSE',
        occurredAt: when,
        title: 'Blood glucose',
        detail: `${Math.round(mgdl)} mg/dL`,
        refId: entry.id,
      });
      return { ok: true, entryId: entry.id };
    }

    if (input.kind === 'ketones') {
      const entry = await prisma.ketoneEntry.create({
        data: {
          userId: ctx.user.id,
          mmol: input.mmol,
          method: input.method ?? null,
          loggedAt: when,
          note: input.note ?? null,
        },
      });
      await logTimeline({
        userId: ctx.user.id,
        type: 'KETONES',
        occurredAt: when,
        title: 'Ketones',
        detail: `${input.mmol} mmol/L`,
        refId: entry.id,
      });
      return { ok: true, entryId: entry.id };
    }

    // measurement — reuses the previously unused MeasurementEntry table.
    const entry = await prisma.measurementEntry.create({
      data: {
        userId: ctx.user.id,
        name: input.name.trim(),
        value: input.value,
        unit: input.unit,
        loggedAt: when,
        note: input.note ?? null,
      },
    });
    await logTimeline({
      userId: ctx.user.id,
      type: 'MEASUREMENT',
      occurredAt: when,
      title: input.name.trim(),
      detail: `${input.value} ${input.unit}`,
      refId: entry.id,
    });
    return { ok: true, entryId: entry.id };
  });
}

const deleteSchema = z.enum(['blood_pressure', 'sleep', 'glucose', 'ketones', 'measurement']);

export async function DELETE(request: Request) {
  const url = new URL(request.url);
  const id = url.searchParams.get('id');
  const kind = deleteSchema.safeParse(url.searchParams.get('kind'));
  if (!id || !kind.success) return fail('Missing id or kind');

  return handler(async () => {
    const ctx = await getContext();
    const where = { id, userId: ctx.user.id };
    const map = {
      blood_pressure: () => prisma.bloodPressureEntry.deleteMany({ where }),
      sleep: () => prisma.sleepEntry.deleteMany({ where }),
      glucose: () => prisma.glucoseEntry.deleteMany({ where }),
      ketones: () => prisma.ketoneEntry.deleteMany({ where }),
      measurement: () => prisma.measurementEntry.deleteMany({ where }),
    } as const;
    const deleted = await map[kind.data]();
    if (deleted.count === 0) throw new NotFoundError();

    const timelineType = {
      blood_pressure: 'BLOOD_PRESSURE',
      sleep: 'SLEEP',
      glucose: 'GLUCOSE',
      ketones: 'KETONES',
      measurement: 'MEASUREMENT',
    } as const;
    await removeTimelineFor(timelineType[kind.data], id);
    return { ok: true };
  });
}
