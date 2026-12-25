/** Template value that keeps the optional access paragraph in the letter. */
export const ACCESS_ON = 'yes';

/** Line in the letter text where the signature image goes. */
export const SIGNATURE_MARK = '[[signature]]';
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
