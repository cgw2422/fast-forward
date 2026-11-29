import 'server-only';
import { redirect } from 'next/navigation';
import { prisma } from './prisma';
import { getSessionUser } from './auth';
import { type SessionUser } from './auth';
import { requireOwnerUser } from './authz';
import type { TrackingModule, UserPreference } from '@prisma/client';

/**
 * Every tracking module, in the groups the setup wizard presents them in.
 * `enabled` is only the starting point for a brand-new account — once someone
 * has chosen in the wizard or in Settings, their choice is what counts.
 *
 * Nothing here is mandatory. A person who turns everything off still has a
 * working account; they just have very little to look at.
 */
export const DEFAULT_MODULES: {
  module: TrackingModule;
  enabled: boolean;
  label: string;
  group: string;
  hint?: string;
}[] = [
  // --- Nutrition
  { module: 'CALORIES', enabled: true, label: 'Calories & food', group: 'Nutrition', hint: 'Log what you eat' },
  { module: 'PROTEIN', enabled: true, label: 'Protein', group: 'Nutrition', hint: 'Track grams per day' },
  { module: 'CARBS', enabled: false, label: 'Carbohydrates', group: 'Nutrition' },
  { module: 'FAT', enabled: false, label: 'Fat', group: 'Nutrition' },
  { module: 'FIBER', enabled: false, label: 'Fiber', group: 'Nutrition' },
  { module: 'SODIUM', enabled: false, label: 'Sodium', group: 'Nutrition' },
  { module: 'WATER', enabled: true, label: 'Water', group: 'Nutrition', hint: 'Hydration Station' },
  { module: 'ELECTROLYTES', enabled: false, label: 'Electrolytes', group: 'Nutrition' },
  { module: 'FASTING', enabled: false, label: 'Fasting log', group: 'Nutrition', hint: 'Entirely optional' },
  { module: 'POP_PACT', enabled: true, label: 'My Pacts', group: 'Personal development', hint: 'Beat a habit, one day at a time' },

  // --- Body progress
  { module: 'WEIGHT', enabled: true, label: 'Weight', group: 'Body progress' },
  { module: 'PHOTOS', enabled: true, label: 'Progress photos', group: 'Body progress', hint: 'Private by default' },
  { module: 'MEASUREMENTS', enabled: false, label: 'Body measurements', group: 'Body progress' },

  // --- Fitness and activity
  { module: 'WALKING', enabled: true, label: 'Walking', group: 'Fitness & activity' },
  { module: 'STEPS', enabled: true, label: 'Daily steps', group: 'Fitness & activity' },
  { module: 'RUCKING', enabled: false, label: 'Rucking', group: 'Fitness & activity', hint: 'Walking with a weighted pack' },
  { module: 'WORKOUTS', enabled: true, label: 'Workouts', group: 'Fitness & activity' },

  // --- Health and wellness
  { module: 'BLOOD_PRESSURE', enabled: false, label: 'Blood pressure', group: 'Health & wellness' },
  { module: 'RESTING_HEART_RATE', enabled: false, label: 'Resting heart rate', group: 'Health & wellness' },
  { module: 'BLOOD_GLUCOSE', enabled: false, label: 'Blood glucose', group: 'Health & wellness' },
  { module: 'KETONES', enabled: false, label: 'Ketones', group: 'Health & wellness' },
  { module: 'SLEEP', enabled: false, label: 'Sleep', group: 'Health & wellness' },
  { module: 'MOOD', enabled: true, label: 'Mood', group: 'Health & wellness' },
  { module: 'ENERGY', enabled: true, label: 'Energy', group: 'Health & wellness' },
  { module: 'DAILY_CHECKIN', enabled: true, label: 'Daily check-ins', group: 'Health & wellness' },
  { module: 'JOURNALING', enabled: false, label: 'Journaling', group: 'Health & wellness', hint: 'Never shared with anyone' },

  // --- Personal development
  { module: 'HABITS', enabled: true, label: 'Custom habits', group: 'Personal development', hint: 'Tiny Wins' },
  { module: 'PRAYER', enabled: false, label: 'Prayer', group: 'Personal development' },
  { module: 'BIBLE_READING', enabled: false, label: 'Bible reading', group: 'Personal development' },
];

export const MODULE_GROUPS = [
  'Nutrition',
  'Body progress',
  'Fitness & activity',
  'Health & wellness',
  'Personal development',
] as const;

export type AppContext = {
  user: SessionUser;
  prefs: UserPreference;
  modules: Set<TrackingModule>;
  timezone: string;
};

/**
 * Every owner page and every health mutation starts here. It requires an OWNER
 * account, which is what makes viewer accounts read-only across the whole API
 * without each route repeating the check. Family-facing reads use
 * `requireViewAccess` in authz.ts instead.
 *
 * Creates preference + module rows lazily so a user created by any path
 * (signup, seed, invite) is always whole.
 */
export async function getContext(): Promise<AppContext> {
  const user = await requireOwnerUser();
  return buildContext(user);
}

/**
 * The same context for a named account, with no session involved.
 *
 * Only for work the server does on someone's behalf — the weekly recap
 * builder and the reminder scheduler. It does no authorisation of its own,
 * so nothing that serves a request may call it.
 */
export async function getContextFor(userId: string): Promise<AppContext> {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  return buildContext(user as unknown as SessionUser);
}

async function buildContext(user: SessionUser): Promise<AppContext> {
  let prefs = await prisma.userPreference.findUnique({ where: { userId: user.id } });
  if (!prefs) {
    prefs = await prisma.userPreference.create({ data: { userId: user.id } });
  }

  let settings = await prisma.moduleSetting.findMany({ where: { userId: user.id } });

  // Backfill any module the account is missing, not just the first-run case:
  // an account created before a module existed would otherwise never see it,
  // and the module would silently stay off with no row to switch on.
  const known = new Set(settings.map((s) => s.module));
  const missing = DEFAULT_MODULES.map((m, i) => ({ ...m, sortOrder: i })).filter(
    (m) => !known.has(m.module)
  );
  if (missing.length > 0) {
    await prisma.moduleSetting.createMany({
      data: missing.map((m) => ({
        userId: user.id,
        module: m.module,
        enabled: m.enabled,
        sortOrder: m.sortOrder,
      })),
      skipDuplicates: true,
    });
    settings = await prisma.moduleSetting.findMany({ where: { userId: user.id } });
  }

  return {
    user,
    prefs,
    timezone: user.timezone,
    modules: new Set(settings.filter((s) => s.enabled).map((s) => s.module)),
  };
}

export function moduleOn(ctx: AppContext, module: TrackingModule): boolean {
  return ctx.modules.has(module);
}

/**
 * Page-level variant of `getContext`. APIs must answer a supporter with 403,
 * but a supporter who lands on a tracking page by typing a URL or following an
 * old bookmark should simply be sent to their own surface.
 */
export async function getParticipantContext(): Promise<AppContext> {
  const user = await getSessionUser();
  if (!user) redirect('/login');
  if (!user.isParticipant) redirect('/people');
  return getContext();
}
