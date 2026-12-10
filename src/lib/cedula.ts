export type IdType = 'cedula' | 'passport';

export const CEDULA_LENGTH = 10;
const CEDULA = new RegExp(`^\\d{${CEDULA_LENGTH}}$`);
const COEFFICIENTS = [2, 1, 2, 1, 2, 1, 2, 1, 2];
const PROVINCE_DIGITS = 2;
const LAST_PROVINCE = 24;
const ABROAD_PROVINCE = 30;
const MAX_NATURAL_PERSON_DIGIT = 5;
const MAX_DIGIT = 9;
const MODULUS = 10;

export function isValidCedula(value: string): boolean {
  if (!CEDULA.test(value)) return false;
  const digits = [...value].map(Number);
  const province = Number(value.slice(0, PROVINCE_DIGITS));
  if ((province < 1 || province > LAST_PROVINCE) && province !== ABROAD_PROVINCE) return false;
  if (digits[PROVINCE_DIGITS]! > MAX_NATURAL_PERSON_DIGIT) return false;

  const sum = COEFFICIENTS.reduce((acc, coefficient, i) => {
    const product = digits[i]! * coefficient;
    return acc + (product > MAX_DIGIT ? product - MAX_DIGIT : product);
  }, 0);
  return (MODULUS - (sum % MODULUS)) % MODULUS === digits.at(-1);
}

export function isValidId(type: IdType, value: string): boolean {
  return type === 'cedula' ? isValidCedula(value.trim()) : value.trim() !== '';
}
