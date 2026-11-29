import Link from 'next/link';

export default function AppNotFound() {
  return (
    <div className="flex flex-col items-center justify-center gap-4 px-6 py-24 text-center">
      <div className="text-4xl">🔍</div>
      <h1 className="text-xl font-extrabold tracking-tight text-cream">Not here</h1>
      <p className="max-w-xs text-sm text-slate">
        This page doesn&apos;t exist, or it isn&apos;t shared with you.
      </p>
      <Link href="/today" className="ff-btn-secondary mt-2 px-5 py-2.5 text-xs">
        Go home
      </Link>
    </div>
  );
}
