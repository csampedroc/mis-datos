import { findTreeErrors, type TreeNode } from './decision-tree';
import { RIGHT_IDS, type RightId } from './rights';

export interface ContentSnapshot {
  guides: { id: RightId; deadline_rule: string | null }[];
  templateIds: string[];
  deadlineRules: { id: string; rights: RightId[] }[];
  tree: TreeNode[];
}

export function findContentErrors({
  guides,
  templateIds,
  deadlineRules,
  tree,
}: ContentSnapshot): string[] {
  const errors = findTreeErrors(tree);
  for (const right of RIGHT_IDS) {
    if (!guides.some((guide) => guide.id === right)) errors.push(`Missing guide "${right}"`);
    if (!templateIds.includes(right)) errors.push(`Missing letter template "${right}"`);
  }
  for (const guide of guides) {
    if (guide.deadline_rule === null) continue;
    const rule = deadlineRules.find((r) => r.id === guide.deadline_rule);
    if (!rule?.rights.includes(guide.id)) {
      errors.push(
        `Guide "${guide.id}" points to deadline rule "${guide.deadline_rule}" that does not list it`,
      );
    }
  }
  return errors;
}
