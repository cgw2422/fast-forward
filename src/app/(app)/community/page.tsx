import { prisma } from '@/lib/prisma';
import { requireUser } from '@/lib/auth';
import { buildFeed } from '@/lib/community';
import { formatDate } from '@/lib/dates';
import { PageHeader } from '@/components/PageHeader';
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
      <PageHeader title="Community" subtitle="Your people, and how it's going." backHref="/today" />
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
            author: u.author.name.split(' ')[0],
            isMine: u.authorId === me.id,
            body: u.body,
            photoId: u.photoId,
            when: formatDate(u.createdAt, me.timezone, 'MMM d · h:mm a'),
            reactions: Array.from(byEmoji.entries()).map(([emoji, v]) => ({ emoji, ...v })),
            comments: u.comments.map((c) => ({
              id: c.id,
              author: c.user.name.split(' ')[0],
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
