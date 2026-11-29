import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { AppNav } from '@/components/AppNav';

export const dynamic = 'force-dynamic';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  if (!user) redirect('/login');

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
