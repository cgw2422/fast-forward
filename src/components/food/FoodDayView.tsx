'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Sheet, ConfirmDialog } from '@/components/ui/Sheet';
import { useToast } from '@/components/ui/Toast';
import { ProgressRing } from '@/components/ui/ProgressRing';
import { MacroBar } from '@/components/charts';
import { MacroSplit } from '@/components/food/MacroSplit';
import { LabelScanner } from '@/components/food/LabelScanner';
import { TextImport } from '@/components/food/TextImport';
import { NUTRIENTS, type NutrientKey } from '@/lib/nutrients';
import type { MealSlotKey } from '@/lib/nutrition-draft';

type Entry = {
  id: string;
  name: string;
  brand: string | null;
  slot: string;
  servings: number;
  calories: number;
  protein: number | null;
  time: string;
};

type QuickFood = {
  id: string;
  name: string;
  brand: string | null;
  calories: number;
  servingSize: string | null;
  isFavorite: boolean;
};

type Totals = { calories: number } & Partial<Record<NutrientKey, number | null>>;

/** A saved meal or recipe, logged in one tap. */
export type Bundle = {
  id: string;
  kind: 'meal' | 'recipe';
  name: string;
  detail: string;
  calories: number;
};

const SLOTS = [
  { key: 'BREAKFAST', label: 'Breakfast', icon: '🌅' },
  { key: 'LUNCH', label: 'Lunch', icon: '🥗' },
  { key: 'DINNER', label: 'Dinner', icon: '🍽' },
  { key: 'SNACK', label: 'Snacks', icon: '🍎' },
] as const;

type Method = 'scan' | 'paste' | 'manual' | 'saved';

const METHODS: { key: Method; icon: string; label: string; hint: string }[] = [
  { key: 'scan', icon: '📷', label: 'Scan a label', hint: 'Photograph the nutrition panel' },
  { key: 'paste', icon: '📋', label: 'Paste nutrition', hint: 'From an AI, a menu, anywhere' },
  { key: 'manual', icon: '✏️', label: 'Enter it myself', hint: 'Type the numbers in' },
  { key: 'saved', icon: '⭐', label: 'Saved foods', hint: 'Recent, favourites and meals' },
];

const EMPTY_FORM = {
  name: '',
  brand: '',
  calories: '',
  servingSize: '',
  protein: '',
  carbs: '',
  fat: '',
  fiber: '',
  sodium: '',
  servings: '1',
};

