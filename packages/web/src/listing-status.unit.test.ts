import { describe, expect, test } from 'vitest';
import { addIsoCalendarDays, getColomboDate, getEffectiveListingStatus } from './listing-status';

describe('listing status dates', () => {
  test('formats the Sri Lankan calendar date across a UTC day boundary', () => {
    expect(getColomboDate(new Date('2026-08-16T19:00:00.000Z'))).toBe('2026-08-17');
  });

  test('adds calendar days without timezone drift', () => {
    expect(addIsoCalendarDays('2026-01-31', 30)).toBe('2026-03-02');
  });

  test('expires only live or paused listings whose end date is before today', () => {
    expect(getEffectiveListingStatus('published', '2026-08-16', '2026-08-17')).toBe('expired');
    expect(getEffectiveListingStatus('paused', '2026-08-16', '2026-08-17')).toBe('expired');
    expect(getEffectiveListingStatus('published', '2026-08-17', '2026-08-17')).toBe('published');
    expect(getEffectiveListingStatus('paused', '2026-08-17', '2026-08-17')).toBe('paused');
    expect(getEffectiveListingStatus('draft', '2026-08-16', '2026-08-17')).toBe('draft');
    expect(getEffectiveListingStatus('expired', '2027-01-01', '2026-08-17')).toBe('expired');
  });
});
