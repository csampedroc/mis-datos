import { getCollection } from 'astro:content';
import { findContentErrors } from './content-checks';

/** Loads all content once per build and fails the build if cross-file rules are broken. */
export async function loadContent() {
  const [rights, templates, deadlines, holidays, tree] = await Promise.all([
    getCollection('rights'),
    getCollection('templates'),
    getCollection('deadlines'),
    getCollection('holidays'),
    getCollection('decisionTree'),
  ]);
  const errors = findContentErrors({
    guides: rights.map((entry) => entry.data),
    templates: templates.map((entry) => ({ id: entry.data.id, body: entry.body ?? '' })),
    deadlineRules: deadlines.map((entry) => entry.data),
    tree: tree.map((entry) => entry.data),
  });
  if (errors.length > 0) throw new Error(`Invalid content:\n${errors.join('\n')}`);
  return { rights, templates, deadlines, holidays, tree };
}
