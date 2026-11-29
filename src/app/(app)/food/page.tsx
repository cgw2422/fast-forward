import { prisma } from '@/lib/prisma';
import { getParticipantContext, moduleOn } from '@/lib/context';
import { dayKey, formatDate, formatTime } from '@/lib/dates';
import { getCalorieGoal, sumNutrition } from '@/lib/food';
import { PageHeader } from '@/components/PageHeader';
import { FoodDayView } from '@/components/food/FoodDayView';
import { TrackerAnalytics } from '@/components/charts/TrackerAnalytics';
import { foodSeries } from '@/lib/tracker-series';
import { sanitiseTracked } from '@/lib/nutrients';
import { NutrientHistory } from '@/components/food/NutrientHistory';
import { recipePerServing, pickNutrition, scale } from '@/lib/food';

export const dynamic = 'force-dynamic';

export default async function FoodPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  const ctx = await getParticipantContext();
  const { date: requested } = await searchParams;

  const anchor = requested ? new Date(`${requested}T12:00:00.000Z`) : new Date();
  const day = requested ? new Date(`${requested}T00:00:00.000Z`) : dayKey(anchor, ctx.timezone);
  const dayString = day.toISOString().slice(0, 10);
  const todayString = dayKey(new Date(), ctx.timezone).toISOString().slice(0, 10);

  const [entries, goal, recent, favorites, history, meals, recipes] = await Promise.all([
    prisma.foodLogEntry.findMany({
      where: { userId: ctx.user.id, date: day },
      orderBy: { loggedAt: 'asc' },
    }),
    getCalorieGoal(ctx.user.id),
    prisma.foodItem.findMany({
      where: { userId: ctx.user.id, archived: false },
      orderBy: [{ lastUsedAt: 'desc' }, { createdAt: 'desc' }],
      take: 12,
    }),
    prisma.foodItem.findMany({
      where: { userId: ctx.user.id, archived: false, isFavorite: true },
      orderBy: { name: 'asc' },
      take: 12,
    }),
    foodSeries(ctx, 90),
    prisma.savedMeal.findMany({
      where: { userId: ctx.user.id },
      include: { items: { include: { food: true } } },
      orderBy: { createdAt: 'desc' },
      take: 8,
    }),
    prisma.recipe.findMany({
      where: { userId: ctx.user.id },
      include: { ingredients: { include: { food: true } } },
      orderBy: { createdAt: 'desc' },
      take: 8,
    }),
  ]);

  // Saved meals and recipes are one tap each; the calorie figure shown is the
  // same arithmetic the logging endpoint will do.
  const bundles = [
    ...meals.map((meal) => ({
      id: meal.id,
      kind: 'meal' as const,
      name: meal.name,
      detail: `${meal.items.length} item${meal.items.length === 1 ? '' : 's'}`,
      calories: Math.round(
        sumNutrition(meal.items.map((item) => scale(pickNutrition(item.food), item.servings))).calories
      ),
    })),
    ...recipes.map((recipe) => ({
      id: recipe.id,
      kind: 'recipe' as const,
      name: recipe.name,
      detail: `recipe · ${recipe.ingredients.length} ingredient${recipe.ingredients.length === 1 ? '' : 's'}`,
      calories: Math.round(
        recipePerServing(
          recipe.ingredients.map((item) => ({ servings: item.servings, food: pickNutrition(item.food) })),
          recipe.servings
        ).calories
      ),
    })),
  ];

  const totals = sumNutrition(entries);
  const showProtein = moduleOn(ctx, 'PROTEIN');
  const tracked = sanitiseTracked(ctx.prefs.trackedNutrients);
  // Calories and protein have their own charts; the picker covers the rest.
  const otherTracked = tracked.filter((key) => key !== 'calories' && key !== 'protein');

  return (
    <>
      <PageHeader
        title="Food"
        subtitle={formatDate(day, 'UTC', 'EEEE, MMM d')}
        backHref="/today"
      />
      <FoodDayView
        macros={{
          protein: moduleOn(ctx, 'PROTEIN'),
          carbs: moduleOn(ctx, 'CARBS'),
          fat: moduleOn(ctx, 'FAT'),
          fiber: moduleOn(ctx, 'FIBER'),
          sodium: moduleOn(ctx, 'SODIUM'),
        }}
        date={dayString}
        isToday={dayString === todayString}
        tracked={tracked}
        bundles={bundles}
        goal={goal}
        totals={totals}
        entries={entries.map((e) => ({
          id: e.id,
          name: e.name,
          brand: e.brand,
          slot: e.slot,
          servings: e.servings,
          calories: Math.round(e.calories),
          protein: e.protein,
          time: formatTime(e.loggedAt, ctx.timezone, ctx.prefs.use24Hour),
        }))}
        quickFoods={[...favorites, ...recent]
          .filter((f, i, all) => all.findIndex((x) => x.id === f.id) === i)
          .slice(0, 12)
          .map((f) => ({
            id: f.id,
            name: f.name,
            brand: f.brand,
            calories: Math.round(f.calories),
            servingSize: f.servingSize,
            isFavorite: f.isFavorite,
          }))}
      />

      <div className="mt-3 space-y-3">
        <TrackerAnalytics
          title="Calorie history"
          days={history.byNutrient.calories}
          goal={goal.calories}
          unit="cal"
          category="calories"
          name="Calories"
          // Staying under the target is not scored here: the chart marks the
          // goal line and leaves the judgement to the person.
          overIsNeutral
          emptyMessage="No food logged in this range yet. Log a day and the chart fills in."
        />
        {showProtein ? (
          <TrackerAnalytics
            title="Protein history"
            days={history.byNutrient.protein}
            goal={goal.protein}
            unit="g"
            category="protein"
            name="Protein"
            emptyMessage="No protein recorded in this range. Add protein to a food item and it charts here."
          />
        ) : null}
        {otherTracked.length > 0 ? (
          <NutrientHistory
            series={history.byNutrient}
            options={otherTracked}
            goals={{}}
          />
        ) : null}
      </div>
    </>
  );
}
