import {
  habitNounFor,
  presetFor,
  type GoalType,
  type PactConfig,
  type PactPeriod,
  type PactPreset,
  type UnitKey,
} from './pact-config';

/**
 * The pact form's state. Plain data with no React in it, so a server component
 * can build one and hand it to the client form as a prop.
 *
 * Numbers are held as strings because that is what an input gives us, and an
 * empty string has to stay distinguishable from zero.
 */
export type PactDraft = {
  id?: string;
  /** Which preset this started from. Only ever a starting point. */
  habitKey: string;
  name: string;
  goblinName: string;
  goblinStyle: string;
  goblinIcon: string;
  motivation: string;
  goalType: GoalType;
  unit: UnitKey;
  /** What one of them is called, when the unit is CUSTOM. */
  unitLabel: string;
  targetAmount: string;
  targetPeriod: PactPeriod;
  baselineAmount: string;
  baselinePeriod: PactPeriod;
  costPerUnit: string;
  trackMoney: boolean;
  /** Day counts the person wants to celebrate. */
  milestoneDays: number[];
  startDate: string;
  endDate: string;
  shareWithSupporters: boolean;
};

export function emptyDraft(today: string): PactDraft {
  return {
    habitKey: '',
    name: '',
    goblinName: '',
    goblinStyle: 'CUP',
    goblinIcon: '',
    motivation: '',
    goalType: 'ABSTAIN',
    unit: 'TIMES',
    unitLabel: '',
    targetAmount: '',
    targetPeriod: 'DAY',
    baselineAmount: '',
    baselinePeriod: 'DAY',
    costPerUnit: '',
    trackMoney: false,
    milestoneDays: [],
    startDate: today,
    endDate: '',
    shareWithSupporters: false,
  };
}

/**
 * Fills a draft in from a preset without overwriting anything the person has
 * already typed themselves. Picking "Social media" should set up minutes and a
 * thirty-minute limit; it should not throw away a goblin they have named.
 */
export function applyPreset(draft: PactDraft, preset: PactPreset): PactDraft {
  const previous = presetFor(draft.habitKey);
  const untouched = (value: string, fromPreset: string) => !value.trim() || value === fromPreset;

  return {
    ...draft,
    habitKey: preset.key,
    name: untouched(draft.name, defaultName(previous)) ? defaultName(preset) : draft.name,
    goblinName: untouched(draft.goblinName, previous.goblinName)
      ? preset.goblinName
      : draft.goblinName,
    goblinStyle:
      draft.goblinStyle === previous.goblinStyle || !draft.goblinStyle
        ? preset.goblinStyle
        : draft.goblinStyle,
    goblinIcon:
      untouched(draft.goblinIcon, previous.icon) ? preset.icon : draft.goblinIcon,
    goalType: preset.goalType,
    unit: preset.unit,
    targetAmount: preset.target === null ? '' : String(preset.target),
    targetPeriod: preset.targetPeriod,
    trackMoney: preset.trackMoney,
    costPerUnit:
      preset.costPerUnit !== null && !draft.costPerUnit ? String(preset.costPerUnit) : draft.costPerUnit,
  };
}

/**
 * The name a preset suggests, in the preset's own terms rather than "No X" for
 * everything — reading 20 minutes a day is not "No reading".
 */
export function defaultName(preset: PactPreset): string {
  if (preset.key === 'CUSTOM') return '';
  if (preset.goalType === 'ABSTAIN') return `No ${preset.label.toLowerCase()}`;
  // Moderation and habit-building keep the plain habit as the title, so the
  // dashboard reads "Social media · 15 of 30 minutes".
  return preset.label;
}

/** The draft read as a configuration, so the form can preview real wording. */
export function draftToConfig(draft: PactDraft): PactConfig {
  return {
    name: draft.name || 'Your pact',
    habitNoun: habitNounFor(draft.habitKey, draft.name || 'it'),
    goblinName: draft.goblinName || 'Your goblin',
    goalType: draft.goalType,
    unit: draft.unit,
    unitLabel: draft.unitLabel || null,
    target: draft.targetAmount ? Number(draft.targetAmount) : null,
    targetPeriod: draft.targetPeriod,
    baseline: draft.baselineAmount ? Number(draft.baselineAmount) : null,
    baselinePeriod: draft.baselinePeriod,
    costPerUnit: draft.costPerUnit ? Number(draft.costPerUnit) : null,
    trackMoney: draft.trackMoney,
  };
}

