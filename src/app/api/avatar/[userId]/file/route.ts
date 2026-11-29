import { prisma } from '@/lib/prisma';
import { getSessionUser } from '@/lib/auth';
import { storage } from '@/lib/storage';
import { NextResponse } from 'next/server';

/**
 * Serves a profile picture to people who already know this person inside the
 * app: themselves, anyone with a live relationship in either direction, and
 * anyone sharing a challenge with them. Everyone else gets a 404, so an
 * avatar cannot be used to confirm that an account exists.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ userId: string }> }) {
  const { userId } = await params;
  const viewer = await getSessionUser();
  if (!viewer) return new NextResponse(null, { status: 401 });

  if (viewer.id !== userId) {
    const [related, sharedChallenge] = await Promise.all([
      prisma.familyRelationship.findFirst({
        where: {
          enabled: true,
          OR: [
            { ownerId: userId, viewerId: viewer.id },
            { ownerId: viewer.id, viewerId: userId },
          ],
        },
        select: { id: true },
      }),
      prisma.challengeParticipant.findFirst({
        where: {
          userId,
          leftAt: null,
          challenge: { participants: { some: { userId: viewer.id, leftAt: null } } },
        },
        select: { id: true },
      }),
    ]);
    if (!related && !sharedChallenge) return new NextResponse(null, { status: 404 });
  }

  const target = await prisma.user.findUnique({
    where: { id: userId },
    select: { avatarKey: true },
  });
  if (!target?.avatarKey) return new NextResponse(null, { status: 404 });

  // The stored key carries the real extension; serving everything as JPEG
  // would break PNG and WebP avatars in some browsers.
  const extension = target.avatarKey.split('.').pop()?.toLowerCase();
  const contentType =
    extension === 'png' ? 'image/png' : extension === 'webp' ? 'image/webp' : 'image/jpeg';

  try {
    const bytes = await storage().get(target.avatarKey);
    return new NextResponse(new Uint8Array(bytes), {
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'private, max-age=300',
        'Content-Length': String(bytes.length),
      },
    });
  } catch {
    return new NextResponse(null, { status: 404 });
  }
}
