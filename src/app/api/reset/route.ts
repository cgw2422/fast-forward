import { z } from 'zod';
import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/prisma';
import { requireUser } from '@/lib/auth';
import { handler, fail } from '@/lib/api';
import { ForbiddenError } from '@/lib/authz';
import { resetPersonalData } from '@/lib/reset';
import { rateLimit, clientKey } from '@/lib/rate-limit';

const schema = z.object({
  /** Typed exactly, so a stray request can never wipe anyone's history. */
  confirm: z.literal('RESET'),
  password: z.string().min(1),
  /** Staying in a challenge is the default; leaving is an explicit choice. */
  leaveChallenges: z.boolean().default(false),
});

/**
 * Resets the caller's own tracking data. There is no parameter for whose data
 * to reset and no administrator equivalent: the only account this endpoint can
 * ever affect is the one making the request.
 */
export async function POST(request: Request) {
  const limited = rateLimit(clientKey(request, 'reset-data'), 10, 3600);
  if (!limited.allowed) return fail('Too many attempts. Try again later.', 429);

  const parsed = schema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return fail('Type RESET to confirm, and enter your password.', 422);

  return handler(async () => {
    const user = await requireUser();
    const record = await prisma.user.findUnique({ where: { id: user.id } });
    if (!record) throw new ForbiddenError('Account not found');

    // Reauthentication: knowing the session is not enough for something this
    // final, so the password is checked again here.
    const ok = await bcrypt.compare(parsed.data.password, record.passwordHash);
    if (!ok) throw new ForbiddenError('That password is not right');

    const summary = await resetPersonalData(user.id, {
      leaveChallenges: parsed.data.leaveChallenges,
    });

    return { ok: true, summary };
  });
}
