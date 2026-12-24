import { describe, expect, it } from 'vitest';
import { buildMailto, correctionRequest, hasGap } from '../../src/lib/letter';

describe('buildMailto', () => {
  it('encodes recipient, subject and body', () => {
    expect(buildMailto('dpo@acme.ec', 'Solicitud & acceso', 'Hola\nAna ñ?')).toBe(
      'mailto:dpo%40acme.ec?subject=Solicitud%20%26%20acceso&body=Hola%0AAna%20%C3%B1%3F',
    );
  });
});

describe('correctionRequest', () => {
  const template = 'Solicito que corrijan estos datos: [indica el dato y el valor correcto].';

  it.each([
    [
      'both answers',
      ' mi apellido ',
      'Torres Andrade',
      'Solicito que corrijan estos datos: mi apellido. Debe decir: Torres Andrade.',
    ],
    ['no answers yet', '', '', ''],
    [
      'dollar signs typed by the person',
      'la marca',
      "US$&Co $'",
      "Solicito que corrijan estos datos: la marca. Debe decir: US$&Co $'.",
    ],
  ])('with %s', (_, wrong, correct, expected) => {
    expect(correctionRequest(template, wrong, correct)).toBe(expected);
  });
});

describe('hasGap', () => {
  it.each([
    ['a template gap left in', 'Corrijan: [indica el dato].', true],
    ['a finished request', 'Corrijan mi apellido.', false],
  ])('with %s', (_, request, expected) => {
    expect(hasGap(request)).toBe(expected);
  });
});
