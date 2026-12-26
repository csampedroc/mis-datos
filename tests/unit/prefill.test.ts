import { describe, expect, it } from 'vitest';
import { saveCase, savePrefill, takeCase, takePrefill } from '../../src/lib/prefill';

function memoryStorage(): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> {
  const items = new Map<string, string>();
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, value),
    removeItem: (key) => void items.delete(key),
  };
}

const SUGGESTED = 'Dejen de llamarme.';

describe('takePrefill', () => {
  it('hands the suggested request once, and only to its right', () => {
    const storage = memoryStorage();
    savePrefill('oposicion', SUGGESTED, () => storage);

    expect(takePrefill('acceso', () => storage)).toBeNull();
    expect(takePrefill('oposicion', () => storage)).toBe(SUGGESTED);
    expect(takePrefill('oposicion', () => storage)).toBeNull();
  });

  it('gives up quietly when the browser blocks storage', () => {
    const blocked = () => {
      throw new DOMException('blocked', 'SecurityError');
    };

    expect(() => savePrefill('oposicion', SUGGESTED, blocked)).not.toThrow();
    expect(takePrefill('oposicion', blocked)).toBeNull();
  });
});

describe('takeCase', () => {
  it('hands the case once, without mixing it with a suggested request', () => {
    const storage = memoryStorage();
    savePrefill('oposicion', SUGGESTED, () => storage);

    expect(saveCase('Me llaman a diario.', () => storage)).toBe(true);
    expect(takeCase(() => storage)).toBe('Me llaman a diario.');
    expect(takeCase(() => storage)).toBeNull();
    expect(takePrefill('oposicion', () => storage)).toBe(SUGGESTED);
  });

  it('says so when the browser blocks storage', () => {
    const blocked = () => {
      throw new DOMException('blocked', 'SecurityError');
    };

    expect(saveCase('Me llaman a diario.', blocked)).toBe(false);
    expect(takeCase(blocked)).toBeNull();
  });
});
