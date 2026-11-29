'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useToast } from '@/components/ui/Toast';
import { Icon } from '@/components/ui/Icon';

const PRIORITIES = [
  'Log every day',
  'Hit my water goal',
  'Move for 30 minutes',
  'Keep my pact clean',
  'Weigh in each morning',
  'Hit my protein',
  'Get to bed earlier',
  'Cook at home more',
  'Take a progress photo',
  'Cheer someone else on',
];

/**
 * What you want next week to be about. Up to three priorities and a sentence
 * to yourself.
 *
 * Deliberately a note, not a setting: nothing chosen here changes a goal, a
 * reminder or a tracker. Goals are changed in settings, by you, on purpose.
 */
export function NextWeekFocus({
  weekStart,
  focus,
  intention,
  previousIntention,
}: {
  weekStart: string;
  focus: string[];
  intention: string | null;
  previousIntention: { label: string; text: string } | null;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [chosen, setChosen] = useState<string[]>(focus);
  const [text, setText] = useState(intention ?? '');
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);

  function toggle(item: string) {
    setSaved(false);
    setChosen((current) =>
      current.includes(item)
        ? current.filter((entry) => entry !== item)
        : current.length >= 3
          ? current
          : [...current, item]
    );
  }

  async function save() {
    setBusy(true);
    const response = await fetch('/api/recap', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ weekStart, focus: chosen, intention: text.trim() || null }),
    });
    setBusy(false);
    if (response.ok) {
      setSaved(true);
      toast('Saved for next week');
      router.refresh();
    } else {
      toast('Could not save that', 'error');
    }
  }

  return (
    <section className="ff-card">
      <h2 className="ff-label mb-1">Next week&apos;s focus</h2>
      <p className="mb-3 text-[11px] leading-relaxed text-slate">
        Optional, and just for you. Nothing here changes a goal or a reminder — it is a note to
        come back to next Sunday.
      </p>

      {previousIntention ? (
        <div className="mb-3 rounded-xl border border-hairline/[0.1] bg-midnight px-3 py-2.5">
          <div className="ff-label mb-0.5">Last week you wrote</div>
          <p className="text-[12px] italic leading-relaxed text-cream">
            &ldquo;{previousIntention.text}&rdquo;
          </p>
          <p className="mt-1 text-[10px] text-slate">{previousIntention.label}</p>
        </div>
      ) : null}

      <div className="ff-label mb-1.5">
        Pick up to three <span className="font-semibold normal-case text-slate">({chosen.length}/3)</span>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {PRIORITIES.map((item) => {
          const on = chosen.includes(item);
          const full = chosen.length >= 3 && !on;
          return (
            <button
              key={item}
              onClick={() => toggle(item)}
              disabled={full}
              aria-pressed={on}
              className={`rounded-full border px-3 py-1.5 text-[11px] font-bold transition ${
                on
                  ? 'border-lime/40 bg-lime/10 text-lime'
                  : full
                    ? 'border-hairline/[0.08] text-slate opacity-40'
                    : 'border-hairline/[0.12] text-slate hover:border-hairline/25'
              }`}
            >
              {on ? '✓ ' : ''}
              {item}
            </button>
          );
        })}
      </div>

      <label className="ff-label mb-1.5 mt-4 block" htmlFor="intention">
        An intention for the week
      </label>
      <textarea
        id="intention"
        className="ff-input min-h-[72px] resize-y text-[13px]"
        placeholder="One sentence to yourself…"
        maxLength={280}
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          setSaved(false);
        }}
      />

      <button
        onClick={save}
        disabled={busy}
        className="ff-btn-primary mt-3 w-full py-3 text-[13px] disabled:opacity-50"
      >
        {busy ? 'Saving…' : saved ? '✓ Saved' : 'Save my focus'}
      </button>

      <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-hairline/[0.1] px-3 py-2.5">
        <div className="min-w-0">
          <div className="text-[12px] font-bold text-cream">Want to change a goal?</div>
          <p className="text-[10px] leading-snug text-slate">
            Goals only change where you set them, never from here.
          </p>
        </div>
        <Link
          href="/settings/goals"
          className="flex shrink-0 items-center gap-1 text-[11px] font-bold text-lime"
        >
          Goals
          <Icon name="chevronRight" size={12} />
        </Link>
      </div>
    </section>
  );
}
