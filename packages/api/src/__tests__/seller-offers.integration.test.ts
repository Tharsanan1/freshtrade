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

type OfferData = {
  data: {
    id: string;
    seller_user_id: string;
    product_id: string;
    title?: string | null;
    quantity_available: number;
    quantity_unit: string;
    min_price_lkr_cents: number;
    available_from: string;
    available_to: string;
    origin_ds_id: string;
    delivery_ds_ids: string[];
    notes?: string | null;
    status: string;
    created_at: string;
    updated_at: string;
    published_at?: string | null;
  };
};

type ListResponse<T> = {
  data: T[];
  meta: { page: number; page_size: number; total: number; has_next: boolean };
};

function validOfferBody() {
  return {
    product_id: 'prod_coconut_thambili',
    title: 'Fresh King Coconuts',
    quantity_available: 100,
    quantity_unit: 'piece',
    min_price_lkr_cents: 1000,
    available_from: '2026-06-01',
    available_to: '2026-06-10',
    origin_ds_id: 'ds_galle',
    delivery_ds_ids: ['ds_colombo'],
    notes: 'Can deliver nearby',
    status: 'draft',
  };
}

describe('Seller Offer endpoints - unauthenticated', () => {
  let testDb: TestD1Database;

  beforeEach(async () => {
    testDb = await setupTestDb();
  });

  afterEach(() => {
    testDb.close();
  });

  test('POST /api/seller/offers rejects UNAUTHENTICATED', async () => {
    const res = await app.request(
      '/api/seller/offers',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(validOfferBody()),
      },
      testEnv(testDb)
    );
    expect(res.status).toBe(401);
    const body = (await res.json()) as ApiError;
    expect(body.error.code).toBe('UNAUTHENTICATED');
  });

  test('GET /api/seller/offers rejects UNAUTHENTICATED', async () => {
    const res = await app.request('/api/seller/offers', {}, testEnv(testDb));
    expect(res.status).toBe(401);
    const body = (await res.json()) as ApiError;
    expect(body.error.code).toBe('UNAUTHENTICATED');
  });

  test('GET /api/seller/offers/{offer_id} rejects UNAUTHENTICATED', async () => {
    const res = await app.request('/api/seller/offers/offer_coconut_1', {}, testEnv(testDb));
    expect(res.status).toBe(401);
    const body = (await res.json()) as ApiError;
    expect(body.error.code).toBe('UNAUTHENTICATED');
  });

  test('PATCH /api/seller/offers/{offer_id} rejects UNAUTHENTICATED', async () => {
    const res = await app.request(
      '/api/seller/offers/offer_coconut_1',
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'Updated' }),
      },
      testEnv(testDb)
    );
    expect(res.status).toBe(401);
    const body = (await res.json()) as ApiError;
    expect(body.error.code).toBe('UNAUTHENTICATED');
  });

  test('POST /api/seller/offers/{offer_id}/publish rejects UNAUTHENTICATED', async () => {
    const res = await app.request(
      '/api/seller/offers/offer_coconut_1/publish',
      { method: 'POST' },
      testEnv(testDb)
    );
    expect(res.status).toBe(401);
    const body = (await res.json()) as ApiError;
    expect(body.error.code).toBe('UNAUTHENTICATED');
  });

  test('POST /api/seller/offers/{offer_id}/pause rejects UNAUTHENTICATED', async () => {
    const res = await app.request(
      '/api/seller/offers/offer_coconut_1/pause',
      { method: 'POST' },
      testEnv(testDb)
    );
    expect(res.status).toBe(401);
    const body = (await res.json()) as ApiError;
    expect(body.error.code).toBe('UNAUTHENTICATED');
  });
});

