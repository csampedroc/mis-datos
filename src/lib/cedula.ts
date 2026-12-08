export type IdType = 'cedula' | 'passport';

const COEFFICIENTS = [2, 1, 2, 1, 2, 1, 2, 1, 2];
const ABROAD_PROVINCE = 30;

export function isValidCedula(value: string): boolean {
  if (!/^\d{10}$/.test(value)) return false;
  const digits = [...value].map(Number);
  const province = digits[0]! * 10 + digits[1]!;
  if ((province < 1 || province > 24) && province !== ABROAD_PROVINCE) return false;
  if (digits[2]! >= 6) return false;

  const sum = COEFFICIENTS.reduce((acc, coefficient, i) => {
    const product = digits[i]! * coefficient;
    return acc + (product > 9 ? product - 9 : product);
  }, 0);
  return (10 - (sum % 10)) % 10 === digits[9];
}

export function isValidId(type: IdType, value: string): boolean {
  return type === 'cedula' ? isValidCedula(value.trim()) : value.trim() !== '';
}
