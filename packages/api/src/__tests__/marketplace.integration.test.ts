import { describe, test, expect, beforeEach, afterEach } from 'vitest';
import { app } from '../index';
import { createTestDb } from '../test-helpers/d1';
import { seedTestData, clearTestData } from '../test-helpers/seed';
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

type ListResponse = {
  data: Record<string, unknown>[];
  meta: { page: number; page_size: number; total: number; has_next: boolean };
};

describe('Marketplace API', () => {
  let testDb: TestD1Database;

  beforeEach(async () => {
    testDb = await setupTestDb();
  });

  afterEach(async () => {
    await clearTestData(asD1(testDb));
  });

  test('GET /api/marketplace/listings without mode returns all published listings', async () => {
    const res = await app.request('/api/marketplace/listings', {}, testEnv(testDb));
    expect(res.status).toBe(200);
    const body = (await res.json()) as ListResponse;
    expect(body.data.length).toBeGreaterThanOrEqual(5);
    expect(body.meta.total).toBeGreaterThanOrEqual(5);
    const modes = new Set(body.data.map((d) => d.mode));
    expect(modes.has('sell')).toBe(true);
    expect(modes.has('buy')).toBe(true);
    expect(modes.has('transport')).toBe(true);
  });

  test('GET /api/marketplace/listings?mode=sell returns published sell offers', async () => {
    const res = await app.request('/api/marketplace/listings?mode=sell', {}, testEnv(testDb));
    expect(res.status).toBe(200);
    const body = (await res.json()) as ListResponse;
    expect(body.data.length).toBeGreaterThanOrEqual(2);
    expect(body.meta.total).toBeGreaterThanOrEqual(2);
    const ids = body.data.map((d) => d.id);
    expect(ids).toContain('offer_coconut_1');
    expect(ids).toContain('offer_coconut_2');

    const offer = body.data.find((d) => d.id === 'offer_coconut_1')!;
    expect(offer.mode).toBe('sell');
    expect((offer.product as Record<string, string>).id).toBe('prod_coconut_thambili');
    expect(offer.owner).toEqual({ id: 'user_seller', display_name: 'Test Seller' });
    expect(offer.price_lkr_cents).toBe(1000);
    expect(offer.quantity).toBe(100);
    expect(offer.unit).toBe('piece');
    expect(offer.location_summary).toBe('Galle Four Gravets (+1 delivery area)');
  });

  test('GET /api/marketplace/listings?mode=buy returns published buy requests', async () => {
    const res = await app.request('/api/marketplace/listings?mode=buy', {}, testEnv(testDb));
    expect(res.status).toBe(200);
    const body = (await res.json()) as ListResponse;
    expect(body.data.length).toBeGreaterThanOrEqual(2);
    const ids = body.data.map((d) => d.id);
    expect(ids).toContain('request_coconut_1');
    expect(ids).toContain('request_coconut_2');

    const req = body.data.find((d) => d.id === 'request_coconut_1')!;
    expect(req.mode).toBe('buy');
    expect(req.price_lkr_cents).toBe(800);
    expect(req.quantity).toBe(20);
    expect(req.location_summary).toBe('Colombo');
  });

  test('GET /api/marketplace/listings?mode=transport returns published transport services', async () => {
    const res = await app.request('/api/marketplace/listings?mode=transport', {}, testEnv(testDb));
    expect(res.status).toBe(200);
    const body = (await res.json()) as ListResponse;
    expect(body.data.length).toBeGreaterThanOrEqual(1);
    const ids = body.data.map((d) => d.id);
    expect(ids).toContain('transport_galle_colombo');

    const ts = body.data.find((d) => d.id === 'transport_galle_colombo')!;
    expect(ts.mode).toBe('transport');
    expect(ts.owner).toEqual({ id: 'user_transporter', display_name: 'Test Transporter' });
    expect(ts.location_summary).toBe('Galle Four Gravets → Colombo');
  });

  test('uses compact deterministic DS names for multi-area buyer and transport listings', async () => {
    await testDb
      .prepare(
        `INSERT INTO buy_request_collection_ds (request_id, ds_division_id, created_at) VALUES (?, ?, ?)`
      )
      .bind('request_coconut_1', 'ds_galle', '2026-05-02T00:00:00Z')
      .run();
    await testDb
      .prepare(
        `INSERT INTO transport_service_pickup_ds (service_id, ds_division_id, created_at) VALUES (?, ?, ?)`
      )
      .bind('transport_galle_colombo', 'ds_jaffna', '2026-05-02T00:00:00Z')
      .run();
    await testDb
      .prepare(
        `INSERT INTO transport_service_dropoff_ds (service_id, ds_division_id, created_at) VALUES (?, ?, ?)`
      )
      .bind('transport_galle_colombo', 'ds_galle', '2026-05-02T00:00:00Z')
      .run();
    await testDb
      .prepare(
        `INSERT INTO transport_service_via_ds (service_id, ds_division_id, created_at) VALUES (?, ?, ?)`
      )
      .bind('transport_galle_colombo', 'ds_jaffna', '2026-05-02T00:00:00Z')
      .run();
    const buyRes = await app.request('/api/marketplace/listings?mode=buy', {}, testEnv(testDb));
    expect(buyRes.status).toBe(200);
    const buyBody = (await buyRes.json()) as ListResponse;
    expect(
      buyBody.data.find((listing) => listing.id === 'request_coconut_1')?.location_summary
    ).toBe('Colombo (+1 more)');

    const transportRes = await app.request(
      '/api/marketplace/listings?mode=transport',
      {},
      testEnv(testDb)
    );
    expect(transportRes.status).toBe(200);
    const transportBody = (await transportRes.json()) as ListResponse;
    expect(
      transportBody.data.find((listing) => listing.id === 'transport_galle_colombo')
        ?.location_summary
    ).toBe('Galle Four Gravets (+1 more) → Colombo (+1 more) via Jaffna');

    await testDb
      .prepare(
        `INSERT INTO transport_service_via_ds (service_id, ds_division_id, created_at) VALUES (?, ?, ?)`
      )
      .bind('transport_galle_colombo', 'ds_colombo_thimbirigasyaya', '2026-05-02T00:00:00Z')
      .run();
    const multiViaRes = await app.request(
      '/api/marketplace/listings?mode=transport',
      {},
      testEnv(testDb)
    );
    expect(multiViaRes.status).toBe(200);
    const multiViaBody = (await multiViaRes.json()) as ListResponse;
    expect(
      multiViaBody.data.find((listing) => listing.id === 'transport_galle_colombo')
        ?.location_summary
    ).toBe('Galle Four Gravets (+1 more) → Colombo (+1 more) via Jaffna (+1 more)');
  });

  test('filters sell offers by product_id', async () => {
    const res = await app.request(
      '/api/marketplace/listings?mode=sell&product_id=prod_rice',
      {},
      testEnv(testDb)
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as ListResponse;
    expect(body.data.length).toBe(1);
    expect(body.data[0].id).toBe('offer_rice_1');
  });

  test('filters buy requests by product_id', async () => {
    const res = await app.request(
      '/api/marketplace/listings?mode=buy&product_id=prod_rice',
      {},
      testEnv(testDb)
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as ListResponse;
    expect(body.data.length).toBe(1);
    expect(body.data[0].id).toBe('request_rice_1');
  });

  test('filters sell offers by ds_ids (origin match)', async () => {
    const res = await app.request(
      '/api/marketplace/listings?mode=sell&ds_ids=ds_jaffna',
      {},
      testEnv(testDb)
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as ListResponse;
    expect(body.data.length).toBe(1);
    expect(body.data[0].id).toBe('offer_rice_1');
  });

  test('filters sell offers by ds_ids (delivery match)', async () => {
    const res = await app.request(
      '/api/marketplace/listings?mode=sell&ds_ids=ds_colombo',
      {},
      testEnv(testDb)
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as ListResponse;
    expect(body.data.length).toBe(1);
    expect(body.data[0].id).toBe('offer_coconut_1');
  });

  test('filters buy requests by ds_ids', async () => {
    const res = await app.request(
      '/api/marketplace/listings?mode=buy&ds_ids=ds_colombo',
      {},
      testEnv(testDb)
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as ListResponse;
    expect(body.data.length).toBe(1);
    expect(body.data[0].id).toBe('request_coconut_1');
  });

  test('filters transport by ds_ids', async () => {
    const res = await app.request(
      '/api/marketplace/listings?mode=transport&ds_ids=ds_galle',
      {},
      testEnv(testDb)
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as ListResponse;
    expect(body.data.length).toBe(1);
    expect(body.data[0].id).toBe('transport_galle_colombo');
  });

  test('filters sell offers by price range', async () => {
    const res = await app.request(
      '/api/marketplace/listings?mode=sell&min_price=900&max_price=1000',
      {},
      testEnv(testDb)
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as ListResponse;
    expect(body.data.length).toBe(2);
    const prices = body.data.map((d) => d.price_lkr_cents as number);
    expect(prices.every((p) => p >= 900 && p <= 1000)).toBe(true);
  });

  test('filters buy requests by price range', async () => {
    const res = await app.request(
      '/api/marketplace/listings?mode=buy&min_price=800&max_price=1000',
      {},
      testEnv(testDb)
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as ListResponse;
    expect(body.data.length).toBe(1);
    expect(body.data[0].price_lkr_cents).toBe(800);
  });

  test('filters sell offers by date overlap', async () => {
    const res = await app.request(
      '/api/marketplace/listings?mode=sell&available_from=2026-06-05&available_to=2026-06-15',
      {},
      testEnv(testDb)
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as ListResponse;
    expect(body.data.length).toBeGreaterThanOrEqual(2);
  });

  test('sorts sell offers by price ascending', async () => {
    const res = await app.request(
      '/api/marketplace/listings?mode=sell&sort_by=price&sort_order=asc',
      {},
      testEnv(testDb)
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as ListResponse;
    const prices = body.data.map((d) => d.price_lkr_cents as number);
    for (let i = 1; i < prices.length; i++) {
      expect(prices[i]).toBeGreaterThanOrEqual(prices[i - 1]);
    }
  });

  test('paginates sell offers', async () => {
    const res = await app.request(
      '/api/marketplace/listings?mode=sell&page_size=1&page=1',
      {},
      testEnv(testDb)
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as ListResponse;
    expect(body.data.length).toBe(1);
    expect(body.meta.has_next).toBe(true);
    expect(body.meta.total).toBeGreaterThan(1);
  });

  test('logged-in user can reveal contact for marketplace listing', async () => {
    const cookie = await loginAs(testDb, 'user_buyer');
    const res = await app.request(
      '/api/contact-reveals',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookie },
        body: JSON.stringify({ target_type: 'sell_offer', target_id: 'offer_coconut_1' }),
      },
      testEnv(testDb)
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as { data: { owner: { id: string }; contacts: unknown[] } };
    expect(body.data.owner.id).toBe('user_seller');
    expect(body.data.contacts.length).toBeGreaterThan(0);
  });

  test('non-logged-in user cannot reveal contact', async () => {
    const res = await app.request(
      '/api/contact-reveals',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target_type: 'sell_offer', target_id: 'offer_coconut_1' }),
      },
      testEnv(testDb)
    );
    expect(res.status).toBe(401);
  });
});

describe('GET /api/marketplace/price-board', () => {
  let testDb: TestD1Database;

  beforeEach(async () => {
    testDb = await setupTestDb();
  });

  afterEach(async () => {
    await clearTestData(asD1(testDb));
    testDb.close();
  });

  test('returns islandwide district asks/bids and active crops', async () => {
    const res = await app.request('/api/marketplace/price-board', {}, testEnv(testDb));
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      data: {
        summary: {
          active_sell_offers: number;
          active_buy_requests: number;
          district_count: number;
        };
        by_district: Array<{ district_name: string }>;
        by_product: Array<{ product_id: string }>;
      };
    };
    expect(body.data.summary.active_sell_offers).toBe(3);
    expect(body.data.summary.active_buy_requests).toBe(3);
    expect(body.data.summary.district_count).toBeGreaterThanOrEqual(2);
    const districtNames = body.data.by_district.map((d) => d.district_name);
    expect(districtNames).toContain('Galle');
    expect(districtNames).toContain('Colombo');
    expect(districtNames).toContain('Jaffna');
    expect(body.data.by_product.some((p) => p.product_id === 'prod_coconut_thambili')).toBe(true);
  });

  test('scopes price board recursively by parent product_id', async () => {
    const res = await app.request(
      '/api/marketplace/price-board?product_id=prod_coconut',
      {},
      testEnv(testDb)
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      data: {
        scope: { product_id: string; product_name: string; unit: string };
        summary: {
          active_sell_offers: number;
          active_buy_requests: number;
          lowest_ask_lkr_cents: number;
          highest_bid_lkr_cents: number;
          spread_lkr_cents: number;
        };
      };
    };
    expect(body.data.scope.product_id).toBe('prod_coconut');
    expect(body.data.scope.product_name).toBe('Coconut');
    expect(body.data.scope.unit).toBe('piece');
    expect(body.data.summary.active_sell_offers).toBe(2);
    expect(body.data.summary.active_buy_requests).toBe(2);
    expect(body.data.summary.lowest_ask_lkr_cents).toBe(900);
    expect(body.data.summary.highest_bid_lkr_cents).toBe(1100);
    expect(body.data.summary.spread_lkr_cents).toBe(-200);
  });

  test('aggregates neighborhood demand_pools with weighted average bids and standing count', async () => {
    await testDb
      .prepare(
        `INSERT INTO buy_requests (id, buyer_user_id, product_id, title, quantity_required, quantity_unit, max_price_lkr_cents, needed_from, needed_to, notes, status, recurrence, auto_approve, created_at, updated_at, published_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        'request_pool_second',
        'user_seller',
        'prod_coconut_thambili',
        'Apartment standing coconut pool',
        30,
        'piece',
        1200,
        '2026-06-02',
        '2026-06-15',
        'Weekly drop',
        'published',
        'weekly',
        1,
        '2026-05-01T00:00:00Z',
        '2026-05-01T00:00:00Z',
        '2026-05-01T00:00:00Z'
      )
      .run();
    await testDb
      .prepare(
        `INSERT INTO buy_request_collection_ds (request_id, ds_division_id, created_at) VALUES (?, ?, ?)`
      )
      .bind('request_pool_second', 'ds_colombo', '2026-05-01T00:00:00Z')
      .run();

    const res = await app.request('/api/marketplace/price-board', {}, testEnv(testDb));
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      data: {
        demand_pools: Array<{
          product_id: string;
          ds_id: string;
          request_count: number;
          buyer_count: number;
          standing_count: number;
          total_qty: number;
          weighted_avg_bid_lkr_cents: number;
          max_bid_lkr_cents: number;
        }>;
      };
    };

    const colomboCoconutPool = body.data.demand_pools.find(
      (p) => p.product_id === 'prod_coconut_thambili' && p.ds_id === 'ds_colombo'
    );
    expect(colomboCoconutPool).toMatchObject({
      request_count: 2,
      buyer_count: 2,
      standing_count: 1,
      total_qty: 50,
      // (20 * 800 + 30 * 1200) / 50 = 1040
      weighted_avg_bid_lkr_cents: 1040,
      max_bid_lkr_cents: 1200,
    });
  });
});
