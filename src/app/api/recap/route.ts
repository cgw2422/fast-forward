import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getContext } from '@/lib/context';
import { handler, fail } from '@/lib/api';
import { NotFoundError } from '@/lib/authz';
import { fromIso, weekStartFor } from '@/lib/recap-week';
import { saveRecap } from '@/lib/recap-store';

/**
 * Next week's focus, and rebuilding a week on demand.
 *
 * The focus is a note the person writes for themselves. It is stored on the
 * recap and nothing else reads it — in particular it never changes a goal, a
 * reminder or a tracker.
 */

const schema = z.object({
  weekStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  focus: z.array(z.string().min(1).max(60)).max(3).optional(),
  intention: z.string().max(280).nullable().optional(),
});

export async function PATCH(request: Request) {
  const parsed = schema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return fail(parsed.error.issues[0].message, 422);

  return handler(async () => {
    const ctx = await getContext();
    const weekStart = fromIso(weekStartFor(parsed.data.weekStart));

    const updated = await prisma.weeklyRecap.updateMany({
      where: { userId: ctx.user.id, weekStart },
      data: {
        focus: parsed.data.focus ?? undefined,
        intention: parsed.data.intention === undefined ? undefined : parsed.data.intention,
      },
    });
    if (updated.count === 0) throw new NotFoundError();
    return { ok: true };
  });
}

const rebuildSchema = z.object({
  weekStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

/** Recomputes a week from the entries, for when history has been corrected. */
export async function POST(request: Request) {
  const parsed = rebuildSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return fail(parsed.error.issues[0].message, 422);

  return handler(async () => {
    const ctx = await getContext();
    await saveRecap(ctx, weekStartFor(parsed.data.weekStart));
    return { ok: true };
  });
}
