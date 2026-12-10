/** Line in the letter text where the signature image goes. */
export const SIGNATURE_MARK = '[[signature]]';

export function buildMailto(to: string, subject: string, body: string): string {
  return `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

/** Blanks the person fills on the company letter sheet, in reading order. */
export const SHEET_BLANKS = [
  'city',
  'company_name',
  'full_name',
  'id_number',
  'notification_address',
] as const;
