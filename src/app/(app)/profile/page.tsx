import Link from 'next/link';
import { prisma } from '@/lib/prisma';
import { requireUser } from '@/lib/auth';
import { pendingInvitationsFor } from '@/lib/invitations';
import { LogoutButton } from '@/components/LogoutButton';
import { LogoMark } from '@/components/brand/Logo';
import { preferredName } from '@/lib/names';
import { StartParticipating } from '@/components/settings/StartParticipating';

export const dynamic = 'force-dynamic';

type Item = { href: string; label: string; icon: string; participantOnly?: boolean };
type Section = { title: string; items: Item[] };

const SECTIONS: Section[] = [
  {
    title: 'Challenge',
    items: [
      { href: '/challenges', label: 'Challenges', icon: '🎯' },
      { href: '/reports', label: 'Reports', icon: '🗂', participantOnly: true },
      { href: '/achievements', label: 'Achievements', icon: '🏆', participantOnly: true },
    ],
  },
  {
    title: 'People',
    items: [
      { href: '/people', label: 'People I follow', icon: '👨‍👩‍👦' },
      { href: '/family-messages', label: 'Messages', icon: '💚' },
      { href: '/settings/family', label: 'Who can see my data', icon: '🔐', participantOnly: true },
    ],
  },
  {
    title: 'Settings',
    items: [
      { href: '/settings/profile', label: 'Profile & timezone', icon: '👤' },
      { href: '/settings/units', label: 'Units & appearance', icon: '📐', participantOnly: true },
      { href: '/settings/dashboard', label: 'Dashboard layout', icon: '🧩', participantOnly: true },
      { href: '/settings/start-over', label: 'Start over', icon: '🪄' },
      { href: '/settings/notifications', label: 'Notifications', icon: '🔔' },
      { href: '/settings/goals', label: 'Goals & fasting', icon: '🎚', participantOnly: true },
      { href: '/settings/tracking', label: 'What I track', icon: '🎛', participantOnly: true },
      { href: '/settings/hydration', label: 'Water containers', icon: '🥤', participantOnly: true },
      { href: '/settings/data', label: 'Data & privacy', icon: '💾' },
    ],
  },
];

export default async function ProfilePage() {
  const user = await requireUser();
  const [invitations, relationships, supporting] = await Promise.all([
    pendingInvitationsFor(user.id),
    prisma.familyRelationship.count({ where: { ownerId: user.id, enabled: true } }),
    prisma.familyRelationship.count({ where: { viewerId: user.id, enabled: true } }),
  ]);

  // Both capabilities are shown, because somebody can be both at once.
  const roleLine = [
    user.isParticipant ? 'Participant' : null,
    supporting > 0 ? `Supporter of ${supporting}` : user.isParticipant ? null : 'Supporter',
    user.isAdmin ? 'Administrator' : null,
    user.isParticipant && relationships > 0 ? `sharing with ${relationships}` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const sections = SECTIONS.map((section) => ({
    ...section,
    items: section.items.filter((item) => user.isParticipant || !item.participantOnly),
  })).filter((section) => section.items.length > 0);

  return (
    <div className="animate-fade-up pb-4">
      <header className="flex items-center gap-3 pb-5 pt-7 safe-top">
        <LogoMark size={44} />
        <div className="min-w-0">
          <h1 className="truncate text-xl font-extrabold tracking-tight text-cream">
            {preferredName(user)}
          </h1>
          <p className="truncate text-xs text-slate">{user.email}</p>
          <p className="mt-0.5 text-[11px] uppercase tracking-[0.14em] text-slate">{roleLine}</p>
        </div>
      </header>

      {!user.isParticipant ? <StartParticipating /> : null}

      {invitations.length > 0 ? (
        <Link
          href="/invitations"
          className="ff-card ff-pressable mb-5 flex items-center gap-3 border-lime/40 bg-lime/[0.07]"
        >
          <span className="text-xl">✉️</span>
          <span className="flex-1">
            <span className="block text-sm font-bold text-cream">
              {invitations.length === 1 ? 'You have an invitation' : `${invitations.length} invitations`}
            </span>
            <span className="block text-[11px] text-slate">Review and accept or decline</span>
          </span>
        </Link>
      ) : null}

      {user.isAdmin ? (
        <Link href="/admin" className="ff-card ff-pressable mb-5 flex items-center gap-3">
          <span className="text-xl">🛠</span>
          <span className="flex-1">
            <span className="block text-sm font-bold text-cream">Administration</span>
            <span className="block text-[11px] text-slate">
              Accounts, invitations and challenges — not anyone&apos;s health data
            </span>
          </span>
        </Link>
      ) : null}

      {sections.map((section) => (
        <section key={section.title} className="mb-5">
          <h2 className="ff-label mb-2 px-1">{section.title}</h2>
          <div className="overflow-hidden rounded-2xl border border-white/[0.06] bg-surface sm:grid sm:grid-cols-2">
            {section.items.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="flex items-center gap-3 border-b border-white/[0.05] px-4 py-3.5 transition last:border-0 active:bg-white/[0.03]"
              >
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-midnight text-sm">
                  {item.icon}
                </span>
                <span className="flex-1 text-sm font-semibold text-cream">{item.label}</span>
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" className="text-slate">
                  <path d="m9 18 6-6-6-6" />
                </svg>
              </Link>
            ))}
          </div>
        </section>
      ))}

      <LogoutButton />

      <p className="mt-6 text-center text-[11px] text-slate/60">
        Fast Forward — Small choices. Kept promises. More life.
      </p>
    </div>
  );
}
