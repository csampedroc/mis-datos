import { describe, expect, it } from 'vitest';
import { findTreeErrors, MAX_QUESTIONS, type TreeNode } from '../../src/lib/decision-tree';

const FORM = { label: 'form', icon: 'look', right: 'acceso' } as const;
const PAGE = { label: 'page', icon: 'complain', href: '/reclamar' } as const;
const question = (id: string, ...next: string[]): TreeNode => ({
  id,
  text: id,
  options: [FORM, PAGE, ...next.map((n) => ({ label: n, icon: 'fix' as const, next: n }))],
});
const chain = (length: number): TreeNode[] =>
  Array.from({ length }, (_, i) =>
    question(i === 0 ? 'start' : `q${i}`, ...(i + 1 < length ? [`q${i + 1}`] : [])),
  );

describe('findTreeErrors', () => {
  it('accepts a tree whose paths all leave within the question limit', () => {
    expect(findTreeErrors(chain(MAX_QUESTIONS))).toEqual([]);
  });

  it.each([
    ['missing start', [question('a')], 'Missing "start" node'],
    ['unknown target', [question('start', 'nope')], 'Unknown node "nope"'],
    ['cycle', [question('start', 'a'), question('a', 'start')], 'Cycle at "start"'],
    ['too many questions', chain(MAX_QUESTIONS + 1), `More than ${MAX_QUESTIONS} questions`],
    ['unreachable node', [question('start'), question('lost')], 'Unreachable node "lost"'],
    ['single option', [{ id: 'start', text: 's', options: [FORM] }], 'needs at least 2 options'],
    ['duplicate id', [question('start'), question('start')], 'Duplicate node ids'],
  ])('reports %s', (_case, nodes, message) => {
    expect(findTreeErrors(nodes as TreeNode[]).join('\n')).toContain(message);
  });
});
