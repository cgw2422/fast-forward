import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getContext } from '@/lib/context';
import { handler, fail } from '@/lib/api';
import { NotFoundError } from '@/lib/authz';

const schema = z.object({
  id: z.string().optional(),
  name: z.string().min(1).max(100),
  slot: z.enum(['BREAKFAST', 'LUNCH', 'DINNER', 'SNACK']).nullable().optional(),
  notes: z.string().max(500).nullable().optional(),
  items: z.array(z.object({ foodId: z.string(), servings: z.number().positive().max(100) })).min(1),
});

export async function POST(request: Request) {
  const parsed = schema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return fail(parsed.error.issues[0].message, 422);

  return handler(async () => {
    const ctx = await getContext();
    const { id, name, slot, notes, items } = parsed.data;

    // Every referenced food must belong to the caller.
    const owned = await prisma.foodItem.count({
      where: { id: { in: items.map((i) => i.foodId) }, userId: ctx.user.id },
    });
    if (owned !== new Set(items.map((i) => i.foodId)).size) throw new NotFoundError();

    if (id) {
      const existing = await prisma.savedMeal.findFirst({ where: { id, userId: ctx.user.id } });
      if (!existing) throw new NotFoundError();
      await prisma.$transaction([
        prisma.savedMealItem.deleteMany({ where: { mealId: id } }),
        prisma.savedMeal.update({ where: { id }, data: { name, slot: slot ?? null, notes: notes ?? null } }),
        prisma.savedMealItem.createMany({
          data: items.map((i) => ({ mealId: id, foodId: i.foodId, servings: i.servings })),
        }),
      ]);
      return { ok: true, id };
    }

    const meal = await prisma.savedMeal.create({
      data: {
        userId: ctx.user.id,
        name,
        slot: slot ?? null,
        notes: notes ?? null,
        items: { create: items.map((i) => ({ foodId: i.foodId, servings: i.servings })) },
      },
    });
    return { ok: true, id: meal.id };
  });
}

export async function DELETE(request: Request) {
  const id = new URL(request.url).searchParams.get('id');
  if (!id) return fail('Missing id');
  return handler(async () => {
    const ctx = await getContext();
    const deleted = await prisma.savedMeal.deleteMany({ where: { id, userId: ctx.user.id } });
    if (deleted.count === 0) throw new NotFoundError();
    return { ok: true };
  });
}
