const { pickPrimaryCompany } = require('../services/mergeLogic');

describe('pickPrimaryCompany', () => {
  test('throws when list is empty', () => {
    expect(() => pickPrimaryCompany([])).toThrow('No companies provided');
  });

  test('prefers highest numeric hubspot_id', () => {
    const companies = [
      { hubspot_id: '101', updated_at: '2024-01-01T00:00:00.000Z' },
      { hubspot_id: '305', updated_at: '2024-01-02T00:00:00.000Z' },
      { hubspot_id: '210', updated_at: '2024-01-03T00:00:00.000Z' },
    ];

    const primary = pickPrimaryCompany(companies);
    expect(primary.hubspot_id).toBe('305');
  });

  test('falls back to most recent updated_at when ids are not numeric', () => {
    const companies = [
      { hubspot_id: 'abc', updated_at: '2024-01-01T00:00:00.000Z' },
      { hubspot_id: 'def', updated_at: '2024-01-03T00:00:00.000Z' },
      { hubspot_id: 'ghi', updated_at: '2024-01-02T00:00:00.000Z' },
    ];

    const primary = pickPrimaryCompany(companies);
    expect(primary.hubspot_id).toBe('def');
  });
});
