import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getContext } from '@/lib/context';
import { handler, fail } from '@/lib/api';
import { NotFoundError } from '@/lib/authz';
import { logTimeline, removeTimelineFor } from '@/lib/timeline';
import { dayKey } from '@/lib/dates';
import { scale, touchFood, recipePerServing, type Nutrition } from '@/lib/food';
import { evaluateParticipation } from '@/lib/achievements';

const slot = z.enum(['BREAKFAST', 'LUNCH', 'DINNER', 'SNACK']);
const optionalNumber = z.number().nonnegative().nullable().optional();

const createSchema = z.object({
  /** One of: an existing library item, a recipe, a saved meal, or ad-hoc values. */
  foodId: z.string().optional(),
  recipeId: z.string().optional(),
  mealId: z.string().optional(),

  name: z.string().min(1).max(120).optional(),
  brand: z.string().max(80).nullable().optional(),
  calories: z.number().nonnegative().max(20000).optional(),
  servingSize: z.string().max(60).nullable().optional(),
  protein: optionalNumber,
  carbs: optionalNumber,
  fat: optionalNumber,
  fiber: optionalNumber,
  sodium: optionalNumber,

  servings: z.number().positive().max(100).default(1),
  slot: slot.default('SNACK'),
  /** yyyy-MM-dd, so entries can be backdated. */
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  note: z.string().max(300).optional(),
  /** Save an ad-hoc food into the personal library for next time. */
  saveToLibrary: z.boolean().default(true),
});

export async function POST(request: Request) {
  const parsed = createSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return fail(parsed.error.issues[0].message, 422);

  return handler(async () => {
    const ctx = await getContext();
    const input = parsed.data;
    const date = input.date ? new Date(`${input.date}T00:00:00.000Z`) : dayKey(new Date(), ctx.timezone);

    /* ---- a saved meal expands into one entry per item ---- */
    if (input.mealId) {
      const meal = await prisma.savedMeal.findFirst({
        where: { id: input.mealId, userId: ctx.user.id },
        include: { items: { include: { food: true } } },
      });
      if (!meal) throw new NotFoundError();

      const created = await prisma.$transaction(
        meal.items.map((item) => {
          const n = scale(item.food as unknown as Nutrition, item.servings * input.servings);
          return prisma.foodLogEntry.create({
            data: {
              userId: ctx.user.id,
              foodId: item.foodId,
              name: item.food.name,
              brand: item.food.brand,
              slot: input.slot,
              servings: item.servings * input.servings,
              ...n,
              date,
            },
          });
        })
      );
      await Promise.all(meal.items.map((item) => touchFood(item.foodId)));
      await logTimeline({
        userId: ctx.user.id,
        type: 'FOOD',
        occurredAt: new Date(),
        title: meal.name,
        detail: `${Math.round(created.reduce((s, e) => s + e.calories, 0))} cal · ${meal.items.length} items`,
        refId: created[0]?.id ?? meal.id,
      });
      const achievement = await evaluateParticipation(ctx.user.id);
      return { ok: true, count: created.length, achievement };
    }

    /* ---- resolve nutrition from a library food, a recipe, or the body ---- */
    let name: string;
    let brand: string | null = null;
    let base: Nutrition;
    let foodId: string | null = null;
    let recipeId: string | null = null;

    if (input.foodId) {
      const food = await prisma.foodItem.findFirst({ where: { id: input.foodId, userId: ctx.user.id } });
      if (!food) throw new NotFoundError();
      name = food.name;
      brand = food.brand;
      base = food as unknown as Nutrition;
      foodId = food.id;
    } else if (input.recipeId) {
      const recipe = await prisma.recipe.findFirst({
        where: { id: input.recipeId, userId: ctx.user.id },
        include: { ingredients: { include: { food: true } } },
      });
      if (!recipe) throw new NotFoundError();
      name = recipe.name;
      base = recipePerServing(
        recipe.ingredients.map((i) => ({ servings: i.servings, food: i.food as unknown as Nutrition })),
        recipe.servings
      );
      recipeId = recipe.id;
    } else {
      if (!input.name || input.calories === undefined) {
        throw new Error('Enter a food name and calories');
      }
      name = input.name.trim();
      brand = input.brand ?? null;
      base = {
        calories: input.calories,
        protein: input.protein ?? null,
        carbs: input.carbs ?? null,
        fat: input.fat ?? null,
        fiber: input.fiber ?? null,
        sodium: input.sodium ?? null,
      };

      // Remember it so the same food is one tap next time.
      if (input.saveToLibrary) {
        const existing = await prisma.foodItem.findFirst({
          where: { userId: ctx.user.id, name, brand, archived: false },
        });
        const saved = existing
          ? await prisma.foodItem.update({
              where: { id: existing.id },
              data: { useCount: { increment: 1 }, lastUsedAt: new Date() },
            })
          : await prisma.foodItem.create({
              data: {
                userId: ctx.user.id,
                name,
                brand,
                servingSize: input.servingSize ?? null,
                ...base,
                useCount: 1,
                lastUsedAt: new Date(),
              },
            });
        foodId = saved.id;
      }
    }

    if (foodId && input.foodId) await touchFood(foodId);

    const nutrition = scale(base, input.servings);
    const entry = await prisma.foodLogEntry.create({
      data: {
        userId: ctx.user.id,
        foodId,
        recipeId,
        name,
        brand,
        slot: input.slot,
        servings: input.servings,
        ...nutrition,
        date,
        note: input.note ?? null,
      },
    });

    await logTimeline({
      userId: ctx.user.id,
      type: 'FOOD',
      occurredAt: new Date(),
      title: name,
      detail: `${Math.round(nutrition.calories)} cal`,
      refId: entry.id,
    });

    const achievement = await evaluateParticipation(ctx.user.id);
    return { ok: true, entryId: entry.id, calories: Math.round(nutrition.calories), achievement };
  });
}

