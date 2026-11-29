import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { createSession, hashPassword, setSessionCookie } from '@/lib/auth';
import { handler, fail } from '@/lib/api';
import { seedNewUserDefaults } from '@/lib/onboarding';
import { acceptInvitation, peekInvitation } from '@/lib/invitations';
import { rateLimit, clientKey } from '@/lib/rate-limit';

const schema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  name: z.string().min(1, 'Tell us your name'),
  timezone: z.string().optional(),
  inviteCode: z.string().min(1).max(64).optional(),
});

/**
 * An account can be created without an invitation in exactly two cases: the
 * instance has no users at all (somebody has to be first, and they become the
 * administrator), or an administrator has deliberately opened registration.
 */
async function openSignupAllowed(): Promise<{ allowed: boolean; firstAccount: boolean }> {
  const users = await prisma.user.count();
  if (users === 0) return { allowed: true, firstAccount: true };
  const config = await prisma.appConfig.findUnique({ where: { key: 'open_registration' } });
  return { allowed: config?.value === 'true', firstAccount: false };
}

export async function POST(request: Request) {
  // Registration is invitation-only, but the endpoint is still public, so it
  // is rate limited against code-guessing.
  const limit = rateLimit(clientKey(request, 'signup'), 10, 600);
  if (!limit.allowed) return fail('Too many attempts. Try again shortly.', 429);

  const body = await request.json().catch(() => ({}));
  const parsed = schema.safeParse(body);
  if (!parsed.success) return fail(parsed.error.issues[0].message, 422);

  const { email, password, name, timezone, inviteCode } = parsed.data;
  const normalizedEmail = email.trim().toLowerCase();

  return handler(async () => {
    const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (existing) throw new Error('An account with that email already exists');

    // Capability comes from the invitation kind, not from a permanent account
    // type, so a supporter can become a participant later.
    const preview = inviteCode ? await peekInvitation(inviteCode) : null;

    if (inviteCode) {
      if (!preview) throw new Error('That invitation is invalid, expired, or already used');
      if (preview.forExistingUser) {
        throw new Error('That invitation is for an existing account — sign in and accept it there');
      }
    }

    const open = inviteCode ? null : await openSignupAllowed();
    if (open && !open.allowed) throw new Error('An invitation is required to create an account.');

    const isFirstAccount = open?.firstAccount ?? false;
    const isParticipant = preview ? preview.kind === 'PARTICIPANT' : true;

    const user = await prisma.user.create({
      data: {
        email: normalizedEmail,
        name: name.trim(),
        passwordHash: await hashPassword(password),
        timezone: timezone || 'America/Chicago',
        accountType: isParticipant ? 'OWNER' : 'VIEWER',
        isParticipant,
        // Somebody has to be able to reach the admin screens on a new
        // instance; after that, administrators are appointed deliberately.
        isAdmin: isFirstAccount,
      },
    });

    if (inviteCode) {
      const accepted = await acceptInvitation(inviteCode, user.id);
      if (!accepted.ok) {
        // Don't leave a stranded account behind a code that lost its race.
        await prisma.user.delete({ where: { id: user.id } });
        throw new Error('That invitation is invalid, expired, or already used');
      }
    }

    if (isParticipant) {
      // No pact is created here on purpose. Which habit someone is fighting is
      // theirs to choose, and a soda pact nobody asked for was the old
      // assumption this app was built on.
      await seedNewUserDefaults(user.id);
    }

    const jwt = await createSession(user.id, request.headers.get('user-agent') ?? undefined);
    await setSessionCookie(jwt);
    return { ok: true };
  });
}
