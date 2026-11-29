'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useToast } from '@/components/ui/Toast';
import { Icon } from '@/components/ui/Icon';
import { progressFor, UNITS, vocabularyFor, type PactConfig } from '@/lib/pact-config';

export type PactEntryRow = {
  id: string;
  amount: number;
  note: string | null;
  at: string;
};

/**
 * Recording a day, in the pact's own terms.
 *
 * There is no shared "Kept it / Had some" here. An abstinence pact gets two
 * honest buttons; a limit gets quick-add amounts, a progress bar and what is
 * left; a target counts up towards itself. The wording all comes from
 * `vocabularyFor`, so a new kind of habit needs no new component.
 */
export function PactRecorder({
  pactId,
  config,
  today,
  period,
  entries,
  recordedToday,
}: {
  pactId: string;
  config: PactConfig;
  /** Today's total so far, or null when nothing has been recorded. */
  today: number | null;
  /**
   * The figure to show against the goal: today for a daily goal, the week so
   * far for a weekly one. Defaults to today when not given.
   */
  period?: number | null;
  entries: PactEntryRow[];
  recordedToday: boolean;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const vocab = vocabularyFor(config);
  const spec = UNITS[config.unit] ?? UNITS.CUSTOM;
  const shown = period === undefined ? today : period;
  const progress = progressFor(config, shown, { isToday: true });

  const [busy, setBusy] = useState(false);
  const [custom, setCustom] = useState('');
  const [editing, setEditing] = useState<PactEntryRow | null>(null);
  const [editAmount, setEditAmount] = useState('');

  async function send(body: Record<string, unknown>, success: string) {
    setBusy(true);
    const response = await fetch('/api/pacts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...body, id: pactId }),
    });
    setBusy(false);
    if (!response.ok) {
      toast('Could not save that', 'error');
      return false;
    }
    const data = await response.json().catch(() => ({}));
    const milestone = Array.isArray(data.milestones) ? data.milestones[0] : null;
    toast(milestone?.label ? `🏆 ${milestone.label}` : success);
    router.refresh();
    return true;
  }

  const add = (amount: number) =>
    send({ action: 'add_entry', amount }, amount > 0 ? `${vocab.amount(amount)} logged` : 'Logged');

  /* --------------------------------------------------- abstinence pacts */

  if (config.goalType === 'ABSTAIN') {
    const slipped = (today ?? 0) > 0;
    return (
      <section className="ff-card">
        <div className="ff-label mb-2.5">{vocab.recordPrompt}</div>

        {recordedToday ? (
          <div
            className={`mb-2.5 flex items-center gap-2 rounded-xl border px-3 py-2.5 text-[12px] font-bold ${
              slipped
                ? 'border-coral/30 bg-coral/[0.06] text-cream'
                : 'border-mint/30 bg-mint/[0.07] text-mint'
            }`}
          >
            <Icon name={slipped ? 'close' : 'check'} size={14} />
            {slipped
              ? `Recorded: ${vocab.amount(today ?? 0)} today. Tomorrow is a clean page.`
              : 'Today is recorded clear.'}
          </div>
        ) : null}

        <div className="flex gap-2">
          <button
            disabled={busy}
            onClick={() => send({ action: 'record_day', itemsConsumed: 0 }, 'Clear day recorded')}
            className="ff-btn-primary flex-1 py-3 text-[13px] disabled:opacity-50"
          >
            {vocab.zeroButton}
          </button>
          <button
            disabled={busy}
            onClick={() => add(1)}
            className="ff-btn-secondary flex-1 py-3 text-[13px] disabled:opacity-50"
          >
            {vocab.amountButton}
          </button>
        </div>

        {slipped ? (
          <p className="mt-2.5 text-[11px] leading-relaxed text-slate">
            A slip is one day, not the promise. The days you already kept are still yours.
          </p>
        ) : null}

        <EntryList
          entries={entries}
          vocab={vocab}
          busy={busy}
          onEdit={(entry) => {
            setEditing(entry);
            setEditAmount(String(entry.amount));
          }}
          onDelete={(entry) => send({ action: 'delete_entry', entryId: entry.id }, 'Removed')}
        />
        <EditSheet
          entry={editing}
          amount={editAmount}
          onAmount={setEditAmount}
          unitShort={vocab.unitShort}
          busy={busy}
          onClose={() => setEditing(null)}
          onSave={async () => {
            if (!editing) return;
            const value = Number(editAmount);
            if (!Number.isFinite(value) || value < 0) {
              toast('Enter an amount', 'error');
              return;
            }
            if (await send({ action: 'edit_entry', entryId: editing.id, amount: value }, 'Updated')) {
              setEditing(null);
            }
          }}
        />
      </section>
    );
  }

  /* ----------------------------------------------- yes/no habits */

  // Nothing to count: the period is either done or it is not, so a progress
  // bar and quick-add amounts would be inventing precision that is not there.
  if (config.unit === 'DONE') {
    const done = (shown ?? 0) > 0;
    return (
      <section className="ff-card">
        <div className="mb-1 flex items-baseline justify-between gap-2">
          <span className="ff-label">{vocab.recordPrompt}</span>
          <span className="text-[11px] text-slate">{vocab.targetSentence}</span>
        </div>

        {done ? (
          <div className="mb-2.5 flex items-center gap-2 rounded-xl border border-mint/30 bg-mint/[0.07] px-3 py-2.5 text-[12px] font-bold text-mint">
            <Icon name="check" size={14} />
            Done {vocab.periodNoun}.
          </div>
        ) : null}

        <button
          disabled={busy}
          onClick={() => (done ? undefined : add(1))}
          aria-pressed={done}
          className={`w-full py-3 text-[13px] ${
            done ? 'ff-btn-secondary' : 'ff-btn-primary'
          } disabled:opacity-50`}
        >
          {done ? 'Already recorded' : 'Did it today'}
        </button>

        <EntryList
          entries={entries}
          vocab={vocab}
          busy={busy}
          onEdit={(entry) => {
            setEditing(entry);
            setEditAmount(String(entry.amount));
          }}
          onDelete={(entry) => send({ action: 'delete_entry', entryId: entry.id }, 'Removed')}
        />
        <EditSheet
          entry={editing}
          amount={editAmount}
          onAmount={setEditAmount}
          unitShort={vocab.unitShort}
          busy={busy}
          onClose={() => setEditing(null)}
          onSave={async () => {
            if (!editing) return;
            const value = Number(editAmount);
            if (!Number.isFinite(value) || value < 0) {
              toast('Enter an amount', 'error');
              return;
            }
            if (await send({ action: 'edit_entry', entryId: editing.id, amount: value }, 'Updated')) {
              setEditing(null);
            }
          }}
        />
      </section>
    );
  }

  /* ------------------------------------------- limits and build targets */

  const used = shown ?? 0;
  const target = config.target ?? 0;
  const over = config.goalType === 'REDUCE' && target > 0 && used > target;
  const met = config.goalType === 'BUILD' && used >= target;

  return (
    <section className="ff-card">
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <span className="ff-label">{vocab.recordPrompt}</span>
        <span className="text-[11px] text-slate">{vocab.targetSentence}</span>
      </div>

      <div className="mb-1.5 flex items-baseline gap-1.5">
        <span className="text-[28px] font-black leading-none tabular-nums text-cream">
          {Number.isInteger(used) ? used : used.toFixed(1)}
        </span>
        <span className="text-[13px] font-bold text-slate">
          {target > 0 ? `of ${target} ${vocab.unitName(target)}` : vocab.unitName(used)}
        </span>
      </div>

      {target > 0 ? (
        <>
          <div className="h-2 w-full overflow-hidden rounded-full bg-hairline/[0.1]">
            <div
              className="h-full rounded-full transition-[width] duration-500"
              style={{
                width: `${Math.round(progress.fraction * 100)}%`,
                backgroundColor: over
                  ? 'rgb(var(--c-coral))'
                  : met
                    ? 'rgb(var(--c-mint))'
                    : 'rgb(var(--c-lime))',
              }}
            />
          </div>
          <p className="mt-1.5 text-[11px] text-slate">
            {over
              ? `${vocab.amount(used - target)} over ${vocab.periodNoun}. ${
                  config.targetPeriod === 'WEEK' ? 'Next week' : 'Tomorrow'
                } starts at zero again.`
              : progress.remaining !== null && progress.remaining > 0
                ? `${vocab.amount(progress.remaining)} ${vocab.remainingWord}`
                : config.goalType === 'BUILD'
                  ? `Target reached ${vocab.periodNoun}.`
                  : 'Right on your limit.'}
          </p>
        </>
      ) : null}

      <div className="mt-3 flex flex-wrap gap-1.5">
        {vocab.quickAdd.map((amount) => (
          <button
            key={amount}
            disabled={busy}
            onClick={() => add(amount)}
            className="flex-1 rounded-lg border border-hairline/[0.14] bg-midnight px-2 py-2 text-[12px] font-bold text-cream transition active:scale-[0.97] disabled:opacity-50"
          >
            +{spec.prefix ?? ''}
            {amount}
            {spec.prefix ? '' : ` ${vocab.unitShort}`}
          </button>
        ))}
      </div>

      <div className="mt-2 flex gap-1.5">
        <input
          className="ff-input !py-2 flex-1 text-[13px]"
          type="number"
          inputMode="decimal"
          step={spec.integer ? '1' : 'any'}
          min="0"
          placeholder={`Other amount${vocab.unitShort ? ` (${vocab.unitShort})` : ''}`}
          value={custom}
          onChange={(event) => setCustom(event.target.value)}
        />
        <button
          disabled={busy || custom.trim() === ''}
          onClick={async () => {
            const value = Number(custom);
            if (!Number.isFinite(value) || value < 0) {
              toast('Enter an amount', 'error');
              return;
            }
            if (await add(value)) setCustom('');
          }}
          className="ff-btn-primary px-4 py-2 text-[12px] disabled:opacity-50"
        >
          Add
        </button>
      </div>

      {!recordedToday && config.goalType === 'REDUCE' ? (
        <button
          disabled={busy}
          onClick={() => send({ action: 'record_day', itemsConsumed: 0 }, 'None today recorded')}
          className="mt-2 w-full rounded-lg border border-hairline/[0.12] py-2 text-[11px] font-bold text-slate transition hover:text-cream"
        >
          {vocab.zeroButton ?? 'None today'}
        </button>
      ) : null}

      <EntryList
        entries={entries}
        vocab={vocab}
        busy={busy}
        onEdit={(entry) => {
          setEditing(entry);
          setEditAmount(String(entry.amount));
        }}
        onDelete={(entry) => send({ action: 'delete_entry', entryId: entry.id }, 'Removed')}
      />

      <EditSheet
        entry={editing}
        amount={editAmount}
        onAmount={setEditAmount}
        unitShort={vocab.unitShort}
        busy={busy}
        onClose={() => setEditing(null)}
        onSave={async () => {
          if (!editing) return;
          const value = Number(editAmount);
          if (!Number.isFinite(value) || value < 0) {
            toast('Enter an amount', 'error');
            return;
          }
          if (await send({ action: 'edit_entry', entryId: editing.id, amount: value }, 'Updated')) {
            setEditing(null);
          }
        }}
      />
    </section>
  );
}

