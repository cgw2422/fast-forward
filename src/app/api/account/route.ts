import { z } from 'zod';
import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/prisma';
import { requireUser } from '@/lib/auth';
import { handler, fail } from '@/lib/api';
import { ForbiddenError } from '@/lib/authz';
import { storage } from '@/lib/storage';
import { rateLimit, clientKey } from '@/lib/rate-limit';

const schema = z.object({
  action: z.literal('delete'),
  /** Typed confirmation, so a stray request can never destroy an account. */
  confirm: z.literal('DELETE MY ACCOUNT'),
  password: z.string().min(1),
});

/**
 * Permanent account deletion. Everything cascades from the User row, so the
 * only thing that needs doing by hand is the stored photo bytes, which live
 * outside the database.
 */
export async function POST(request: Request) {
  const limited = rateLimit(clientKey(request, 'account-delete'), 5, 3600);
  if (!limited.allowed) return fail('Too many attempts. Try again later.', 429);

  const parsed = schema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return fail('Type the confirmation exactly, and your password.', 422);

  return handler(async () => {
    const user = await requireUser();
    const record = await prisma.user.findUnique({ where: { id: user.id } });
    if (!record) throw new ForbiddenError('Account not found');

    const ok = await bcrypt.compare(parsed.data.password, record.passwordHash);
    if (!ok) throw new ForbiddenError('That password is not right');

    if (record.isAdmin) {
      const otherAdmins = await prisma.user.count({
        where: { isAdmin: true, isActive: true, id: { not: user.id } },
      });
      if (otherAdmins === 0) {
        throw new ForbiddenError(
          'You are the only administrator. Make someone else an administrator first.'
        );
      }
    }

    const photos = await prisma.progressPhoto.findMany({
      where: { userId: user.id },
      select: { storageKey: true },
    });

    await prisma.user.delete({ where: { id: user.id } });

    // After the row is gone: a failure here leaves orphaned bytes, which is
    // recoverable, whereas deleting first could orphan the records instead.
    const driver = storage();
    for (const photo of photos) {
      await driver.delete(photo.storageKey).catch(() => undefined);
    }

    return { ok: true };
  });
}
