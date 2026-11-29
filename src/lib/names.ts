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
