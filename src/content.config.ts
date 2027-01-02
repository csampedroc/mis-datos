import { defineCollection } from 'astro:content';
import { z } from 'astro/zod';
import { file, glob } from 'astro/loaders';
import { companySchema } from './lib/companies';
import { CASE_ICONS, MIN_OPTIONS } from './lib/decision-tree';
import { RIGHT_IDS, TODO_LEGAL } from './lib/rights';

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');
const sourceUrl = z.union([z.url(), z.string().startsWith(TODO_LEGAL)]);
const reviewStatus = {
  status: z.enum(['draft', 'reviewed']),
  reviewed_by: z.string().nullable(),
  reviewed_at: isoDate.nullable(),
};

const rights = defineCollection({
  loader: glob({ pattern: '*.md', base: './src/content/rights' }),
  schema: z.object({
    id: z.enum(RIGHT_IDS),
    title: z.string(),
    seo_title: z.string(),
    description: z.string(),
    article: z.string(),
    deadline_rule: z.string().nullable(),
    summary: z.string(),
    when_to_use: z.array(z.string()).min(1),
    sources: z.array(z.object({ title: z.string(), url: sourceUrl })).min(1),
    ...reviewStatus,
  }),
});

const templates = defineCollection({
  loader: glob({ pattern: '*.md', base: './src/content/templates' }),
  schema: z.object({
    id: z.string(),
    subject: z.string(),
    default_request: z.string(),
    request_options: z.array(z.object({ label: z.string(), request: z.string() })).default([]),
    access_subject: z.string().optional(),
    access_option: z.string().optional(),
    ...reviewStatus,
  }),
});

const escalation = defineCollection({
  loader: glob({ pattern: 'escalation.md', base: './src/content' }),
  schema: z.object({
    title: z.string(),
    sources: z.array(z.object({ title: z.string(), url: sourceUrl })).min(1),
    ...reviewStatus,
  }),
});

const treeCase = { label: z.string(), icon: z.enum(CASE_ICONS) };

const decisionTree = defineCollection({
  loader: file('src/content/decision-tree.yaml'),
  schema: z.object({
    id: z.string(),
    text: z.string(),
    options: z
      .array(
        z.union([
          z.object({ ...treeCase, next: z.string() }),
          z.object({ ...treeCase, right: z.enum(RIGHT_IDS) }),
          z.object({ ...treeCase, href: z.string().startsWith('/') }),
        ]),
      )
      .min(MIN_OPTIONS),
  }),
});

const deadlines = defineCollection({
  loader: file('src/content/deadlines.yaml'),
  schema: z.object({
    id: z.string(),
    label: z.string(),
    calendar_days: z.number().int().positive().optional(),
    business_days: z.number().int().positive(),
    company_business_days: z.number().int().positive().optional(),
    rights: z.array(z.enum(RIGHT_IDS)).default([]),
    source: z.string(),
    note: z.string().optional(),
    company_note: z.string().optional(),
  }),
});

const holidays = defineCollection({
  loader: file('src/content/holidays-ec.yaml'),
  schema: z.object({
    id: z.string().regex(/^\d{4}$/),
    source: sourceUrl,
    dates: z.array(z.object({ date: isoDate, name: z.string() })),
  }),
});

const companies = defineCollection({
  loader: glob({ pattern: '*.yaml', base: './src/content/companies' }),
  schema: companySchema,
});

export const collections = {
  rights,
  templates,
  escalation,
  decisionTree,
  deadlines,
  holidays,
  companies,
};
