import type { DirectoryEntry } from './companies';
import { LOCALE, searchKey } from './search-key';

/** The directory company with this exact name, ignoring case and accents. */
export function findByName(entries: DirectoryEntry[], name: string): DirectoryEntry | undefined {
  const key = searchKey(name);
  return key ? entries.find((entry) => searchKey(entry.name) === key) : undefined;
}

/** Companies whose name contains the query, ignoring case and accents; none for an empty query. */
export function searchCompanies(entries: DirectoryEntry[], query: string): DirectoryEntry[] {
  const key = searchKey(query);
  if (!key) return [];
  return entries
    .filter((entry) => searchKey(entry.name).includes(key))
    .sort((a, b) => a.name.localeCompare(b.name, LOCALE));
}

/** The recipient after a rename: the directory's email, none for a web form, never a stale one. */
export function recipientFor(
  entries: DirectoryEntry[],
  previousName: string,
  nextName: string,
  email: string,
): string {
  const next = findByName(entries, nextName);
  if (next?.channel.type === 'email') return next.channel.value;
  if (next?.channel.type === 'web_form') return '';
  const previous = findByName(entries, previousName);
  const filledByPrevious = previous?.channel.type === 'email' && previous.channel.value === email;
  return filledByPrevious ? '' : email;
}
