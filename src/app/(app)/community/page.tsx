import { prisma } from '@/lib/prisma';
import { requireUser } from '@/lib/auth';
import { buildFeed } from '@/lib/community';
import { formatDate } from '@/lib/dates';
import { preferredName } from '@/lib/names';
import { CommunityFeed } from '@/components/community/CommunityFeed';

export const dynamic = 'force-dynamic';

export default async function CommunityPage() {
  const me = await requireUser();
  const updates = await buildFeed(me.id, me.isParticipant);

  const unreadMessages = me.isParticipant
    ? await prisma.familyMessage.count({ where: { ownerId: me.id, readAt: null } })
    : 0;

  return (
    <>
      <header className="pb-4 pt-7 safe-top">
        <h1 className="text-2xl font-extrabold tracking-tight text-cream">Community</h1>
        <p className="mt-1 text-sm text-slate">Your people, and how it&apos;s going.</p>
      </header>
      <CommunityFeed
        canPost={me.isParticipant}
        unreadMessages={unreadMessages}
        updates={updates.map((u) => {
          const byEmoji = new Map<string, { count: number; mine: boolean }>();
          for (const r of u.reactions) {
            const current = byEmoji.get(r.emoji) ?? { count: 0, mine: false };
            byEmoji.set(r.emoji, {
              count: current.count + 1,
              mine: current.mine || r.userId === me.id,
            });
          }
          return {
            id: u.id,
            authorId: u.authorId,
            author: preferredName(u.author),
            isMine: u.authorId === me.id,
            body: u.body,
            photoId: u.photoId,
            when: formatDate(u.createdAt, me.timezone, 'MMM d · h:mm a'),
            reactions: Array.from(byEmoji.entries()).map(([emoji, v]) => ({ emoji, ...v })),
            comments: u.comments.map((c) => ({
              id: c.id,
              author: preferredName(c.user),
              isMine: c.userId === me.id,
              body: c.body,
              when: formatDate(c.createdAt, me.timezone, 'MMM d'),
            })),
          };
        })}
      />
    </>
  );
}