const updateSchema = z.object({
  id: z.string(),
  servings: z.number().positive().max(100).optional(),
  slot: slot.optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  note: z.string().max(300).nullable().optional(),
});

export async function PATCH(request: Request) {
  const parsed = updateSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return fail(parsed.error.issues[0].message, 422);

  return handler(async () => {
    const ctx = await getContext();
    const { id, servings, slot: newSlot, date, note } = parsed.data;
    const entry = await prisma.foodLogEntry.findFirst({ where: { id, userId: ctx.user.id } });
    if (!entry) throw new NotFoundError();

    // Re-scale from the stored per-serving values rather than the library item,
    // so editing an old entry never picks up a later nutrition correction.
    let nutrition = {};
    if (servings !== undefined && entry.servings > 0) {
      const perServing: Nutrition = {
        calories: entry.calories / entry.servings,
        protein: entry.protein === null ? null : entry.protein / entry.servings,
        carbs: entry.carbs === null ? null : entry.carbs / entry.servings,
        fat: entry.fat === null ? null : entry.fat / entry.servings,
        fiber: entry.fiber === null ? null : entry.fiber / entry.servings,
        sodium: entry.sodium === null ? null : entry.sodium / entry.servings,
      };
      nutrition = { servings, ...scale(perServing, servings) };
    }

    await prisma.foodLogEntry.update({
      where: { id },
      data: {
        ...nutrition,
        slot: newSlot ?? undefined,
        date: date ? new Date(`${date}T00:00:00.000Z`) : undefined,
        note: note === undefined ? undefined : note,
      },
    });
    return { ok: true };
  });
}

export async function DELETE(request: Request) {
  const id = new URL(request.url).searchParams.get('id');
  if (!id) return fail('Missing id');
  return handler(async () => {
    const ctx = await getContext();
    const deleted = await prisma.foodLogEntry.deleteMany({ where: { id, userId: ctx.user.id } });
    if (deleted.count === 0) throw new NotFoundError();
    await removeTimelineFor('FOOD', id);
    return { ok: true };
  });
}

/** Copy an entire previous day, or one meal slot from it, onto another day. */
const copySchema = z.object({
  fromDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  toDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  slot: slot.optional(),
});

export async function PUT(request: Request) {
  const parsed = copySchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return fail(parsed.error.issues[0].message, 422);

  return handler(async () => {
    const ctx = await getContext();
    const { fromDate, toDate, slot: onlySlot } = parsed.data;

    const source = await prisma.foodLogEntry.findMany({
      where: {
        userId: ctx.user.id,
        date: new Date(`${fromDate}T00:00:00.000Z`),
        ...(onlySlot ? { slot: onlySlot } : {}),
      },
    });
    if (source.length === 0) throw new Error('Nothing logged on that day to copy');

    await prisma.foodLogEntry.createMany({
      data: source.map((e) => ({
        userId: ctx.user.id,
        foodId: e.foodId,
        recipeId: e.recipeId,
        name: e.name,
        brand: e.brand,
        slot: e.slot,
        servings: e.servings,
        calories: e.calories,
        protein: e.protein,
        carbs: e.carbs,
        fat: e.fat,
        fiber: e.fiber,
        sodium: e.sodium,
        date: new Date(`${toDate}T00:00:00.000Z`),
      })),
    });

    return { ok: true, copied: source.length };
  });
}
