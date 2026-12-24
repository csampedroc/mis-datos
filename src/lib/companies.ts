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
type Sector = (typeof SECTORS)[number];
export const SECTOR_LABELS: Record<Sector, string> = {
  banca: 'Bancos',
  cooperativas: 'Cooperativas',
  telecom: 'Telecomunicaciones',
  retail: 'Comercio',
  seguros: 'Seguros',
  salud: 'Salud',
  buro_credito: 'Burós de crédito',
  apps: 'Aplicaciones',
  servicios_basicos: 'Servicios básicos',
  educacion: 'Educación',
  otros: 'Otros',
};
const CHANNEL_TYPES = ['email', 'web_form', 'postal', 'in_person', 'phone'] as const;
type ChannelType = (typeof CHANNEL_TYPES)[number];
export const CHANNEL_LABELS: Record<ChannelType, string> = {
  email: 'Correo',
  web_form: 'Formulario web',
  postal: 'Dirección postal',
  in_person: 'En persona',
  phone: 'Teléfono',
};
const COMPANY_STATUSES = ['verified', 'needs_review', 'unreachable'] as const;
export const MAX_VERIFIED_AGE_DAYS = 180;
/** Query parameter that opens a letter with a directory company filled in. */
export const COMPANY_PARAM = 'empresa';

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
  })
  .refine((c) => c.type !== 'web_form' || z.url().safeParse(c.value).success, {
    message: 'Invalid form URL',
    path: ['value'],
  });

/** Facts a company publishes about its data protection channel; unknown fields are rejected. */
export const companySchema = z
  .object({
    slug: z.string().regex(SLUG),
    name: z.string().min(1),
    legal_name: z.string().min(1).optional(),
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

export interface DirectoryEntry {
  slug: string;
  name: string;
  channel: Pick<z.infer<typeof channel>, 'type' | 'value'>;
  requirements: string[];
}

/** A verified company not checked for MAX_VERIFIED_AGE_DAYS counts as needing review. */
export function effectiveStatus(
  company: Pick<Company, 'status' | 'verified_at'>,
  today: Date,
): CompanyStatus {
  if (company.status !== 'verified') return company.status;
  const ageDays = (today.getTime() - parseIsoDate(company.verified_at).getTime()) / MS_PER_DAY;
  return ageDays > MAX_VERIFIED_AGE_DAYS ? 'needs_review' : 'verified';
}

export const LINKED_CHANNELS = { email: 'email', web_form: 'url' } as const;

/** Schema.org graph for a company page: the organization's data protection contacts and the breadcrumb. */
export function companyJsonLd(company: Company, pageUrl: URL, directoryUrl: URL) {
  const contactPoint = company.rights_channels.flatMap((channel) =>
    channel.type === 'email' || channel.type === 'web_form'
      ? [
          {
            '@type': 'ContactPoint',
            contactType: 'data protection',
            [LINKED_CHANNELS[channel.type]]: channel.value,
          },
        ]
      : [],
  );
  return {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'Organization', name: company.name, legalName: company.legal_name, contactPoint },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Empresas', item: directoryUrl.href },
          { '@type': 'ListItem', position: 2, name: company.name, item: pageUrl.href },
        ],
      },
    ],
  };
}

/** What the letter generator needs from a company: its main channel and published requirements. */
export function toDirectoryEntry(company: Company): DirectoryEntry {
  const { type, value } = company.rights_channels[0]!;
  return {
    slug: company.slug,
    name: company.name,
    channel: { type, value },
    requirements: company.known_requirements,
  };
}
