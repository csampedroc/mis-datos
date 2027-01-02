export const RIGHT_IDS = [
  'acceso',
  'rectificacion',
  'eliminacion',
  'oposicion',
  'portabilidad',
  'suspension',
] as const;

export type RightId = (typeof RIGHT_IDS)[number];

/** What the chat tells about a right, taken from its guide. */
export interface RightInfo {
  title: string;
  summary: string;
  article: string;
  articleUrl: string;
  deadline: string | null;
}

export const TODO_LEGAL = 'TODO-LEGAL';

export function isPendingSource(url: string): boolean {
  return url.startsWith(TODO_LEGAL);
}

/** The step that asks which company before the letter for this right. */
export const companyStepPath = (right: RightId) => `/solicitud/${right}/empresa`;
