'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Sheet, ConfirmDialog } from '@/components/ui/Sheet';
import { useToast } from '@/components/ui/Toast';

type Food = {
  id: string;
  name: string;
  brand: string | null;
  calories: number;
  servingSize: string | null;
  protein: number | null;
  carbs: number | null;
  fat: number | null;
  fiber: number | null;
  sodium: number | null;
  isFavorite: boolean;
  useCount: number;
};

type Meal = {
  id: string;
  name: string;
  itemCount: number;
  calories: number;
  items: { foodId: string; name: string; servings: number }[];
};

type Recipe = {
  id: string;
  name: string;
  servings: number;
  caloriesPerServing: number;
  ingredients: { foodId: string; name: string; servings: number }[];
};

export function FoodLibraryView({
  foods,
  meals,
  recipes,
}: {
  foods: Food[];
  meals: Meal[];
  recipes: Recipe[];
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [tab, setTab] = useState<'foods' | 'meals' | 'recipes'>('foods');
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<Food | null>(null);
  const [builder, setBuilder] = useState<{ kind: 'meal' | 'recipe'; id?: string } | null>(null);
  const [builderName, setBuilderName] = useState('');
  const [builderServings, setBuilderServings] = useState('1');
  const [picked, setPicked] = useState<{ foodId: string; name: string; servings: number }[]>([]);
  const [confirmDelete, setConfirmDelete] = useState<{ kind: string; id: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const filtered = useMemo(
    () => foods.filter((f) => f.name.toLowerCase().includes(query.toLowerCase())),
    [foods, query]
  );

  async function saveFood() {
    if (!editing) return;
    setBusy(true);
    const response = await fetch('/api/food/library', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: editing.id,
        name: editing.name,
        brand: editing.brand,
        calories: editing.calories,
        servingSize: editing.servingSize,
        protein: editing.protein,
        carbs: editing.carbs,
        fat: editing.fat,
        fiber: editing.fiber,
        sodium: editing.sodium,
      }),
    });
    setBusy(false);
    if (response.ok) {
      toast('Saved');
      setEditing(null);
      router.refresh();
    } else {
      toast('Could not save', 'error');
    }
  }

  async function toggleFavorite(food: Food) {
    await fetch('/api/food/library', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'favorite', id: food.id, isFavorite: !food.isFavorite }),
    });
    router.refresh();
  }

  async function archiveFood(id: string) {
    await fetch('/api/food/library', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'archive', id }),
    });
    setEditing(null);
    setConfirmDelete(null);
    toast('Removed from library', 'info');
    router.refresh();
  }

  async function saveBuilder() {
    if (!builder || !builderName.trim() || picked.length === 0) {
      toast('Add a name and at least one food', 'error');
      return;
    }
    setBusy(true);
    const endpoint = builder.kind === 'meal' ? '/api/food/meals' : '/api/food/recipes';
    const body =
      builder.kind === 'meal'
        ? { id: builder.id, name: builderName.trim(), items: picked.map((p) => ({ foodId: p.foodId, servings: p.servings })) }
        : {
            id: builder.id,
            name: builderName.trim(),
            servings: Number(builderServings) || 1,
            ingredients: picked.map((p) => ({ foodId: p.foodId, servings: p.servings })),
          };
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    setBusy(false);
    if (response.ok) {
      toast(builder.kind === 'meal' ? 'Meal saved' : 'Recipe saved');
      setBuilder(null);
      setPicked([]);
      setBuilderName('');
      router.refresh();
    } else {
      const data = await response.json().catch(() => ({}));
      toast(data.error ?? 'Could not save', 'error');
    }
  }

  async function removeSaved(kind: string, id: string) {
    const endpoint = kind === 'meal' ? '/api/food/meals' : '/api/food/recipes';
    await fetch(`${endpoint}?id=${id}`, { method: 'DELETE' });
    setConfirmDelete(null);
    toast('Deleted', 'info');
    router.refresh();
  }

  return (
    <div className="animate-fade-up space-y-3 pt-2 pb-4">
      <div className="flex gap-1 rounded-xl bg-surface p-1">
        {(['foods', 'meals', 'recipes'] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`flex-1 rounded-lg py-2 text-xs font-bold capitalize transition ${
              tab === t ? 'bg-lime text-midnight' : 'text-slate'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === 'foods' ? (
        <>
          <input
            className="ff-input"
            placeholder="Search foods…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {filtered.length === 0 ? (
            <div className="ff-card py-10 text-center">
              <p className="text-sm text-slate">
                {foods.length === 0
                  ? 'Nothing saved yet. Foods you log are remembered here automatically.'
                  : 'No match.'}
              </p>
            </div>
          ) : (
            <ul className="space-y-2">
              {filtered.map((food) => (
                <li key={food.id} className="ff-card flex items-center gap-3">
                  <button
                    onClick={() => toggleFavorite(food)}
                    aria-label={food.isFavorite ? 'Unfavorite' : 'Favorite'}
                    className={`text-lg ${food.isFavorite ? 'text-lime' : 'text-slate/40'}`}
                  >
                    ★
                  </button>
                  <button onClick={() => setEditing(food)} className="min-w-0 flex-1 text-left">
                    <div className="truncate text-sm font-bold text-cream">{food.name}</div>
                    <div className="truncate text-[11px] text-slate">
                      {[food.brand, food.servingSize, `used ${food.useCount}×`].filter(Boolean).join(' · ')}
                    </div>
                  </button>
                  <span className="shrink-0 text-sm font-bold text-lime">{food.calories}</span>
                </li>
              ))}
            </ul>
          )}
        </>
      ) : null}

      {tab === 'meals' ? (
        <>
          {meals.length === 0 ? (
            <div className="ff-card py-10 text-center">
              <p className="text-sm text-slate">
                Save a combination you eat often, then add the whole thing with one tap.
              </p>
            </div>
          ) : (
            <ul className="space-y-2">
              {meals.map((meal) => (
                <li key={meal.id} className="ff-card">
                  <div className="flex items-center gap-2">
                    <span className="flex-1 text-sm font-bold text-cream">{meal.name}</span>
                    <span className="text-sm font-bold text-lime">{meal.calories} cal</span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate">
                    {meal.items.map((i) => i.name).join(', ')}
                  </p>
                  <div className="mt-2 flex gap-2">
                    <button
                      onClick={() => {
                        setBuilder({ kind: 'meal', id: meal.id });
                        setBuilderName(meal.name);
                        setPicked(meal.items);
                      }}
                      className="ff-btn-secondary flex-1 py-2 text-xs"
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => setConfirmDelete({ kind: 'meal', id: meal.id })}
                      className="ff-btn-danger px-3 py-2 text-xs"
                    >
                      Delete
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <button
            onClick={() => {
              setBuilder({ kind: 'meal' });
              setBuilderName('');
              setPicked([]);
            }}
            className="ff-btn-primary w-full py-3.5"
          >
            + New saved meal
          </button>
        </>
      ) : null}

      {tab === 'recipes' ? (
        <>
          {recipes.length === 0 ? (
            <div className="ff-card py-10 text-center">
              <p className="text-sm text-slate">
                Build a recipe from ingredients and Fast Forward works out the calories per serving.
              </p>
            </div>
          ) : (
            <ul className="space-y-2">
              {recipes.map((recipe) => (
                <li key={recipe.id} className="ff-card">
                  <div className="flex items-center gap-2">
                    <span className="flex-1 text-sm font-bold text-cream">{recipe.name}</span>
                    <span className="text-sm font-bold text-lime">{recipe.caloriesPerServing} cal</span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate">
                    per serving · makes {recipe.servings} · {recipe.ingredients.length} ingredients
                  </p>
                  <div className="mt-2 flex gap-2">
                    <button
                      onClick={() => {
                        setBuilder({ kind: 'recipe', id: recipe.id });
                        setBuilderName(recipe.name);
                        setBuilderServings(String(recipe.servings));
                        setPicked(recipe.ingredients);
                      }}
                      className="ff-btn-secondary flex-1 py-2 text-xs"
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => setConfirmDelete({ kind: 'recipe', id: recipe.id })}
                      className="ff-btn-danger px-3 py-2 text-xs"
                    >
                      Delete
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <button
            onClick={() => {
              setBuilder({ kind: 'recipe' });
              setBuilderName('');
              setBuilderServings('1');
              setPicked([]);
            }}
            className="ff-btn-primary w-full py-3.5"
          >
            + New recipe
          </button>
        </>
      ) : null}

      {/* ------------------------------------------------- edit food sheet */}
      <Sheet open={editing !== null} onClose={() => setEditing(null)} title="Edit food">
        {editing ? (
          <div className="space-y-3">
            <input
              className="ff-input"
              value={editing.name}
              onChange={(e) => setEditing({ ...editing, name: e.target.value })}
            />
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="ff-label mb-1.5 block">Calories</label>
                <input
                  className="ff-input"
                  type="number"
                  value={editing.calories}
                  onChange={(e) => setEditing({ ...editing, calories: Number(e.target.value) })}
                />
              </div>
              <div>
                <label className="ff-label mb-1.5 block">Serving size</label>
                <input
                  className="ff-input"
                  value={editing.servingSize ?? ''}
                  onChange={(e) => setEditing({ ...editing, servingSize: e.target.value })}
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
                    step="any"
                    value={editing[key] ?? ''}
                    onChange={(e) =>
                      setEditing({ ...editing, [key]: e.target.value === '' ? null : Number(e.target.value) })
                    }
                  />
                </div>
              ))}
            </div>
            <p className="text-[11px] text-slate">
              Editing a saved food does not change meals you already logged.
            </p>
            <button disabled={busy} onClick={saveFood} className="ff-btn-primary w-full py-3.5">
              Save
            </button>
            <button
              onClick={() => setConfirmDelete({ kind: 'food', id: editing.id })}
              className="ff-btn-ghost w-full text-xs"
            >
              Remove from library
            </button>
          </div>
        ) : null}
      </Sheet>

      {/* ------------------------------------------------- meal / recipe builder */}
      <Sheet
        open={builder !== null}
        onClose={() => setBuilder(null)}
        title={builder?.kind === 'recipe' ? 'Recipe' : 'Saved meal'}
      >
        <div className="space-y-3">
          <input
            className="ff-input"
            placeholder={builder?.kind === 'recipe' ? 'Chili' : 'Usual breakfast'}
            value={builderName}
            onChange={(e) => setBuilderName(e.target.value)}
          />
          {builder?.kind === 'recipe' ? (
            <div>
              <label className="ff-label mb-1.5 block">Makes how many servings?</label>
              <input
                className="ff-input"
                type="number"
                inputMode="decimal"
                step="any"
                value={builderServings}
                onChange={(e) => setBuilderServings(e.target.value)}
              />
            </div>
          ) : null}

          {picked.length > 0 ? (
            <ul className="space-y-1.5">
              {picked.map((item, index) => (
                <li key={index} className="flex items-center gap-2 rounded-xl bg-midnight px-3 py-2">
                  <span className="min-w-0 flex-1 truncate text-sm text-cream">{item.name}</span>
                  <input
                    className="w-16 rounded-lg border border-white/10 bg-surface px-2 py-1 text-center text-sm text-cream"
                    type="number"
                    step="any"
                    value={item.servings}
                    onChange={(e) => {
                      const next = [...picked];
                      next[index] = { ...item, servings: Number(e.target.value) || 1 };
                      setPicked(next);
                    }}
                  />
                  <button
                    onClick={() => setPicked(picked.filter((_, i) => i !== index))}
                    className="px-1 text-slate hover:text-coral"
                    aria-label="Remove"
                  >
                    ✕
                  </button>
                </li>
              ))}
            </ul>
          ) : null}

          <div>
            <label className="ff-label mb-1.5 block">Add a food</label>
            <select
              className="ff-input"
              value=""
              onChange={(e) => {
                const food = foods.find((f) => f.id === e.target.value);
                if (food) setPicked([...picked, { foodId: food.id, name: food.name, servings: 1 }]);
              }}
            >
              <option value="">Choose…</option>
              {foods.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name} ({f.calories} cal)
                </option>
              ))}
            </select>
          </div>

          <button disabled={busy} onClick={saveBuilder} className="ff-btn-primary w-full py-3.5">
            Save
          </button>
        </div>
      </Sheet>

      <ConfirmDialog
        open={confirmDelete !== null}
        title="Delete this?"
        body="Entries you already logged keep their own copy of the nutrition, so your history is unaffected."
        confirmLabel="Delete"
        destructive
        onCancel={() => setConfirmDelete(null)}
        onConfirm={() => {
          if (!confirmDelete) return;
          if (confirmDelete.kind === 'food') archiveFood(confirmDelete.id);
          else removeSaved(confirmDelete.kind, confirmDelete.id);
        }}
      />
    </div>
  );
}
