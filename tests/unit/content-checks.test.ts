import { describe, expect, it } from 'vitest';
import { findContentErrors, type ContentSnapshot } from '../../src/lib/content-checks';
import { RIGHT_IDS } from '../../src/lib/rights';

const valid = (): ContentSnapshot => ({
  guides: RIGHT_IDS.map((id, n) => ({
    id,
    title: `Derecho de ${id}`,
    article: `Art. ${n + 10} LOPDP`,
    deadline_rule: id === 'portabilidad' ? null : 'rule',
  })),
  templates: RIGHT_IDS.map((id, n) => ({
    id,
    body: `en ejercicio del derecho de ${id} reconocido en el artículo ${n + 10} de la LOPDP`,
  })),
  deadlineRules: [{ id: 'rule', rights: RIGHT_IDS.filter((id) => id !== 'portabilidad') }],
  tree: [
    {
      id: 'start',
      text: 'q',
      options: [
        { label: 'a', icon: 'calls', next: 'r' },
        { label: 'b', icon: 'look', right: 'acceso' },
      ],
    },
    {
      id: 'r',
      text: 'r',
      options: [
        { label: 'c', icon: 'look', right: 'acceso' },
        { label: 'd', icon: 'complain', href: '/reclamar' },
      ],
    },
  ],
});

describe('findContentErrors', () => {
  it('accepts consistent content', () => {
    expect(findContentErrors(valid())).toEqual([]);
  });

  it.each([
    ['a missing guide', (c: ContentSnapshot) => void c.guides.pop(), 'Missing guide "suspension"'],
    [
      'a missing template',
      (c: ContentSnapshot) => void c.templates.shift(),
      'Missing letter template "acceso"',
    ],
    [
      'an unknown deadline rule',
      (c: ContentSnapshot) => void (c.guides[0]!.deadline_rule = 'nope'),
      'deadline rule "nope"',
    ],
    ['a broken tree', (c: ContentSnapshot) => void c.tree.pop(), 'Unknown node "r"'],
    [
      'a template that does not name its right',
      (c: ContentSnapshot) => void (c.templates[0]!.body = 'reconocido en el artículo 10'),
      'Template "acceso" does not name "derecho de acceso"',
    ],
    [
      'a template that does not cite its article',
      (c: ContentSnapshot) => void (c.templates[0]!.body = 'en ejercicio del derecho de acceso'),
      'Template "acceso" does not cite "artículo 10"',
    ],
  ])('reports %s', (_case, breakIt, message) => {
    const content = valid();
    breakIt(content);
    expect(findContentErrors(content).join('\n')).toContain(message);
  });
});
