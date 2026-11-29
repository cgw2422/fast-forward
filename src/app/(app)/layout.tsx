import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { ONBOARDING_VERSION } from '@/lib/onboarding-types';
import { AppNav } from '@/components/AppNav';

export const dynamic = 'force-dynamic';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  if (!user) redirect('/login');

  // Anyone who has not been through this version of setup goes through it
  // first — including accounts that existed before it was written, whose
  // answers are prefilled from what they already have.
  if (user.onboardingCompletedAt === null || user.onboardingVersion < ONBOARDING_VERSION) {
    redirect('/welcome');
  }

  return (
    <div className="min-h-[100dvh] bg-midnight">
      <AppNav isParticipant={user.isParticipant} />
      {/*
        Phone keeps the single readable column the app was designed around;
        from lg up the sidebar takes over and the content gets real width.
      */}
      <div className="lg:pl-64">
        <div className="mx-auto w-full max-w-md px-4 pb-28 lg:max-w-5xl lg:px-10 lg:pb-12 lg:pt-2">
          {children}
        </div>
      </div>
    </div>
  );
}
