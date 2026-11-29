import { prisma } from '@/lib/prisma';
import { requireUser, UnauthorizedError } from '@/lib/auth';
import { fail } from '@/lib/api';
import { NextResponse } from 'next/server';
import { buildPhotoKey, isAllowedImageType, sniffImageType, storage } from '@/lib/storage';

/** Avatars are small by nature; anything larger is a mistake or an attack. */
const MAX_AVATAR_BYTES = 3 * 1024 * 1024;

/**
 * Profile picture upload. Stored through the same driver as progress photos,
 * and served only through the authenticated route — never from a public URL.
 */
export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const form = await request.formData();
    const file = form.get('file');
    if (!(file instanceof File)) return fail('Choose an image', 422);
    if (file.size > MAX_AVATAR_BYTES) return fail('That image is too large (3 MB max)', 413);

    const bytes = Buffer.from(await file.arrayBuffer());
    // Trust the bytes, not the declared type.
    const sniffed = sniffImageType(bytes);
    if (!sniffed || !isAllowedImageType(sniffed)) return fail('Use a JPEG, PNG or WebP image', 422);

    const driver = storage();
    const key = buildPhotoKey(user.id, sniffed);
    await driver.put(key, bytes, sniffed);

    const previous = await prisma.user.findUnique({
      where: { id: user.id },
      select: { avatarKey: true },
    });
    await prisma.user.update({ where: { id: user.id }, data: { avatarKey: key } });

    // Replace, don't accumulate. A failure here leaves one stray object.
    if (previous?.avatarKey) await driver.delete(previous.avatarKey).catch(() => undefined);

    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof UnauthorizedError) return fail('Not signed in', 401);
    throw error;
  }
}

export async function DELETE() {
  try {
    const user = await requireUser();
    const record = await prisma.user.findUnique({
      where: { id: user.id },
      select: { avatarKey: true },
    });
    await prisma.user.update({ where: { id: user.id }, data: { avatarKey: null } });
    if (record?.avatarKey) await storage().delete(record.avatarKey).catch(() => undefined);
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof UnauthorizedError) return fail('Not signed in', 401);
    throw error;
  }
}
