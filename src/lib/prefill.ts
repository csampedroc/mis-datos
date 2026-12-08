import type { RightId } from './rights';

type SessionStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const KEY_PREFIX = 'misdatos:suggested-request:';
const tabStorage = (): SessionStore => sessionStorage;

/** Keep the assistant's suggested request for the generator, in this tab only, never in the URL. */
export function savePrefill(right: RightId, text: string, storage = tabStorage): void {
  try {
    storage().setItem(KEY_PREFIX + right, text);
  } catch {
    return;
  }
}

/** The suggested request for this right, removed as it is read; none when storage is blocked. */
export function takePrefill(right: RightId, storage = tabStorage): string | null {
  try {
    const store = storage();
    const text = store.getItem(KEY_PREFIX + right);
    store.removeItem(KEY_PREFIX + right);
    return text;
  } catch {
    return null;
  }
}
