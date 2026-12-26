import type { RightId } from './rights';

type SessionStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const KEY_PREFIX = 'misdatos:suggested-request:';
const CASE_KEY = 'misdatos:case';
const tabStorage = (): SessionStore => sessionStorage;

function put(key: string, text: string, storage: () => SessionStore): boolean {
  try {
    storage().setItem(key, text);
    return true;
  } catch {
    return false;
  }
}

function take(key: string, storage: () => SessionStore): string | null {
  try {
    const store = storage();
    const text = store.getItem(key);
    store.removeItem(key);
    return text;
  } catch {
    return null;
  }
}

/** Keep the assistant's suggested request for the generator, in this tab only, never in the URL. */
export function savePrefill(right: RightId, text: string, storage = tabStorage): void {
  put(KEY_PREFIX + right, text, storage);
}

/** The suggested request for this right, removed as it is read; none when storage is blocked. */
export function takePrefill(right: RightId, storage = tabStorage): string | null {
  return take(KEY_PREFIX + right, storage);
}

/** Keep the case for /cuentame, in this tab only, never in the URL; false when storage is blocked. */
export function saveCase(text: string, storage = tabStorage): boolean {
  return put(CASE_KEY, text, storage);
}

/** The case written on the home page, removed as it is read; none when storage is blocked. */
export function takeCase(storage = tabStorage): string | null {
  return take(CASE_KEY, storage);
}
