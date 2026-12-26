import { describe, expect, it } from 'vitest';
import cases from '../fixtures/redaction-cases.json';
import { LABELS, redact, redactedParts } from '../../src/lib/redact';

describe('redact', () => {
  it.each(cases)('$rule', ({ text, redacted }) => {
    expect(redact(text)).toBe(redacted);
  });
});

describe('redactedParts', () => {
  it('separates each label from the text around it', () => {
    expect(redactedParts(redact('Escriban a ana@correo.ec hoy'))).toEqual([
      { text: 'Escriban a ', isLabel: false },
      { text: LABELS.email, isLabel: true },
      { text: ' hoy', isLabel: false },
    ]);
  });
});
