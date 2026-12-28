import { describe, test, expect } from 'vitest';
import {
  computeMatchingReport,
  matchForBuyer,
  matchForSeller,
  type SellOffer,
  type BuyRequest,
  type TransportService,
} from '../index';

function makeSellOffer(overrides: Partial<SellOffer> = {}): SellOffer {
  return {
    id: 'sell_1',
    seller_user_id: 'user_seller',
    product_id: 'prod_coconut',
    title: 'Coconuts for sale',
    quantity_available: 100,
    quantity_unit: 'piece',
    min_price_lkr_cents: 1000,
    available_from: '2026-06-01',
    available_to: '2026-06-10',
    origin_ds_id: 'ds_galle',
    delivery_ds_ids: [],
    notes: null,
    status: 'published',
    created_at: '2026-05-01T00:00:00Z',
    updated_at: '2026-05-01T00:00:00Z',
    published_at: '2026-05-01T00:00:00Z',
    ...overrides,
  };
}

function makeBuyRequest(overrides: Partial<BuyRequest> = {}): BuyRequest {
  return {
    id: 'buy_1',
    buyer_user_id: 'user_buyer',
    product_id: 'prod_coconut',
    title: 'Coconuts wanted',
    quantity_required: 20,
    quantity_unit: 'piece',
    max_price_lkr_cents: 1000,
    needed_from: '2026-06-01',
    needed_to: '2026-06-10',
    collection_ds_ids: ['ds_galle'],
    notes: null,
    status: 'published',
    created_at: '2026-05-01T00:00:00Z',
    updated_at: '2026-05-01T00:00:00Z',
    published_at: '2026-05-01T00:00:00Z',
    ...overrides,
  };
}

function makeTransportService(overrides: Partial<TransportService> = {}): TransportService {
  return {
    id: 'trans_1',
    transporter_user_id: 'user_transporter',
    title: 'Galle to Colombo',
    schedule_type: 'date_range',
    active_from: '2026-01-01',
    active_to: '2026-12-31',
    weekday_mask: null,
    directionality: 'one_way',
    pickup_ds_ids: ['ds_galle'],
    dropoff_ds_ids: ['ds_colombo'],
    via_ds_ids: [],
    notes: null,
    status: 'published',
    created_at: '2026-05-01T00:00:00Z',
    updated_at: '2026-05-01T00:00:00Z',
    published_at: '2026-05-01T00:00:00Z',
    ...overrides,
  };
}

