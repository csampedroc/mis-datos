import type { RightId } from './rights';

export const MIN_OPTIONS = 2;
export const START_NODE = 'start';
export const MAX_QUESTIONS = 2;

export const CASE_ICONS = ['calls', 'look', 'fix', 'delete', 'pause', 'move', 'complain'] as const;
export type CaseIcon = (typeof CASE_ICONS)[number];

type Case = { label: string; icon: CaseIcon };
export type TreeOption =
  (Case & { next: string }) | (Case & { right: RightId }) | (Case & { href: string });

export interface TreeNode {
  id: string;
  text: string;
  options: TreeOption[];
}

/** Returns every problem found; an empty list means each path leaves the tree within MAX_QUESTIONS. */
export function findTreeErrors(nodes: TreeNode[]): string[] {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const errors: string[] = [];
  if (byId.size !== nodes.length) errors.push('Duplicate node ids');
  if (!byId.has(START_NODE)) return [...errors, `Missing "${START_NODE}" node`];

  const reached = new Set<string>();
  const walk = (id: string, path: string[]): void => {
    const node = byId.get(id);
    if (!node) return void errors.push(`Unknown node "${id}" after ${path.join(' > ')}`);
    reached.add(id);
    if (path.includes(id)) return void errors.push(`Cycle at "${id}"`);
    if (path.length >= MAX_QUESTIONS) {
      return void errors.push(`More than ${MAX_QUESTIONS} questions: ${[...path, id].join(' > ')}`);
    }
    if (node.options.length < MIN_OPTIONS)
      errors.push(`Question "${id}" needs at least ${MIN_OPTIONS} options`);
    for (const option of node.options) if ('next' in option) walk(option.next, [...path, id]);
  };
  walk(START_NODE, []);

  for (const id of byId.keys()) {
    if (!reached.has(id)) errors.push(`Unreachable node "${id}"`);
  }
  return errors;
}
