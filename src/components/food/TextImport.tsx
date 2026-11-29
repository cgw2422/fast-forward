'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useToast } from '@/components/ui/Toast';
import { NutritionConfirm, ParseFailure } from '@/components/food/NutritionConfirm';
import { draftFromParsed, draftsToPayload, type DraftFood, type MealSlotKey } from '@/lib/nutrition-draft';
import { AI_PROMPT, parseNutritionText } from '@/lib/nutrition-parse';

const EXAMPLE = `Chicken burrito bowl: 740 cal, 38g protein, 82g carbs, 27g fat, 1200mg sodium
Side of guacamole: 230 cal, 2g protein, 8g carbs, 22g fat`;

/**
 * Paste nutrition from anywhere — an assistant's reply, a restaurant page, a
 * spreadsheet — and have it read into editable rows.
 *
 * The parsing is all local. Nothing is sent anywhere until the person presses
 * save, and then only the values they confirmed.
 */
export function TextImport({
  date,
  slot,
  onDone,
  onCancel,
}: {
  date: string;
  slot: MealSlotKey;
  onDone: () => void;
  onCancel: () => void;
}) {
  const router = useRouter();
  const { toast } = useToast();

  const [text, setText] = useState('');
  const [drafts, setDrafts] = useState<DraftFood[] | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [failed, setFailed] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  function read(input: string) {
    const result = parseNutritionText(input);
    if (result.foods.length === 0) {
      setFailed(result.warnings);
      setDrafts(null);
      return;
    }
    setFailed(null);
    setWarnings(result.warnings);
    setDrafts(result.foods.map((food) => draftFromParsed(food, slot)));
  }

  async function pasteFromClipboard() {
    try {
      const clip = await navigator.clipboard.readText();
      if (!clip.trim()) {
        toast('The clipboard is empty', 'info');
        return;
      }
      setText(clip);
      read(clip);
    } catch {
      // Safari refuses without a user gesture it recognises, and Firefox has
      // no read permission at all. The textarea is always there.
      toast('Paste into the box below instead', 'info');
    }
  }

  async function copyPrompt() {
    try {
      await navigator.clipboard.writeText(AI_PROMPT);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      toast('Could not reach the clipboard — select the text below instead', 'error');
      setCopied(false);
    }
  }

  async function save() {
    if (!drafts) return;
    setBusy(true);
    const response = await fetch('/api/food/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ foods: draftsToPayload(drafts), date, source: 'paste' }),
    });
    setBusy(false);
    if (response.ok) {
      const data = await response.json().catch(() => ({}));
      toast(data.achievement ? `🏆 ${data.achievement}` : `+${data.calories ?? 0} cal`);
      router.refresh();
      onDone();
    } else {
      const data = await response.json().catch(() => ({}));
      toast(data.error ?? 'Could not save that', 'error');
    }
  }

  if (drafts) {
    return (
      <NutritionConfirm
        drafts={drafts}
        onChange={setDrafts}
        warnings={warnings}
        busy={busy}
        onSave={save}
        onCancel={() => setDrafts(null)}
      />
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-[12px] leading-relaxed text-slate">
        Paste anything with nutrition in it — a reply from ChatGPT or Claude, a restaurant page, a
        table, even JSON. It is read here on your device, and you get to check every number before
        it is saved.
      </p>

      <div className="rounded-xl border border-lime/25 bg-lime/[0.05] p-3">
        <div className="mb-1.5 text-[12px] font-bold text-cream">
          Don&apos;t have the numbers yet?
        </div>
        <p className="mb-2.5 text-[11px] leading-relaxed text-slate">
          Copy a prompt, paste it into whichever assistant you use, add what you ate, then bring the
          answer back here.
        </p>
        <button onClick={copyPrompt} className="ff-btn-primary w-full py-2.5 text-[12px]">
          {copied ? '✓ Prompt copied' : 'Copy AI prompt'}
        </button>
      </div>

      <div className="flex gap-2">
        <button onClick={pasteFromClipboard} className="ff-btn-secondary flex-1 py-2.5 text-[12px]">
          📋 Paste from clipboard
        </button>
        <button
          onClick={() => {
            setText(EXAMPLE);
            read(EXAMPLE);
          }}
          className="ff-btn-secondary flex-1 py-2.5 text-[12px]"
        >
          Try an example
        </button>
      </div>

      <textarea
        className="ff-input min-h-[180px] resize-y font-mono text-[12px] leading-relaxed"
        placeholder={`Paste here, for example:\n\n${EXAMPLE}`}
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          if (failed) setFailed(null);
        }}
      />

      {failed ? <ParseFailure messages={failed} onRetry={() => setFailed(null)} /> : null}

      <div className="flex gap-2">
        <button onClick={onCancel} className="ff-btn-secondary flex-1 py-3 text-[13px]">
          Cancel
        </button>
        <button
          onClick={() => read(text)}
          disabled={!text.trim()}
          className="ff-btn-primary flex-[2] py-3 text-[13px] disabled:opacity-50"
        >
          Read it
        </button>
      </div>
    </div>
  );
}