/** What is wrong with the draft, in the order a person would hit it. */
export function draftProblem(draft: PactDraft): string | null {
  if (!draft.habitKey) return 'Pick what you want to work on';
  if (!draft.name.trim()) return 'Give your pact a name';
  if (!draft.goblinName.trim()) return 'Name your goblin';
  if (draft.unit === 'CUSTOM' && !draft.unitLabel.trim()) return 'Say what you are counting';
  if (draft.goalType !== 'ABSTAIN') {
    const target = Number(draft.targetAmount);
    if (!draft.targetAmount.trim() || !Number.isFinite(target) || target <= 0) {
      return draft.goalType === 'REDUCE' ? 'Set your limit' : 'Set your target';
    }
  }
  if (draft.trackMoney) {
    const cost = Number(draft.costPerUnit);
    if (!draft.costPerUnit.trim() || !Number.isFinite(cost) || cost <= 0) {
      return 'Add what one costs, or turn off money tracking';
    }
  }
  if (!draft.startDate) return 'Choose a starting date';
  if (draft.endDate && draft.endDate < draft.startDate) return 'The end date is before the start';
  return null;
}

/** What the API wants, from what the form holds. */
export function draftPayload(draft: PactDraft, mode: 'create' | 'edit') {
  return {
    action: mode === 'create' ? ('create' as const) : ('update' as const),
    ...(draft.id ? { id: draft.id } : {}),
    name: draft.name.trim(),
    habitKey: draft.habitKey || 'CUSTOM',
    goblinName: draft.goblinName.trim(),
    goblinStyle: draft.goblinStyle,
    goblinIcon: draft.goblinIcon || null,
    motivation: draft.motivation.trim() || null,
    mode: draft.goalType === 'ABSTAIN' ? ('ELIMINATE' as const) : draft.goalType,
    unit: draft.unit,
    unitLabel: draft.unit === 'CUSTOM' ? draft.unitLabel.trim() || null : null,
    targetAmount: draft.goalType === 'ABSTAIN' ? null : Number(draft.targetAmount),
    targetPeriod: draft.targetPeriod,
    baselineAmount: draft.baselineAmount ? Number(draft.baselineAmount) : null,
    baselinePeriod: draft.baselinePeriod,
    costPerItem: draft.trackMoney && draft.costPerUnit ? Number(draft.costPerUnit) : null,
    trackMoney: draft.trackMoney,
    milestoneDays: [...new Set(draft.milestoneDays)].filter((d) => d > 0).sort((a, b) => a - b),
    startDate: draft.startDate,
    endDate: draft.endDate || null,
    shareWithSupporters: draft.shareWithSupporters,
  };
}

/**
 * Which questions this pact actually needs. Nobody is asked for a limit on a
 * pact about stopping, or for a price on reading twenty minutes a day.
 */
export function relevantSteps(draft: PactDraft): StepKey[] {
  const steps: StepKey[] = ['habit', 'goal', 'unit'];
  if (draft.goalType !== 'ABSTAIN') steps.push('target');
  // A yes/no habit has no amount to compare, so a "before" figure means nothing.
  if (draft.unit !== 'DONE') steps.push('baseline');
  // Nothing to price when the amount already is money, when there is nothing
  // to count, or when the habit is one you are adding rather than cutting.
  if (draft.unit !== 'DOLLARS' && draft.unit !== 'DONE' && draft.goalType !== 'BUILD') {
    steps.push('cost');
  }
  steps.push('goblin', 'why');
  return steps;
}

export type StepKey = 'habit' | 'goal' | 'unit' | 'target' | 'baseline' | 'cost' | 'goblin' | 'why';
