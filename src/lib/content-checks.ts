import { findTreeErrors, type TreeNode } from './decision-tree';
import { RIGHT_IDS, type RightId } from './rights';

export interface ContentSnapshot {
  guides: { id: RightId; title: string; article: string; deadline_rule: string | null }[];
  templates: { id: string; body: string }[];
  deadlineRules: { id: string; rights: RightId[] }[];
  tree: TreeNode[];
}

export function findContentErrors({
  guides,
  templates,
  deadlineRules,
  tree,
}: ContentSnapshot): string[] {
  const errors = findTreeErrors(tree);
  for (const right of RIGHT_IDS) {
    if (!guides.some((guide) => guide.id === right)) errors.push(`Missing guide "${right}"`);
    if (!templates.some((template) => template.id === right))
      errors.push(`Missing letter template "${right}"`);
  }
  for (const guide of guides) {
    const body = templates.find((template) => template.id === guide.id)?.body;
    const right = guide.title.toLowerCase();
    const article = `artículo ${guide.article.match(/\d+/)?.[0]}`;
    if (body !== undefined && !body.includes(right))
      errors.push(`Template "${guide.id}" does not name "${right}"`);
    if (body !== undefined && !body.includes(article))
      errors.push(`Template "${guide.id}" does not cite "${article}"`);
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
