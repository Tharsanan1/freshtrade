import { describe, test, expect, beforeEach, afterEach } from 'vitest';
import { app } from '../index';
import worker from '../index';
import { createTestDb } from '../test-helpers/d1';
import { seedTestData } from '../test-helpers/seed';
import type { TestD1Database } from '../test-helpers/d1';
import { applyAllMigrations } from '../test-helpers/migrations';
import { asD1, testEnv, TEST_CURRENT_DATE } from '../test-helpers/env';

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
  return res.headers.get('set-cookie')!;
}

type ApiError = {
  error: { code: string; message: string; fields?: Record<string, string> };
};

type OfferData = {
  data: {
    id: string;
    status: string;
    available_from: string;
    available_to: string;
    delivery_ds_ids: string[];
    published_at: string | null;
  };
};

type RequestData = {
  data: {
    id: string;
    status: string;
    needed_from: string;
    needed_to: string;
    collection_ds_ids: string[];
    acceptable_varieties: string[];
    published_at: string | null;
  };
};

type ServiceData = {
  data: {
    id: string;
    status: string;
    active_from: string;
    active_to: string;
    pickup_ds_ids: string[];
    dropoff_ds_ids: string[];
    via_ds_ids: string[];
    published_at: string | null;
  };
};

type ListResponse = {
  data: Record<string, unknown>[];
  meta: { total: number };
};

async function statusOf(db: TestD1Database, table: string, id: string): Promise<string | null> {
  const row = await db
    .prepare(`SELECT status FROM ${table} WHERE id = ?`)
    .bind(id)
    .first<{ status: string }>();
  return row?.status ?? null;
}

function validOfferBody(overrides: Record<string, unknown> = {}) {
  return {
    product_id: 'prod_coconut_thambili',
    title: 'Fresh King Coconuts',
    quantity_available: 100,
    quantity_unit: 'piece',
    min_price_lkr_cents: 1000,
    available_from: '2026-06-03',
    available_to: '2026-06-10',
    origin_ds_id: 'ds_galle',
    delivery_ds_ids: ['ds_colombo'],
    notes: 'Can deliver nearby',
    status: 'draft',
    ...overrides,
  };
}

function validRequestBody(overrides: Record<string, unknown> = {}) {
  return {
    product_id: 'prod_coconut_thambili',
    title: 'Need King Coconuts',
    quantity_required: 20,
    quantity_unit: 'piece',
    max_price_lkr_cents: 1100,
    needed_from: '2026-06-03',
    needed_to: '2026-06-10',
    collection_ds_ids: ['ds_colombo'],
    notes: 'Can collect',
    status: 'draft',
    ...overrides,
  };
}

function validServiceBody(overrides: Record<string, unknown> = {}) {
  return {
    title: 'Galle to Colombo route',
    schedule_type: 'date_range',
    active_from: '2026-06-03',
    active_to: '2026-12-31',
    weekday_mask: null,
    directionality: 'one_way',
    pickup_ds_ids: ['ds_galle'],
    dropoff_ds_ids: ['ds_colombo'],
    via_ds_ids: [],
    notes: 'Small lorry available',
    status: 'draft',
    ...overrides,
  };
}

async function scheduledSweep(testDb: TestD1Database): Promise<void> {
  await worker.scheduled(
    { cron: '0 * * * *', scheduledTime: Date.now() } as unknown as ScheduledController,
    { DB: asD1(testDb), APP_ENV: 'test', TEST_CURRENT_DATE }
  );
}

