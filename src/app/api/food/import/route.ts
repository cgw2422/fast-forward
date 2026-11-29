import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getContext } from '@/lib/context';
import { syncAutoVotesQuietly } from '@/lib/habit-sync';
import { handler, fail } from '@/lib/api';
import { logTimeline } from '@/lib/timeline';
import { dayKey } from '@/lib/dates';
import { scale, pickNutrition } from '@/lib/food';
import { NUTRIENT_KEYS } from '@/lib/nutrients';
import { evaluateParticipation } from '@/lib/achievements';

/**
 * Logs several foods in one go — what the label scanner and the text importer
 * both call once the person has confirmed what they are saving.
 *
 * Nothing is inferred here. The client sends exactly the values shown on the
 * confirmation screen, and anything the person removed never arrives.
 */

const optionalNumber = z.number().nonnegative().max(100000).nullable().optional();
const nutrientFields = Object.fromEntries(
  NUTRIENT_KEYS.filter((key) => key !== 'calories').map((key) => [key, optionalNumber])
) as Record<string, typeof optionalNumber>;

const foodSchema = z.object({
  name: z.string().min(1).max(120),
  brand: z.string().max(80).nullable().optional(),
  servingSize: z.string().max(60).nullable().optional(),
  calories: z.number().nonnegative().max(20000),
  ...nutrientFields,
  servings: z.number().positive().max(100).default(1),
  slot: z.enum(['BREAKFAST', 'LUNCH', 'DINNER', 'SNACK']).default('SNACK'),
});

const schema = z.object({
  foods: z.array(foodSchema).min(1).max(40),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  /** Keep the foods in the personal library for next time. */
  saveToLibrary: z.boolean().default(true),
  /** Where these came from. Used only for the timeline entry's wording. */
  source: z.enum(['scan', 'paste', 'manual']).default('manual'),
});

const SOURCE_LABEL: Record<string, string> = {
  scan: 'Scanned',
  paste: 'Imported',
  manual: 'Logged',
};

export async function POST(request: Request) {
  const parsed = schema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return fail(parsed.error.issues[0].message, 422);

  return handler(async () => {
    const ctx = await getContext();
    const input = parsed.data;
    const date = input.date
      ? new Date(`${input.date}T00:00:00.000Z`)
      : dayKey(new Date(), ctx.timezone);

    let totalCalories = 0;
    const entryIds: string[] = [];

    for (const food of input.foods) {
      const perServing = pickNutrition(food);
      const nutrition = scale(perServing, food.servings);
      totalCalories += nutrition.calories;

      let foodId: string | null = null;
      if (input.saveToLibrary) {
        const name = food.name.trim();
        const brand = food.brand ?? null;
        const existing = await prisma.foodItem.findFirst({
          where: { userId: ctx.user.id, name, brand, archived: false },
        });
        // An existing item keeps its own numbers: an import must not quietly
        // rewrite a food the person has already corrected by hand.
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
                servingSize: food.servingSize ?? null,
                ...perServing,
                useCount: 1,
                lastUsedAt: new Date(),
              },
            });
        foodId = saved.id;
      }

      const entry = await prisma.foodLogEntry.create({
        data: {
          userId: ctx.user.id,
          foodId,
          name: food.name.trim(),
          brand: food.brand ?? null,
          slot: food.slot,
          servings: food.servings,
          ...nutrition,
          date,
        },
      });
      entryIds.push(entry.id);
    }

    await logTimeline({
      userId: ctx.user.id,
      type: 'FOOD',
      occurredAt: new Date(),
      title:
        input.foods.length === 1
          ? input.foods[0].name
          : `${SOURCE_LABEL[input.source]} ${input.foods.length} foods`,
      detail: `${Math.round(totalCalories)} cal`,
      refId: entryIds[0],
    });

    await syncAutoVotesQuietly({
      userId: ctx.user.id,
      timezone: ctx.timezone,
      source: 'FOOD',
      when: date,
    });

    const achievement = await evaluateParticipation(ctx.user.id);
    return { ok: true, count: entryIds.length, calories: Math.round(totalCalories), achievement };
  });
}
