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
}[] = [
  // Appears only in the days after a week closes, and disappears once opened.
  { key: 'recap', label: 'Weekly recap', hint: 'Shown when a new recap is ready', conditional: true },
  { key: 'challenge', label: 'Challenge day', hint: 'Day count and days remaining' },
  { key: 'fasting', label: 'The Fast Lane', hint: 'Current or last fast', module: 'FASTING' },
  { key: 'calories', label: 'Food & calories', hint: "Today's total against your target", module: 'CALORIES' },
  { key: 'popPact', label: 'My Pacts', hint: 'Your current streak and goblin', module: 'POP_PACT' },
  { key: 'water', label: 'Hydration Station', hint: 'Water against your goal', module: 'WATER' },
  { key: 'walking', label: 'Walk This Weigh', hint: 'Minutes and steps', module: 'WALKING' },
  { key: 'weight', label: 'Weight', hint: 'Latest weigh-in and trend', module: 'WEIGHT' },
  { key: 'habits', label: "Today's Votes", hint: 'Tiny wins to tick off', module: 'HABITS' },
  { key: 'vitals', label: 'Vitals', hint: 'Blood pressure, heart rate, sleep, glucose, ketones' },
  { key: 'ruck', label: 'Pack It Forward', hint: 'Rucking and pack weight', module: 'RUCKING' },
  { key: 'electrolytes', label: 'Electrolytes', hint: "Today's servings", module: 'ELECTROLYTES' },
  { key: 'checkIn', label: 'Check-in', hint: 'Whether today is written down', module: 'DAILY_CHECKIN' },
  { key: 'messages', label: 'Family messages', hint: 'Pinned and unread encouragement', conditional: true },
  // Only for people who actually support someone, so it never takes space on
  // a dashboard it does not apply to.
  {
    key: 'supporting',
    label: 'People I support',
    hint: 'Their streaks, and a tap to cheer them on',
    conditional: true,
  },
  { key: 'photos', label: 'Forward Focus', hint: 'Progress photo reminders', module: 'PHOTOS', conditional: true },
  { key: 'quickLinks', label: "Today's timeline", hint: 'A link to everything logged today' },
];

export const DEFAULT_CARD_ORDER = DASHBOARD_CARDS.map((c) => c.key);

export type CardPreference = {
  key: string;
  visible: boolean;
  /** Pinned cards are shown first, above the rest. */
  pinned: boolean;
  /** Collapsed cards show their headline row only. */
  collapsed: boolean;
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
    .map(({ key, visible, pinned, collapsed }) => ({ key, visible, pinned, collapsed }));
}

/** Replaces the whole layout in one go; keys the user cannot use are ignored. */
export async function saveDashboardLayout(
  userId: string,
  order: { key: string; visible: boolean; pinned?: boolean; collapsed?: boolean }[]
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
        },
        create: {
          userId,
          cardKey: entry.key,
          visible: entry.visible,
          sortOrder: index,
          pinned: entry.pinned ?? false,
          collapsed: entry.collapsed ?? false,
        },
      })
    )
  );
}
