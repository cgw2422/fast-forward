/**
 * What to call someone. A display name chosen in setup wins over the name on
 * the account, and everything falls back to the first word of the account
 * name so nothing ever renders empty.
 */
export function preferredName(person: { name: string; displayName?: string | null }): string {
  const chosen = person.displayName?.trim();
  if (chosen) return chosen;
  return person.name.split(' ')[0] || person.name;
}

/**
 * One word, for places that greet someone rather than identify them.
 *
 * `preferredName` honours a chosen display name as written, which is right on
 * a profile card but reads oddly in "Good afternoon, Cody Williams." This
 * always reduces to the first word.
 */
export function firstName(person: { name: string; displayName?: string | null }): string {
  const chosen = (person.displayName?.trim() || person.name || '').trim();
  const first = chosen.split(/\s+/)[0];
  return first || chosen || 'there';
}
