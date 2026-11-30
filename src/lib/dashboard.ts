import 'server-only';
import { prisma } from './prisma';
import type { AppContext } from './context';
import type { TrackingModule } from '@prisma/client';

/**
 * The dashboard is a list of cards the person can reorder and hide. Each entry
 * names the module that must be on for the card to be available at all, so a
 * hidden module never leaves a dead card in the list.
 */
export const DASHBOARD_CARDS: {
  key: string;
  label: string;
  hint: string;
  module?: TrackingModule;
  /** Cards that only appear when there is something to say. */
  conditional?: boolean;
  /**
   * Starts life in the "More" group: real trackers, used less often than the
   * daily ones. Anybody can move them out, and their own choice wins.
   */
  secondary?: boolean;
}[] = [
  // Appears only in the days after a week closes, and can be dismissed.
  { key: 'recap', label: 'Weekly recap', hint: 'Shown when a new recap is ready', conditional: true },
  // Votes come first: they are the thing the day is actually scored on.
  { key: 'habits', label: "Today's Votes", hint: 'Tiny wins to tick off', module: 'HABITS' },
  { key: 'calories', label: 'Food & calories', hint: "Today's total against your target", module: 'CALORIES' },
  { key: 'water', label: 'Hydration Station', hint: 'Water against your goal', module: 'WATER' },
  { key: 'walking', label: 'Walk This Weigh', hint: 'Minutes and steps', module: 'WALKING' },
  { key: 'weight', label: 'Weight', hint: 'Latest weigh-in and trend', module: 'WEIGHT' },
  { key: 'fasting', label: 'The Fast Lane', hint: 'Current or last fast', module: 'FASTING' },
  { key: 'checkIn', label: 'Check-in', hint: 'Whether today is written down', module: 'DAILY_CHECKIN' },
  { key: 'vitals', label: 'Vitals', hint: 'Blood pressure, heart rate, sleep, glucose, ketones', secondary: true },
  { key: 'ruck', label: 'Pack It Forward', hint: 'Rucking and pack weight', module: 'RUCKING', secondary: true },
  { key: 'electrolytes', label: 'Electrolytes', hint: "Today's servings", module: 'ELECTROLYTES', secondary: true },
  { key: 'photos', label: 'Forward Focus', hint: 'Progress photo reminders', module: 'PHOTOS', conditional: true, secondary: true },
  { key: 'quickLinks', label: "Today's timeline", hint: 'A link to everything logged today', secondary: true },
];

export const DEFAULT_CARD_ORDER = DASHBOARD_CARDS.map((c) => c.key);

export type CardPreference = {
  key: string;
  visible: boolean;
  /** Pinned cards are shown first, above the rest. */
  pinned: boolean;
  /** Collapsed cards show their headline row only. */
  collapsed: boolean;
  /** In the "More" group, which opens on request. */
  inMore: boolean;
};

/**
 * The person's card order, filtered to what their modules actually allow.
 * Unknown keys (from an older version) are dropped; new cards appear at the
 * position the default order gives them rather than at the end.
 */
export async function getDashboardLayout(ctx: AppContext): Promise<CardPreference[]> {
  const saved = await prisma.dashboardCard.findMany({
    where: { userId: ctx.user.id },
    orderBy: { sortOrder: 'asc' },
  });
  const savedByKey = new Map(saved.map((row) => [row.cardKey, row]));

  const available = DASHBOARD_CARDS.filter((card) => !card.module || ctx.modules.has(card.module));

  return available
    .map((card, defaultIndex) => {
      const row = savedByKey.get(card.key);
      return {
        key: card.key,
        visible: row?.visible ?? true,
        pinned: row?.pinned ?? false,
        collapsed: row?.collapsed ?? false,
        // Their own choice wins; the default only decides for a card they
        // have never moved.
        inMore: row ? row.inMore : (card.secondary ?? false),
        sortOrder: row?.sortOrder ?? defaultIndex,
        defaultIndex,
      };
    })
    // Pinned first, then the person's order, then the catalogue order for
    // cards they have never moved.
    .sort(
      (a, b) =>
        Number(b.pinned) - Number(a.pinned) ||
        a.sortOrder - b.sortOrder ||
        a.defaultIndex - b.defaultIndex
    )
    .map(({ key, visible, pinned, collapsed, inMore }) => ({
      key,
      visible,
      pinned,
      collapsed,
      inMore,
    }));
}

/** Replaces the whole layout in one go; keys the user cannot use are ignored. */
export async function saveDashboardLayout(
  userId: string,
  order: { key: string; visible: boolean; pinned?: boolean; collapsed?: boolean; inMore?: boolean }[]
): Promise<void> {
  const known = new Set(DASHBOARD_CARDS.map((c) => c.key));
  const rows = order.filter((entry) => known.has(entry.key));

  await prisma.$transaction(
    rows.map((entry, index) =>
      prisma.dashboardCard.upsert({
        where: { userId_cardKey: { userId, cardKey: entry.key } },
        update: {
          visible: entry.visible,
          sortOrder: index,
          pinned: entry.pinned ?? false,
          collapsed: entry.collapsed ?? false,
          inMore: entry.inMore ?? false,
        },
        create: {
          userId,
          cardKey: entry.key,
          visible: entry.visible,
          sortOrder: index,
          pinned: entry.pinned ?? false,
          collapsed: entry.collapsed ?? false,
          inMore: entry.inMore ?? false,
        },
      })
    )
  );
}
