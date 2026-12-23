import { isValidCedula } from './cedula';

export const LABELS = {
  cedula: '[CÉDULA]',
  ruc: '[RUC]',
  email: '[CORREO]',
  phone: '[TELÉFONO]',
  number: '[NÚMERO]',
} as const;

const SPACE = String.raw` \t\n\r\f\v\u00a0\u0085\u00ad\u1680\u2000-\u200d\u2028\u2029\u202f\u205f\u2060\u3000\ufeff`;
const EMAIL_STOP = String.raw`${SPACE}@,;:<>()\[\]"`;
const EMAIL = new RegExp(
  String.raw`(?<![^${EMAIL_STOP}])[^${EMAIL_STOP}]+@[^${EMAIL_STOP}]+\.[A-Za-z]{2,}`,
  'g',
);
const NUMBER_RUN = new RegExp(String.raw`(?<![0-9])\+?\(?[0-9](?:[${SPACE}.()-]{0,3}[0-9])*`, 'g');
const NON_DIGIT = /[^0-9]/g;
const PHONES = [/^09[0-9]{8}$/, /^0[2-7][0-9]{7}$/, /^593[0-9]{8,9}$/];
const DATES = [
  /^(?<day>[0-9]{1,2})[-. ](?<month>[0-9]{1,2})[-. ](?:19|20)[0-9]{2}$/,
  /^(?:19|20)[0-9]{2}[-. ](?<month>[0-9]{1,2})[-. ](?<day>[0-9]{1,2})$/,
];
const MAX_DAY = 31;
const MAX_MONTH = 12;
const CEDULA_DIGITS = 10;
const RUC_DIGITS = 13;
const MIN_REDACTED_DIGITS = 8;
const OPEN = '(';
const CLOSE = ')';

function isDate(run: string): boolean {
  return DATES.some((format) => {
    const parts = format.exec(run)?.groups;
    if (!parts) return false;
    const day = Number(parts['day']);
    const month = Number(parts['month']);
    return day >= 1 && day <= MAX_DAY && month >= 1 && month <= MAX_MONTH;
  });
}

function labelNumber(run: string): string {
  if (run.startsWith(OPEN) && !run.includes(CLOSE)) return OPEN + labelNumber(run.slice(1));
  if (isDate(run)) return run;
  const digits = run.replace(NON_DIGIT, '');
  if (digits.length === CEDULA_DIGITS && isValidCedula(digits)) return LABELS.cedula;
  if (digits.length === RUC_DIGITS) return LABELS.ruc;
  if (PHONES.some((phone) => phone.test(digits))) return LABELS.phone;
  return digits.length >= MIN_REDACTED_DIGITS ? LABELS.number : run;
}

const LABEL_LIST: readonly string[] = Object.values(LABELS);
const REGEX_SPECIAL = /[.*+?^${}()|[\]\\]/g;
const LABEL_SPLIT = new RegExp(
  `(${LABEL_LIST.map((label) => label.replace(REGEX_SPECIAL, '\\$&')).join('|')})`,
);

/** Splits a redacted text so each label can be highlighted. */
export function redactedParts(text: string): { text: string; isLabel: boolean }[] {
  return text
    .split(LABEL_SPLIT)
    .map((part) => ({ text: part, isLabel: LABEL_LIST.includes(part) }));
}

/** Replace e-mails, cédulas, RUCs, phones and long numbers with labels before the text leaves the browser. */
export function redact(text: string): string {
  return text.replace(EMAIL, LABELS.email).replace(NUMBER_RUN, (run) => labelNumber(run));
}
