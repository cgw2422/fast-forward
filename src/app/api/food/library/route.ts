import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getContext } from '@/lib/context';
import { handler, fail } from '@/lib/api';
import { NotFoundError } from '@/lib/authz';

export const dynamic = 'force-dynamic';

/** Search / recent / frequent / favourites over the personal food library. */
export async function GET(request: Request) {
  return handler(async () => {
    const ctx = await getContext();
    const url = new URL(request.url);
    const query = (url.searchParams.get('q') ?? '').trim();
    const mode = url.searchParams.get('mode') ?? 'recent';

    const where = {
      userId: ctx.user.id,
      archived: false,
      ...(query ? { name: { contains: query, mode: 'insensitive' as const } } : {}),
      ...(mode === 'favorites' ? { isFavorite: true } : {}),
    };

    const orderBy =
      mode === 'frequent'
        ? [{ useCount: 'desc' as const }, { name: 'asc' as const }]
        : mode === 'name' || query
          ? [{ name: 'asc' as const }]
          : [{ lastUsedAt: 'desc' as const }, { createdAt: 'desc' as const }];

    const items = await prisma.foodItem.findMany({ where, orderBy, take: 60 });
    return { items };
  });
}

const upsertSchema = z.object({
  id: z.string().optional(),
  name: z.string().min(1).max(120),
  brand: z.string().max(80).nullable().optional(),
  calories: z.number().nonnegative().max(20000),
  servingSize: z.string().max(60).nullable().optional(),
  protein: z.number().nonnegative().nullable().optional(),
  carbs: z.number().nonnegative().nullable().optional(),
  fat: z.number().nonnegative().nullable().optional(),
  fiber: z.number().nonnegative().nullable().optional(),
  sodium: z.number().nonnegative().nullable().optional(),
  isFavorite: z.boolean().optional(),
});

export async function POST(request: Request) {
  const parsed = upsertSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return fail(parsed.error.issues[0].message, 422);

  return handler(async () => {
    const ctx = await getContext();
    const { id, ...fields } = parsed.data;

    if (id) {
      const existing = await prisma.foodItem.findFirst({ where: { id, userId: ctx.user.id } });
      if (!existing) throw new NotFoundError();
      await prisma.foodItem.update({ where: { id }, data: fields });
      return { ok: true, id };
    }

    const created = await prisma.foodItem.create({ data: { userId: ctx.user.id, ...fields } });
    return { ok: true, id: created.id };
  });
}

const actionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('favorite'), id: z.string(), isFavorite: z.boolean() }),
  z.object({ action: z.literal('archive'), id: z.string() }),
  z.object({ action: z.literal('share'), id: z.string(), toUserId: z.string() }),
]);

export async function PATCH(request: Request) {
  const parsed = actionSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return fail(parsed.error.issues[0].message, 422);

  return handler(async () => {
    const ctx = await getContext();
    const input = parsed.data;
    const food = await prisma.foodItem.findFirst({ where: { id: input.id, userId: ctx.user.id } });
    if (!food) throw new NotFoundError();

    if (input.action === 'favorite') {
      await prisma.foodItem.update({ where: { id: food.id }, data: { isFavorite: input.isFavorite } });
      return { ok: true };
    }

    if (input.action === 'archive') {
      await prisma.foodItem.update({ where: { id: food.id }, data: { archived: true } });
      return { ok: true };
    }

    // Sharing copies the food into the recipient's own library rather than
    // granting cross-account access to a row.
    const connected = await prisma.familyRelationship.findFirst({
      where: {
        enabled: true,
        OR: [
          { ownerId: ctx.user.id, viewerId: input.toUserId },
          { ownerId: input.toUserId, viewerId: ctx.user.id },
        ],
      },
    });
    if (!connected) throw new NotFoundError();

    await prisma.foodItem.create({
      data: {
        userId: input.toUserId,
        name: food.name,
        brand: food.brand,
        calories: food.calories,
        servingSize: food.servingSize,
        protein: food.protein,
        carbs: food.carbs,
        fat: food.fat,
        fiber: food.fiber,
        sodium: food.sodium,
        sharedFromId: food.id,
      },
    });
    return { ok: true };
  });
}
