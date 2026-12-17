export const LOCALE = 'es';
const DIACRITICS = /\p{Diacritic}/gu;

/** Lowercase text without accents, so "buro" finds "Burós". */
export function searchKey(text: string): string {
  return text.normalize('NFD').replace(DIACRITICS, '').toLocaleLowerCase(LOCALE).trim();
}