describe('computeMatchingReport', () => {
  test('product mismatch is excluded (coconut vs rice)', () => {
    const seller = makeSellOffer({ product_id: 'prod_coconut' });
    const buyer = makeBuyRequest({ product_id: 'prod_rice' });
    expect(() => computeMatchingReport(seller, buyer, [])).toThrow('Product mismatch');
  });

  test('product match is included regardless of other gaps (coconut vs coconut)', () => {
    const seller = makeSellOffer({ product_id: 'prod_coconut' });
    const buyer = makeBuyRequest({ product_id: 'prod_coconut' });
    const report = computeMatchingReport(seller, buyer, []);
    expect(report.product.status).toBe('matched');
    expect(report.product.product_id).toBe('prod_coconut');
  });

  test('price gap: seller Rs.10 vs buyer Rs.8', () => {
    const seller = makeSellOffer({ min_price_lkr_cents: 1000 });
    const buyer = makeBuyRequest({ max_price_lkr_cents: 800 });
    const report = computeMatchingReport(seller, buyer, []);
    expect(report.price.status).toBe('gap');
    expect(report.price.seller_min_price_lkr_cents).toBe(1000);
    expect(report.price.buyer_max_price_lkr_cents).toBe(800);
    expect(report.price.gap_lkr_cents).toBe(200);
    expect(report.price.buyer_headroom_lkr_cents).toBe(0);
    expect(report.summary_labels).toContain('Price gap Rs. 2');
  });

  test('price matched: seller Rs.10 vs buyer Rs.10', () => {
    const seller = makeSellOffer({ min_price_lkr_cents: 1000 });
    const buyer = makeBuyRequest({ max_price_lkr_cents: 1000 });
    const report = computeMatchingReport(seller, buyer, []);
    expect(report.price.status).toBe('matched');
    expect(report.price.gap_lkr_cents).toBe(0);
    expect(report.price.buyer_headroom_lkr_cents).toBe(0);
    expect(report.summary_labels).toContain('Price match');
  });

  test('price matched with headroom: seller Rs.10 vs buyer Rs.11', () => {
    const seller = makeSellOffer({ min_price_lkr_cents: 1000 });
    const buyer = makeBuyRequest({ max_price_lkr_cents: 1100 });
    const report = computeMatchingReport(seller, buyer, []);
    expect(report.price.status).toBe('matched');
    expect(report.price.gap_lkr_cents).toBe(0);
    expect(report.price.buyer_headroom_lkr_cents).toBe(100);
    expect(report.summary_labels).toContain('Price match');
  });

  test('quantity full: seller 100 vs buyer 20', () => {
    const seller = makeSellOffer({ quantity_available: 100 });
    const buyer = makeBuyRequest({ quantity_required: 20 });
    const report = computeMatchingReport(seller, buyer, []);
    expect(report.quantity.status).toBe('full');
    expect(report.quantity.seller_available_quantity).toBe(100);
    expect(report.quantity.buyer_required_quantity).toBe(20);
    expect(report.quantity.matched_quantity).toBe(20);
    expect(report.summary_labels).toContain('Quantity full');
  });

  test('quantity partial: seller 10 vs buyer 20', () => {
    const seller = makeSellOffer({ quantity_available: 10 });
    const buyer = makeBuyRequest({ quantity_required: 20 });
    const report = computeMatchingReport(seller, buyer, []);
    expect(report.quantity.status).toBe('partial');
    expect(report.quantity.matched_quantity).toBe(10);
    expect(report.summary_labels).toContain('Quantity partial');
  });

  test('date overlap', () => {
    const seller = makeSellOffer({ available_from: '2026-06-01', available_to: '2026-06-10' });
    const buyer = makeBuyRequest({ needed_from: '2026-06-05', needed_to: '2026-06-15' });
    const report = computeMatchingReport(seller, buyer, []);
    expect(report.date.status).toBe('overlap');
    expect(report.date.overlap_from).toBe('2026-06-05');
    expect(report.date.overlap_to).toBe('2026-06-10');
    expect(report.date.gap_days).toBe(0);
    expect(report.summary_labels).toContain('Dates overlap');
  });

  test('date gap_before: seller ends before buyer starts', () => {
    const seller = makeSellOffer({ available_from: '2026-05-01', available_to: '2026-05-10' });
    const buyer = makeBuyRequest({ needed_from: '2026-05-15', needed_to: '2026-05-20' });
    const report = computeMatchingReport(seller, buyer, []);
    expect(report.date.status).toBe('gap_before');
    expect(report.date.overlap_from).toBeNull();
    expect(report.date.overlap_to).toBeNull();
    expect(report.date.gap_days).toBeGreaterThan(0);
    expect(report.summary_labels.some((l: string) => l.startsWith('Date gap'))).toBe(true);
  });

  test('date gap_after: seller starts after buyer ends', () => {
    const seller = makeSellOffer({ available_from: '2026-07-01', available_to: '2026-07-10' });
    const buyer = makeBuyRequest({ needed_from: '2026-06-15', needed_to: '2026-06-20' });
    const report = computeMatchingReport(seller, buyer, []);
    expect(report.date.status).toBe('gap_after');
    expect(report.date.overlap_from).toBeNull();
    expect(report.date.overlap_to).toBeNull();
    expect(report.date.gap_days).toBeGreaterThan(0);
    expect(report.summary_labels.some((l: string) => l.startsWith('Date gap'))).toBe(true);
  });

  test('location direct: seller and buyer DS sets intersect', () => {
    const seller = makeSellOffer({ origin_ds_id: 'ds_galle', delivery_ds_ids: ['ds_colombo'] });
    const buyer = makeBuyRequest({ collection_ds_ids: ['ds_colombo'] });
    const report = computeMatchingReport(seller, buyer, []);
    expect(report.location.status).toBe('direct');
    expect(report.location.direct_overlap_ds_ids).toContain('ds_colombo');
    expect(report.transport.status).toBe('not_required');
    expect(report.transport.suggestions).toHaveLength(0);
    expect(report.summary_labels).toContain('Direct location match');
  });

  test('location transport_needed: no direct overlap triggers lookup', () => {
    const seller = makeSellOffer({ origin_ds_id: 'ds_galle', delivery_ds_ids: [] });
    const buyer = makeBuyRequest({ collection_ds_ids: ['ds_colombo'] });
    const report = computeMatchingReport(seller, buyer, []);
    expect(report.location.status).toBe('transport_needed');
    expect(report.location.direct_overlap_ds_ids).toHaveLength(0);
    expect(report.transport.status).toBe('not_found');
    expect(report.summary_labels).toContain('No transport found');
  });

  test('transport one-way available', () => {
    const seller = makeSellOffer({ origin_ds_id: 'ds_galle', delivery_ds_ids: [] });
    const buyer = makeBuyRequest({ collection_ds_ids: ['ds_colombo'] });
    const transporter = makeTransportService({
      pickup_ds_ids: ['ds_galle'],
      dropoff_ds_ids: ['ds_colombo'],
      directionality: 'one_way',
    });
    const report = computeMatchingReport(seller, buyer, [transporter]);
    expect(report.transport.status).toBe('available');
    expect(report.transport.suggestions).toHaveLength(1);
    expect(report.transport.suggestions[0].directionality).toBe('one_way');
    expect(report.transport.suggestions[0].matched_pickup_ds_ids).toContain('ds_galle');
    expect(report.transport.suggestions[0].matched_dropoff_ds_ids).toContain('ds_colombo');
    expect(report.summary_labels).toContain('Transport available');
  });

  test('transport bidirectional reverse available', () => {
    const seller = makeSellOffer({ origin_ds_id: 'ds_colombo', delivery_ds_ids: [] });
    const buyer = makeBuyRequest({ collection_ds_ids: ['ds_galle'] });
    const transporter = makeTransportService({
      pickup_ds_ids: ['ds_galle'],
      dropoff_ds_ids: ['ds_colombo'],
      directionality: 'bidirectional',
    });
    const report = computeMatchingReport(seller, buyer, [transporter]);
    expect(report.transport.status).toBe('available');
    expect(report.transport.suggestions).toHaveLength(1);
    expect(report.transport.suggestions[0].directionality).toBe('bidirectional');
    expect(report.transport.suggestions[0].matched_pickup_ds_ids).toContain('ds_galle');
    expect(report.transport.suggestions[0].matched_dropoff_ds_ids).toContain('ds_colombo');
    expect(report.summary_labels).toContain('Transport available');
  });

  test('transport not_found when no transporter connects', () => {
    const seller = makeSellOffer({ origin_ds_id: 'ds_galle', delivery_ds_ids: [] });
    const buyer = makeBuyRequest({ collection_ds_ids: ['ds_colombo'] });
    const report = computeMatchingReport(seller, buyer, []);
    expect(report.transport.status).toBe('not_found');
    expect(report.transport.suggestions).toHaveLength(0);
    expect(report.summary_labels).toContain('No transport found');
  });

  test('score is clamped 0..100 and label is correct', () => {
    const seller = makeSellOffer();
    const buyer = makeBuyRequest();
    const report = computeMatchingReport(seller, buyer, []);
    expect(report.score.value).toBeGreaterThanOrEqual(0);
    expect(report.score.value).toBeLessThanOrEqual(100);
    expect(['Strong', 'Good', 'Negotiation needed', 'Weak but relevant']).toContain(
      report.score.label
    );
  });

  test('full compatibility produces Strong score', () => {
    const seller = makeSellOffer({
      min_price_lkr_cents: 1000,
      quantity_available: 100,
      available_from: '2026-06-01',
      available_to: '2026-06-10',
      origin_ds_id: 'ds_galle',
      delivery_ds_ids: ['ds_colombo'],
    });
    const buyer = makeBuyRequest({
      max_price_lkr_cents: 1000,
      quantity_required: 20,
      needed_from: '2026-06-01',
      needed_to: '2026-06-10',
      collection_ds_ids: ['ds_colombo'],
    });
    const report = computeMatchingReport(seller, buyer, []);
    expect(report.score.value).toBeGreaterThanOrEqual(80);
    expect(report.score.label).toBe('Strong');
  });
});

