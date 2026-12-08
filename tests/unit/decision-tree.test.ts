import { describe, expect, it } from 'vitest';
import { findTreeErrors, type TreeNode } from '../../src/lib/decision-tree';

const result = (id: string): TreeNode => ({
  id,
  type: 'result',
  right: 'acceso',
  escalate: false,
  explanation: 'x',
});
const question = (id: string, ...next: string[]): TreeNode => ({
  id,
  type: 'question',
  text: id,
  options: next.map((n) => ({ label: n, next: n })),
});

describe('findTreeErrors', () => {
  it('accepts a tree whose paths all end in results', () => {
    expect(
      findTreeErrors([
        question('start', 'a', 'r1'),
        question('a', 'r1', 'r2'),
        result('r1'),
        result('r2'),
      ]),
    ).toEqual([]);
  });

  it.each([
    ['missing start', [result('r1')], 'Missing "start" node'],
    ['unknown target', [question('start', 'r1', 'nope'), result('r1')], 'Unknown node "nope"'],
    [
      'cycle',
      [question('start', 'a', 'r1'), question('a', 'start', 'r1'), result('r1')],
      'Cycle at "start"',
    ],
    [
      'too many questions',
      [
        question('start', 'q2', 'r'),
        question('q2', 'q3', 'r'),
        question('q3', 'q4', 'r'),
        question('q4', 'q5', 'r'),
        question('q5', 'r', 'r'),
        result('r'),
      ],
      'More than 4 questions',
    ],
    [
      'unreachable node',
      [question('start', 'r1', 'r1'), result('r1'), result('r2')],
      'Unreachable node "r2"',
    ],
    ['single option', [question('start', 'r1'), result('r1')], 'needs at least 2 options'],
    [
      'duplicate id',
      [question('start', 'r1', 'r1'), result('r1'), result('r1')],
      'Duplicate node ids',
    ],
  ])('reports %s', (_case, nodes, message) => {
    expect(findTreeErrors(nodes).join('\n')).toContain(message);
  });
});
