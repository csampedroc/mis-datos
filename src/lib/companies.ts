import { z } from 'astro/zod';
import { ISO_DATE, MS_PER_DAY, parseIsoDate } from './dates';

const SECTORS = [
  'banca',
  'cooperativas',
  'telecom',
  'retail',
  'seguros',
  'salud',
  'buro_credito',
  'apps',
  'servicios_basicos',
  'educacion',
  'otros',
] as const;
const CHANNEL_TYPES = ['email', 'web_form', 'postal', 'in_person', 'phone'] as const;
const COMPANY_STATUSES = ['verified', 'needs_review', 'unreachable'] as const;
export const MAX_VERIFIED_AGE_DAYS = 180;

type CompanyStatus = (typeof COMPANY_STATUSES)[number];

const RUC = /^\d{13}$/;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const isoDate = z.string().regex(ISO_DATE, 'Use YYYY-MM-DD');

const channel = z
  .object({
    type: z.enum(CHANNEL_TYPES),
    value: z.string().min(1),
    notes: z.string().optional(),
  })
  .strict()
  .refine((c) => c.type !== 'email' || z.email().safeParse(c.value).success, {
    message: 'Invalid email',
    path: ['value'],
  });

/** Facts a company publishes about its data protection channel; unknown fields are rejected. */
export const companySchema = z
  .object({
    slug: z.string().regex(SLUG),
    name: z.string().min(1),
    legal_name: z.string().min(1),
    ruc: z.string().regex(RUC).optional(),
    sector: z.enum(SECTORS),
    rights_channels: z.array(channel).min(1),
    dpo: z.object({ name: z.string().nullable(), email: z.email().nullable() }).strict().optional(),
    privacy_notice_url: z.url(),
    source_urls: z.array(z.url()).min(1),
    verified_at: isoDate,
    verified_by: z.enum(['manual', 'automated']),
    status: z.enum(COMPANY_STATUSES),
    known_requirements: z.array(z.string()).default([]),
  })
  .strict();

export type Company = z.infer<typeof companySchema>;

/** A verified company not checked for MAX_VERIFIED_AGE_DAYS counts as needing review. */
export function effectiveStatus(
  company: Pick<Company, 'status' | 'verified_at'>,
  today: Date,
): CompanyStatus {
  if (company.status !== 'verified') return company.status;
  const ageDays = (today.getTime() - parseIsoDate(company.verified_at).getTime()) / MS_PER_DAY;
  return ageDays > MAX_VERIFIED_AGE_DAYS ? 'needs_review' : 'verified';
}
