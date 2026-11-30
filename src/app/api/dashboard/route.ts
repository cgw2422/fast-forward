import { z } from 'zod';
import { getContext } from '@/lib/context';
import { handler, fail } from '@/lib/api';
import { saveDashboardLayout } from '@/lib/dashboard';

const schema = z.object({
  cards: z
    .array(
      z.object({
        key: z.string().min(1).max(40),
        visible: z.boolean(),
        pinned: z.boolean().optional(),
        collapsed: z.boolean().optional(),
        inMore: z.boolean().optional(),
      })
    )
    .min(1)
    .max(40),
});

export async function PUT(request: Request) {
  const parsed = schema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return fail(parsed.error.issues[0].message, 422);

  return handler(async () => {
    const ctx = await getContext();
    await saveDashboardLayout(ctx.user.id, parsed.data.cards);
    return { ok: true };
  });
}
