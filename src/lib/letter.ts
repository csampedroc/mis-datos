import type { CollectionEntry } from 'astro:content';

/** Template value that keeps the optional access paragraph in the letter. */
export const ACCESS_ON = 'yes';

/** A ground the law sets for a right, with the request it puts in the letter. */
export type RequestOption = CollectionEntry<'templates'>['data']['request_options'][number];

/** Line in the letter text where the signature image goes. */
export const SIGNATURE_MARK = '[[signature]]';

/** Label and hint of the company email field, by whether the email comes from our directory. */
export const RECIPIENT_TEXT = {
  listedLabel: 'Correo de protección de datos de la empresa',
  listedHint: 'Lo tomamos de nuestro directorio.',
  unlistedLabel: 'Correo de la empresa',
  unlistedHint: 'Si no lo tienes, descarga la carta y entrégala por otro medio.',
} as const;

export const DONE_TEXT = {
  ask: '¿Ya la enviaste?',
  askLead: 'Avísanos cuando la envíes y te ayudamos a recordar el plazo de la empresa.',
  yes: 'Sí, ya la envié',
  notYet: 'Todavía no',
  done: 'Listo. Ya lo pediste.',
};

export function buildMailto(to: string, subject: string, body: string): string {
  return `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

const REQUEST_GAP = /\[[^\]]*\]/;
const CORRECT_VALUE = 'Debe decir:';

/** The rectification request with the wrong data and its correct value in the template's gap. */
export function correctionRequest(template: string, wrong: string, correct: string): string {
  const [what, value] = [wrong.trim(), correct.trim()];
  return what && value
    ? template.replace(REQUEST_GAP, () => `${what}. ${CORRECT_VALUE} ${value}`)
    : '';
}

/** Whether the request still holds the template's gap for the person to fill. */
export function hasGap(request: string): boolean {
  return REQUEST_GAP.test(request);
}
