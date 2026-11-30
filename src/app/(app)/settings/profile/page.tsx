import { requireUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { PageHeader } from '@/components/PageHeader';
import { ProfileSettings } from '@/components/settings/ProfileSettings';

export const dynamic = 'force-dynamic';

/**
 * Not gated on tracking anything: a supporter needs a name, a time zone and
 * a handle just as much as a participant does.
 */
export default async function ProfileSettingsPage() {
  const user = await requireUser();
  const me = await prisma.user.findUniqueOrThrow({
    where: { id: user.id },
    select: { username: true, discoverable: true, findableByEmail: true },
  });

  return (
    <>
      <PageHeader title="Profile" backHref="/profile" />
      <ProfileSettings
        name={user.name}
        email={user.email}
        timezone={user.timezone}
        username={me.username}
        discoverable={me.discoverable}
        findableByEmail={me.findableByEmail}
      />
    </>
  );
}
