import { redirect } from 'next/navigation';
import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { listWatchableOwners } from '@/lib/authz';

export const dynamic = 'force-dynamic';

/**
 * The old supporter page, which made you pick a person from a dropdown.
 *
 * There is one dashboard per person now, reachable straight from the
 * switcher, so this only decides where to send you: to the person named in
 * the old `?owner=` link, to the first person you follow, or to Community
 * when you follow nobody.
 */
export default async function PeoplePage({
  searchParams,
}: {
  searchParams: Promise<{ owner?: string }>;
}) {
  const user = await requireUser();
  const { owner } = await searchParams;
  const owners = await listWatchableOwners(user.id);

  if (owner && owners.some((o) => o.ownerId === owner)) redirect(`/people/${owner}`);
  if (owners.length > 0) redirect(`/people/${owners[0]!.ownerId}`);

  return (
    <div className="flex flex-col items-center justify-center gap-4 px-6 py-24 text-center">
      <div className="text-4xl">⏩</div>
      <h1 className="text-xl font-extrabold tracking-tight text-cream">Nobody to follow yet</h1>
      <p className="max-w-xs text-sm leading-relaxed text-slate">
        {user.isParticipant
          ? 'When somebody shares their tracking with you, their dashboard appears here and in the switcher at the top of Today.'
          : 'Your access has not been set up yet, or it was paused. You can also find people yourself.'}
      </p>
      <Link href="/community?section=find" className="ff-btn-primary mt-2 px-5 py-2.5 text-xs">
        Find people
      </Link>
    </div>
  );
}
