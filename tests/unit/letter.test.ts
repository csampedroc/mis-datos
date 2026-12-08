import { describe, expect, it } from 'vitest';
import { buildMailto } from '../../src/lib/letter';

describe('buildMailto', () => {
  it('encodes recipient, subject and body', () => {
    expect(buildMailto('dpo@acme.ec', 'Solicitud & acceso', 'Hola\nAna ñ?')).toBe(
      'mailto:dpo%40acme.ec?subject=Solicitud%20%26%20acceso&body=Hola%0AAna%20%C3%B1%3F',
    );
  });
});
