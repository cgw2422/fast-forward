'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useToast } from '@/components/ui/Toast';

type Line = { label: string; value: string; hint?: string };

export function ReportView({
  title,
  rangeLabel,
  consistency,
  averages,
  body,
  note,
  downloadQuery,
  highlights,
  canShare,
}: {
  title: string;
  rangeLabel: string;
  consistency: Line[];
  averages: Line[];
  body: Line[];
  note: string;
  downloadQuery: string;
  highlights: string[];
  canShare: boolean;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [sharing, setSharing] = useState(false);

  async function share() {
    setSharing(true);
    const text = [`${title} (${rangeLabel})`, ...highlights.map((h) => `• ${h}`)].join('\n');
    const response = await fetch('/api/community', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'post', body: text, visibility: 'SUPPORTERS' }),
    });
    setSharing(false);
    if (!response.ok) {
      toast('Could not share', 'error');
      return;
    }
    toast('Shared with your people', 'success');
    router.refresh();
  }

  return (
    <div className="space-y-3">
      <div className="ff-card">
        <div className="ff-label">{rangeLabel}</div>
        <h2 className="mt-1 text-lg font-extrabold tracking-tight text-cream">{title}</h2>
        <p className="mt-2 text-sm leading-relaxed text-cream/85">{note}</p>
      </div>

      <Group title="Showing up" lines={consistency} />
      {averages.length > 0 ? <Group title="Averages" lines={averages} /> : null}
      {body.length > 0 ? <Group title="Body" lines={body} /> : null}

      <div className="grid gap-2 sm:grid-cols-3">
        <a href={`/api/reports?${downloadQuery}&format=md`} download className="ff-btn-secondary">
          Download summary
        </a>
        <a href={`/api/reports?${downloadQuery}&format=csv`} download className="ff-btn-secondary">
          Download day-by-day CSV
        </a>
        {canShare ? (
          <button type="button" onClick={share} disabled={sharing} className="ff-btn-primary">
            {sharing ? 'Sharing…' : 'Share highlights'}
          </button>
        ) : null}
      </div>
      {canShare ? (
        <p className="px-1 text-[11px] leading-relaxed text-slate">
          Sharing posts only how consistently you showed up — never your weight, calories or fasting
          times. Nothing is shared unless you tap it.
        </p>
      ) : null}
    </div>
  );
}

function Group({ title, lines }: { title: string; lines: Line[] }) {
  return (
    <div className="ff-card">
      <div className="ff-label mb-2">{title}</div>
      <dl className="divide-y divide-white/[0.05]">
        {lines.map((line) => (
          <div key={line.label} className="flex items-baseline justify-between gap-3 py-2.5">
            <dt className="text-sm text-slate">
              {line.label}
              {line.hint ? <span className="block text-[11px] text-slate/70">{line.hint}</span> : null}
            </dt>
            <dd className="shrink-0 text-base font-bold tabular-nums text-cream">{line.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
