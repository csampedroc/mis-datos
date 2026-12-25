import { describe, expect, it } from 'vitest';
import { canonicalPath } from '../../src/lib/seo';

describe('canonicalPath', () => {
  it.each([
    ['/index.html', '/'],
    ['/', '/'],
    ['/respuesta.html', '/respuesta'],
    ['/derechos/acceso.html', '/derechos/acceso'],
    ['/respuesta', '/respuesta'],
  ])('%s -> %s', (pathname, expected) => {
    expect(canonicalPath(pathname)).toBe(expected);
  });
});
