'use client';

import { useState } from 'react';

/**
 * A profile picture, or initials when there is none.
 *
 * The image is served by `/api/avatar/[userId]/file`, which checks the viewer
 * has a live relationship with that person — so passing a stranger's id here
 * renders initials rather than leaking that the account exists.
 *
 * It also falls back to initials when the request fails: a 404 from a deleted
 * file, a connection that was revoked between render and load, or storage
 * being unreachable. A broken-image glyph is never the right answer for a
 * face.
 */
export function Avatar({
  name,
  userId,
  avatarKey,
  size = 40,
}: {
  name: string;
  /** Whose picture to fetch. Omit to always show initials. */
  userId?: string;
  /** Null when they have not uploaded one. */
  avatarKey?: string | null;
  size?: number;
}) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');

  const [broken, setBroken] = useState(false);

  if (userId && avatarKey && !broken) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- a private, access-checked route, not a static asset
      <img
        src={`/api/avatar/${userId}/file`}
        alt={name}
        width={size}
        height={size}
        onError={() => setBroken(true)}
        className="shrink-0 rounded-full bg-lime/15 object-cover"
        style={{ width: size, height: size }}
      />
    );
  }

  return (
    <span
      aria-hidden
      className="grid shrink-0 place-items-center rounded-full bg-lime/15 font-extrabold text-lime"
      style={{ width: size, height: size, fontSize: Math.max(11, Math.round(size * 0.36)) }}
    >
      {initials || '·'}
    </span>
  );
}
