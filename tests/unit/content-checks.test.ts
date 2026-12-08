import { describe, expect, it } from 'vitest';
import { findContentErrors, type ContentSnapshot } from '../../src/lib/content-checks';
import { RIGHT_IDS } from '../../src/lib/rights';

const valid = (): ContentSnapshot => ({
  guides: RIGHT_IDS.map((id) => ({ id, deadline_rule: id === 'portabilidad' ? null : 'rule' })),
  templateIds: [...RIGHT_IDS],
  deadlineRules: [{ id: 'rule', rights: RIGHT_IDS.filter((id) => id !== 'portabilidad') }],
  tree: [
    {
      id: 'start',
      type: 'question',
      text: 'q',
      options: [
        { label: 'a', next: 'r' },
        { label: 'b', next: 'r' },
      ],
    },
    { id: 'r', type: 'result', right: 'acceso', escalate: false, explanation: 'x' },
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
      (c: ContentSnapshot) => void c.templateIds.shift(),
      'Missing letter template "acceso"',
    ],
    [
      'an unknown deadline rule',
      (c: ContentSnapshot) => void (c.guides[0]!.deadline_rule = 'nope'),
      'deadline rule "nope"',
    ],
    ['a broken tree', (c: ContentSnapshot) => void c.tree.pop(), 'Unknown node "r"'],
  ])('reports %s', (_case, breakIt, message) => {
    const content = valid();
    breakIt(content);
    expect(findContentErrors(content).join('\n')).toContain(message);
  });
});
