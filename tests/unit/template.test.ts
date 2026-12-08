import { describe, expect, it } from 'vitest';
import { fillTemplate } from '../../src/lib/template';

const tpl =
  'Yo, {{full_name}}.\n\n{{request}}\n{{#data_description}}\n\nDatos: {{data_description}}\n{{/data_description}}\n\nFin';

describe('fillTemplate', () => {
  it.each([
    [
      'keeps the optional section when filled',
      'mis correos',
      'Yo, Ana.\n\nPido.\n\nDatos: mis correos\n\nFin',
    ],
    ['drops the optional section when empty', '  ', 'Yo, Ana.\n\nPido.\n\nFin'],
  ])('%s', (_case, data_description, expected) => {
    expect(fillTemplate(tpl, { full_name: 'Ana', request: 'Pido.', data_description })).toBe(
      expected,
    );
  });

  it('removes authoring comments', () => {
    expect(fillTemplate('<!-- TODO-LEGAL: x -->\nHola {{full_name}}', { full_name: 'Ana' })).toBe(
      'Hola Ana',
    );
  });

  it('leaves no placeholder for missing values', () => {
    expect(fillTemplate('Hola {{full_name}}{{city}}', { full_name: 'Ana' })).toBe('Hola Ana');
  });
});