/* ----------------------------------------------------------- the entries */

function EntryList({
  entries,
  vocab,
  busy,
  onEdit,
  onDelete,
}: {
  entries: PactEntryRow[];
  vocab: ReturnType<typeof vocabularyFor>;
  busy: boolean;
  onEdit: (entry: PactEntryRow) => void;
  onDelete: (entry: PactEntryRow) => void;
}) {
  if (entries.length === 0) return null;
  return (
    <div className="mt-3 border-t border-hairline/[0.08] pt-2.5">
      <div className="ff-label mb-1.5">Today&apos;s entries</div>
      <ul className="space-y-1">
        {entries.map((entry) => (
          <li key={entry.id} className="flex items-center gap-2">
            <span className="flex-1 text-[12px] font-bold text-cream">
              {vocab.amount(entry.amount)}
              {entry.note ? <span className="ml-1.5 font-normal italic text-slate">{entry.note}</span> : null}
            </span>
            <span className="text-[10px] text-slate">{entry.at}</span>
            <button
              onClick={() => onEdit(entry)}
              disabled={busy}
              aria-label="Edit this entry"
              className="p-1 text-slate transition hover:text-cream"
            >
              <Icon name="pencil" size={13} />
            </button>
            <button
              onClick={() => onDelete(entry)}
              disabled={busy}
              aria-label="Remove this entry"
              className="p-1 text-slate transition hover:text-coral"
            >
              <Icon name="close" size={13} />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function EditSheet({
  entry,
  amount,
  onAmount,
  unitShort,
  busy,
  onClose,
  onSave,
}: {
  entry: PactEntryRow | null;
  amount: string;
  onAmount: (value: string) => void;
  unitShort: string;
  busy: boolean;
  onClose: () => void;
  onSave: () => void;
}) {
  if (!entry) return null;
  return (
    <div className="mt-2.5 rounded-xl border border-lime/25 bg-lime/[0.04] p-2.5">
      <div className="ff-label mb-1.5">Correct this entry</div>
      <div className="flex gap-1.5">
        <input
          className="ff-input !py-2 flex-1 text-[13px]"
          type="number"
          inputMode="decimal"
          step="any"
          min="0"
          value={amount}
          onChange={(event) => onAmount(event.target.value)}
          autoFocus
        />
        {unitShort ? (
          <span className="self-center text-[12px] font-bold text-slate">{unitShort}</span>
        ) : null}
        <button onClick={onSave} disabled={busy} className="ff-btn-primary px-4 py-2 text-[12px]">
          Save
        </button>
        <button onClick={onClose} className="ff-btn-secondary px-3 py-2 text-[12px]">
          Cancel
        </button>
      </div>
    </div>
  );
}
