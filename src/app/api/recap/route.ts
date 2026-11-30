import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getContext } from '@/lib/context';
import { handler, fail } from '@/lib/api';
import { NotFoundError } from '@/lib/authz';
import { fromIso, weekStartFor } from '@/lib/recap-week';
import { dismissRecap, saveRecap } from '@/lib/recap-store';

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

const postSchema = z.object({
  /** "dismiss" takes the card off the dashboard; anything else rebuilds. */
  action: z.enum(['rebuild', 'dismiss']).default('rebuild'),
  weekStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

/**
 * Rebuilding a week from its entries, for when history has been corrected,
 * and taking the recap card off the dashboard.
 *
 * Dismissing touches the card only: the recap is kept and stays readable
 * from Progress, so it is tidying rather than deleting.
 */
export async function POST(request: Request) {
  const parsed = postSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return fail(parsed.error.issues[0].message, 422);

  return handler(async () => {
    const ctx = await getContext();
    const week = weekStartFor(parsed.data.weekStart);
    if (parsed.data.action === 'dismiss') {
      await dismissRecap(ctx.user.id, week);
    } else {
      await saveRecap(ctx, week);
    }
    return { ok: true };
  });
}
