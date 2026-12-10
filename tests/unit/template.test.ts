import { describe, expect, it } from 'vitest';
import { fillTemplate, templateParts } from '../../src/lib/template';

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

describe('templateParts', () => {
  it.each([
    [
      'keeps the accepted section',
      true,
      [
        { text: 'Yo, ' },
        { key: 'full_name' },
        { text: '.\n\n' },
        { key: 'request' },
        { text: '\n\nDatos: ' },
        { key: 'data_description' },
        { text: '\n\nFin' },
      ],
    ],
    [
      'drops a rejected section',
      false,
      [
        { text: 'Yo, ' },
        { key: 'full_name' },
        { text: '.\n\n' },
        { key: 'request' },
        { text: '\n\nFin' },
      ],
    ],
  ])('%s', (_case, keep, expected) => {
    expect(templateParts(tpl, () => keep)).toEqual(expected);
  });
});
