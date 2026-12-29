import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import MarketPriceBoard from './MarketPriceBoard';
import ProposeDealModal from './ProposeDealModal';
import TradeDealsSection from './TradeDealsSection';
import type { MarketPriceBoard as MarketPriceBoardData, TradeDeal } from '../types';

function jsonOk(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

const sampleBoard: MarketPriceBoardData = {
  scope: {
    product_id: 'prod_coconut_thambili',
    product_name: 'King Coconut (Thambili)',
    unit: 'piece',
  },
  summary: {
    active_sell_offers: 2,
    active_buy_requests: 2,
    total_supply_qty: 150,
    total_demand_qty: 40,
    lowest_ask_lkr_cents: 900,
    median_ask_lkr_cents: 950,
    highest_bid_lkr_cents: 1100,
    spread_lkr_cents: -200,
    district_count: 2,
  },
  by_district: [
    {
      district_id: 'dist_galle',
      district_name: 'Galle',
      ds_ids: ['ds_galle'],
      sell_offer_count: 2,
      buy_request_count: 0,
      supply_qty: 150,
      demand_qty: 0,
      unit: 'piece',
      min_ask_lkr_cents: 900,
      max_ask_lkr_cents: 1000,
      max_bid_lkr_cents: null,
      market_signal: 'seller_ask_only',
    },
    {
      district_id: 'dist_colombo',
      district_name: 'Colombo',
      ds_ids: ['ds_colombo', 'ds_colombo_thimbirigasyaya'],
      sell_offer_count: 0,
      buy_request_count: 2,
      supply_qty: 0,
      demand_qty: 40,
      unit: 'piece',
      min_ask_lkr_cents: null,
      max_ask_lkr_cents: null,
      max_bid_lkr_cents: 1100,
      market_signal: 'buyer_bid_only',
    },
  ],
  by_product: [],
};

const sampleDeal: TradeDeal = {
  id: 'deal_1',
  sell_offer_id: 'offer_coconut_1',
  buy_request_id: 'request_coconut_2',
  transport_service_id: 'transport_galle_colombo',
  product_id: 'prod_coconut_thambili',
  product_name_en: 'King Coconut (Thambili)',
  seller_user_id: 'user_seller',
  seller_name: 'Test Seller',
  buyer_user_id: 'user_buyer',
  buyer_name: 'Test Buyer',
  transporter_user_id: 'user_transporter',
  transporter_name: 'Test Transporter',
  transport_service_title: 'Galle to Colombo route',
  initiated_by_user_id: 'user_seller',
  quantity: 5,
  quantity_unit: 'piece',
  unit_price_lkr_cents: 10000,
  goods_total_lkr_cents: 50000,
  transport_fee_lkr_cents: 2000,
  transport_fee_payer: 'split',
  pickup_ds_id: 'ds_galle',
  pickup_ds_name: 'Galle Four Gravets',
  dropoff_ds_id: 'ds_colombo_thimbirigasyaya',
  dropoff_ds_name: 'Thimbirigasyaya',
  seller_confirmed_at: '2026-05-01T00:00:00Z',
  buyer_confirmed_at: '2026-05-01T00:01:00Z',
  transporter_confirmed_at: null,
  status: 'proposed',
  pickup_code: null,
  delivery_code: null,
  picked_up_at: null,
  delivered_at: null,
  cancelled_at: null,
  cancelled_by_user_id: null,
  notes: 'Morning pickup',
  created_at: '2026-05-01T00:00:00Z',
  updated_at: '2026-05-01T00:01:00Z',
  my_role: 'transporter',
  awaiting_my_confirmation: true,
  settlement: {
    goods_total_lkr_cents: 50000,
    transport_fee_lkr_cents: 2000,
    transport_fee_payer: 'split',
    seller_transport_share_cents: 1000,
    buyer_transport_share_cents: 1000,
    seller_net_payout_cents: 49000,
    buyer_total_due_cents: 51000,
    transporter_advance_cents: 49000,
    transporter_settlement_cents: 51000,
  },
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Exchange UI components', () => {
  test('MarketPriceBoard renders KPIs, district rows, and filters when a district is clicked', () => {
    const onSelectDistrict = vi.fn();
    const onSelectProduct = vi.fn();

    render(
      <MarketPriceBoard
        board={sampleBoard}
        onSelectDistrict={onSelectDistrict}
        onSelectProduct={onSelectProduct}
      />
    );

    expect(screen.getByText('King Coconut (Thambili) — Area Price Board')).toBeVisible();
    expect(screen.getByText('Equilibrium Ready')).toBeVisible();

    fireEvent.click(screen.getByRole('button', { name: /colombo/i }));
    expect(onSelectDistrict).toHaveBeenCalledWith(['ds_colombo', 'ds_colombo_thimbirigasyaya']);
  });

  test('ProposeDealModal updates live settlement preview and submits split-fee deal', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(jsonOk({ data: sampleDeal }, 201));
    const onCreated = vi.fn();

    render(
      <ProposeDealModal
        open={true}
        view="seller"
        sellOfferId="offer_coconut_1"
        buyRequestId="request_coconut_2"
        productName="King Coconut (Thambili)"
        unit="piece"
        defaultQuantity={5}
        defaultUnitPriceCents={10000}
        transportSuggestions={[
          {
            service_id: 'transport_galle_colombo',
            title: 'Galle to Colombo route',
            directionality: 'one_way',
            schedule_summary: 'Daily',
            matched_pickup_ds_ids: ['ds_galle'],
            matched_dropoff_ds_ids: ['ds_colombo'],
            via_ds_ids: [],
          },
        ]}
        onClose={vi.fn()}
        onCreated={onCreated}
      />
    );

    fireEvent.change(screen.getByLabelText(/delivery fee/i), { target: { value: '20' } });
    fireEvent.click(screen.getByRole('button', { name: '50 / 50 Split' }));

    const preview = screen.getByTestId('settlement-preview');
    expect(within(preview).getByText('Rs. 490')).toBeVisible();
    expect(within(preview).getByText('Rs. 510')).toBeVisible();

    fireEvent.click(screen.getByRole('button', { name: /send proposal/i }));
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith(sampleDeal));

    const [, init] = fetchSpy.mock.calls[0];
    expect(JSON.parse(String(init?.body))).toMatchObject({
      sell_offer_id: 'offer_coconut_1',
      buy_request_id: 'request_coconut_2',
      transport_service_id: 'transport_galle_colombo',
      quantity: 5,
      unit_price_lkr_cents: 10000,
      transport_fee_lkr_cents: 2000,
      transport_fee_payer: 'split',
    });
  });

  test('TradeDealsSection confirms deal for transporter and supports pickup code submission', async () => {
    const confirmedDeal: TradeDeal = {
      ...sampleDeal,
      transporter_confirmed_at: '2026-05-01T00:02:00Z',
      status: 'confirmed',
      awaiting_my_confirmation: false,
    };
    const pickedUpDeal: TradeDeal = {
      ...confirmedDeal,
      status: 'picked_up',
      picked_up_at: '2026-05-01T00:03:00Z',
    };

    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(jsonOk({ data: confirmedDeal }))
      .mockResolvedValueOnce(jsonOk({ data: pickedUpDeal }));

    const onDealUpdated = vi.fn();
    const { rerender } = render(
      <TradeDealsSection
        deals={[sampleDeal]}
        role="transporter"
        mode="active"
        onDealUpdated={onDealUpdated}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /confirm deal/i }));
    await waitFor(() => expect(onDealUpdated).toHaveBeenCalledWith(confirmedDeal));

    rerender(
      <TradeDealsSection
        deals={[confirmedDeal]}
        role="transporter"
        mode="active"
        onDealUpdated={onDealUpdated}
      />
    );

    fireEvent.change(screen.getByLabelText(/enter pickup verification code/i), {
      target: { value: '4821' },
    });
    fireEvent.click(screen.getByRole('button', { name: /record pickup/i }));
    await waitFor(() => expect(onDealUpdated).toHaveBeenCalledWith(pickedUpDeal));
  });

  test('MarketPriceBoard renders Neighborhood Demand Pools and calls onSelectPool', () => {
    const onSelectPool = vi.fn();
    const boardWithPools: MarketPriceBoardData = {
      ...sampleBoard,
      demand_pools: [
        {
          product_id: 'prod_coconut_thambili',
          product_name_en: 'King Coconut (Thambili)',
          unit: 'piece',
          ds_id: 'ds_colombo',
          ds_name: 'Colombo',
          district_id: 'dist_colombo',
          district_name: 'Colombo',
          buyer_count: 2,
          request_count: 3,
          standing_count: 1,
          total_qty: 80,
          weighted_avg_bid_lkr_cents: 1050,
          max_bid_lkr_cents: 1200,
        },
      ],
    };

    render(
      <MarketPriceBoard
        board={boardWithPools}
        onSelectDistrict={vi.fn()}
        onSelectProduct={vi.fn()}
        onSelectPool={onSelectPool}
      />
    );

    expect(screen.getByText('Neighborhood Demand Pools')).toBeVisible();
    const poolBtn = screen.getByRole('button', { name: /80 piece/i });
    expect(poolBtn).toHaveTextContent('2 buyers · 3 orders · 1 standing');
    fireEvent.click(poolBtn);
    expect(onSelectPool).toHaveBeenCalledWith('prod_coconut_thambili', 'ds_colombo');
  });

  test('TradeDealsSection displays Auto tag, party ratings, and submits post-delivery star rating', async () => {
    const deliveredDeal: TradeDeal = {
      ...sampleDeal,
      status: 'delivered',
      my_role: 'buyer',
      awaiting_my_confirmation: false,
      buyer_auto_approved: true,
      delivered_at: '2026-05-02T00:00:00Z',
      party_ratings: {
        seller: { avg: 4.5, count: 2 },
        buyer: { avg: null, count: 0 },
        transporter: { avg: null, count: 0 },
      },
      my_ratings: [],
    };
    const ratedDeal: TradeDeal = {
      ...deliveredDeal,
      party_ratings: {
        seller: { avg: 4.7, count: 3 },
        buyer: { avg: null, count: 0 },
        transporter: { avg: null, count: 0 },
      },
      my_ratings: [
        {
          ratee_user_id: 'user_seller',
          ratee_role: 'seller',
          score: 5,
          comment: 'Great quality',
          created_at: '2026-05-02T00:01:00Z',
        },
      ],
    };

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(jsonOk({ data: ratedDeal }, 201));
    const onDealUpdated = vi.fn();

    const { rerender } = render(
      <TradeDealsSection
        deals={[deliveredDeal]}
        role="buyer"
        mode="past"
        onDealUpdated={onDealUpdated}
      />
    );

    fireEvent.click(screen.getByText(/past trades/i));
    expect(screen.getByText('Auto')).toBeVisible();
    expect(screen.getByLabelText('Rated 4.5 out of 5')).toBeVisible();

    fireEvent.click(screen.getByRole('button', { name: 'Rate Test Seller 5 out of 5 stars' }));
    fireEvent.change(screen.getByLabelText('Rating comment for Test Seller'), {
      target: { value: 'Great quality' },
    });

    const sellerForm = screen.getByLabelText('Rating comment for Test Seller').closest('form')!;
    fireEvent.click(within(sellerForm).getByRole('button', { name: /submit rating/i }));

    await waitFor(() => expect(onDealUpdated).toHaveBeenCalledWith(ratedDeal));
    const [url, init] = fetchSpy.mock.calls[0];
    expect(url).toBe('/api/deals/deal_1/rate');
    expect(JSON.parse(String(init?.body))).toEqual({
      ratee_user_id: 'user_seller',
      score: 5,
      comment: 'Great quality',
    });

    rerender(
      <TradeDealsSection
        deals={[ratedDeal]}
        role="buyer"
        mode="past"
        onDealUpdated={onDealUpdated}
      />
    );
    expect(screen.getByText('Rated 5★')).toBeVisible();
  });
});
