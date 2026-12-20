import { getCollection } from 'astro:content';
import { findContentErrors } from './content-checks';
import { isPendingSource, RIGHT_IDS } from './rights';

export const CLARIFICATION_RULE_ID = 'clarification_10';

/** Loads all content once per build, rights in RIGHT_IDS order, and fails the build if cross-file rules are broken. */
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
  rights.sort((a, b) => RIGHT_IDS.indexOf(a.data.id) - RIGHT_IDS.indexOf(b.data.id));
  return { rights, templates, deadlines, holidays, tree };
}

/** Props the date calculators share: each right with its rule, the clarification rule and the holidays. */
export async function loadCalculatorContent() {
  const { rights, deadlines, holidays } = await loadContent();
  return {
    rights: rights.map(({ data }) => ({
      id: data.id,
      title: data.title,
      rule: deadlines.find((d) => d.id === data.deadline_rule)?.data ?? null,
    })),
    clarification: deadlines.find((d) => d.id === CLARIFICATION_RULE_ID)!.data,
    holidays: holidays.flatMap((year) => year.data.dates.map((d) => d.date)),
    loadedHolidayYears: holidays
      .filter((year) => year.data.dates.length > 0 && !isPendingSource(year.data.source))
      .map((year) => year.id),
  };
}
