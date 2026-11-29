import { getParticipantContext } from '@/lib/context';
import { PageHeader } from '@/components/PageHeader';
import { NewChallengeForm } from '@/components/challenge/NewChallengeForm';
import { formatInTimeZone } from '@/lib/dates';

export const dynamic = 'force-dynamic';

export default async function NewChallengePage() {
  const ctx = await getParticipantContext();
  const today = formatInTimeZone(new Date(), ctx.timezone, 'yyyy-MM-dd');
  const in90 = formatInTimeZone(new Date(Date.now() + 89 * 86_400_000), ctx.timezone, 'yyyy-MM-dd');

  return (
    <>
      <PageHeader title="New Challenge" backHref="/challenges" />
      <NewChallengeForm defaultStart={today} defaultEnd={in90} />
    </>
  );
}
