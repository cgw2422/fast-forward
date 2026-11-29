import { z } from 'zod';
import { hashPassword } from '@/lib/auth';
import { consumePasswordReset } from '@/lib/invitations';
import { handler, fail } from '@/lib/api';
import { rateLimit, clientKey } from '@/lib/rate-limit';

const schema = z.object({
  token: z.string().min(10).max(200),
  password: z.string().min(8, 'Password must be at least 8 characters'),
});

export async function POST(request: Request) {
  const limit = rateLimit(clientKey(request, 'reset'), 10, 600);
  if (!limit.allowed) return fail('Too many attempts. Try again shortly.', 429);

  const parsed = schema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return fail(parsed.error.issues[0].message, 422);

  return handler(async () => {
    const ok = await consumePasswordReset(parsed.data.token, await hashPassword(parsed.data.password));
    if (!ok) throw new Error('That reset link is invalid, expired, or already used');
    return { ok: true };
  });
}