describe('Listing expiry and renewal - defense in depth before sweep', () => {
  let testDb: TestD1Database;

  beforeEach(async () => {
    testDb = await setupTestDb();
  });

  afterEach(() => {
    testDb.close();
  });

  test('a stale-published sell offer is NOT visible in the marketplace before the sweep', async () => {
    // Make offer_coconut_1 stale: end date 2026-06-02 < today (2026-06-03)
    await testDb
      .prepare("UPDATE sell_offers SET available_to = '2026-06-02' WHERE id = 'offer_coconut_1'")
      .run();
    const res = await app.request('/api/marketplace/listings?mode=sell', {}, testEnv(testDb));
    expect(res.status).toBe(200);
    const body = (await res.json()) as ListResponse;
    const ids = body.data.map((d) => d.id);
    expect(ids).not.toContain('offer_coconut_1');
  });

  test('strict inclusive boundary: a published sell offer whose end date equals today IS visible', async () => {
    // offer_coconut_1: 2026-06-01..2026-06-10 -> visible. Set end == today (2026-06-03).
    await testDb
      .prepare("UPDATE sell_offers SET available_to = '2026-06-03' WHERE id = 'offer_coconut_1'")
      .run();
    const res = await app.request('/api/marketplace/listings?mode=sell', {}, testEnv(testDb));
    expect(res.status).toBe(200);
    const body = (await res.json()) as ListResponse;
    const ids = body.data.map((d) => d.id);
    expect(ids).toContain('offer_coconut_1');
  });

  test('public stale contact reveal remains 404 before sweep', async () => {
    await testDb
      .prepare("UPDATE sell_offers SET available_to = '2026-06-02' WHERE id = 'offer_coconut_1'")
      .run();
    const cookie = await loginAs(testDb, 'user_buyer');
    const res = await app.request(
      '/api/contact-reveals',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie },
        body: JSON.stringify({ target_type: 'sell_offer', target_id: 'offer_coconut_1' }),
      },
      testEnv(testDb)
    );
    expect(res.status).toBe(404);
  });

  test('matching excludes stale-published candidates before sweep (buyer side)', async () => {
    // offer_coconut_1 is a candidate for request_coconut_1. Make it stale.
    await testDb
      .prepare("UPDATE sell_offers SET available_to = '2026-06-02' WHERE id = 'offer_coconut_1'")
      .run();
    const cookie = await loginAs(testDb, 'user_buyer');
    const res = await app.request(
      '/api/buyer/requests/request_coconut_1/matches',
      { headers: { cookie } },
      testEnv(testDb)
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as { data: { sell_offer: { id: string } }[] };
    const ids = body.data.map((r) => r.sell_offer.id);
    expect(ids).not.toContain('offer_coconut_1');
  });

  test('owner-source match endpoint returns 409 for a stale-published source offer', async () => {
    await testDb
      .prepare("UPDATE sell_offers SET available_to = '2026-06-02' WHERE id = 'offer_coconut_1'")
      .run();
    const cookie = await loginAs(testDb, 'user_seller');
    const res = await app.request(
      '/api/seller/offers/offer_coconut_1/matches',
      { headers: { cookie } },
      testEnv(testDb)
    );
    expect(res.status).toBe(409);
    const body = (await res.json()) as ApiError;
    expect(body.error.code).toBe('CONFLICT');
  });

  test('owner-source match endpoint returns 409 for a paused source offer', async () => {
    const cookie = await loginAs(testDb, 'user_seller');
    await app.request(
      '/api/seller/offers/offer_coconut_1/pause',
      { method: 'POST', headers: { cookie } },
      testEnv(testDb)
    );
    const res = await app.request(
      '/api/seller/offers/offer_coconut_1/matches',
      { headers: { cookie } },
      testEnv(testDb)
    );
    expect(res.status).toBe(409);
    const body = (await res.json()) as ApiError;
    expect(body.error.code).toBe('CONFLICT');
  });

  test('owner-source match endpoint returns 409 for a stale-published source request', async () => {
    await testDb
      .prepare("UPDATE buy_requests SET needed_to = '2026-06-02' WHERE id = 'request_coconut_1'")
      .run();
    const cookie = await loginAs(testDb, 'user_buyer');
    const res = await app.request(
      '/api/buyer/requests/request_coconut_1/matches',
      { headers: { cookie } },
      testEnv(testDb)
    );
    expect(res.status).toBe(409);
    const body = (await res.json()) as ApiError;
    expect(body.error.code).toBe('CONFLICT');
  });
});

