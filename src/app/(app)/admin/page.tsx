import { notFound } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { requireUser } from '@/lib/auth';
import { formatDate } from '@/lib/dates';
import { PageHeader } from '@/components/PageHeader';
import { AdminDashboard } from '@/components/admin/AdminDashboard';
import { storage } from '@/lib/storage';

export const dynamic = 'force-dynamic';

export default async function AdminPage() {
  const me = await requireUser();
  // 404 rather than 403: the admin area should be invisible to everyone else.
  if (!me.isAdmin) notFound();

  const [users, invites, challenges, counts, photoBytes, registration] = await Promise.all([
    prisma.user.findMany({
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        name: true,
        email: true,
        isParticipant: true,
        isAdmin: true,
        isActive: true,
        createdAt: true,
        lastSeenAt: true,
      },
    }),
    prisma.invitation.findMany({
      where: { status: 'PENDING' },
      include: { createdBy: { select: { name: true } } },
      orderBy: { createdAt: 'desc' },
      take: 50,
    }),
    prisma.challenge.findMany({
      include: { _count: { select: { participants: true } } },
      orderBy: { createdAt: 'desc' },
      take: 20,
    }),
    Promise.all([
      prisma.foodLogEntry.count(),
      prisma.weightEntry.count(),
      prisma.waterEntry.count(),
      prisma.habitCompletion.count(),
      prisma.progressPhoto.count(),
      prisma.pushSubscription.count(),
    ]),
    prisma.progressPhoto.aggregate({ _sum: { sizeBytes: true } }),
    prisma.appConfig.findUnique({ where: { key: 'open_registration' } }),
  ]);

  const [foodCount, weightCount, waterCount, habitCount, photoCount, pushCount] = counts;

  // Report the storage driver honestly rather than claiming persistence.
  const driver = storage().name;
  const storageDir = process.env.FF_STORAGE_DIR || '/data/ff-photos';
  const persistent = driver === 's3' || storageDir.startsWith('/data');

  return (
    <>
      <PageHeader title="Administration" subtitle="Accounts, invitations and instance health." backHref="/profile" />
      <AdminDashboard
        meId={me.id}
        users={users.map((u) => ({
          id: u.id,
          name: u.name,
          email: u.email,
          isParticipant: u.isParticipant,
          isAdmin: u.isAdmin,
          isActive: u.isActive,
          joined: formatDate(u.createdAt, me.timezone, 'MMM d, yyyy'),
          lastSeen: u.lastSeenAt ? formatDate(u.lastSeenAt, me.timezone, 'MMM d') : null,
        }))}
        invites={invites.map((i) => ({
          id: i.id,
          name: i.name,
          kind: i.kind,
          createdBy: i.createdBy.name.split(' ')[0],
          expires: formatDate(i.expiresAt, me.timezone, 'MMM d'),
          forExisting: Boolean(i.targetUserId),
        }))}
        challenges={challenges.map((c) => ({
          id: c.id,
          name: c.name,
          status: c.status,
          participants: c._count.participants,
          range: `${formatDate(c.startDate, 'UTC', 'MMM d')} – ${formatDate(c.endDate, 'UTC', 'MMM d, yyyy')}`,
        }))}
        stats={{
          users: users.length,
          participants: users.filter((u) => u.isParticipant).length,
          supporters: users.filter((u) => !u.isParticipant).length,
          foodCount,
          weightCount,
          waterCount,
          habitCount,
          photoCount,
          pushCount,
          photoMb: Math.round(((photoBytes._sum.sizeBytes ?? 0) / 1024 / 1024) * 10) / 10,
        }}
        storage={{ driver, dir: storageDir, persistent }}
        openRegistration={registration?.value === 'true'}
      />
    </>
  );
}
