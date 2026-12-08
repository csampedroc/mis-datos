export const RIGHT_IDS = [
  'acceso',
  'rectificacion',
  'eliminacion',
  'oposicion',
  'portabilidad',
  'suspension',
] as const;

export type RightId = (typeof RIGHT_IDS)[number];

export const TODO_LEGAL = 'TODO-LEGAL';

export function isPendingSource(url: string): boolean {
  return url.startsWith(TODO_LEGAL);
}
