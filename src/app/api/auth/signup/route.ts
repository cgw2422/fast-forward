import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { createSession, hashPassword, setSessionCookie } from '@/lib/auth';
import { handler, fail } from '@/lib/api';
import { getOrCreatePact } from '@/lib/poppact';
import { seedNewUserDefaults } from '@/lib/onboarding';
import { acceptInvitation, peekInvitation } from '@/lib/invitations';
import { rateLimit, clientKey } from '@/lib/rate-limit';

const schema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  name: z.string().min(1, 'Tell us your name'),
  timezone: z.string().optional(),
  inviteCode: z.string().min(1).max(64),
});

export async function POST(request: Request) {
  // Registration is invitation-only, but the endpoint is still public, so it
  // is rate limited against code-guessing.
  const limit = rateLimit(clientKey(request, 'signup'), 10, 600);
  if (!limit.allowed) return fail('Too many attempts. Try again shortly.', 429);

  const body = await request.json().catch(() => ({}));
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return fail(
      parsed.error.issues[0].path.includes('inviteCode')
        ? 'An invitation is required to create an account.'
        : parsed.error.issues[0].message,
      422
    );
  }

  const { email, password, name, timezone, inviteCode } = parsed.data;
  const normalizedEmail = email.trim().toLowerCase();

  return handler(async () => {
    const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (existing) throw new Error('An account with that email already exists');

    // Capability comes from the invitation kind, not from a permanent account
    // type, so a supporter can become a participant later.
    const preview = await peekInvitation(inviteCode);
    if (!preview) throw new Error('That invitation is invalid, expired, or already used');
    if (preview.forExistingUser) {
      throw new Error('That invitation is for an existing account — sign in and accept it there');
    }

    const user = await prisma.user.create({
      data: {
        email: normalizedEmail,
        name: name.trim(),
        passwordHash: await hashPassword(password),
        timezone: timezone || 'America/Chicago',
        accountType: preview.kind === 'PARTICIPANT' ? 'OWNER' : 'VIEWER',
        isParticipant: preview.kind === 'PARTICIPANT',
      },
    });

    const accepted = await acceptInvitation(inviteCode, user.id);
    if (!accepted.ok) {
      // Don't leave a stranded account behind a code that lost its race.
      await prisma.user.delete({ where: { id: user.id } });
      throw new Error('That invitation is invalid, expired, or already used');
    }

    if (preview.kind === 'PARTICIPANT') {
      await seedNewUserDefaults(user.id);
      await getOrCreatePact(user.id);
    }

    const jwt = await createSession(user.id, request.headers.get('user-agent') ?? undefined);
    await setSessionCookie(jwt);
    return { ok: true };
  });
}
