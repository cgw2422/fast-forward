/**
 * One palette for every chart in the app, so a colour always means the same
 * thing: lime is the thing you are doing, electric is water, mint is
 * movement, coral is a setback.
 *
 * Values resolve through the same CSS variables as the rest of the UI, so
 * charts follow the light and dark themes without a second definition.
 */
export const CATEGORY = {
  calories: 'rgb(var(--c-lime))',
  protein: 'rgb(var(--c-mint))',
  carbs: 'rgb(var(--c-electric))',
  fat: 'rgb(var(--c-coral))',
  fiber: '#B98CFF',
  sodium: '#E0B33C',
  water: 'rgb(var(--c-electric))',
  electrolytes: '#E0B33C',
  weight: 'rgb(var(--c-cream))',
  trend: 'rgb(var(--c-lime))',
  goal: 'rgb(var(--c-slate))',
  activity: 'rgb(var(--c-mint))',
  steps: '#7FD4FF',
  habits: 'rgb(var(--c-lime))',
  pact: 'rgb(var(--c-coral))',
  fasting: 'rgb(var(--c-coral))',
  sleep: '#B98CFF',
  neutral: 'rgb(var(--c-slate))',
} as const;

export type CategoryKey = keyof typeof CATEGORY;

export const GRID = 'rgb(var(--c-hairline) / 0.07)';

export const AXIS = {
  stroke: 'rgb(var(--c-slate))',
  tick: { fontSize: 10, fill: 'rgb(var(--c-slate))' },
  tickLine: false,
  axisLine: false,
} as const;

export const TOOLTIP_STYLE = {
  background: 'rgb(var(--c-raised))',
  border: '1px solid rgb(var(--c-hairline) / 0.14)',
  borderRadius: 12,
  fontSize: 12,
  padding: '8px 10px',
  color: 'rgb(var(--c-cream))',
  boxShadow: '0 8px 24px -12px rgba(0,0,0,0.6)',
} as const;
