import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';

export const dynamic = 'force-dynamic';

/**
 * The wizard gets the whole screen: no bottom nav, no sidebar, nothing to
 * wander off into while someone is halfway through setting up.
 */
export default async function OnboardingLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  if (!user) redirect('/login');
  return <div className="min-h-[100dvh] bg-midnight">{children}</div>;
}
