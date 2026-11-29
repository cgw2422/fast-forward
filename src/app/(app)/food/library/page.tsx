import { prisma } from '@/lib/prisma';
import { getParticipantContext } from '@/lib/context';
import { PageHeader } from '@/components/PageHeader';
import { FoodLibraryView } from '@/components/food/FoodLibraryView';
import { recipePerServing } from '@/lib/food';
import type { Nutrition } from '@/lib/food';

export const dynamic = 'force-dynamic';

export default async function FoodLibraryPage() {
  const ctx = await getParticipantContext();

  const [foods, meals, recipes] = await Promise.all([
    prisma.foodItem.findMany({
      where: { userId: ctx.user.id, archived: false },
      orderBy: [{ isFavorite: 'desc' }, { useCount: 'desc' }, { name: 'asc' }],
      take: 300,
    }),
    prisma.savedMeal.findMany({
      where: { userId: ctx.user.id },
      include: { items: { include: { food: true } } },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.recipe.findMany({
      where: { userId: ctx.user.id },
      include: { ingredients: { include: { food: true } } },
      orderBy: { createdAt: 'desc' },
    }),
  ]);

  return (
    <>
      <PageHeader title="Food Library" subtitle="Your saved foods, meals and recipes." backHref="/food" />
      <FoodLibraryView
        foods={foods.map((f) => ({
          id: f.id,
          name: f.name,
          brand: f.brand,
          calories: Math.round(f.calories),
          servingSize: f.servingSize,
          protein: f.protein,
          carbs: f.carbs,
          fat: f.fat,
          fiber: f.fiber,
          sodium: f.sodium,
          isFavorite: f.isFavorite,
          useCount: f.useCount,
        }))}
        meals={meals.map((m) => ({
          id: m.id,
          name: m.name,
          itemCount: m.items.length,
          calories: Math.round(m.items.reduce((s, i) => s + i.food.calories * i.servings, 0)),
          items: m.items.map((i) => ({ foodId: i.foodId, name: i.food.name, servings: i.servings })),
        }))}
        recipes={recipes.map((r) => {
          const per = recipePerServing(
            r.ingredients.map((i) => ({ servings: i.servings, food: i.food as unknown as Nutrition })),
            r.servings
          );
          return {
            id: r.id,
            name: r.name,
            servings: r.servings,
            caloriesPerServing: Math.round(per.calories),
            ingredients: r.ingredients.map((i) => ({
              foodId: i.foodId,
              name: i.food.name,
              servings: i.servings,
            })),
          };
        })}
      />
    </>
  );
}