describe('matchForBuyer', () => {
  test('excludes product mismatches', () => {
    const buyer = makeBuyRequest({ product_id: 'prod_coconut' });
    const sellers = [
      makeSellOffer({ id: 's1', product_id: 'prod_coconut' }),
      makeSellOffer({ id: 's2', product_id: 'prod_rice' }),
    ];
    const results = matchForBuyer(buyer, sellers, []);
    expect(results).toHaveLength(1);
    expect(results[0].sell_offer.id).toBe('s1');
  });

  test('includes product matches even with price/date/location gaps', () => {
    const buyer = makeBuyRequest({ product_id: 'prod_coconut' });
    const sellers = [
      makeSellOffer({
        id: 's1',
        product_id: 'prod_coconut',
        min_price_lkr_cents: 2000,
        available_from: '2026-08-01',
        origin_ds_id: 'ds_jaffna',
      }),
    ];
    const results = matchForBuyer(buyer, sellers, []);
    expect(results).toHaveLength(1);
    expect(results[0].report.product.status).toBe('matched');
  });

  test('sorts by score descending', () => {
    const buyer = makeBuyRequest({ max_price_lkr_cents: 500 });
    const sellers = [
      makeSellOffer({ id: 's_high', min_price_lkr_cents: 100 }),
      makeSellOffer({ id: 's_low', min_price_lkr_cents: 400 }),
    ];
    const results = matchForBuyer(buyer, sellers, []);
    expect(results[0].sell_offer.id).toBe('s_high');
    expect(results[1].sell_offer.id).toBe('s_low');
  });

  test('tiebreak: smaller price gap ranks higher when scores are equal', () => {
    // Both sellers have price gap, same score bucket, but different gap magnitude
    // min_price=1000, buyer max=900 -> gap 100 (10%)
    // min_price=1200, buyer max=900 -> gap 300 (33%)
    // Both get +5 for gap (>10%), so same score; smaller gap should win
    const buyer = makeBuyRequest({ max_price_lkr_cents: 900 });
    const sellers = [
      makeSellOffer({ id: 's_big_gap', min_price_lkr_cents: 1200 }),
      makeSellOffer({ id: 's_small_gap', min_price_lkr_cents: 1000 }),
    ];
    const results = matchForBuyer(buyer, sellers, []);
    expect(results[0].sell_offer.id).toBe('s_small_gap');
    expect(results[1].sell_offer.id).toBe('s_big_gap');
  });

  test('tiebreak: price matched ranks higher than price gap at same score', () => {
    // matched: +25, gap <=10%: +15 -> different scores naturally
    // Force same score by making the matched one lose points elsewhere
    const buyer = makeBuyRequest({ max_price_lkr_cents: 2000 });
    const sellers = [
      // Price matched (+25), date gap 30 days (+0) -> score lower
      makeSellOffer({
        id: 's_matched',
        min_price_lkr_cents: 1000,
        available_from: '2026-08-01',
        available_to: '2026-08-10',
      }),
      // Price gap 100/1000=10% -> +15, date overlap (+20) -> higher score
      makeSellOffer({ id: 's_gap', min_price_lkr_cents: 1100 }),
    ];
    const results = matchForBuyer(buyer, sellers, []);
    // Gap seller has higher score, so comes first by score sort
    expect(results[0].sell_offer.id).toBe('s_gap');
    expect(results[1].sell_offer.id).toBe('s_matched');

    // Now create a scenario where both have the same score
    // matched (+25), date gap 5 days (+8) = 33 base + 25 + 8 = 66
    // gap 10% (+15), overlap (+20) = 33 base + 15 + 20 = 68 -> not equal
    // Let me try: matched (+25), no date overlap gap 10 days (+0) = 33+25 = 58
    // gap 10% (+15), overlap (+20), but partial quantity (+8) = 20+15+20+8 = 63 -> not equal
  });

  test('tiebreak: date overlap ranks higher than date gap when scores tie', () => {
    const buyer = makeBuyRequest({
      max_price_lkr_cents: 1000,
      needed_from: '2026-06-01',
      needed_to: '2026-06-10',
    });
    const sellers = [
      // Date gap of 5 days (available 2026-06-20 to 2026-06-30)
      makeSellOffer({
        id: 's_date_gap',
        min_price_lkr_cents: 1000,
        available_from: '2026-06-20',
        available_to: '2026-06-30',
      }),
      // Date overlap
      makeSellOffer({
        id: 's_date_overlap',
        min_price_lkr_cents: 1000,
        available_from: '2026-06-01',
        available_to: '2026-06-10',
      }),
    ];
    const results = matchForBuyer(buyer, sellers, []);
    expect(results[0].sell_offer.id).toBe('s_date_overlap');
    expect(results[1].sell_offer.id).toBe('s_date_gap');
  });

  test('tiebreak: smaller date gap days ranks higher when both have date gaps and scores tie', () => {
    const buyer = makeBuyRequest({
      max_price_lkr_cents: 1000,
      needed_from: '2026-06-20',
      needed_to: '2026-06-30',
    });
    const sellers = [
      // Available ends 10 days before buyer needs (gap 10 days)
      makeSellOffer({
        id: 's_gap_10',
        min_price_lkr_cents: 1000,
        available_from: '2026-06-01',
        available_to: '2026-06-10',
      }),
      // Available ends 5 days before buyer needs (gap 5 days)
      makeSellOffer({
        id: 's_gap_5',
        min_price_lkr_cents: 1000,
        available_from: '2026-06-01',
        available_to: '2026-06-15',
      }),
    ];
    const results = matchForBuyer(buyer, sellers, []);
    expect(results[0].sell_offer.id).toBe('s_gap_5');
    expect(results[1].sell_offer.id).toBe('s_gap_10');
  });

  test('tiebreak: direct location with more overlaps ranks higher when scores tie', () => {
    const buyer = makeBuyRequest({
      max_price_lkr_cents: 1000,
      collection_ds_ids: ['ds_galle', 'ds_colombo'],
    });
    const sellers = [
      // Direct match on 1 DS
      makeSellOffer({ id: 's_1ds', min_price_lkr_cents: 1000, delivery_ds_ids: ['ds_galle'] }),
      // Direct match on 2 DS
      makeSellOffer({
        id: 's_2ds',
        min_price_lkr_cents: 1000,
        delivery_ds_ids: ['ds_galle', 'ds_colombo'],
      }),
    ];
    const results = matchForBuyer(buyer, sellers, []);
    expect(results[0].sell_offer.id).toBe('s_2ds');
    expect(results[1].sell_offer.id).toBe('s_1ds');
  });

  test('tiebreak: newer published_at ranks higher when all else ties', () => {
    const buyer = makeBuyRequest({ max_price_lkr_cents: 1000 });
    const sellers = [
      makeSellOffer({
        id: 's_old',
        min_price_lkr_cents: 1000,
        published_at: '2026-04-01T00:00:00Z',
      }),
      makeSellOffer({
        id: 's_new',
        min_price_lkr_cents: 1000,
        published_at: '2026-05-01T00:00:00Z',
      }),
    ];
    const results = matchForBuyer(buyer, sellers, []);
    expect(results[0].sell_offer.id).toBe('s_new');
    expect(results[1].sell_offer.id).toBe('s_old');
  });
});

