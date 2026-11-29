import { notFound } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { getParticipantContext } from '@/lib/context';
import { preferredName } from '@/lib/names';
import { CravingView } from '@/components/pop/CravingView';

export const dynamic = 'force-dynamic';

export default async function CravingPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await getParticipantContext();
  const { id } = await params;

  const [pact, pinned] = await Promise.all([
    prisma.pact.findFirst({ where: { id, userId: ctx.user.id } }),
    // A pinned message from the person you made the promise to lands harder
    // than any copy we could write.
    prisma.familyMessage.findFirst({
      where: { ownerId: ctx.user.id, pinned: true },
      include: { sender: { select: { name: true, displayName: true } } },
      orderBy: { createdAt: 'desc' },
    }),
  ]);
  if (!pact) notFound();

  return (
    <CravingView
      pactId={pact.id}
      goblinName={pact.goblinName}
      goblinStyle={pact.goblinStyle as 'CUP'}
      reason={pact.motivation ?? pact.reasons[0] ?? 'You made this promise for a reason.'}
      pinned={pinned ? { sender: preferredName(pinned.sender), body: pinned.body } : null}
    />
  );
}
