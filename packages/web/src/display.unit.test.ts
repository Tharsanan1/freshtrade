import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import {
  formatUtcDate,
  formatDateRangeUtc,
  formatDateRangeUtcParts,
  resolveDsName,
  pluralize,
  resolveAreaSummary,
} from './display';

const ORIGINAL_TZ = process.env.TZ;

beforeEach(() => {
  process.env.TZ = ORIGINAL_TZ;
});

afterEach(() => {
  process.env.TZ = ORIGINAL_TZ;
});

describe('formatUtcDate', () => {
  test('formats a YYYY-MM-DD date as "D Mon" using UTC', () => {
    expect(formatUtcDate('2026-08-17')).toBe('17 Aug');
    expect(formatUtcDate('2026-01-02')).toBe('2 Jan');
    expect(formatUtcDate('2026-12-31')).toBe('31 Dec');
  });

  test('is timezone-safe: same calendar day regardless of runtime timezone', () => {
    // A naive local-time formatting would shift 2026-08-17 to "16 Aug" in America/Los_Angeles.
    process.env.TZ = 'America/Los_Angeles';
    expect(formatUtcDate('2026-08-17')).toBe('17 Aug');

    process.env.TZ = 'Asia/Colombo';
    expect(formatUtcDate('2026-08-17')).toBe('17 Aug');

    process.env.TZ = 'Pacific/Kiritimati';
    expect(formatUtcDate('2026-08-17')).toBe('17 Aug');
  });

  test('falls back for invalid or empty input', () => {
    expect(formatUtcDate('')).toBe('Not specified');
    expect(formatUtcDate('not-a-date')).toBe('Not specified');
    expect(formatUtcDate('2026-8-7')).toBe('Not specified');
    expect(formatUtcDate('2026-13-01')).toBe('Not specified');
    expect(formatUtcDate('2026-02-29')).toBe('Not specified');
    expect(formatUtcDate('2026-02-31')).toBe('Not specified');
    expect(formatUtcDate('2024-02-29')).toBe('29 Feb');
  });
});

describe('formatDateRangeUtc', () => {
  test('same-day range displays once', () => {
    expect(formatDateRangeUtc('2026-08-17', '2026-08-17')).toBe('17 Aug');
  });

  test('same-year range uses "D Mon – D Mon" without a year', () => {
    expect(formatDateRangeUtc('2026-08-17', '2026-08-26')).toBe('17 Aug – 26 Aug');
  });

  test('cross-year range includes years on both ends to disambiguate', () => {
    expect(formatDateRangeUtc('2025-12-30', '2026-01-02')).toBe('30 Dec 2025 – 2 Jan 2026');
  });

  test('falls back when either side is invalid', () => {
    expect(formatDateRangeUtc('', '2026-08-26')).toBe('Not specified');
    expect(formatDateRangeUtc('2026-08-17', '')).toBe('Not specified');
    expect(formatDateRangeUtc('bad', 'also-bad')).toBe('Not specified');
  });

  test('is timezone-safe across runtimes', () => {
    process.env.TZ = 'America/Los_Angeles';
    expect(formatDateRangeUtc('2026-08-17', '2026-08-26')).toBe('17 Aug – 26 Aug');
    expect(formatDateRangeUtc('2026-08-17', '2026-08-17')).toBe('17 Aug');
  });
});

describe('formatDateRangeUtcParts', () => {
  test('same-day yields a single part preserving the ISO value', () => {
    const parts = formatDateRangeUtcParts('2026-08-17', '2026-08-17');
    expect(parts).toEqual({ kind: 'single', iso: '2026-08-17', label: '17 Aug' });
  });

  test('same-year range yields two parts with ISO values and no year', () => {
    const parts = formatDateRangeUtcParts('2026-08-17', '2026-08-26');
    expect(parts).toEqual({
      kind: 'range',
      fromIso: '2026-08-17',
      toIso: '2026-08-26',
      fromLabel: '17 Aug',
      toLabel: '26 Aug',
    });
  });

  test('cross-year range includes years on both labels', () => {
    const parts = formatDateRangeUtcParts('2025-12-30', '2026-01-02');
    expect(parts).toMatchObject({
      kind: 'range',
      fromIso: '2025-12-30',
      toIso: '2026-01-02',
      fromLabel: '30 Dec 2025',
      toLabel: '2 Jan 2026',
    });
  });

  test('invalid input yields a fallback part', () => {
    expect(formatDateRangeUtcParts('bad', '2026-08-26')).toEqual({
      kind: 'fallback',
      label: 'Not specified',
    });
  });
});

describe('resolveDsName', () => {
  const map: Record<string, string> = {
    ds_galle: 'Galle Four Gravets',
    ds_colombo: 'Colombo',
  };

  test('resolves an id to name_en from the map', () => {
    expect(resolveDsName('ds_galle', map)).toBe('Galle Four Gravets');
    expect(resolveDsName('ds_colombo', map)).toBe('Colombo');
  });

  test('humanized fallback never renders uppercase database tokens', () => {
    expect(resolveDsName('ds_galle', {})).toBe('Galle');
    expect(resolveDsName('ds_colombo_thimbirigasyaya', {})).toBe('Colombo Thimbirigasyaya');
    // Never the old broken "GALLE" / "DS_GALLE" token form.
    expect(resolveDsName('ds_galle', {})).not.toMatch(/^[A-Z]+$/);
    expect(resolveDsName('ds_galle', {})).not.toContain('_');
  });

  test('handles missing ids safely', () => {
    expect(resolveDsName(null, map)).toBe('Not specified');
    expect(resolveDsName(undefined, map)).toBe('Not specified');
    expect(resolveDsName('', map)).toBe('Not specified');
  });
});

describe('pluralize', () => {
  test('uses the singular form for one and plural otherwise', () => {
    expect(pluralize(1, 'pickup')).toBe('1 pickup');
    expect(pluralize(2, 'pickup')).toBe('2 pickups');
    expect(pluralize(0, 'pickup')).toBe('0 pickups');
  });

  test('handles words whose plural adds an suffix explicitly', () => {
    expect(pluralize(1, 'drop-off')).toBe('1 drop-off');
    expect(pluralize(3, 'drop-off')).toBe('3 drop-offs');
    expect(pluralize(2, 'via point')).toBe('2 via points');
  });
});

describe('resolveAreaSummary', () => {
  const map: Record<string, string> = {
    ds_colombo: 'Colombo',
    ds_galle: 'Galle Four Gravets',
    ds_negombo: 'Negombo',
    ds_kandy: 'Kandy',
  };

  test('returns the first named area and the remaining count', () => {
    expect(resolveAreaSummary(['ds_colombo'], map)).toEqual({
      firstName: 'Colombo',
      extraCount: 0,
    });
    expect(resolveAreaSummary(['ds_colombo', 'ds_negombo', 'ds_kandy'], map)).toEqual({
      firstName: 'Colombo',
      extraCount: 2,
    });
  });

  test('returns an empty first name and zero extras for no areas', () => {
    expect(resolveAreaSummary([], map)).toEqual({ firstName: '', extraCount: 0 });
    expect(resolveAreaSummary(null, map)).toEqual({ firstName: '', extraCount: 0 });
    expect(resolveAreaSummary(undefined, map)).toEqual({ firstName: '', extraCount: 0 });
  });

  test('uses the humanized fallback for the first name when the map is empty', () => {
    expect(resolveAreaSummary(['ds_colombo'], {})).toEqual({
      firstName: 'Colombo',
      extraCount: 0,
    });
  });
});
