import type { DirectoryEntry } from './companies';
import { LOCALE, searchKey } from './search-key';

/** The directory company with this exact name, ignoring case and accents. */
export function findByName(entries: DirectoryEntry[], name: string): DirectoryEntry | undefined {
  const key = searchKey(name);
  return key ? entries.find((entry) => searchKey(entry.name) === key) : undefined;
}

/** Companies whose name contains the query, ignoring case and accents, in alphabetical order. */
export function searchCompanies(entries: DirectoryEntry[], query: string): DirectoryEntry[] {
  const key = searchKey(query);
  return entries
    .filter((entry) => searchKey(entry.name).includes(key))
    .sort((a, b) => a.name.localeCompare(b.name, LOCALE));
}
