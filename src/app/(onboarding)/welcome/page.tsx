import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { DEFAULT_MODULES } from '@/lib/context';
import { loadOnboarding } from '@/lib/onboarding-wizard';
import { getActiveChallenge, challengeProgress } from '@/lib/challenge';
import { pendingInvitationsFor } from '@/lib/invitations';
import { HABIT_PRESETS } from '@/lib/pacts';
import { preferredName } from '@/lib/names';
import { OnboardingWizard } from '@/components/onboarding/OnboardingWizard';

export const dynamic = 'force-dynamic';

export default async function WelcomePage({
  searchParams,
}: {
  searchParams: Promise<{ again?: string }>;
}) {
  const user = await requireUser();
  const { again } = await searchParams;
  const { needed, draft } = await loadOnboarding(user.id);

  // Visiting directly once setup is done just returns you to the app, unless
  // you deliberately asked to go through it again from Settings.
  if (!needed && again !== '1') redirect(user.isParticipant ? '/today' : '/people');

  const [membership, avatar, invitations] = await Promise.all([
    getActiveChallenge(user.id),
    prisma.user.findUnique({ where: { id: user.id }, select: { avatarKey: true } }),
    pendingInvitationsFor(user.id),
  ]);

  const challengeNames = new Map<string, string>();
  const invitedChallengeIds = invitations
    .map((i) => i.challengeId)
    .filter((id): id is string => Boolean(id));
  if (invitedChallengeIds.length > 0) {
    const challenges = await prisma.challenge.findMany({
      where: { id: { in: invitedChallengeIds } },
      select: { id: true, name: true },
    });
    for (const challenge of challenges) challengeNames.set(challenge.id, challenge.name);
  }

  const progress = membership ? challengeProgress(membership.challenge, user.timezone) : null;

  return (
    <OnboardingWizard
      initialDraft={draft}
      firstName={(user.name ?? '').split(' ')[0] || 'there'}
      avatarUrl={avatar?.avatarKey ? `/api/avatar/${user.id}/file` : null}
      avatarSrc={`/api/avatar/${user.id}/file`}
      catalogue={DEFAULT_MODULES.map((m) => ({
        module: m.module,
        label: m.label,
        group: m.group,
        hint: m.hint,
      }))}
      challengeDays={progress?.totalDays ?? null}
      hasChallenge={Boolean(membership)}
      habitPresets={HABIT_PRESETS}
      pendingInvitations={invitations.map((invitation) => ({
        id: invitation.id,
        from: preferredName(invitation.createdBy),
        kind: invitation.kind,
        challenge: invitation.challengeId
          ? (challengeNames.get(invitation.challengeId) ?? null)
          : null,
      }))}
    />
  );
}
