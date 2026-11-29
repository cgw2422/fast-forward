import type { PactPeriod } from './pact-math';

/**
 * The blank pact form. Plain data with no React in it, so a server component
 * can build one and hand it to the client form as a prop.
 */
export type PactDraft = {
  id?: string;
  name: string;
  habitKey: string;
  goblinName: string;
  goblinStyle: string;
  motivation: string;
  mode: 'ELIMINATE' | 'REDUCE';
  startDate: string;
  endDate: string;
  limitAmount: string;
  limitPeriod: PactPeriod;
  baselineAmount: string;
  baselinePeriod: PactPeriod;
  costPerItem: string;
  trackMoney: boolean;
  shareWithSupporters: boolean;
};

export function emptyDraft(today: string): PactDraft {
  return {
    name: '',
    habitKey: '',
    goblinName: '',
    goblinStyle: 'CUP',
    motivation: '',
    mode: 'ELIMINATE',
    startDate: today,
    endDate: '',
    limitAmount: '',
    limitPeriod: 'DAY',
    baselineAmount: '',
    baselinePeriod: 'DAY',
    costPerItem: '',
    trackMoney: false,
    shareWithSupporters: false,
  };
}
