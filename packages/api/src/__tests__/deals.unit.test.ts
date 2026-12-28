import { describe, expect, test } from 'vitest';
import { computeDealSettlement } from '../deals';
import { buildPriceBoard, type PriceBoardRow } from '../marketplace';

describe('computeDealSettlement', () => {
  test('buyer pays transport fee', () => {
    const result = computeDealSettlement(50000, 10000, 'buyer', true);
    expect(result).toEqual({
      goods_total_lkr_cents: 50000,
      transport_fee_lkr_cents: 10000,
      transport_fee_payer: 'buyer',
      seller_transport_share_cents: 0,
      buyer_transport_share_cents: 10000,
      seller_net_payout_cents: 50000,
      buyer_total_due_cents: 60000,
      transporter_advance_cents: 50000,
      transporter_settlement_cents: 60000,
    });
  });

  test('seller pays transport fee', () => {
    const result = computeDealSettlement(50000, 10000, 'seller', true);
    expect(result.seller_transport_share_cents).toBe(10000);
    expect(result.buyer_transport_share_cents).toBe(0);
    expect(result.seller_net_payout_cents).toBe(40000);
    expect(result.buyer_total_due_cents).toBe(50000);
    expect(result.transporter_advance_cents).toBe(40000);
    expect(result.transporter_settlement_cents).toBe(50000);
  });

  test('split fee handles odd cent cleanly without losing a cent', () => {
    const result = computeDealSettlement(50000, 10001, 'split', true);
    expect(result.seller_transport_share_cents).toBe(5000);
    expect(result.buyer_transport_share_cents).toBe(5001);
    expect(result.seller_net_payout_cents).toBe(45000);
    expect(result.buyer_total_due_cents).toBe(55001);
    expect(result.transporter_settlement_cents - result.transporter_advance_cents).toBe(10001);
  });

  test('direct handover without transporter zeroes transport shares and fee', () => {
    const result = computeDealSettlement(50000, 10000, 'split', false);
    expect(result).toEqual({
      goods_total_lkr_cents: 50000,
      transport_fee_lkr_cents: 0,
      transport_fee_payer: 'split',
      seller_transport_share_cents: 0,
      buyer_transport_share_cents: 0,
      seller_net_payout_cents: 50000,
      buyer_total_due_cents: 50000,
      transporter_advance_cents: 0,
      transporter_settlement_cents: 0,
    });
  });
});

describe('buildPriceBoard', () => {
  test('aggregates asks, bids, median, spread, and deduplicates buyer rows per district', () => {
    const sells: PriceBoardRow[] = [
      {
        id: 's1',
        product_id: 'prod_coconut_thambili',
        product_name_en: 'King Coconut (Thambili)',
        quantity: 50,
        unit: 'piece',
        price_lkr_cents: 900,
        district_id: 'dist_galle',
        district_name: 'Galle',
        ds_id: 'ds_galle',
      },
      {
        id: 's2',
        product_id: 'prod_coconut_thambili',
        product_name_en: 'King Coconut (Thambili)',
        quantity: 100,
        unit: 'piece',
        price_lkr_cents: 1000,
        district_id: 'dist_galle',
        district_name: 'Galle',
        ds_id: 'ds_galle',
      },
      {
        id: 's3',
        product_id: 'prod_coconut_thambili',
        product_name_en: 'King Coconut (Thambili)',
        quantity: 40,
        unit: 'piece',
        price_lkr_cents: 1400,
        district_id: 'dist_colombo',
        district_name: 'Colombo',
        ds_id: 'ds_colombo',
      },
    ];
    // Buyer request b1 appears across two DS divisions inside Colombo — must count once!
    const buys: PriceBoardRow[] = [
      {
        id: 'b1',
        product_id: 'prod_coconut_thambili',
        product_name_en: 'King Coconut (Thambili)',
        quantity: 20,
        unit: 'piece',
        price_lkr_cents: 1100,
        district_id: 'dist_colombo',
        district_name: 'Colombo',
        ds_id: 'ds_colombo',
      },
      {
        id: 'b1',
        product_id: 'prod_coconut_thambili',
        product_name_en: 'King Coconut (Thambili)',
        quantity: 20,
        unit: 'piece',
        price_lkr_cents: 1100,
        district_id: 'dist_colombo',
        district_name: 'Colombo',
        ds_id: 'ds_colombo_thimbirigasyaya',
      },
    ];

    const board = buildPriceBoard(sells, buys, {
      product_id: 'prod_coconut_thambili',
      product_name: 'King Coconut (Thambili)',
    });

    expect(board.scope.unit).toBe('piece');
    expect(board.summary).toEqual({
      active_sell_offers: 3,
      active_buy_requests: 1,
      total_supply_qty: 190,
      total_demand_qty: 20,
      lowest_ask_lkr_cents: 900,
      median_ask_lkr_cents: 1000,
      highest_bid_lkr_cents: 1100,
      spread_lkr_cents: -200,
      district_count: 2,
    });

    const colombo = board.by_district.find((d) => d.district_id === 'dist_colombo');
    expect(colombo?.buy_request_count).toBe(1);
    expect(colombo?.demand_qty).toBe(20);
    expect(colombo?.ds_ids).toEqual(['ds_colombo', 'ds_colombo_thimbirigasyaya']);
    expect(colombo?.market_signal).toBe('price_gap');

    const galle = board.by_district.find((d) => d.district_id === 'dist_galle');
    expect(galle?.sell_offer_count).toBe(2);
    expect(galle?.min_ask_lkr_cents).toBe(900);
    expect(galle?.max_ask_lkr_cents).toBe(1000);
    expect(galle?.market_signal).toBe('seller_ask_only');
  });

  test('computes null spread when units are mixed', () => {
    const sells: PriceBoardRow[] = [
      {
        id: 's1',
        product_id: 'prod_coconut_thambili',
        product_name_en: 'King Coconut',
        quantity: 10,
        unit: 'piece',
        price_lkr_cents: 1000,
        district_id: 'dist_galle',
        district_name: 'Galle',
        ds_id: 'ds_galle',
      },
      {
        id: 's2',
        product_id: 'prod_rice_samba',
        product_name_en: 'Samba',
        quantity: 20,
        unit: 'kg',
        price_lkr_cents: 5000,
        district_id: 'dist_jaffna',
        district_name: 'Jaffna',
        ds_id: 'ds_jaffna',
      },
    ];
    const board = buildPriceBoard(sells, [], { product_id: null, product_name: null });
    expect(board.scope.unit).toBeNull();
    expect(board.summary.spread_lkr_cents).toBeNull();
    expect(board.by_product).toHaveLength(2);
  });
});
