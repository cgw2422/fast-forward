import Link from 'next/link';
import { getParticipantContext } from '@/lib/context';
import { buildChallengeReport, buildWeeklyReport, reportHighlights } from '@/lib/reports';
import { PageHeader } from '@/components/PageHeader';
import { ReportView } from '@/components/reports/ReportView';

export const dynamic = 'force-dynamic';

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ kind?: string; week?: string }>;
}) {
  const ctx = await getParticipantContext();
  const { kind, week } = await searchParams;
  const offset = Math.min(Math.max(Number(week) || 0, 0), 104);
  const wantChallenge = kind === 'challenge';

  // The challenge report doubles as the "is there a challenge" check, so it is
  // built once either way.
  const [challengeReport, weeklyReport] = await Promise.all([
    buildChallengeReport(ctx),
    wantChallenge ? Promise.resolve(null) : buildWeeklyReport(ctx, offset),
  ]);
  const report = wantChallenge ? challengeReport : weeklyReport;
  const challengeAvailable = challengeReport !== null;

  return (
    <>
      <PageHeader title="Reports" subtitle="Yours alone until you choose to share" backHref="/progress" />

      <div className="mb-3 flex gap-1.5">
        <Link
          href="/reports"
          className={`rounded-full border px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.12em] transition ${
            !wantChallenge ? 'border-lime/50 bg-lime/10 text-lime' : 'border-white/10 text-slate'
          }`}
        >
          Weekly
        </Link>
        {challengeAvailable ? (
          <Link
            href="/reports?kind=challenge"
            className={`rounded-full border px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.12em] transition ${
              wantChallenge ? 'border-lime/50 bg-lime/10 text-lime' : 'border-white/10 text-slate'
            }`}
          >
            Challenge
          </Link>
        ) : null}
      </div>

      {report === null ? (
        <div className="ff-card text-sm text-slate">
          You&apos;re not in a challenge yet.{' '}
          <Link href="/challenges" className="font-semibold text-lime">
            Start or join one
          </Link>{' '}
          and an end-of-challenge report builds itself as you go.
        </div>
      ) : (
        <>
          <ReportView
            title={report.title}
            rangeLabel={report.rangeLabel}
            consistency={report.consistency}
            averages={report.averages}
            body={report.body}
            note={report.note}
            highlights={reportHighlights(report)}
            downloadQuery={wantChallenge ? 'kind=challenge' : `kind=week&offset=${offset}`}
            canShare
          />

          {!wantChallenge ? (
            <div className="mt-3 flex items-center justify-between gap-2">
              <Link
                href={`/reports?week=${offset + 1}`}
                className="ff-btn-ghost px-3 py-2 text-xs"
              >
                ← Earlier week
              </Link>
              {offset > 0 ? (
                <Link href={`/reports?week=${offset - 1}`} className="ff-btn-ghost px-3 py-2 text-xs">
                  Later week →
                </Link>
              ) : null}
            </div>
          ) : null}
        </>
      )}
    </>
  );
}
