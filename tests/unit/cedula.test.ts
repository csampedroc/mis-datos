import { describe, expect, it } from 'vitest';
import { isValidCedula, isValidId } from '../../src/lib/cedula';

describe('isValidCedula', () => {
  it.each(['1710034065', '0926687856', '3000000004'])('accepts %s', (cedula) => {
    expect(isValidCedula(cedula)).toBe(true);
  });

  it.each([
    ['171003406', 'nine digits'],
    ['17100340655', 'eleven digits'],
    ['17100340a5', 'non digit'],
    ['0010034065', 'province 00'],
    ['2510034065', 'province 25'],
    ['3110034065', 'province 31'],
    ['1760034065', 'third digit 6'],
    ['1710034064', 'wrong check digit'],
  ])('rejects %s (%s)', (cedula) => {
    expect(isValidCedula(cedula)).toBe(false);
  });
});

describe('isValidId', () => {
  it.each([
    ['passport', 'AB123', true],
    ['passport', '   ', false],
    ['cedula', '1710034065', true],
    ['cedula', '1710034064', false],
  ] as const)('%s %j is %s', (type, value, expected) => {
    expect(isValidId(type, value)).toBe(expected);
  });
});
