import { prisma } from '@/lib/prisma';
import { getParticipantContext, moduleOn } from '@/lib/context';
import { dayKey, formatDate, formatTime } from '@/lib/dates';
import { getCalorieGoal, sumNutrition } from '@/lib/food';
import { PageHeader } from '@/components/PageHeader';
import { FoodDayView } from '@/components/food/FoodDayView';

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

  const [entries, goal, recent, favorites] = await Promise.all([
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
  ]);

  const totals = sumNutrition(entries);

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
    </>
  );
}
