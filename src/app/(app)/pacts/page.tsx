import { getParticipantContext } from '@/lib/context';
import { listPacts } from '@/lib/pacts';
import { progressFor, vocabularyFor } from '@/lib/pact-config';
import { PageHeader } from '@/components/PageHeader';
import { PactList } from '@/components/pacts/PactList';

export const dynamic = 'force-dynamic';

export default async function PactsPage() {
  const ctx = await getParticipantContext();
  const { summaries, combined } = await listPacts(ctx.user.id, ctx.timezone);

  return (
    <>
      <PageHeader title="My Pacts" subtitle="The goblins you are beating" backHref="/log" />
      <PactList
        combined={combined}
        pacts={summaries.map((s) => {
          const vocab = vocabularyFor(s.config);
          const progress = progressFor(s.config, s.periodAmount, { isToday: true });
          return {
          id: s.pact.id,
          name: s.pact.name,
          goblinName: s.pact.goblinName,
          goblinStyle: s.pact.goblinStyle,
          status: s.pact.status,
          mood: s.goblin.mood,
          currentStreak: s.streak.currentStreak,
          longestStreak: s.streak.longestStreak,
          savedTotal: s.savings.savedTotal,
          itemsAvoided: s.savings.itemsAvoided,
          trackMoney: s.pact.trackMoney,
          milestones: s.milestones.length,
          recordedToday: s.recordedToday,
          goalSentence: vocab.targetSentence,
          unitOfTime: s.stats.unitOfTime,
          // Only where there is an amount to show: an abstinence pact has
          // nothing to count up to.
          todayLabel: vocab.yesNo
            ? s.periodAmount !== null && s.periodAmount > 0
              ? `Done ${vocab.periodNoun}`
              : null
            : progress.target !== null && progress.target > 0 && s.periodAmount !== null
              ? `${vocab.amount(progress.used)} of ${vocab.amount(progress.target)} ${
                  vocab.periodNoun
                }`
              : null,
          };
        })}
      />
    </>
  );
}