describe('Listing expiry and renewal - validation rejections', () => {
  let testDb: TestD1Database;

  beforeEach(async () => {
    testDb = await setupTestDb();
  });

  afterEach(() => {
    testDb.close();
  });

  test('create endpoints reject malformed calendar dates for every listing type', async () => {
    const sellerCookie = await loginAs(testDb, 'user_seller');
    const seller = await app.request(
      '/api/seller/offers',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie: sellerCookie },
        body: JSON.stringify(validOfferBody({ available_from: '2026-02-30' })),
      },
      testEnv(testDb)
    );
    expect(seller.status).toBe(400);
    expect(((await seller.json()) as ApiError).error.fields?.available_from).toBeDefined();

    const buyerCookie = await loginAs(testDb, 'user_buyer');
    const buyer = await app.request(
      '/api/buyer/requests',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie: buyerCookie },
        body: JSON.stringify(validRequestBody({ needed_to: 'z' })),
      },
      testEnv(testDb)
    );
    expect(buyer.status).toBe(400);
    expect(((await buyer.json()) as ApiError).error.fields?.needed_to).toBeDefined();

    const transporterCookie = await loginAs(testDb, 'user_transporter');
    const transport = await app.request(
      '/api/transporter/services',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie: transporterCookie },
        body: JSON.stringify(validServiceBody({ active_from: '2026/06/03' })),
      },
      testEnv(testDb)
    );
    expect(transport.status).toBe(400);
    expect(((await transport.json()) as ApiError).error.fields?.active_from).toBeDefined();
  });

  test('PATCH endpoints reject malformed calendar dates for every listing type', async () => {
    const cases = [
      {
        path: '/api/seller/offers/offer_coconut_1',
        userId: 'user_seller',
        body: { available_to: '2026-13-01' },
        field: 'available_to',
      },
      {
        path: '/api/buyer/requests/request_coconut_1',
        userId: 'user_buyer',
        body: { needed_from: '2026-00-01' },
        field: 'needed_from',
      },
      {
        path: '/api/transporter/services/transport_galle_colombo',
        userId: 'user_transporter',
        body: { active_to: 'not-a-date' },
        field: 'active_to',
      },
    ];

    for (const item of cases) {
      const cookie = await loginAs(testDb, item.userId);
      const response = await app.request(
        item.path,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', cookie },
          body: JSON.stringify(item.body),
        },
        testEnv(testDb)
      );
      expect(response.status).toBe(400);
      expect(((await response.json()) as ApiError).error.fields?.[item.field]).toBeDefined();
    }
  });

  test('create seller offer with status=published and stale end date is rejected on available_to', async () => {
    const cookie = await loginAs(testDb, 'user_seller');
    const res = await app.request(
      '/api/seller/offers',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie },
        body: JSON.stringify(validOfferBody({ status: 'published', available_to: '2026-06-02' })),
      },
      testEnv(testDb)
    );
    expect(res.status).toBe(400);
    const body = (await res.json()) as ApiError;
    expect(body.error.code).toBe('VALIDATION_ERROR');
    expect(body.error.fields?.available_to).toBeDefined();
  });

  test('create seller offer with status=draft and stale end date is allowed (draft semantics remain)', async () => {
    const cookie = await loginAs(testDb, 'user_seller');
    const res = await app.request(
      '/api/seller/offers',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie },
        body: JSON.stringify(
          validOfferBody({
            status: 'draft',
            available_from: '2026-05-01',
            available_to: '2026-06-02',
          })
        ),
      },
      testEnv(testDb)
    );
    expect(res.status).toBe(201);
  });

  test('publish seller offer with stale end date is rejected', async () => {
    const cookie = await loginAs(testDb, 'user_seller');
    // Create a draft with a stale end date (draft semantics allow it)
    const createRes = await app.request(
      '/api/seller/offers',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie },
        body: JSON.stringify(
          validOfferBody({
            status: 'draft',
            available_from: '2026-05-01',
            available_to: '2026-06-02',
          })
        ),
      },
      testEnv(testDb)
    );
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as OfferData;
    const offerId = created.data.id;

    const publishRes = await app.request(
      `/api/seller/offers/${offerId}/publish`,
      { method: 'POST', headers: { cookie } },
      testEnv(testDb)
    );
    expect(publishRes.status).toBe(400);
    const body = (await publishRes.json()) as ApiError;
    expect(body.error.code).toBe('VALIDATION_ERROR');
    expect(body.error.fields?.available_to).toBeDefined();
  });

  test('unpause seller offer with stale end date is rejected', async () => {
    const cookie = await loginAs(testDb, 'user_seller');
    // Create + publish a valid offer, then patch its end date to stale while published
    const createRes = await app.request(
      '/api/seller/offers',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie },
        body: JSON.stringify(validOfferBody({ status: 'published' })),
      },
      testEnv(testDb)
    );
    const created = (await createRes.json()) as OfferData;
    const offerId = created.data.id;

    // Pause, then make it stale directly in DB, then try to unpause
    await app.request(
      `/api/seller/offers/${offerId}/pause`,
      { method: 'POST', headers: { cookie } },
      testEnv(testDb)
    );
    await testDb
      .prepare(`UPDATE sell_offers SET available_to = '2026-06-02' WHERE id = ?`)
      .bind(offerId)
      .run();

    const unpauseRes = await app.request(
      `/api/seller/offers/${offerId}/unpause`,
      { method: 'POST', headers: { cookie } },
      testEnv(testDb)
    );
    expect(unpauseRes.status).toBe(400);
    const body = (await unpauseRes.json()) as ApiError;
    expect(body.error.code).toBe('VALIDATION_ERROR');
    expect(body.error.fields?.available_to).toBeDefined();
  });

  test('PATCH a published seller offer end date to stale is rejected', async () => {
    const cookie = await loginAs(testDb, 'user_seller');
    const createRes = await app.request(
      '/api/seller/offers',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie },
        body: JSON.stringify(validOfferBody({ status: 'published' })),
      },
      testEnv(testDb)
    );
    const created = (await createRes.json()) as OfferData;
    const offerId = created.data.id;

    const res = await app.request(
      `/api/seller/offers/${offerId}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', cookie },
        body: JSON.stringify({ available_to: '2026-06-02' }),
      },
      testEnv(testDb)
    );
    expect(res.status).toBe(400);
    const body = (await res.json()) as ApiError;
    expect(body.error.code).toBe('VALIDATION_ERROR');
    expect(body.error.fields?.available_to).toBeDefined();
  });

  test('PATCH a draft seller offer end date to stale is allowed (draft semantics remain)', async () => {
    const cookie = await loginAs(testDb, 'user_seller');
    const createRes = await app.request(
      '/api/seller/offers',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie },
        body: JSON.stringify(validOfferBody({ status: 'draft' })),
      },
      testEnv(testDb)
    );
    const created = (await createRes.json()) as OfferData;
    const offerId = created.data.id;

    const res = await app.request(
      `/api/seller/offers/${offerId}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', cookie },
        body: JSON.stringify({ available_from: '2026-04-01', available_to: '2026-05-01' }),
      },
      testEnv(testDb)
    );
    expect(res.status).toBe(200);
  });

  test('create buyer request with status=published and stale end date is rejected on needed_to', async () => {
    const cookie = await loginAs(testDb, 'user_buyer');
    const res = await app.request(
      '/api/buyer/requests',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie },
        body: JSON.stringify(validRequestBody({ status: 'published', needed_to: '2026-06-02' })),
      },
      testEnv(testDb)
    );
    expect(res.status).toBe(400);
    const body = (await res.json()) as ApiError;
    expect(body.error.code).toBe('VALIDATION_ERROR');
    expect(body.error.fields?.needed_to).toBeDefined();
  });

  test('publish buyer request with stale end date is rejected', async () => {
    const cookie = await loginAs(testDb, 'user_buyer');
    const createRes = await app.request(
      '/api/buyer/requests',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie },
        body: JSON.stringify(
          validRequestBody({ status: 'draft', needed_from: '2026-05-01', needed_to: '2026-06-02' })
        ),
      },
      testEnv(testDb)
    );
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as RequestData;
    const requestId = created.data.id;

    const res = await app.request(
      `/api/buyer/requests/${requestId}/publish`,
      { method: 'POST', headers: { cookie } },
      testEnv(testDb)
    );
    expect(res.status).toBe(400);
    const body = (await res.json()) as ApiError;
    expect(body.error.fields?.needed_to).toBeDefined();
  });

  test('unpause buyer request with stale end date is rejected', async () => {
    const cookie = await loginAs(testDb, 'user_buyer');
    const createRes = await app.request(
      '/api/buyer/requests',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie },
        body: JSON.stringify(validRequestBody({ status: 'published' })),
      },
      testEnv(testDb)
    );
    const created = (await createRes.json()) as RequestData;
    const requestId = created.data.id;
    await app.request(
      `/api/buyer/requests/${requestId}/pause`,
      { method: 'POST', headers: { cookie } },
      testEnv(testDb)
    );
    await testDb
      .prepare(`UPDATE buy_requests SET needed_to = '2026-06-02' WHERE id = ?`)
      .bind(requestId)
      .run();
    const res = await app.request(
      `/api/buyer/requests/${requestId}/unpause`,
      { method: 'POST', headers: { cookie } },
      testEnv(testDb)
    );
    expect(res.status).toBe(400);
    expect(((await res.json()) as ApiError).error.fields?.needed_to).toBeDefined();
  });

  test('PATCH a published buyer request end date to stale is rejected', async () => {
    const cookie = await loginAs(testDb, 'user_buyer');
    const createRes = await app.request(
      '/api/buyer/requests',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie },
        body: JSON.stringify(validRequestBody({ status: 'published' })),
      },
      testEnv(testDb)
    );
    const created = (await createRes.json()) as RequestData;
    const requestId = created.data.id;
    const res = await app.request(
      `/api/buyer/requests/${requestId}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', cookie },
        body: JSON.stringify({ needed_to: '2026-06-02' }),
      },
      testEnv(testDb)
    );
    expect(res.status).toBe(400);
  });

  test('create transport service with status=published and stale end date is rejected on active_to', async () => {
    const cookie = await loginAs(testDb, 'user_transporter');
    const res = await app.request(
      '/api/transporter/services',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie },
        body: JSON.stringify(validServiceBody({ status: 'published', active_to: '2026-06-02' })),
      },
      testEnv(testDb)
    );
    expect(res.status).toBe(400);
    const body = (await res.json()) as ApiError;
    expect(body.error.fields?.active_to).toBeDefined();
  });

  test('publish transport service with stale end date is rejected', async () => {
    const cookie = await loginAs(testDb, 'user_transporter');
    const createRes = await app.request(
      '/api/transporter/services',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie },
        body: JSON.stringify(
          validServiceBody({ status: 'draft', active_from: '2026-05-01', active_to: '2026-06-02' })
        ),
      },
      testEnv(testDb)
    );
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as ServiceData;
    const serviceId = created.data.id;
    const res = await app.request(
      `/api/transporter/services/${serviceId}/publish`,
      { method: 'POST', headers: { cookie } },
      testEnv(testDb)
    );
    expect(res.status).toBe(400);
    expect(((await res.json()) as ApiError).error.fields?.active_to).toBeDefined();
  });

  test('unpause transport service with stale end date is rejected', async () => {
    const cookie = await loginAs(testDb, 'user_transporter');
    const createRes = await app.request(
      '/api/transporter/services',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie },
        body: JSON.stringify(validServiceBody({ status: 'published' })),
      },
      testEnv(testDb)
    );
    const created = (await createRes.json()) as ServiceData;
    const serviceId = created.data.id;
    await app.request(
      `/api/transporter/services/${serviceId}/pause`,
      { method: 'POST', headers: { cookie } },
      testEnv(testDb)
    );
    await testDb
      .prepare(`UPDATE transport_services SET active_to = '2026-06-02' WHERE id = ?`)
      .bind(serviceId)
      .run();
    const res = await app.request(
      `/api/transporter/services/${serviceId}/unpause`,
      { method: 'POST', headers: { cookie } },
      testEnv(testDb)
    );
    expect(res.status).toBe(400);
    expect(((await res.json()) as ApiError).error.fields?.active_to).toBeDefined();
  });

  test('PATCH a published transport service end date to stale is rejected', async () => {
    const cookie = await loginAs(testDb, 'user_transporter');
    const createRes = await app.request(
      '/api/transporter/services',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie },
        body: JSON.stringify(validServiceBody({ status: 'published' })),
      },
      testEnv(testDb)
    );
    const created = (await createRes.json()) as ServiceData;
    const serviceId = created.data.id;
    const res = await app.request(
      `/api/transporter/services/${serviceId}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', cookie },
        body: JSON.stringify({ active_to: '2026-06-02' }),
      },
      testEnv(testDb)
    );
    expect(res.status).toBe(400);
  });
});