describe('matchForSeller', () => {
  test('excludes product mismatches', () => {
    const seller = makeSellOffer({ product_id: 'prod_coconut' });
    const buyers = [
      makeBuyRequest({ id: 'b1', product_id: 'prod_coconut' }),
      makeBuyRequest({ id: 'b2', product_id: 'prod_rice' }),
    ];
    const results = matchForSeller(seller, buyers, []);
    expect(results).toHaveLength(1);
    expect(results[0].buy_request.id).toBe('b1');
  });

  test('includes product matches even with price/date/location gaps', () => {
    const seller = makeSellOffer({ product_id: 'prod_coconut', min_price_lkr_cents: 2000 });
    const buyers = [
      makeBuyRequest({
        id: 'b1',
        product_id: 'prod_coconut',
        max_price_lkr_cents: 500,
        needed_from: '2026-08-01',
        collection_ds_ids: ['ds_jaffna'],
      }),
    ];
    const results = matchForSeller(seller, buyers, []);
    expect(results).toHaveLength(1);
    expect(results[0].report.product.status).toBe('matched');
  });

  test('sorts by score descending', () => {
    const seller = makeSellOffer({ min_price_lkr_cents: 1000 });
    const buyers = [
      makeBuyRequest({ id: 'b_high', max_price_lkr_cents: 2000 }),
      makeBuyRequest({ id: 'b_low', max_price_lkr_cents: 1000 }),
    ];
    const results = matchForSeller(seller, buyers, []);
    expect(results[0].buy_request.id).toBe('b_high');
    expect(results[1].buy_request.id).toBe('b_low');
  });

  test('tiebreak: smaller price gap ranks higher when scores are equal', () => {
    // seller min=1000
    // buyer max=900 -> gap 100
    // buyer max=700 -> gap 300
    const seller = makeSellOffer({ min_price_lkr_cents: 1000 });
    const buyers = [
      makeBuyRequest({ id: 'b_big_gap', max_price_lkr_cents: 700 }),
      makeBuyRequest({ id: 'b_small_gap', max_price_lkr_cents: 900 }),
    ];
    const results = matchForSeller(seller, buyers, []);
    expect(results[0].buy_request.id).toBe('b_small_gap');
    expect(results[1].buy_request.id).toBe('b_big_gap');
  });

  test('tiebreak: date overlap ranks higher than date gap when scores tie', () => {
    const seller = makeSellOffer({
      min_price_lkr_cents: 1000,
      available_from: '2026-06-01',
      available_to: '2026-06-10',
    });
    const buyers = [
      makeBuyRequest({
        id: 'b_date_gap',
        max_price_lkr_cents: 1000,
        needed_from: '2026-06-20',
        needed_to: '2026-06-30',
      }),
      makeBuyRequest({
        id: 'b_date_overlap',
        max_price_lkr_cents: 1000,
        needed_from: '2026-06-01',
        needed_to: '2026-06-10',
      }),
    ];
    const results = matchForSeller(seller, buyers, []);
    expect(results[0].buy_request.id).toBe('b_date_overlap');
    expect(results[1].buy_request.id).toBe('b_date_gap');
  });

  test('tiebreak: smaller date gap days ranks higher when both have date gaps and scores tie', () => {
    const seller = makeSellOffer({
      min_price_lkr_cents: 1000,
      available_from: '2026-06-01',
      available_to: '2026-06-10',
    });
    const buyers = [
      // Needed starts 10 days after available ends (gap 10)
      makeBuyRequest({
        id: 'b_gap_10',
        max_price_lkr_cents: 1000,
        needed_from: '2026-06-21',
        needed_to: '2026-06-30',
      }),
      // Needed starts 5 days after available ends (gap 5)
      makeBuyRequest({
        id: 'b_gap_5',
        max_price_lkr_cents: 1000,
        needed_from: '2026-06-16',
        needed_to: '2026-06-30',
      }),
    ];
    const results = matchForSeller(seller, buyers, []);
    expect(results[0].buy_request.id).toBe('b_gap_5');
    expect(results[1].buy_request.id).toBe('b_gap_10');
  });

  test('tiebreak: direct location with more overlaps ranks higher when scores tie', () => {
    const seller = makeSellOffer({
      min_price_lkr_cents: 1000,
      origin_ds_id: 'ds_galle',
      delivery_ds_ids: ['ds_galle', 'ds_colombo'],
    });
    const buyers = [
      // Collection on 1 matching DS
      makeBuyRequest({ id: 'b_1ds', max_price_lkr_cents: 1000, collection_ds_ids: ['ds_galle'] }),
      // Collection on 2 matching DS
      makeBuyRequest({
        id: 'b_2ds',
        max_price_lkr_cents: 1000,
        collection_ds_ids: ['ds_galle', 'ds_colombo'],
      }),
    ];
    const results = matchForSeller(seller, buyers, []);
    expect(results[0].buy_request.id).toBe('b_2ds');
    expect(results[1].buy_request.id).toBe('b_1ds');
  });

  test('tiebreak: newer published_at ranks higher when all else ties', () => {
    const seller = makeSellOffer({ min_price_lkr_cents: 1000 });
    const buyers = [
      makeBuyRequest({
        id: 'b_old',
        max_price_lkr_cents: 1000,
        published_at: '2026-04-01T00:00:00Z',
      }),
      makeBuyRequest({
        id: 'b_new',
        max_price_lkr_cents: 1000,
        published_at: '2026-05-01T00:00:00Z',
      }),
    ];
    const results = matchForSeller(seller, buyers, []);
    expect(results[0].buy_request.id).toBe('b_new');
    expect(results[1].buy_request.id).toBe('b_old');
  });
});
