'use client';

import Link from 'next/link';

/**
 * Last-resort boundary. Anything expected (no access, missing record) is
 * handled by a redirect or a 404 page; this catches the unexpected and keeps
 * the person in the app instead of showing a blank screen.
 */
export default function AppError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center gap-4 px-6 py-24 text-center">
      <div className="text-4xl">⏩</div>
      <h1 className="text-xl font-extrabold tracking-tight text-cream">That didn&apos;t load</h1>
      <p className="max-w-xs text-sm text-slate">
        Something went wrong on our side. Your data is safe — nothing was saved or changed.
      </p>
      <div className="mt-2 flex gap-2">
        <button type="button" onClick={reset} className="ff-btn-primary px-5 py-2.5 text-xs">
          Try again
        </button>
        <Link href="/today" className="ff-btn-secondary px-5 py-2.5 text-xs">
          Go home
        </Link>
      </div>
    </div>
  );
}
