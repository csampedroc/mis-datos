import { describe, expect, it } from 'vitest';
import cases from '../fixtures/redaction-cases.json';
import { redact } from '../../src/lib/redact';

describe('redact', () => {
  it.each(cases)('$rule', ({ text, redacted }) => {
    expect(redact(text)).toBe(redacted);
  });
});