describe('POST /api/seller/offers', () => {
  let testDb: TestD1Database;

  beforeEach(async () => {
    testDb = await setupTestDb();
  });

  afterEach(() => {
    testDb.close();
  });

  test('creates offer using session user, ignoring body user_id', async () => {
    const cookie = await loginAs(testDb, 'user_seller');
    const body = { ...validOfferBody(), user_id: 'user_buyer' };

    const res = await app.request(
      '/api/seller/offers',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie },
        body: JSON.stringify(body),
      },
      testEnv(testDb)
    );
    expect(res.status).toBe(201);
    const json = (await res.json()) as OfferData;
    expect(json.data.seller_user_id).toBe('user_seller');
    expect(json.data.product_id).toBe('prod_coconut_thambili');
    expect(json.data.status).toBe('draft');
  });

  test('returns validation error for missing required fields', async () => {
    const cookie = await loginAs(testDb, 'user_seller');
    const res = await app.request(
      '/api/seller/offers',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie },
        body: JSON.stringify({}),
      },
      testEnv(testDb)
    );
    expect(res.status).toBe(400);
    const json = (await res.json()) as ApiError;
    expect(json.error.code).toBe('VALIDATION_ERROR');
    expect(json.error.fields).toBeDefined();
    expect(Object.keys(json.error.fields!).length).toBeGreaterThan(0);
  });

  test('returns validation error for invalid product', async () => {
    const cookie = await loginAs(testDb, 'user_seller');
    const res = await app.request(
      '/api/seller/offers',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie },
        body: JSON.stringify({ ...validOfferBody(), product_id: 'prod_nonexistent' }),
      },
      testEnv(testDb)
    );
    expect(res.status).toBe(400);
    const json = (await res.json()) as ApiError;
    expect(json.error.code).toBe('VALIDATION_ERROR');
    expect(json.error.fields?.product_id).toBeDefined();
  });

  test('returns validation error for invalid origin_ds_id', async () => {
    const cookie = await loginAs(testDb, 'user_seller');
    const res = await app.request(
      '/api/seller/offers',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie },
        body: JSON.stringify({ ...validOfferBody(), origin_ds_id: 'ds_nonexistent' }),
      },
      testEnv(testDb)
    );
    expect(res.status).toBe(400);
    const json = (await res.json()) as ApiError;
    expect(json.error.code).toBe('VALIDATION_ERROR');
    expect(json.error.fields?.origin_ds_id).toBeDefined();
  });

  test('returns validation error for invalid delivery_ds_ids', async () => {
    const cookie = await loginAs(testDb, 'user_seller');
    const res = await app.request(
      '/api/seller/offers',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie },
        body: JSON.stringify({ ...validOfferBody(), delivery_ds_ids: ['ds_nonexistent'] }),
      },
      testEnv(testDb)
    );
    expect(res.status).toBe(400);
    const json = (await res.json()) as ApiError;
    expect(json.error.code).toBe('VALIDATION_ERROR');
    expect(json.error.fields?.delivery_ds_ids).toBeDefined();
  });

  test('can create with status published if valid', async () => {
    const cookie = await loginAs(testDb, 'user_seller');
    const body = { ...validOfferBody(), status: 'published' };

    const res = await app.request(
      '/api/seller/offers',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie },
        body: JSON.stringify(body),
      },
      testEnv(testDb)
    );
    expect(res.status).toBe(201);
    const json = (await res.json()) as OfferData;
    expect(json.data.status).toBe('published');
    expect(json.data.published_at).toBeTruthy();
  });

  test('rejects publish-at-create if validation fails', async () => {
    const cookie = await loginAs(testDb, 'user_seller');
    const body = { ...validOfferBody(), status: 'published', min_price_lkr_cents: -1 };

    const res = await app.request(
      '/api/seller/offers',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie },
        body: JSON.stringify(body),
      },
      testEnv(testDb)
    );
    expect(res.status).toBe(400);
    const json = (await res.json()) as ApiError;
    expect(json.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('GET /api/seller/offers', () => {
  let testDb: TestD1Database;

  beforeEach(async () => {
    testDb = await setupTestDb();
  });

  afterEach(() => {
    testDb.close();
  });

  test('returns only current user offers', async () => {
    const sellerCookie = await loginAs(testDb, 'user_seller');

    const res = await app.request(
      '/api/seller/offers',
      { headers: { cookie: sellerCookie } },
      testEnv(testDb)
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as ListResponse<{ seller_user_id: string }>;
    expect(json.data.length).toBeGreaterThanOrEqual(1);
    for (const offer of json.data) {
      expect(offer.seller_user_id).toBe('user_seller');
    }
  });

  test('filters by status', async () => {
    const sellerCookie = await loginAs(testDb, 'user_seller');

    const res = await app.request(
      '/api/seller/offers?status=published',
      { headers: { cookie: sellerCookie } },
      testEnv(testDb)
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as ListResponse<{ status: string }>;
    for (const offer of json.data) {
      expect(offer.status).toBe('published');
    }
  });
});

describe('GET /api/seller/offers/{offer_id}', () => {
  let testDb: TestD1Database;

  beforeEach(async () => {
    testDb = await setupTestDb();
  });

  afterEach(() => {
    testDb.close();
  });

  test('returns owner offer', async () => {
    const sellerCookie = await loginAs(testDb, 'user_seller');

    const res = await app.request(
      '/api/seller/offers/offer_coconut_1',
      { headers: { cookie: sellerCookie } },
      testEnv(testDb)
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as OfferData;
    expect(json.data.id).toBe('offer_coconut_1');
    expect(json.data.seller_user_id).toBe('user_seller');
  });

  test('rejects other user with FORBIDDEN or NOT_FOUND', async () => {
    const buyerCookie = await loginAs(testDb, 'user_buyer');

    const res = await app.request(
      '/api/seller/offers/offer_coconut_1',
      { headers: { cookie: buyerCookie } },
      testEnv(testDb)
    );
    expect([403, 404]).toContain(res.status);
    const json = (await res.json()) as ApiError;
    expect(['FORBIDDEN', 'NOT_FOUND']).toContain(json.error.code);
  });

  test('returns NOT_FOUND for nonexistent offer', async () => {
    const sellerCookie = await loginAs(testDb, 'user_seller');

    const res = await app.request(
      '/api/seller/offers/offer_nonexistent',
      { headers: { cookie: sellerCookie } },
      testEnv(testDb)
    );
    expect(res.status).toBe(404);
    const json = (await res.json()) as ApiError;
    expect(json.error.code).toBe('NOT_FOUND');
  });
});

describe('PATCH /api/seller/offers/{offer_id}', () => {
  let testDb: TestD1Database;

  beforeEach(async () => {
    testDb = await setupTestDb();
  });

  afterEach(() => {
    testDb.close();
  });

  test('updates fields for owner', async () => {
    const sellerCookie = await loginAs(testDb, 'user_seller');

    const res = await app.request(
      '/api/seller/offers/offer_coconut_1',
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', cookie: sellerCookie },
        body: JSON.stringify({ title: 'Updated title', quantity_available: 200 }),
      },
      testEnv(testDb)
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as OfferData;
    expect(json.data.title).toBe('Updated title');
    expect(json.data.quantity_available).toBe(200);
  });

  test('updates delivery DS join table', async () => {
    const sellerCookie = await loginAs(testDb, 'user_seller');

    const res = await app.request(
      '/api/seller/offers/offer_coconut_1',
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', cookie: sellerCookie },
        body: JSON.stringify({ delivery_ds_ids: ['ds_jaffna'] }),
      },
      testEnv(testDb)
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as OfferData;
    expect(json.data.delivery_ds_ids).toEqual(['ds_jaffna']);
  });

  test('rejects update from other user', async () => {
    const buyerCookie = await loginAs(testDb, 'user_buyer');

    const res = await app.request(
      '/api/seller/offers/offer_coconut_1',
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', cookie: buyerCookie },
        body: JSON.stringify({ title: 'Hacked' }),
      },
      testEnv(testDb)
    );
    expect([403, 404]).toContain(res.status);
    const json = (await res.json()) as ApiError;
    expect(['FORBIDDEN', 'NOT_FOUND']).toContain(json.error.code);
  });
});

describe('POST /api/seller/offers/{offer_id}/publish', () => {
  let testDb: TestD1Database;

  beforeEach(async () => {
    testDb = await setupTestDb();
  });

  afterEach(() => {
    testDb.close();
  });

  test('validates required fields and sets status published with published_at', async () => {
    const sellerCookie = await loginAs(testDb, 'user_seller');

    // Create a valid draft first
    const createRes = await app.request(
      '/api/seller/offers',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie: sellerCookie },
        body: JSON.stringify({ ...validOfferBody(), status: 'draft' }),
      },
      testEnv(testDb)
    );
    expect(createRes.status).toBe(201);
    const createJson = (await createRes.json()) as OfferData;
    const offerId = createJson.data.id;
    expect(createJson.data.status).toBe('draft');
    expect(createJson.data.published_at).toBeNull();

    // Publish it
    const publishRes = await app.request(
      `/api/seller/offers/${offerId}/publish`,
      { method: 'POST', headers: { cookie: sellerCookie } },
      testEnv(testDb)
    );
    expect(publishRes.status).toBe(200);
    const publishJson = (await publishRes.json()) as OfferData;
    expect(publishJson.data.status).toBe('published');
    expect(publishJson.data.published_at).toBeTruthy();
  });

  test('invalid publish returns VALIDATION_ERROR with field errors', async () => {
    const sellerCookie = await loginAs(testDb, 'user_seller');

    // Create a draft and then PATCH it to be invalid for publish
    const createRes = await app.request(
      '/api/seller/offers',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie: sellerCookie },
        body: JSON.stringify({ ...validOfferBody(), status: 'draft' }),
      },
      testEnv(testDb)
    );
    expect(createRes.status).toBe(201);
    const createJson = (await createRes.json()) as OfferData;
    const offerId = createJson.data.id;

    // Patch quantity_unit to a value that does not match product default unit
    const patchRes = await app.request(
      `/api/seller/offers/${offerId}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', cookie: sellerCookie },
        body: JSON.stringify({ quantity_unit: 'wrong' }),
      },
      testEnv(testDb)
    );
    expect(patchRes.status).toBe(200);

    const publishRes = await app.request(
      `/api/seller/offers/${offerId}/publish`,
      { method: 'POST', headers: { cookie: sellerCookie } },
      testEnv(testDb)
    );
    expect(publishRes.status).toBe(400);
    const publishJson = (await publishRes.json()) as ApiError;
    expect(publishJson.error.code).toBe('VALIDATION_ERROR');
    expect(publishJson.error.fields).toBeDefined();
    expect(publishJson.error.fields!.quantity_unit).toBeDefined();
  });

  test('rejects publish from other user', async () => {
    const buyerCookie = await loginAs(testDb, 'user_buyer');

    const res = await app.request(
      '/api/seller/offers/offer_coconut_1/publish',
      { method: 'POST', headers: { cookie: buyerCookie } },
      testEnv(testDb)
    );
    expect([403, 404]).toContain(res.status);
    const json = (await res.json()) as ApiError;
    expect(['FORBIDDEN', 'NOT_FOUND']).toContain(json.error.code);
  });
});

describe('POST /api/seller/offers/{offer_id}/pause', () => {
  let testDb: TestD1Database;

  beforeEach(async () => {
    testDb = await setupTestDb();
  });

  afterEach(() => {
    testDb.close();
  });

  test('sets status paused for owner', async () => {
    const sellerCookie = await loginAs(testDb, 'user_seller');

    const res = await app.request(
      '/api/seller/offers/offer_coconut_1/pause',
      { method: 'POST', headers: { cookie: sellerCookie } },
      testEnv(testDb)
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as OfferData;
    expect(json.data.status).toBe('paused');
  });

  test('rejects pause from other user', async () => {
    const buyerCookie = await loginAs(testDb, 'user_buyer');

    const res = await app.request(
      '/api/seller/offers/offer_coconut_1/pause',
      { method: 'POST', headers: { cookie: buyerCookie } },
      testEnv(testDb)
    );
    expect([403, 404]).toContain(res.status);
    const json = (await res.json()) as ApiError;
    expect(['FORBIDDEN', 'NOT_FOUND']).toContain(json.error.code);
  });
});

describe('DELETE /api/seller/offers/{offer_id}', () => {
  let testDb: TestD1Database;

  beforeEach(async () => {
    testDb = await setupTestDb();
  });

  afterEach(() => {
    testDb.close();
  });

  test('soft deletes an owner offer and hides it from owner reads', async () => {
    const sellerCookie = await loginAs(testDb, 'user_seller');

    const deleteRes = await app.request(
      '/api/seller/offers/offer_coconut_1',
      { method: 'DELETE', headers: { cookie: sellerCookie } },
      testEnv(testDb)
    );
    expect(deleteRes.status).toBe(204);

    const stored = await testDb
      .prepare("SELECT status FROM sell_offers WHERE id = 'offer_coconut_1'")
      .first<{ status: string }>();
    expect(stored?.status).toBe('deleted');

    const listRes = await app.request(
      '/api/seller/offers',
      { headers: { cookie: sellerCookie } },
      testEnv(testDb)
    );
    const list = (await listRes.json()) as ListResponse<{ id: string }>;
    expect(list.data.map((offer) => offer.id)).not.toContain('offer_coconut_1');

    const getRes = await app.request(
      '/api/seller/offers/offer_coconut_1',
      { headers: { cookie: sellerCookie } },
      testEnv(testDb)
    );
    expect(getRes.status).toBe(404);

    const matchesRes = await app.request(
      '/api/seller/offers/offer_coconut_1/matches',
      { headers: { cookie: sellerCookie } },
      testEnv(testDb)
    );
    expect(matchesRes.status).toBe(404);

    const resumeRes = await app.request(
      '/api/seller/offers/offer_coconut_1/unpause',
      { method: 'POST', headers: { cookie: sellerCookie } },
      testEnv(testDb)
    );
    expect(resumeRes.status).toBe(404);

    const buyerCookie = await loginAs(testDb, 'user_buyer');
    const revealRes = await app.request(
      '/api/contact-reveals',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie: buyerCookie },
        body: JSON.stringify({ target_type: 'sell_offer', target_id: 'offer_coconut_1' }),
      },
      testEnv(testDb)
    );
    expect(revealRes.status).toBe(404);
  });

  test('rejects deletion by a non-owner without changing the offer', async () => {
    const buyerCookie = await loginAs(testDb, 'user_buyer');

    const res = await app.request(
      '/api/seller/offers/offer_coconut_1',
      { method: 'DELETE', headers: { cookie: buyerCookie } },
      testEnv(testDb)
    );
    expect(res.status).toBe(403);

    const stored = await testDb
      .prepare("SELECT status FROM sell_offers WHERE id = 'offer_coconut_1'")
      .first<{ status: string }>();
    expect(stored?.status).toBe('published');
  });

  test('rejects unauthenticated and missing offers', async () => {
    const unauthenticated = await app.request(
      '/api/seller/offers/offer_coconut_1',
      { method: 'DELETE' },
      testEnv(testDb)
    );
    expect(unauthenticated.status).toBe(401);

    const sellerCookie = await loginAs(testDb, 'user_seller');
    const missing = await app.request(
      '/api/seller/offers/offer_missing',
      { method: 'DELETE', headers: { cookie: sellerCookie } },
      testEnv(testDb)
    );
    expect(missing.status).toBe(404);
  });
});
