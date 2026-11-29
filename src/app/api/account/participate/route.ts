import { prisma } from '@/lib/prisma';
import { requireUser } from '@/lib/auth';
import { handler } from '@/lib/api';
import { seedNewUserDefaults } from '@/lib/onboarding';

/**
 * A supporter deciding to start tracking too.
 *
 * Participating and supporting are independent capabilities, so this flips one
 * flag and seeds the defaults a participant needs. Nothing is removed: every
 * relationship, every piece of encouragement sent or received, and every
 * permission they were granted stays exactly as it was.
 *
 * Idempotent — someone who already participates gets the same answer.
 */
export async function POST() {
  return handler(async () => {
    const user = await requireUser();

    if (user.isParticipant) return { ok: true, alreadyParticipating: true };

    await prisma.user.update({
      where: { id: user.id },
      data: { isParticipant: true },
    });
    // Preferences, notification settings, tracking modules and water presets.
    // Their own data starts empty; nothing is invented for them.
    await seedNewUserDefaults(user.id);

    return { ok: true, alreadyParticipating: false };
  });
}