export function FoodDayView({
  date,
  isToday,
  goal,
  totals,
  entries,
  quickFoods,
  bundles,
  macros,
  tracked,
}: {
  date: string;
  isToday: boolean;
  /** Which macros this person chose to track; the rest stay out of the way. */
  macros: { protein: boolean; carbs: boolean; fat: boolean; fiber: boolean; sodium: boolean };
  /** The nutrients to show in the day's totals, in registry order. */
  tracked: NutrientKey[];
  goal: { calories: number; protein: number | null };
  totals: Totals;
  entries: Entry[];
  quickFoods: QuickFood[];
  bundles: Bundle[];
}) {
  const router = useRouter();
  const { toast } = useToast();

  const [addOpen, setAddOpen] = useState(false);
  const [activeSlot, setActiveSlot] = useState<string>('BREAKFAST');
  /** Which of the four ways in the person chose; null shows the picker. */
  const [method, setMethod] = useState<Method | null>(null);
  const [tab, setTab] = useState<'quick' | 'search' | 'new'>('quick');
  const [form, setForm] = useState({ ...EMPTY_FORM });
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<QuickFood[]>([]);
  const [editing, setEditing] = useState<Entry | null>(null);
  const [servingsDraft, setServingsDraft] = useState('1');
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [copyOpen, setCopyOpen] = useState(false);
  const [copyFrom, setCopyFrom] = useState('');
  const [busy, setBusy] = useState(false);

  const remaining = Math.max(0, goal.calories - Math.round(totals.calories));
  // Calories have the ring and protein has the bar, so the tiles cover the
  // rest of whatever this person chose to track.
  const extraMacros = NUTRIENTS.filter(
    (nutrient) => tracked.includes(nutrient.key) && nutrient.key !== 'calories' && nutrient.key !== 'protein'
  ).map((nutrient) => ({
    label: nutrient.short,
    value: totals[nutrient.key] ?? null,
    unit: nutrient.unit === 'kcal' ? '' : nutrient.unit,
    goal: null as number | null,
  }));

  const over = Math.round(totals.calories) - goal.calories;
  const progress = goal.calories > 0 ? totals.calories / goal.calories : 0;

  const bySlot = useMemo(() => {
    const map = new Map<string, Entry[]>();
    for (const slot of SLOTS) map.set(slot.key, []);
    for (const entry of entries) map.get(entry.slot)?.push(entry);
    return map;
  }, [entries]);

  // Debounced library search.
  useEffect(() => {
    if (tab !== 'search') return;
    const id = setTimeout(async () => {
      const response = await fetch(`/api/food/library?q=${encodeURIComponent(query)}&mode=name`);
      if (response.ok) setResults((await response.json()).items ?? []);
    }, 220);
    return () => clearTimeout(id);
  }, [query, tab]);

  async function post(body: Record<string, unknown>, success?: string) {
    setBusy(true);
    const response = await fetch('/api/food', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...body, date, slot: activeSlot }),
    });
    const data = await response.json().catch(() => ({}));
    setBusy(false);
    if (!response.ok) {
      toast(data.error ?? 'Could not log that', 'error');
      return false;
    }
    toast(success ?? (data.calories !== undefined ? `+${data.calories} cal` : 'Logged'));
    router.refresh();
    return true;
  }

  async function logNew() {
    const calories = Number(form.calories);
    if (!form.name.trim() || !Number.isFinite(calories)) {
      toast('Name and calories are required', 'error');
      return;
    }
    const num = (v: string) => (v.trim() === '' ? null : Number(v));
    const ok = await post({
      name: form.name.trim(),
      brand: form.brand || null,
      calories,
      servingSize: form.servingSize || null,
      protein: num(form.protein),
      carbs: num(form.carbs),
      fat: num(form.fat),
      fiber: num(form.fiber),
      sodium: num(form.sodium),
      servings: Number(form.servings) || 1,
    });
    if (ok) {
      setForm({ ...EMPTY_FORM });
      setAddOpen(false);
    }
  }

  async function updateEntry() {
    if (!editing) return;
    setBusy(true);
    const response = await fetch('/api/food', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: editing.id, servings: Number(servingsDraft) || 1 }),
    });
    setBusy(false);
    if (response.ok) {
      toast('Updated');
      setEditing(null);
      router.refresh();
    } else {
      toast('Could not update', 'error');
    }
  }

  async function removeEntry(id: string) {
    const response = await fetch(`/api/food?id=${id}`, { method: 'DELETE' });
    setConfirmDelete(null);
    setEditing(null);
    if (response.ok) {
      toast('Removed', 'info');
      router.refresh();
    }
  }

  async function copyDay() {
    if (!copyFrom) return;
    setBusy(true);
    const response = await fetch('/api/food', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fromDate: copyFrom, toDate: date }),
    });
    const data = await response.json().catch(() => ({}));
    setBusy(false);
    if (response.ok) {
      toast(`Copied ${data.copied} items`);
      setCopyOpen(false);
      router.refresh();
    } else {
      toast(data.error ?? 'Could not copy', 'error');
    }
  }

  const shiftDate = (days: number) => {
    const d = new Date(`${date}T12:00:00.000Z`);
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
  };

  return (
    <div className="animate-fade-up space-y-3 pt-2 pb-4">
      {/* day navigation */}
      <div className="flex items-center justify-between">
        <Link href={`/food?date=${shiftDate(-1)}`} className="ff-btn-secondary px-3 py-2 text-xs">
          ← Prev
        </Link>
        {isToday ? (
          <span className="text-xs font-bold uppercase tracking-widest text-lime">Today</span>
        ) : (
          <Link href="/food" className="text-xs font-bold uppercase tracking-widest text-lime">
            Jump to today
          </Link>
        )}
        <Link href={`/food?date=${shiftDate(1)}`} className="ff-btn-secondary px-3 py-2 text-xs">
          Next →
        </Link>
      </div>

      {/* calorie summary — framed neutrally, never rewarding a deficit */}
      <div className="ff-card flex items-center gap-4">
        <ProgressRing value={progress} size={116} stroke={11} color="#C7F43D">
          <div className="text-[1.45rem] font-black leading-none text-cream">
            {Math.round(totals.calories)}
          </div>
          <div className="text-[10px] font-semibold text-slate">of {goal.calories}</div>
        </ProgressRing>
        <div className="min-w-0 flex-1">
          <div className="ff-label text-lime">Calories</div>
          <p className="mt-1 text-sm font-semibold text-cream">
            {over > 0 ? `${over} over target` : `${remaining} left today`}
          </p>
          {macros.protein ? (
            <div className="mt-3">
              <MacroBar
                label="Protein"
                value={totals.protein ?? 0}
                goal={goal.protein}
                category="protein"
              />
            </div>
          ) : null}
          {extraMacros.length > 0 ? (
            <div
              className="mt-2.5 grid gap-2 text-center"
              style={{ gridTemplateColumns: `repeat(${Math.min(extraMacros.length, 3)}, minmax(0, 1fr))` }}
            >
              {extraMacros.map((macro) => (
                <Macro
                  key={macro.label}
                  label={macro.label}
                  value={macro.value}
                  unit={macro.unit}
                  goal={macro.goal}
                />
              ))}
            </div>
          ) : null}
        </div>
      </div>

      {macros.carbs || macros.fat ? (
        <div className="ff-card">
          <div className="ff-label mb-2.5">Where the energy came from</div>
          <MacroSplit
            protein={macros.protein ? (totals.protein ?? null) : null}
            carbs={macros.carbs ? (totals.carbs ?? null) : null}
            fat={macros.fat ? (totals.fat ?? null) : null}
          />
        </div>
      ) : null}

      {/* meals */}
      {SLOTS.map((slot) => {
        const items = bySlot.get(slot.key) ?? [];
        const slotCalories = items.reduce((sum, e) => sum + e.calories, 0);
        return (
          <div key={slot.key} className="ff-card">
            <div className="mb-2 flex items-center gap-2">
              <span className="text-base">{slot.icon}</span>
              <span className="flex-1 text-sm font-bold text-cream">{slot.label}</span>
              <span className="text-xs font-bold text-slate">{slotCalories} cal</span>
            </div>

            {items.length > 0 ? (
              <ul className="divide-y divide-white/[0.05]">
                {items.map((entry) => (
                  <li key={entry.id}>
                    <button
                      onClick={() => {
                        setEditing(entry);
                        setServingsDraft(String(entry.servings));
                      }}
                      className="flex w-full items-center gap-3 py-2.5 text-left"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-cream">
                          {entry.name}
                          {entry.servings !== 1 ? (
                            <span className="text-slate"> ×{entry.servings}</span>
                          ) : null}
                        </span>
                        {entry.brand ? (
                          <span className="block truncate text-[11px] text-slate">{entry.brand}</span>
                        ) : null}
                      </span>
                      <span className="shrink-0 text-sm font-bold text-cream">{entry.calories}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}

            <button
              onClick={() => {
                setActiveSlot(slot.key);
                setTab(quickFoods.length > 0 ? 'quick' : 'new');
                setMethod(null);
                setAddOpen(true);
              }}
              className="mt-2 w-full rounded-xl border border-white/10 py-2 text-xs font-bold text-slate transition active:scale-[0.99]"
            >
              + Add to {slot.label.toLowerCase()}
            </button>
          </div>
        );
      })}

      <div className="flex gap-2">
        <button onClick={() => setCopyOpen(true)} className="ff-btn-secondary flex-1 py-3 text-xs">
          Copy a previous day
        </button>
        <Link href="/food/library" className="ff-btn-secondary flex-1 py-3 text-center text-xs">
          Food library
        </Link>
      </div>

      {/* ------------------------------------------------------- add sheet */}
      <Sheet
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title={
          method === null
            ? `Add to ${activeSlot.toLowerCase()}`
            : (METHODS.find((entry) => entry.key === method)?.label ?? 'Add food')
        }
      >
        {/* Four ways in. Everything below is one of them. */}
        {method === null ? (
          <div className="grid grid-cols-2 gap-2">
            {METHODS.map((entry) => (
              <button
                key={entry.key}
                onClick={() => {
                  setMethod(entry.key);
                  if (entry.key === 'saved') setTab('quick');
                }}
                className="flex flex-col items-start gap-0.5 rounded-2xl border border-hairline/[0.1] bg-midnight p-3.5 text-left transition active:scale-[0.98]"
              >
                <span className="text-xl">{entry.icon}</span>
                <span className="text-[13px] font-bold text-cream">{entry.label}</span>
                <span className="text-[10px] leading-snug text-slate">{entry.hint}</span>
              </button>
            ))}
          </div>
        ) : (
          <button
            onClick={() => setMethod(null)}
            className="mb-3 flex items-center gap-1 text-[12px] font-bold text-slate transition hover:text-cream"
          >
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
              <path d="m15 18-6-6 6-6" />
            </svg>
            All four ways
          </button>
        )}

        {method === 'scan' ? (
          <LabelScanner
            date={date}
            slot={activeSlot as MealSlotKey}
            onDone={() => setAddOpen(false)}
            onCancel={() => setMethod(null)}
          />
        ) : null}

        {method === 'paste' ? (
          <TextImport
            date={date}
            slot={activeSlot as MealSlotKey}
            onDone={() => setAddOpen(false)}
            onCancel={() => setMethod(null)}
          />
        ) : null}

        {method === 'saved' ? (
          <div className="mb-3 flex gap-1 rounded-xl bg-midnight p-1">
            {(['quick', 'search'] as const).map((t) => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`flex-1 rounded-lg py-2 text-[11px] font-bold transition ${
                  tab === t ? 'bg-lime text-midnight' : 'text-slate'
                }`}
              >
                {t === 'quick' ? 'Recent & meals' : 'Search'}
              </button>
            ))}
          </div>
        ) : null}

        {method === 'saved' && tab === 'quick' && bundles.length > 0 ? (
          <div className="mb-3">
            <div className="ff-label mb-1.5">Saved meals and recipes</div>
            <ul className="space-y-1.5">
              {bundles.map((bundle) => (
                <li key={`${bundle.kind}-${bundle.id}`}>
                  <button
                    disabled={busy}
                    onClick={async () => {
                      const body =
                        bundle.kind === 'meal'
                          ? { mealId: bundle.id, servings: 1 }
                          : { recipeId: bundle.id, servings: 1 };
                      if (await post(body)) setAddOpen(false);
                    }}
                    className="flex w-full items-center gap-3 rounded-xl border border-hairline/[0.08] bg-midnight px-4 py-3 text-left transition active:scale-[0.99]"
                  >
                    <span className="shrink-0 text-base">{bundle.kind === 'meal' ? '🍱' : '🥘'}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-bold text-cream">{bundle.name}</span>
                      <span className="block truncate text-[11px] text-slate">{bundle.detail}</span>
                    </span>
                    <span className="shrink-0 text-sm font-bold text-lime">{bundle.calories}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {method === 'saved' && tab === 'quick' ? (
          quickFoods.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate">
              Nothing saved yet. Add a food and it&apos;s remembered for next time.
            </p>
          ) : (
            <ul className="max-h-[50vh] space-y-1.5 overflow-y-auto">
              {quickFoods.map((food) => (
                <li key={food.id}>
                  <button
                    disabled={busy}
                    onClick={async () => {
                      if (await post({ foodId: food.id, servings: 1 })) setAddOpen(false);
                    }}
                    className="flex w-full items-center gap-3 rounded-xl bg-midnight px-4 py-3 text-left transition active:scale-[0.99]"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-bold text-cream">
                        {food.isFavorite ? '★ ' : ''}
                        {food.name}
                      </span>
                      <span className="block truncate text-[11px] text-slate">
                        {[food.brand, food.servingSize].filter(Boolean).join(' · ')}
                      </span>
                    </span>
                    <span className="shrink-0 text-sm font-bold text-lime">{food.calories}</span>
                  </button>
                </li>
              ))}
            </ul>
          )
        ) : null}

        {method === 'saved' && tab === 'search' ? (
          <>
            <input
              className="ff-input mb-3"
              placeholder="Search your foods…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              autoFocus
            />
            <ul className="max-h-[45vh] space-y-1.5 overflow-y-auto">
              {results.map((food) => (
                <li key={food.id}>
                  <button
                    disabled={busy}
                    onClick={async () => {
                      if (await post({ foodId: food.id, servings: 1 })) setAddOpen(false);
                    }}
                    className="flex w-full items-center gap-3 rounded-xl bg-midnight px-4 py-3 text-left"
                  >
                    <span className="min-w-0 flex-1 truncate text-sm font-bold text-cream">{food.name}</span>
                    <span className="shrink-0 text-sm font-bold text-lime">{food.calories}</span>
                  </button>
                </li>
              ))}
              {query && results.length === 0 ? (
                <li className="py-4 text-center text-sm text-slate">No match. Try &ldquo;New food&rdquo;.</li>
              ) : null}
            </ul>
          </>
        ) : null}

        {method === 'manual' ? (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label className="ff-label mb-1.5 block">Food name</label>
                <input
                  className="ff-input"
                  placeholder="Greek yogurt"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  autoFocus
                />
              </div>
              <div>
                <label className="ff-label mb-1.5 block">Calories</label>
                <input
                  className="ff-input text-xl font-extrabold"
                  type="number"
                  inputMode="numeric"
                  placeholder="150"
                  value={form.calories}
                  onChange={(e) => setForm({ ...form, calories: e.target.value })}
                />
              </div>
              <div>
                <label className="ff-label mb-1.5 block">Servings</label>
                <input
                  className="ff-input text-xl font-extrabold"
                  type="number"
                  inputMode="decimal"
                  step="any"
                  value={form.servings}
                  onChange={(e) => setForm({ ...form, servings: e.target.value })}
                />
              </div>
              <div>
                <label className="ff-label mb-1.5 block">Brand</label>
                <input
                  className="ff-input"
                  placeholder="Optional"
                  value={form.brand}
                  onChange={(e) => setForm({ ...form, brand: e.target.value })}
                />
              </div>
              <div>
                <label className="ff-label mb-1.5 block">Serving size</label>
                <input
                  className="ff-input"
                  placeholder="1 cup"
                  value={form.servingSize}
                  onChange={(e) => setForm({ ...form, servingSize: e.target.value })}
                />
              </div>
            </div>

            <div className="grid grid-cols-5 gap-2">
              {(['protein', 'carbs', 'fat', 'fiber', 'sodium'] as const).map((key) => (
                <div key={key}>
                  <label className="ff-label mb-1 block text-[9px]">{key.slice(0, 4)}</label>
                  <input
                    className="ff-input px-2 py-2 text-center text-sm"
                    type="number"
                    inputMode="decimal"
                    step="any"
                    placeholder="—"
                    value={form[key]}
                    onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                  />
                </div>
              ))}
            </div>
            <p className="text-[11px] text-slate">
              Only name and calories are required. This food is saved to your library automatically.
            </p>

            <button disabled={busy} onClick={logNew} className="ff-btn-primary w-full py-3.5">
              Log it
            </button>
          </div>
        ) : null}
      </Sheet>

      {/* ------------------------------------------------------ edit sheet */}
      <Sheet open={editing !== null} onClose={() => setEditing(null)} title={editing?.name ?? ''}>
        {editing ? (
          <>
            <label className="ff-label mb-1.5 block">Servings</label>
            <input
              className="ff-input text-2xl font-extrabold"
              type="number"
              inputMode="decimal"
              step="any"
              value={servingsDraft}
              onChange={(e) => setServingsDraft(e.target.value)}
            />
            <p className="mt-2 text-xs text-slate">
              Currently {editing.calories} cal at {editing.servings} serving
              {editing.servings === 1 ? '' : 's'} · logged {editing.time}
            </p>
            <button disabled={busy} onClick={updateEntry} className="ff-btn-primary mt-4 w-full py-3.5">
              Save
            </button>
            <button onClick={() => setConfirmDelete(editing.id)} className="ff-btn-danger mt-2 w-full py-3">
              Remove from log
            </button>
          </>
        ) : null}
      </Sheet>

      {/* ------------------------------------------------------ copy sheet */}
      <Sheet open={copyOpen} onClose={() => setCopyOpen(false)} title="Copy a previous day">
        <label className="ff-label mb-1.5 block">Copy everything logged on</label>
        <input
          className="ff-input"
          type="date"
          value={copyFrom}
          onChange={(e) => setCopyFrom(e.target.value)}
          max={date}
        />
        <p className="mt-2 text-xs text-slate">Adds to this day rather than replacing it.</p>
        <button disabled={busy || !copyFrom} onClick={copyDay} className="ff-btn-primary mt-4 w-full py-3.5">
          Copy to this day
        </button>
      </Sheet>

      <ConfirmDialog
        open={confirmDelete !== null}
        title="Remove this entry?"
        body="It comes off today's totals. Your saved food stays in the library."
        confirmLabel="Remove"
        destructive
        onCancel={() => setConfirmDelete(null)}
        onConfirm={() => confirmDelete && removeEntry(confirmDelete)}
      />
    </div>
  );
}

function Macro({
  label,
  value,
  unit,
  goal,
}: {
  label: string;
  value: number | null;
  unit: string;
  goal?: number | null;
}) {
  return (
    <div className="rounded-lg bg-midnight py-2">
      <div className="text-sm font-extrabold text-cream">
        {value ? Math.round(value) : 0}
        <span className="text-[10px] font-bold text-slate">{unit}</span>
      </div>
      <div className="text-[9px] font-bold uppercase tracking-wide text-slate">
        {label}
        {goal ? ` /${goal}` : ''}
      </div>
    </div>
  );
}
