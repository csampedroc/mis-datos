import type { DirectoryEntry } from './companies';
import { searchKey } from './search-key';

/** The directory company with this exact name, ignoring case and accents. */
export function findByName(entries: DirectoryEntry[], name: string): DirectoryEntry | undefined {
  const key = searchKey(name);
  return key ? entries.find((entry) => searchKey(entry.name) === key) : undefined;
}
