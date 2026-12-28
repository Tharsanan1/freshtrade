import type { MatchingReport } from './types';

export type MatchReadiness = {
  issueCount: number;
  label: string;
  status: 'ready' | 'discussion';
};

export function getMatchReadiness(report: MatchingReport): MatchReadiness {
  const priceResolved =
    report.price.status === 'matched' ||
    (report.price.status === 'gap' && report.price.gap_lkr_cents <= 0);
  const quantityResolved = report.quantity.status === 'full';
  const dateResolved = report.date.status === 'overlap';
  const handoffResolved =
    report.location.status === 'direct' ||
    (report.location.status === 'transport_needed' && report.transport.status === 'available');

  const issueCount = [priceResolved, quantityResolved, dateResolved, handoffResolved].filter(
    (resolved) => !resolved
  ).length;

  if (issueCount === 0) {
    return { issueCount, label: 'Ready to connect', status: 'ready' };
  }

  return {
    issueCount,
    label: `${issueCount} issue${issueCount === 1 ? '' : 's'} to discuss`,
    status: 'discussion',
  };
}
