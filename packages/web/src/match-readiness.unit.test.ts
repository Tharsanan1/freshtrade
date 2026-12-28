import { describe, expect, test } from 'vitest';
import type { MatchingReport } from './types';
import { getMatchReadiness } from './match-readiness';

function alignedReport(): MatchingReport {
  return {
    product: {
      status: 'matched',
      product_id: 'prod_coconut_king',
      name: 'King Coconut',
    },
    price: {
      status: 'matched',
      seller_min_price_lkr_cents: 1000,
      buyer_max_price_lkr_cents: 1100,
      gap_lkr_cents: 0,
      buyer_headroom_lkr_cents: 100,
    },
    quantity: {
      status: 'full',
      seller_available_quantity: 100,
      buyer_required_quantity: 20,
      matched_quantity: 20,
      unit: 'piece',
    },
    date: {
      status: 'overlap',
      seller_available_from: '2026-08-21',
      seller_available_to: '2026-08-30',
      buyer_needed_from: '2026-08-21',
      buyer_needed_to: '2026-08-30',
      overlap_from: '2026-08-21',
      overlap_to: '2026-08-30',
      gap_days: 0,
    },
    location: {
      status: 'direct',
      seller_side_ds_ids: ['ds_galle'],
      buyer_side_ds_ids: ['ds_galle'],
      direct_overlap_ds_ids: ['ds_galle'],
    },
    transport: {
      status: 'not_required',
      suggestions: [],
    },
    score: {
      value: 100,
      label: 'Strong',
    },
    summary_labels: [],
  };
}

describe('match readiness', () => {
  test('calls a fully resolved opportunity ready without relying on its score band', () => {
    const report = alignedReport();
    report.score = { value: 55, label: 'Good' };

    expect(getMatchReadiness(report)).toEqual({
      issueCount: 0,
      label: 'Ready to connect',
      status: 'ready',
    });
  });

  test('treats an unresolved handoff as one issue even when location and transport both flag it', () => {
    const report = alignedReport();
    report.location = {
      status: 'transport_needed',
      seller_side_ds_ids: ['ds_galle'],
      buyer_side_ds_ids: ['ds_colombo'],
      direct_overlap_ds_ids: [],
    };
    report.transport = { status: 'not_found', suggestions: [] };
    report.score = { value: 80, label: 'Strong' };

    expect(getMatchReadiness(report)).toEqual({
      issueCount: 1,
      label: '1 issue to discuss',
      status: 'discussion',
    });
  });

  test('counts distinct commercial, timing, quantity, and handoff issues', () => {
    const report = alignedReport();
    report.price = {
      ...report.price,
      status: 'gap',
      gap_lkr_cents: 200,
      buyer_headroom_lkr_cents: 0,
    };
    report.quantity = { ...report.quantity, status: 'partial', matched_quantity: 10 };
    report.date = {
      ...report.date,
      status: 'gap_before',
      overlap_from: null,
      overlap_to: null,
      gap_days: 5,
    };
    report.location = { ...report.location, status: 'unknown', direct_overlap_ds_ids: [] };
    report.transport = { status: 'not_checked', suggestions: [] };

    expect(getMatchReadiness(report)).toEqual({
      issueCount: 4,
      label: '4 issues to discuss',
      status: 'discussion',
    });
  });

  test('accepts available transport as a resolved handoff', () => {
    const report = alignedReport();
    report.location = {
      status: 'transport_needed',
      seller_side_ds_ids: ['ds_galle'],
      buyer_side_ds_ids: ['ds_colombo'],
      direct_overlap_ds_ids: [],
    };
    report.transport = {
      status: 'available',
      suggestions: [
        {
          service_id: 'transport_1',
          title: 'Galle to Colombo',
          directionality: 'one_way',
          schedule_summary: 'Every Monday',
          matched_pickup_ds_ids: ['ds_galle'],
          matched_dropoff_ds_ids: ['ds_colombo'],
          via_ds_ids: [],
        },
      ],
    };

    expect(getMatchReadiness(report).status).toBe('ready');
  });
});
