const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const FALLBACK = 'Not specified';

function parseIsoDate(iso: string): { year: number; month: number; day: number } | null {
  if (typeof iso !== 'string' || !ISO_DATE_PATTERN.test(iso.trim())) return null;
  const [year, month, day] = iso.trim().split('-').map(Number);
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return null;
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

function formatUtc(parts: { year: number; month: number; day: number }, withYear = false): string {
  const date = new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
  const options: Intl.DateTimeFormatOptions = {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  };
  if (withYear) options.year = 'numeric';
  return date.toLocaleDateString('en-GB', options);
}

export function formatUtcDate(iso: string): string {
  const parts = parseIsoDate(iso);
  return parts ? formatUtc(parts) : FALLBACK;
}

export type DateRangeParts =
  | { kind: 'single'; iso: string; label: string }
  | { kind: 'range'; fromIso: string; toIso: string; fromLabel: string; toLabel: string }
  | { kind: 'fallback'; label: string };

export function formatDateRangeUtcParts(from: string, to: string): DateRangeParts {
  const fromParts = parseIsoDate(from);
  const toParts = parseIsoDate(to);
  if (!fromParts || !toParts) return { kind: 'fallback', label: FALLBACK };
  const sameDay =
    fromParts.year === toParts.year &&
    fromParts.month === toParts.month &&
    fromParts.day === toParts.day;
  if (sameDay) return { kind: 'single', iso: from.trim(), label: formatUtc(fromParts) };
  const crossYear = fromParts.year !== toParts.year;
  return {
    kind: 'range',
    fromIso: from.trim(),
    toIso: to.trim(),
    fromLabel: formatUtc(fromParts, crossYear),
    toLabel: formatUtc(toParts, crossYear),
  };
}

export function formatDateRangeUtc(from: string, to: string): string {
  const parts = formatDateRangeUtcParts(from, to);
  if (parts.kind === 'range') return `${parts.fromLabel} \u2013 ${parts.toLabel}`;
  return parts.label;
}

function humanizeDsId(id: string): string {
  const stripped = id.replace(/^ds_/, '').replace(/[_-]+/g, ' ').trim();
  if (!stripped) return FALLBACK;
  return stripped
    .split(' ')
    .map((word) =>
      word.length ? word.charAt(0).toUpperCase() + word.slice(1).toLowerCase() : word
    )
    .join(' ');
}

export function resolveDsName(
  dsId: string | null | undefined,
  dsNameMap: Record<string, string>
): string {
  if (!dsId) return FALLBACK;
  const mapped = dsNameMap[dsId];
  if (mapped && mapped.trim()) return mapped;
  return humanizeDsId(dsId);
}

export function pluralize(count: number, singular: string, plural?: string): string {
  const pluralForm = plural ?? `${singular}s`;
  return `${count} ${count === 1 ? singular : pluralForm}`;
}

export type AreaSummary = { firstName: string; extraCount: number };

export function resolveAreaSummary(
  dsIds: string[] | null | undefined,
  dsNameMap: Record<string, string>
): AreaSummary {
  if (!dsIds || dsIds.length === 0) return { firstName: '', extraCount: 0 };
  return {
    firstName: resolveDsName(dsIds[0], dsNameMap),
    extraCount: dsIds.length - 1,
  };
}
