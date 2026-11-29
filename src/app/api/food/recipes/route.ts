import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getContext } from '@/lib/context';
import { handler, fail } from '@/lib/api';
import { NotFoundError } from '@/lib/authz';

const schema = z.object({
  id: z.string().optional(),
  name: z.string().min(1).max(100),
  description: z.string().max(500).nullable().optional(),
  servings: z.number().positive().max(100).default(1),
  ingredients: z.array(z.object({ foodId: z.string(), servings: z.number().positive().max(100) })).min(1),
});

export async function POST(request: Request) {
  const parsed = schema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return fail(parsed.error.issues[0].message, 422);

  return handler(async () => {
    const ctx = await getContext();
    const { id, name, description, servings, ingredients } = parsed.data;

    const owned = await prisma.foodItem.count({
      where: { id: { in: ingredients.map((i) => i.foodId) }, userId: ctx.user.id },
    });
    if (owned !== new Set(ingredients.map((i) => i.foodId)).size) throw new NotFoundError();

    if (id) {
      const existing = await prisma.recipe.findFirst({ where: { id, userId: ctx.user.id } });
      if (!existing) throw new NotFoundError();
      await prisma.$transaction([
        prisma.recipeIngredient.deleteMany({ where: { recipeId: id } }),
        prisma.recipe.update({
          where: { id },
          data: { name, description: description ?? null, servings },
        }),
        prisma.recipeIngredient.createMany({
          data: ingredients.map((i) => ({ recipeId: id, foodId: i.foodId, servings: i.servings })),
        }),
      ]);
      return { ok: true, id };
    }

    const recipe = await prisma.recipe.create({
      data: {
        userId: ctx.user.id,
        name,
        description: description ?? null,
        servings,
        ingredients: { create: ingredients.map((i) => ({ foodId: i.foodId, servings: i.servings })) },
      },
    });
    return { ok: true, id: recipe.id };
  });
}

export async function DELETE(request: Request) {
  const id = new URL(request.url).searchParams.get('id');
  if (!id) return fail('Missing id');
  return handler(async () => {
    const ctx = await getContext();
    const deleted = await prisma.recipe.deleteMany({ where: { id, userId: ctx.user.id } });
    if (deleted.count === 0) throw new NotFoundError();
    return { ok: true };
  });
}
