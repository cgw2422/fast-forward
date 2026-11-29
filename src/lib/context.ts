import 'server-only';
import { redirect } from 'next/navigation';
import { prisma } from './prisma';
import { getSessionUser } from './auth';
import { type SessionUser } from './auth';
import { requireOwnerUser } from './authz';
import type { TrackingModule, UserPreference } from '@prisma/client';

export const DEFAULT_MODULES: { module: TrackingModule; enabled: boolean; label: string; group: string }[] = [
  { module: 'CALORIES', enabled: true, label: 'Food & calories', group: 'Core' },
  { module: 'FASTING', enabled: false, label: 'Fasting', group: 'Core' },
  { module: 'WATER', enabled: true, label: 'Water', group: 'Core' },
  { module: 'ELECTROLYTES', enabled: true, label: 'Electrolytes', group: 'Core' },
  { module: 'WEIGHT', enabled: true, label: 'Weight', group: 'Core' },
  { module: 'WALKING', enabled: true, label: 'Walking', group: 'Core' },
  { module: 'STEPS', enabled: true, label: 'Steps', group: 'Core' },
  { module: 'WORKOUTS', enabled: true, label: 'Workouts', group: 'Core' },
  { module: 'RUCKING', enabled: false, label: 'Rucking', group: 'Core' },
  { module: 'POP_PACT', enabled: true, label: 'Pop Pact', group: 'Core' },
  { module: 'HABITS', enabled: true, label: 'Tiny Wins', group: 'Core' },
  { module: 'DAILY_CHECKIN', enabled: true, label: 'Daily Check-In', group: 'Core' },
  { module: 'MEASUREMENTS', enabled: false, label: 'Body measurements', group: 'Optional' },
  { module: 'SLEEP', enabled: false, label: 'Sleep', group: 'Optional' },
  { module: 'BLOOD_PRESSURE', enabled: false, label: 'Blood pressure', group: 'Optional' },
  { module: 'BLOOD_GLUCOSE', enabled: false, label: 'Blood glucose', group: 'Optional' },
  { module: 'KETONES', enabled: false, label: 'Ketones', group: 'Optional' },
];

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
