import { describe, test, expect } from 'vitest';
import { getCurrentDate, isStaleEnd, isValidIsoDate } from '../time';

describe('getCurrentDate', () => {
  test('returns TEST_CURRENT_DATE when APP_ENV=test and binding is set', () => {
    expect(getCurrentDate({ APP_ENV: 'test', TEST_CURRENT_DATE: '2026-06-03' })).toBe('2026-06-03');
  });

  test('ignores TEST_CURRENT_DATE when APP_ENV is not test', () => {
    const localDate = getCurrentDate({ APP_ENV: 'local', TEST_CURRENT_DATE: '2026-06-03' });
    // Local must use the real Asia/Colombo date; it must never be the test override.
    expect(localDate).not.toBe('2026-06-03');
    expect(/^\d{4}-\d{2}-\d{2}$/.test(localDate)).toBe(true);
  });

  test('ignores TEST_CURRENT_DATE when APP_ENV is undefined (production-like)', () => {
    const prodDate = getCurrentDate({ TEST_CURRENT_DATE: '2026-06-03' });
    expect(prodDate).not.toBe('2026-06-03');
    expect(/^\d{4}-\d{2}-\d{2}$/.test(prodDate)).toBe(true);
  });

  test('ignores TEST_CURRENT_DATE when APP_ENV=production', () => {
    const prodDate = getCurrentDate({ APP_ENV: 'production', TEST_CURRENT_DATE: '2026-06-03' });
    expect(prodDate).not.toBe('2026-06-03');
    expect(/^\d{4}-\d{2}-\d{2}$/.test(prodDate)).toBe(true);
  });

  test('falls back to real Asia/Colombo date when APP_ENV=test but no binding', () => {
    const date = getCurrentDate({ APP_ENV: 'test' });
    expect(/^\d{4}-\d{2}-\d{2}$/.test(date)).toBe(true);
  });

  test('real Asia/Colombo date matches Intl format with that timezone', () => {
    const date = getCurrentDate({ APP_ENV: 'local' });
    const expected = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Colombo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
    expect(date).toBe(expected);
  });
});

describe('isStaleEnd', () => {
  test('end date before today is stale', () => {
    expect(isStaleEnd('2026-06-02', '2026-06-03')).toBe(true);
  });

  test('end date equal to today is NOT stale (inclusive boundary)', () => {
    expect(isStaleEnd('2026-06-03', '2026-06-03')).toBe(false);
  });

  test('end date after today is NOT stale', () => {
    expect(isStaleEnd('2026-06-04', '2026-06-03')).toBe(false);
  });
});

describe('isValidIsoDate', () => {
  test.each(['2026-06-03', '2024-02-29'])('accepts a real YYYY-MM-DD date: %s', (value) => {
    expect(isValidIsoDate(value)).toBe(true);
  });

  test.each([
    'z',
    '2026/06/03',
    '2026-6-03',
    '2026-02-29',
    '2026-04-31',
    '0000-01-01',
    '',
    null,
    20260603,
  ])('rejects a malformed or impossible date: %s', (value) => {
    expect(isValidIsoDate(value)).toBe(false);
  });
});
