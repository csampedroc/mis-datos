import type { RightId } from './rights';

type SessionStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const KEY_PREFIX = 'misdatos:suggested-request:';

/** Where the suggested request for a right is kept in the tab. */
export const prefillKey = (right: RightId) => KEY_PREFIX + right;
const tabStorage = (): SessionStore => sessionStorage;

function put(key: string, text: string, storage: () => SessionStore): void {
  try {
    storage().setItem(key, text);
  } catch {
    return;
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
  put(prefillKey(right), text, storage);
}

/** The suggested request for this right, removed as it is read; none when storage is blocked. */
export function takePrefill(right: RightId, storage = tabStorage): string | null {
  return take(prefillKey(right), storage);
}
