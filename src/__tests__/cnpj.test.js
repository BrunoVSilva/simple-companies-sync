const { normalizeCnpj } = require('../utils/cnpj');

describe('normalizeCnpj', () => {
  test('returns null for empty values', () => {
    expect(normalizeCnpj(null)).toBeNull();
    expect(normalizeCnpj(undefined)).toBeNull();
    expect(normalizeCnpj('')).toBeNull();
  });

  test('removes non-digit characters', () => {
    expect(normalizeCnpj('12.345.678/0001-90')).toBe('12345678000190');
  });

  test('returns null when only non-digits are provided', () => {
    expect(normalizeCnpj('---')).toBeNull();
  });
});
