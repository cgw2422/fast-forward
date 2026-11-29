/**
 * Encouragement: the short things one person says to another when they are
 * doing something hard.
 *
 * Pure data and pure functions — no database, no React — so the API, the
 * server components and the tests all agree on what may be sent.
 */

/** The offered phrases, in the order they are shown. */
export const ENCOURAGEMENT_PRESETS = [
  "You've got this!",
  'Proud of you!',
  'Keep showing up!',
  'One day at a time!',
  'Keep fighting your Goblin!',
  "Look how far you've come!",
  "I'm cheering for you!",
] as const;

/** How a recipient can say thank you without writing anything. */
export const ACKNOWLEDGEMENTS = [
  { emoji: '❤️', label: 'Heart' },
  { emoji: '🙏', label: 'Thank you' },
] as const;

export const MAX_ENCOURAGEMENT_LENGTH = 300;

const PRESET_SET = new Set<string>(ENCOURAGEMENT_PRESETS);
const REACTION_SET = new Set<string>(ACKNOWLEDGEMENTS.map((a) => a.emoji));

export function isPreset(text: string): boolean {
  return PRESET_SET.has(text.trim());
}

export function isAcknowledgement(emoji: string): boolean {
  return REACTION_SET.has(emoji.trim());
}

/**
 * What will actually be sent, or null when there is nothing to send. A custom
 * message is kept as typed; a preset is recognised so it can be counted and
 * re-rendered consistently.
 */
export function prepareEncouragement(
  body: string
): { body: string; preset: string | null } | null {
  const trimmed = body.trim().replace(/\s+/g, ' ');
  if (!trimmed) return null;
  if (trimmed.length > MAX_ENCOURAGEMENT_LENGTH) return null;
  return { body: trimmed, preset: isPreset(trimmed) ? trimmed : null };
}

/** The notification line for a piece of encouragement. */
export function encouragementNotification(senderFirstName: string, body: string) {
  return {
    title: `${senderFirstName} is cheering you on`,
    body: body.length > 160 ? `${body.slice(0, 157)}…` : body,
  };
}
