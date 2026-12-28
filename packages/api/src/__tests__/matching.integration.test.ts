import { describe, test, expect, beforeEach, afterEach } from 'vitest';
import { app } from '../index';
import { createTestDb } from '../test-helpers/d1';
import { seedTestData } from '../test-helpers/seed';
import type { TestD1Database } from '../test-helpers/d1';
import { applyAllMigrations } from '../test-helpers/migrations';
import { asD1, testEnv } from '../test-helpers/env';

async function setupTestDb(): Promise<TestD1Database> {
  const testDb = createTestDb();
  applyAllMigrations(testDb);
  await seedTestData(asD1(testDb));
  return testDb;
}

async function loginAs(testDb: TestD1Database, userId: string): Promise<string> {
  const res = await app.request(
    '/api/dev/login',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ user_id: userId }),
    },
    testEnv(testDb)
  );
  expect(res.status).toBe(200);
  const setCookie = res.headers.get('set-cookie');
  expect(setCookie).toBeTruthy();
  return setCookie!;
}

// Types
type ApiError = { error: { code: string; message: string; fields?: Record<string, string> } };

type MatchReport = {
  product: { status: string; product_id: string; name: string };
  price: {
    status: string;
    seller_min_price_lkr_cents: number;
    buyer_max_price_lkr_cents: number;
    gap_lkr_cents: number;
    buyer_headroom_lkr_cents: number;
  };
  quantity: {
    status: string;
    seller_available_quantity: number;
    buyer_required_quantity: number;
    matched_quantity: number;
    unit: string;
  };
  date: {
    status: string;
    seller_available_from: string;
    seller_available_to: string;
    buyer_needed_from: string;
    buyer_needed_to: string;
    overlap_from: string | null;
    overlap_to: string | null;
    gap_days: number;
  };
  location: {
    status: string;
    seller_side_ds_ids: string[];
    buyer_side_ds_ids: string[];
    direct_overlap_ds_ids: string[];
  };
  transport: {
    status: string;
    suggestions: Array<{
      service_id: string;
      title: string;
      directionality: string;
      schedule_summary: string;
      matched_pickup_ds_ids: string[];
      matched_dropoff_ds_ids: string[];
      via_ds_ids: string[];
    }>;
  };
  score: { value: number; label: string };
  summary_labels: string[];
};

type BuyerMatchResult = {
  sell_offer: {
    id: string;
    seller_user_id: string;
    product_id: string;
    title: string | null;
    quantity_available: number;
    quantity_unit: string;
    min_price_lkr_cents: number;
    available_from: string;
    available_to: string;
    origin_ds_id: string;
    delivery_ds_ids: string[];
    notes: string | null;
    status: string;
    created_at: string;
    updated_at: string;
    published_at: string | null;
  };
  report: MatchReport;
};

type SellerMatchResult = {
  buy_request: {
    id: string;
    buyer_user_id: string;
    product_id: string;
    title: string | null;
    quantity_required: number;
    quantity_unit: string;
    max_price_lkr_cents: number;
    needed_from: string;
    needed_to: string;
    collection_ds_ids: string[];
    notes: string | null;
    status: string;
    created_at: string;
    updated_at: string;
    published_at: string | null;
  };
  report: MatchReport;
};

type MatchResponse<T> = {
  data: T[];
  meta: { page: number; page_size: number; total: number; has_next: boolean };
};

