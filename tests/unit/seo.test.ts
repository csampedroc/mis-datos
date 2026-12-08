import { describe, expect, it } from 'vitest';
import { canonicalPath } from '../../src/lib/seo';

describe('canonicalPath', () => {
  it.each([
    ['/index.html', '/'],
    ['/', '/'],
    ['/plazos.html', '/plazos'],
    ['/derechos/acceso.html', '/derechos/acceso'],
    ['/plazos', '/plazos'],
  ])('%s -> %s', (pathname, expected) => {
    expect(canonicalPath(pathname)).toBe(expected);
  });
});