describe('Listing expiry sweep via scheduled handler', () => {
  let testDb: TestD1Database;

  beforeEach(async () => {
    testDb = await setupTestDb();
  });

  afterEach(() => {
    testDb.close();
  });

  test('scheduled sweep expires published and paused stale rows across all three tables', async () => {
    // Make published rows stale: offer_coconut_1 (published), request_coconut_1 (published),
    // and a paused transport service.
    await testDb
      .prepare("UPDATE sell_offers SET available_to = '2026-06-02' WHERE id = 'offer_coconut_1'")
      .run();
    await testDb
      .prepare("UPDATE buy_requests SET needed_to = '2026-06-02' WHERE id = 'request_coconut_1'")
      .run();
    await testDb
      .prepare(
        "UPDATE transport_services SET active_to = '2026-06-02', status = 'paused' WHERE id = 'transport_galle_colombo'"
      )
      .run();

    await scheduledSweep(testDb);

    const offer = await testDb
      .prepare("SELECT status FROM sell_offers WHERE id = 'offer_coconut_1'")
      .first<{ status: string }>();
    expect(offer?.status).toBe('expired');
    const request = await testDb
      .prepare("SELECT status FROM buy_requests WHERE id = 'request_coconut_1'")
      .first<{ status: string }>();
    expect(request?.status).toBe('expired');
    const service = await testDb
      .prepare("SELECT status FROM transport_services WHERE id = 'transport_galle_colombo'")
      .first<{ status: string }>();
    expect(service?.status).toBe('expired');
  });

  test('scheduled sweep does not expire a published row whose end date equals today (inclusive)', async () => {
    await testDb
      .prepare("UPDATE sell_offers SET available_to = '2026-06-03' WHERE id = 'offer_coconut_1'")
      .run();
    await scheduledSweep(testDb);
    const offer = await testDb
      .prepare("SELECT status FROM sell_offers WHERE id = 'offer_coconut_1'")
      .first<{ status: string }>();
    expect(offer?.status).toBe('published');
  });

  test('scheduled sweep is idempotent', async () => {
    await testDb
      .prepare("UPDATE sell_offers SET available_to = '2026-06-02' WHERE id = 'offer_coconut_1'")
      .run();
    await scheduledSweep(testDb);
    const updatedAfterFirst = await testDb
      .prepare("SELECT updated_at FROM sell_offers WHERE id = 'offer_coconut_1'")
      .first<{ updated_at: string }>();
    await scheduledSweep(testDb);
    const updatedAfterSecond = await testDb
      .prepare("SELECT updated_at FROM sell_offers WHERE id = 'offer_coconut_1'")
      .first<{ updated_at: string }>();
    expect(updatedAfterSecond?.updated_at).toBe(updatedAfterFirst?.updated_at);
    const status = await testDb
      .prepare("SELECT status FROM sell_offers WHERE id = 'offer_coconut_1'")
      .first<{ status: string }>();
    expect(status?.status).toBe('expired');
  });
});