// GET /api/buyer/requests/{request_id}/matches
describe('GET /api/buyer/requests/{request_id}/matches', () => {
  let testDb: TestD1Database;

  beforeEach(async () => {
    testDb = await setupTestDb();
  });

  afterEach(() => {
    testDb.close();
  });

  test('rejects unauthenticated', async () => {
    const res = await app.request(
      '/api/buyer/requests/request_coconut_1/matches',
      {},
      testEnv(testDb)
    );
    expect(res.status).toBe(401);
    const body = (await res.json()) as ApiError;
    expect(body.error.code).toBe('UNAUTHENTICATED');
  });

  test('owner buyer can see product-relevant seller offers only', async () => {
    const buyerCookie = await loginAs(testDb, 'user_buyer');
    const res = await app.request(
      '/api/buyer/requests/request_coconut_1/matches',
      { headers: { cookie: buyerCookie } },
      testEnv(testDb)
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as MatchResponse<BuyerMatchResult>;
    expect(json.data.length).toBeGreaterThanOrEqual(1);
    for (const result of json.data) {
      expect(result.sell_offer.product_id).toBe('prod_coconut_thambili');
    }
  });

  test('product mismatch is excluded', async () => {
    const buyerCookie = await loginAs(testDb, 'user_buyer');
    const res = await app.request(
      '/api/buyer/requests/request_coconut_1/matches',
      { headers: { cookie: buyerCookie } },
      testEnv(testDb)
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as MatchResponse<BuyerMatchResult>;
    const riceOffers = json.data.filter((r) => r.sell_offer.product_id === 'prod_rice_samba');
    expect(riceOffers.length).toBe(0);
  });

  test('seller Rs.10 vs buyer Rs.8 visible with price gap', async () => {
    const buyerCookie = await loginAs(testDb, 'user_buyer');
    const res = await app.request(
      '/api/buyer/requests/request_coconut_1/matches',
      { headers: { cookie: buyerCookie } },
      testEnv(testDb)
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as MatchResponse<BuyerMatchResult>;
    const result = json.data.find((r) => r.sell_offer.id === 'offer_coconut_1');
    expect(result).toBeDefined();
    expect(result!.report.price.status).toBe('gap');
    expect(result!.report.price.seller_min_price_lkr_cents).toBe(1000);
    expect(result!.report.price.buyer_max_price_lkr_cents).toBe(800);
    expect(result!.report.price.gap_lkr_cents).toBe(200);
    expect(result!.report.price.buyer_headroom_lkr_cents).toBe(0);
  });

  test('buyer Rs.11 visible with price matched and headroom', async () => {
    const buyerCookie = await loginAs(testDb, 'user_buyer');
    const res = await app.request(
      '/api/buyer/requests/request_coconut_2/matches',
      { headers: { cookie: buyerCookie } },
      testEnv(testDb)
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as MatchResponse<BuyerMatchResult>;
    const result = json.data.find((r) => r.sell_offer.id === 'offer_coconut_1');
    expect(result).toBeDefined();
    expect(result!.report.price.status).toBe('matched');
    expect(result!.report.price.buyer_headroom_lkr_cents).toBe(100);
  });

  test('location mismatch returns transport_needed and transport available when seeded transporter connects', async () => {
    const buyerCookie = await loginAs(testDb, 'user_buyer');
    const res = await app.request(
      '/api/buyer/requests/request_coconut_1/matches',
      { headers: { cookie: buyerCookie } },
      testEnv(testDb)
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as MatchResponse<BuyerMatchResult>;
    const result = json.data.find((r) => r.sell_offer.id === 'offer_coconut_2');
    expect(result).toBeDefined();
    expect(result!.report.location.status).toBe('transport_needed');
    expect(result!.report.transport.status).toBe('available');
    expect(result!.report.transport.suggestions.length).toBeGreaterThanOrEqual(1);
    const suggestion = result!.report.transport.suggestions.find(
      (s) => s.service_id === 'transport_galle_colombo'
    );
    expect(suggestion).toBeDefined();
    expect(suggestion!.matched_pickup_ds_ids).toContain('ds_galle');
    expect(suggestion!.matched_dropoff_ds_ids).toContain('ds_colombo');
  });

  test('no transporter returns not_found', async () => {
    const buyerCookie = await loginAs(testDb, 'user_buyer');
    const res = await app.request(
      '/api/buyer/requests/request_coconut_2/matches',
      { headers: { cookie: buyerCookie } },
      testEnv(testDb)
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as MatchResponse<BuyerMatchResult>;
    const result = json.data.find((r) => r.sell_offer.id === 'offer_coconut_1');
    expect(result).toBeDefined();
    expect(result!.report.location.status).toBe('transport_needed');
    expect(result!.report.transport.status).toBe('not_found');
    expect(result!.report.transport.suggestions.length).toBe(0);
  });

  test('pagination metadata exists', async () => {
    const buyerCookie = await loginAs(testDb, 'user_buyer');
    const res = await app.request(
      '/api/buyer/requests/request_coconut_1/matches?page=1&page_size=10',
      { headers: { cookie: buyerCookie } },
      testEnv(testDb)
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as MatchResponse<BuyerMatchResult>;
    expect(json.meta.page).toBe(1);
    expect(json.meta.page_size).toBe(10);
    expect(typeof json.meta.total).toBe('number');
    expect(typeof json.meta.has_next).toBe('boolean');
  });

  test('other user is forbidden or not found', async () => {
    const sellerCookie = await loginAs(testDb, 'user_seller');
    const res = await app.request(
      '/api/buyer/requests/request_coconut_1/matches',
      { headers: { cookie: sellerCookie } },
      testEnv(testDb)
    );
    expect([403, 404]).toContain(res.status);
    const body = (await res.json()) as ApiError;
    expect(['FORBIDDEN', 'NOT_FOUND']).toContain(body.error.code);
  });

  test('nonexistent request returns NOT_FOUND', async () => {
    const buyerCookie = await loginAs(testDb, 'user_buyer');
    const res = await app.request(
      '/api/buyer/requests/request_nonexistent/matches',
      { headers: { cookie: buyerCookie } },
      testEnv(testDb)
    );
    expect(res.status).toBe(404);
    const body = (await res.json()) as ApiError;
    expect(body.error.code).toBe('NOT_FOUND');
  });
});

// GET /api/seller/offers/{offer_id}/matches
describe('GET /api/seller/offers/{offer_id}/matches', () => {
  let testDb: TestD1Database;

  beforeEach(async () => {
    testDb = await setupTestDb();
  });

  afterEach(() => {
    testDb.close();
  });

  test('rejects unauthenticated', async () => {
    const res = await app.request(
      '/api/seller/offers/offer_coconut_1/matches',
      {},
      testEnv(testDb)
    );
    expect(res.status).toBe(401);
    const body = (await res.json()) as ApiError;
    expect(body.error.code).toBe('UNAUTHENTICATED');
  });

  test('owner seller sees product-relevant buyer requests only', async () => {
    const sellerCookie = await loginAs(testDb, 'user_seller');
    const res = await app.request(
      '/api/seller/offers/offer_coconut_1/matches',
      { headers: { cookie: sellerCookie } },
      testEnv(testDb)
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as MatchResponse<SellerMatchResult>;
    expect(json.data.length).toBeGreaterThanOrEqual(1);
    for (const result of json.data) {
      expect(result.buy_request.product_id).toBe('prod_coconut_thambili');
    }
  });

  test('no product mismatch', async () => {
    const sellerCookie = await loginAs(testDb, 'user_seller');
    const res = await app.request(
      '/api/seller/offers/offer_coconut_1/matches',
      { headers: { cookie: sellerCookie } },
      testEnv(testDb)
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as MatchResponse<SellerMatchResult>;
    const riceRequests = json.data.filter((r) => r.buy_request.product_id === 'prod_rice_samba');
    expect(riceRequests.length).toBe(0);
  });

  test('price gap included', async () => {
    const sellerCookie = await loginAs(testDb, 'user_seller');
    const res = await app.request(
      '/api/seller/offers/offer_coconut_1/matches',
      { headers: { cookie: sellerCookie } },
      testEnv(testDb)
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as MatchResponse<SellerMatchResult>;
    const result = json.data.find((r) => r.buy_request.id === 'request_coconut_1');
    expect(result).toBeDefined();
    expect(result!.report.price.status).toBe('gap');
    expect(result!.report.price.gap_lkr_cents).toBe(200);
  });

  test('price matched included', async () => {
    const sellerCookie = await loginAs(testDb, 'user_seller');
    const res = await app.request(
      '/api/seller/offers/offer_coconut_1/matches',
      { headers: { cookie: sellerCookie } },
      testEnv(testDb)
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as MatchResponse<SellerMatchResult>;
    const result = json.data.find((r) => r.buy_request.id === 'request_coconut_2');
    expect(result).toBeDefined();
    expect(result!.report.price.status).toBe('matched');
    expect(result!.report.price.buyer_headroom_lkr_cents).toBe(100);
  });

  test('location mismatch returns transport_needed and transport available when seeded transporter connects', async () => {
    const sellerCookie = await loginAs(testDb, 'user_seller');
    const res = await app.request(
      '/api/seller/offers/offer_coconut_2/matches',
      { headers: { cookie: sellerCookie } },
      testEnv(testDb)
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as MatchResponse<SellerMatchResult>;
    const result = json.data.find((r) => r.buy_request.id === 'request_coconut_1');
    expect(result).toBeDefined();
    expect(result!.report.location.status).toBe('transport_needed');
    expect(result!.report.transport.status).toBe('available');
    expect(result!.report.transport.suggestions.length).toBeGreaterThanOrEqual(1);
    const suggestion = result!.report.transport.suggestions.find(
      (s) => s.service_id === 'transport_galle_colombo'
    );
    expect(suggestion).toBeDefined();
    expect(suggestion!.matched_pickup_ds_ids).toContain('ds_galle');
    expect(suggestion!.matched_dropoff_ds_ids).toContain('ds_colombo');
  });

  test('no transporter returns not_found', async () => {
    const sellerCookie = await loginAs(testDb, 'user_seller');
    const res = await app.request(
      '/api/seller/offers/offer_coconut_1/matches',
      { headers: { cookie: sellerCookie } },
      testEnv(testDb)
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as MatchResponse<SellerMatchResult>;
    const result = json.data.find((r) => r.buy_request.id === 'request_coconut_2');
    expect(result).toBeDefined();
    expect(result!.report.location.status).toBe('transport_needed');
    expect(result!.report.transport.status).toBe('not_found');
    expect(result!.report.transport.suggestions.length).toBe(0);
  });

  test('pagination metadata exists', async () => {
    const sellerCookie = await loginAs(testDb, 'user_seller');
    const res = await app.request(
      '/api/seller/offers/offer_coconut_1/matches?page=1&page_size=10',
      { headers: { cookie: sellerCookie } },
      testEnv(testDb)
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as MatchResponse<SellerMatchResult>;
    expect(json.meta.page).toBe(1);
    expect(json.meta.page_size).toBe(10);
    expect(typeof json.meta.total).toBe('number');
    expect(typeof json.meta.has_next).toBe('boolean');
  });

  test('other user is forbidden or not found', async () => {
    const buyerCookie = await loginAs(testDb, 'user_buyer');
    const res = await app.request(
      '/api/seller/offers/offer_coconut_1/matches',
      { headers: { cookie: buyerCookie } },
      testEnv(testDb)
    );
    expect([403, 404]).toContain(res.status);
    const body = (await res.json()) as ApiError;
    expect(['FORBIDDEN', 'NOT_FOUND']).toContain(body.error.code);
  });

  test('nonexistent offer returns NOT_FOUND', async () => {
    const sellerCookie = await loginAs(testDb, 'user_seller');
    const res = await app.request(
      '/api/seller/offers/offer_nonexistent/matches',
      { headers: { cookie: sellerCookie } },
      testEnv(testDb)
    );
    expect(res.status).toBe(404);
    const body = (await res.json()) as ApiError;
    expect(body.error.code).toBe('NOT_FOUND');
  });
});
