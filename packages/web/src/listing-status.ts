const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function getColomboDate(now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Colombo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const value = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${value.year}-${value.month}-${value.day}`;
}

export function addIsoCalendarDays(date: string, days: number): string {
  if (!ISO_DATE_PATTERN.test(date)) throw new RangeError('Expected a YYYY-MM-DD date.');
  const [year, month, day] = date.split('-').map(Number);
  const value = new Date(Date.UTC(year, month - 1, day));
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

export function getEffectiveListingStatus(
  status: string,
  endDate: string,
  today = getColomboDate()
): string {
  if (status === 'expired') return 'expired';
  if (
    (status === 'published' || status === 'paused') &&
    ISO_DATE_PATTERN.test(endDate) &&
    endDate < today
  ) {
    return 'expired';
  }
  return status;
}