describe('Listing renewal endpoints', () => {
  let testDb: TestD1Database;

  beforeEach(async () => {
    testDb = await setupTestDb();
  });

  afterEach(() => {
    testDb.close();
  });

  test('renew seller offer after sweep: updates dates, status=published, returns delivery_ds_ids', async () => {
    const cookie = await loginAs(testDb, 'user_seller');
    // Expire offer_coconut_1 via sweep
    await testDb
      .prepare("UPDATE sell_offers SET available_to = '2026-06-02' WHERE id = 'offer_coconut_1'")
      .run();
    await scheduledSweep(testDb);

    const res = await app.request(
      '/api/seller/offers/offer_coconut_1/renew',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie },
        body: JSON.stringify({ available_from: '2026-06-05', available_to: '2026-06-15' }),
      },
      testEnv(testDb)
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as OfferData;
    expect(body.data.status).toBe('published');
    expect(body.data.available_from).toBe('2026-06-05');
    expect(body.data.available_to).toBe('2026-06-15');
    expect(body.data.published_at).toBeTruthy();
    expect(body.data.delivery_ds_ids).toEqual(['ds_colombo']);
  });

  test('renew seller offer that is stale-published (before cron) succeeds', async () => {
    const cookie = await loginAs(testDb, 'user_seller');
    await testDb
      .prepare("UPDATE sell_offers SET available_to = '2026-06-02' WHERE id = 'offer_coconut_1'")
      .run();
    // No sweep yet; it is still status=published but stale.
    const res = await app.request(
      '/api/seller/offers/offer_coconut_1/renew',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie },
        body: JSON.stringify({ available_from: '2026-06-05', available_to: '2026-06-15' }),
      },
      testEnv(testDb)
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as OfferData;
    expect(body.data.status).toBe('published');
  });

  test('renew seller offer rejects a current (non-expired) listing with 409', async () => {
    const cookie = await loginAs(testDb, 'user_seller');
    const res = await app.request(
      '/api/seller/offers/offer_coconut_1/renew',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie },
        body: JSON.stringify({ available_from: '2026-06-05', available_to: '2026-06-15' }),
      },
      testEnv(testDb)
    );
    expect(res.status).toBe(409);
    expect(((await res.json()) as ApiError).error.code).toBe('CONFLICT');
  });

  test('renew seller offer rejects a draft with 409', async () => {
    const cookie = await loginAs(testDb, 'user_seller');
    const createRes = await app.request(
      '/api/seller/offers',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie },
        body: JSON.stringify(validOfferBody({ status: 'draft' })),
      },
      testEnv(testDb)
    );
    const created = (await createRes.json()) as OfferData;
    const res = await app.request(
      `/api/seller/offers/${created.data.id}/renew`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie },
        body: JSON.stringify({ available_from: '2026-06-05', available_to: '2026-06-15' }),
      },
      testEnv(testDb)
    );
    expect(res.status).toBe(409);
  });

  test('renew seller offer rejects a deleted listing with 409', async () => {
    const cookie = await loginAs(testDb, 'user_seller');
    await app.request(
      '/api/seller/offers/offer_coconut_1',
      { method: 'DELETE', headers: { cookie } },
      testEnv(testDb)
    );
    const res = await app.request(
      '/api/seller/offers/offer_coconut_1/renew',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie },
        body: JSON.stringify({ available_from: '2026-06-05', available_to: '2026-06-15' }),
      },
      testEnv(testDb)
    );
    expect(res.status).toBe(409);
  });

  test('renew seller offer validates new dates (start >= today, end >= start)', async () => {
    const cookie = await loginAs(testDb, 'user_seller');
    await testDb
      .prepare("UPDATE sell_offers SET available_to = '2026-06-02' WHERE id = 'offer_coconut_1'")
      .run();
    await scheduledSweep(testDb);

    const staleStart = await app.request(
      '/api/seller/offers/offer_coconut_1/renew',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie },
        body: JSON.stringify({ available_from: '2026-06-01', available_to: '2026-06-15' }),
      },
      testEnv(testDb)
    );
    expect(staleStart.status).toBe(400);
    expect(((await staleStart.json()) as ApiError).error.fields?.available_from).toBeDefined();

    const endBeforeStart = await app.request(
      '/api/seller/offers/offer_coconut_1/renew',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie },
        body: JSON.stringify({ available_from: '2026-06-10', available_to: '2026-06-05' }),
      },
      testEnv(testDb)
    );
    expect(endBeforeStart.status).toBe(400);
    expect(((await endBeforeStart.json()) as ApiError).error.fields?.available_to).toBeDefined();

    const missing = await app.request(
      '/api/seller/offers/offer_coconut_1/renew',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie },
        body: JSON.stringify({ available_from: '2026-06-10' }),
      },
      testEnv(testDb)
    );
    expect(missing.status).toBe(400);
    expect(((await missing.json()) as ApiError).error.fields?.available_to).toBeDefined();
  });

  test('renew buyer request after sweep: updates dates, status=published, returns DS arrays', async () => {
    const cookie = await loginAs(testDb, 'user_buyer');
    await testDb
      .prepare("UPDATE buy_requests SET needed_to = '2026-06-02' WHERE id = 'request_coconut_1'")
      .run();
    await scheduledSweep(testDb);

    const res = await app.request(
      '/api/buyer/requests/request_coconut_1/renew',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie },
        body: JSON.stringify({ needed_from: '2026-06-05', needed_to: '2026-06-15' }),
      },
      testEnv(testDb)
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as RequestData;
    expect(body.data.status).toBe('published');
    expect(body.data.needed_from).toBe('2026-06-05');
    expect(body.data.needed_to).toBe('2026-06-15');
    expect(body.data.published_at).toBeTruthy();
    expect(body.data.collection_ds_ids).toEqual(['ds_colombo']);
  });

  test('renew buyer request rejects a current listing with 409', async () => {
    const cookie = await loginAs(testDb, 'user_buyer');
    const res = await app.request(
      '/api/buyer/requests/request_coconut_1/renew',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie },
        body: JSON.stringify({ needed_from: '2026-06-05', needed_to: '2026-06-15' }),
      },
      testEnv(testDb)
    );
    expect(res.status).toBe(409);
  });

  test('renew transport service after sweep: updates dates, status=published, returns DS arrays', async () => {
    const cookie = await loginAs(testDb, 'user_transporter');
    await testDb
      .prepare(
        "UPDATE transport_services SET active_to = '2026-06-02' WHERE id = 'transport_galle_colombo'"
      )
      .run();
    await scheduledSweep(testDb);

    const res = await app.request(
      '/api/transporter/services/transport_galle_colombo/renew',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie },
        body: JSON.stringify({ active_from: '2026-06-05', active_to: '2026-12-31' }),
      },
      testEnv(testDb)
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as ServiceData;
    expect(body.data.status).toBe('published');
    expect(body.data.active_from).toBe('2026-06-05');
    expect(body.data.active_to).toBe('2026-12-31');
    expect(body.data.published_at).toBeTruthy();
    expect(body.data.pickup_ds_ids).toEqual(['ds_galle']);
    expect(body.data.dropoff_ds_ids).toEqual(['ds_colombo']);
  });

  test('renew transport service rejects a current listing with 409', async () => {
    const cookie = await loginAs(testDb, 'user_transporter');
    const res = await app.request(
      '/api/transporter/services/transport_galle_colombo/renew',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie },
        body: JSON.stringify({ active_from: '2026-06-05', active_to: '2026-12-31' }),
      },
      testEnv(testDb)
    );
    expect(res.status).toBe(409);
  });

  test('renew endpoints reject malformed or impossible calendar dates', async () => {
    await testDb
      .prepare("UPDATE sell_offers SET available_to = '2026-06-02' WHERE id = 'offer_coconut_1'")
      .run();
    await testDb
      .prepare("UPDATE buy_requests SET needed_to = '2026-06-02' WHERE id = 'request_coconut_1'")
      .run();
    await testDb
      .prepare(
        "UPDATE transport_services SET active_to = '2026-06-02' WHERE id = 'transport_galle_colombo'"
      )
      .run();
    await scheduledSweep(testDb);

    const sellerCookie = await loginAs(testDb, 'user_seller');
    const seller = await app.request(
      '/api/seller/offers/offer_coconut_1/renew',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie: sellerCookie },
        body: JSON.stringify({ available_from: 'z', available_to: '2026-06-15' }),
      },
      testEnv(testDb)
    );
    expect(seller.status).toBe(400);
    expect(((await seller.json()) as ApiError).error.fields?.available_from).toBeDefined();

    const buyerCookie = await loginAs(testDb, 'user_buyer');
    const buyer = await app.request(
      '/api/buyer/requests/request_coconut_1/renew',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie: buyerCookie },
        body: JSON.stringify({ needed_from: '2026-06-05', needed_to: '2026-02-30' }),
      },
      testEnv(testDb)
    );
    expect(buyer.status).toBe(400);
    expect(((await buyer.json()) as ApiError).error.fields?.needed_to).toBeDefined();

    const transporterCookie = await loginAs(testDb, 'user_transporter');
    const transport = await app.request(
      '/api/transporter/services/transport_galle_colombo/renew',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie: transporterCookie },
        body: JSON.stringify({ active_from: '2026/06/05', active_to: '2026-12-31' }),
      },
      testEnv(testDb)
    );
    expect(transport.status).toBe(400);
    expect(((await transport.json()) as ApiError).error.fields?.active_from).toBeDefined();
  });

  test('renew endpoints reject properties outside their date-only contracts', async () => {
    await testDb
      .prepare("UPDATE sell_offers SET available_to = '2026-06-02' WHERE id = 'offer_coconut_1'")
      .run();
    await testDb
      .prepare("UPDATE buy_requests SET needed_to = '2026-06-02' WHERE id = 'request_coconut_1'")
      .run();
    await testDb
      .prepare(
        "UPDATE transport_services SET active_to = '2026-06-02' WHERE id = 'transport_galle_colombo'"
      )
      .run();
    await scheduledSweep(testDb);

    const cases = [
      {
        path: '/api/seller/offers/offer_coconut_1/renew',
        userId: 'user_seller',
        body: { available_from: '2026-06-05', available_to: '2026-06-15', status: 'draft' },
      },
      {
        path: '/api/buyer/requests/request_coconut_1/renew',
        userId: 'user_buyer',
        body: { needed_from: '2026-06-05', needed_to: '2026-06-15', notes: 'replace me' },
      },
      {
        path: '/api/transporter/services/transport_galle_colombo/renew',
        userId: 'user_transporter',
        body: { active_from: '2026-06-05', active_to: '2026-12-31', title: 'replace me' },
      },
    ];

    for (const item of cases) {
      const cookie = await loginAs(testDb, item.userId);
      const response = await app.request(
        item.path,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', cookie },
          body: JSON.stringify(item.body),
        },
        testEnv(testDb)
      );
      expect(response.status).toBe(400);
      expect(Object.keys(((await response.json()) as ApiError).error.fields ?? {})).toHaveLength(1);
    }
  });

  test('expired listings cannot bypass renewal through unpause after their dates are edited', async () => {
    await testDb
      .prepare("UPDATE sell_offers SET available_to = '2026-06-02' WHERE id = 'offer_coconut_1'")
      .run();
    await testDb
      .prepare("UPDATE buy_requests SET needed_to = '2026-06-02' WHERE id = 'request_coconut_1'")
      .run();
    await testDb
      .prepare(
        "UPDATE transport_services SET active_to = '2026-06-02' WHERE id = 'transport_galle_colombo'"
      )
      .run();
    await scheduledSweep(testDb);

    const cases = [
      {
        path: '/api/seller/offers/offer_coconut_1',
        userId: 'user_seller',
        dates: { available_from: '2026-06-05', available_to: '2026-06-15' },
        table: 'sell_offers',
        id: 'offer_coconut_1',
      },
      {
        path: '/api/buyer/requests/request_coconut_1',
        userId: 'user_buyer',
        dates: { needed_from: '2026-06-05', needed_to: '2026-06-15' },
        table: 'buy_requests',
        id: 'request_coconut_1',
      },
      {
        path: '/api/transporter/services/transport_galle_colombo',
        userId: 'user_transporter',
        dates: { active_from: '2026-06-05', active_to: '2026-12-31' },
        table: 'transport_services',
        id: 'transport_galle_colombo',
      },
    ];

    for (const item of cases) {
      const cookie = await loginAs(testDb, item.userId);
      const patch = await app.request(
        item.path,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', cookie },
          body: JSON.stringify(item.dates),
        },
        testEnv(testDb)
      );
      expect(patch.status).toBe(200);

      const publish = await app.request(
        `${item.path}/publish`,
        { method: 'POST', headers: { cookie } },
        testEnv(testDb)
      );
      expect(publish.status).toBe(409);

      const pause = await app.request(
        `${item.path}/pause`,
        { method: 'POST', headers: { cookie } },
        testEnv(testDb)
      );
      expect(pause.status).toBe(409);

      const unpause = await app.request(
        `${item.path}/unpause`,
        { method: 'POST', headers: { cookie } },
        testEnv(testDb)
      );
      expect(unpause.status).toBe(409);
      expect(((await unpause.json()) as ApiError).error.code).toBe('CONFLICT');
      expect(await statusOf(testDb, item.table, item.id)).toBe('expired');
    }
  });

  test('renew endpoints reject non-owners with FORBIDDEN', async () => {
    await testDb
      .prepare("UPDATE sell_offers SET available_to = '2026-06-02' WHERE id = 'offer_coconut_1'")
      .run();
    await scheduledSweep(testDb);
    const buyerCookie = await loginAs(testDb, 'user_buyer');
    const res = await app.request(
      '/api/seller/offers/offer_coconut_1/renew',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie: buyerCookie },
        body: JSON.stringify({ available_from: '2026-06-05', available_to: '2026-06-15' }),
      },
      testEnv(testDb)
    );
    expect(res.status).toBe(403);
  });

  test('renew a nonexistent listing returns 404', async () => {
    const cookie = await loginAs(testDb, 'user_seller');
    const res = await app.request(
      '/api/seller/offers/does-not-exist/renew',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie },
        body: JSON.stringify({ available_from: '2026-06-05', available_to: '2026-06-15' }),
      },
      testEnv(testDb)
    );
    expect(res.status).toBe(404);
  });
});
