import { formatDateRangeUtcParts } from '../display';

export type DateRangeProps = {
  from: string;
  to: string;
};

export default function DateRange({ from, to }: DateRangeProps) {
  const parts = formatDateRangeUtcParts(from, to);
  if (parts.kind === 'single') {
    return <time dateTime={parts.iso}>{parts.label}</time>;
  }
  if (parts.kind === 'range') {
    return (
      <>
        <time dateTime={parts.fromIso}>{parts.fromLabel}</time>
        {' \u2013 '}
        <time dateTime={parts.toIso}>{parts.toLabel}</time>
      </>
    );
  }
  return <span>{parts.label}</span>;
}
