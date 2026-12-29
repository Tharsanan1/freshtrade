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

type RequestData = {
  data: {
    id: string;
    buyer_user_id: string;
    product_id: string;
    title?: string | null;
    quantity_required: number;
    quantity_unit: string;
    max_price_lkr_cents: number;
    needed_from: string;
    needed_to: string;
    collection_ds_ids: string[];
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

function validRequestBody() {
  return {
    product_id: 'prod_coconut_thambili',
    title: 'Need coconuts',
    quantity_required: 20,
    quantity_unit: 'piece',
    max_price_lkr_cents: 1100,
    needed_from: '2026-06-02',
    needed_to: '2026-06-05',
    collection_ds_ids: ['ds_colombo'],
    notes: 'Can collect from Colombo',
    status: 'draft',
  };
}

describe('Buyer Request endpoints - unauthenticated', () => {
  let testDb: TestD1Database;

  beforeEach(async () => {
    testDb = await setupTestDb();
  });

  afterEach(() => {
    testDb.close();
  });

  test('POST /api/buyer/requests rejects UNAUTHENTICATED', async () => {
    const res = await app.request(
      '/api/buyer/requests',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(validRequestBody()),
      },
      testEnv(testDb)
    );
    expect(res.status).toBe(401);
    const body = (await res.json()) as ApiError;
    expect(body.error.code).toBe('UNAUTHENTICATED');
  });

  test('GET /api/buyer/requests rejects UNAUTHENTICATED', async () => {
    const res = await app.request('/api/buyer/requests', {}, testEnv(testDb));
    expect(res.status).toBe(401);
    const body = (await res.json()) as ApiError;
    expect(body.error.code).toBe('UNAUTHENTICATED');
  });

  test('GET /api/buyer/requests/{request_id} rejects UNAUTHENTICATED', async () => {
    const res = await app.request('/api/buyer/requests/request_coconut_1', {}, testEnv(testDb));
    expect(res.status).toBe(401);
    const body = (await res.json()) as ApiError;
    expect(body.error.code).toBe('UNAUTHENTICATED');
  });

  test('PATCH /api/buyer/requests/{request_id} rejects UNAUTHENTICATED', async () => {
    const res = await app.request(
      '/api/buyer/requests/request_coconut_1',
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

  test('POST /api/buyer/requests/{request_id}/publish rejects UNAUTHENTICATED', async () => {
    const res = await app.request(
      '/api/buyer/requests/request_coconut_1/publish',
      { method: 'POST' },
      testEnv(testDb)
    );
    expect(res.status).toBe(401);
    const body = (await res.json()) as ApiError;
    expect(body.error.code).toBe('UNAUTHENTICATED');
  });

  test('POST /api/buyer/requests/{request_id}/pause rejects UNAUTHENTICATED', async () => {
    const res = await app.request(
      '/api/buyer/requests/request_coconut_1/pause',
      { method: 'POST' },
      testEnv(testDb)
    );
    expect(res.status).toBe(401);
    const body = (await res.json()) as ApiError;
    expect(body.error.code).toBe('UNAUTHENTICATED');
  });
});

describe('POST /api/buyer/requests', () => {
  let testDb: TestD1Database;

  beforeEach(async () => {
    testDb = await setupTestDb();
  });

  afterEach(() => {
    testDb.close();
  });

  test('creates request using session user, ignoring body user_id', async () => {
    const cookie = await loginAs(testDb, 'user_buyer');
    const body = { ...validRequestBody(), user_id: 'user_seller' };

    const res = await app.request(
      '/api/buyer/requests',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie },
        body: JSON.stringify(body),
      },
      testEnv(testDb)
    );
    expect(res.status).toBe(201);
    const json = (await res.json()) as RequestData;
    expect(json.data.buyer_user_id).toBe('user_buyer');
    expect(json.data.product_id).toBe('prod_coconut_thambili');
    expect(json.data.status).toBe('draft');
  });

  test('returns validation error for missing required fields', async () => {
    const cookie = await loginAs(testDb, 'user_buyer');
    const res = await app.request(
      '/api/buyer/requests',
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
    const cookie = await loginAs(testDb, 'user_buyer');
    const res = await app.request(
      '/api/buyer/requests',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie },
        body: JSON.stringify({ ...validRequestBody(), product_id: 'prod_nonexistent' }),
      },
      testEnv(testDb)
    );
    expect(res.status).toBe(400);
    const json = (await res.json()) as ApiError;
    expect(json.error.code).toBe('VALIDATION_ERROR');
    expect(json.error.fields?.product_id).toBeDefined();
  });

  test('returns validation error for invalid collection_ds_ids', async () => {
    const cookie = await loginAs(testDb, 'user_buyer');
    const res = await app.request(
      '/api/buyer/requests',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie },
        body: JSON.stringify({ ...validRequestBody(), collection_ds_ids: ['ds_nonexistent'] }),
      },
      testEnv(testDb)
    );
    expect(res.status).toBe(400);
    const json = (await res.json()) as ApiError;
    expect(json.error.code).toBe('VALIDATION_ERROR');
    expect(json.error.fields?.collection_ds_ids).toBeDefined();
  });

  test('returns validation error for invalid quantity', async () => {
    const cookie = await loginAs(testDb, 'user_buyer');
    const res = await app.request(
      '/api/buyer/requests',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie },
        body: JSON.stringify({ ...validRequestBody(), quantity_required: 0 }),
      },
      testEnv(testDb)
    );
    expect(res.status).toBe(400);
    const json = (await res.json()) as ApiError;
    expect(json.error.code).toBe('VALIDATION_ERROR');
    expect(json.error.fields?.quantity_required).toBeDefined();
  });

  test('returns validation error for invalid unit', async () => {
    const cookie = await loginAs(testDb, 'user_buyer');
    const res = await app.request(
      '/api/buyer/requests',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie },
        body: JSON.stringify({ ...validRequestBody(), quantity_unit: 'wrong' }),
      },
      testEnv(testDb)
    );
    expect(res.status).toBe(400);
    const json = (await res.json()) as ApiError;
    expect(json.error.code).toBe('VALIDATION_ERROR');
    expect(json.error.fields?.quantity_unit).toBeDefined();
  });

  test('returns validation error for invalid price', async () => {
    const cookie = await loginAs(testDb, 'user_buyer');
    const res = await app.request(
      '/api/buyer/requests',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie },
        body: JSON.stringify({ ...validRequestBody(), max_price_lkr_cents: -1 }),
      },
      testEnv(testDb)
    );
    expect(res.status).toBe(400);
    const json = (await res.json()) as ApiError;
    expect(json.error.code).toBe('VALIDATION_ERROR');
    expect(json.error.fields?.max_price_lkr_cents).toBeDefined();
  });

  test('returns validation error for invalid date range', async () => {
    const cookie = await loginAs(testDb, 'user_buyer');
    const res = await app.request(
      '/api/buyer/requests',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie },
        body: JSON.stringify({
          ...validRequestBody(),
          needed_from: '2026-06-10',
          needed_to: '2026-06-01',
        }),
      },
      testEnv(testDb)
    );
    expect(res.status).toBe(400);
    const json = (await res.json()) as ApiError;
    expect(json.error.code).toBe('VALIDATION_ERROR');
    expect(json.error.fields?.needed_to).toBeDefined();
  });

  test('can create with status published if valid', async () => {
    const cookie = await loginAs(testDb, 'user_buyer');
    const body = { ...validRequestBody(), status: 'published' };

    const res = await app.request(
      '/api/buyer/requests',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie },
        body: JSON.stringify(body),
      },
      testEnv(testDb)
    );
    expect(res.status).toBe(201);
    const json = (await res.json()) as RequestData;
    expect(json.data.status).toBe('published');
    expect(json.data.published_at).toBeTruthy();
  });

  test('rejects publish-at-create if validation fails', async () => {
    const cookie = await loginAs(testDb, 'user_buyer');
    const body = { ...validRequestBody(), status: 'published', max_price_lkr_cents: -1 };

    const res = await app.request(
      '/api/buyer/requests',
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

describe('GET /api/buyer/requests', () => {
  let testDb: TestD1Database;

  beforeEach(async () => {
    testDb = await setupTestDb();
  });

  afterEach(() => {
    testDb.close();
  });

  test('returns only current user requests', async () => {
    const buyerCookie = await loginAs(testDb, 'user_buyer');

    const res = await app.request(
      '/api/buyer/requests',
      { headers: { cookie: buyerCookie } },
      testEnv(testDb)
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as ListResponse<{ buyer_user_id: string }>;
    expect(json.data.length).toBeGreaterThanOrEqual(1);
    for (const request of json.data) {
      expect(request.buyer_user_id).toBe('user_buyer');
    }
  });

  test('filters by status', async () => {
    const buyerCookie = await loginAs(testDb, 'user_buyer');

    const res = await app.request(
      '/api/buyer/requests?status=published',
      { headers: { cookie: buyerCookie } },
      testEnv(testDb)
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as ListResponse<{ status: string }>;
    for (const request of json.data) {
      expect(request.status).toBe('published');
    }
  });
});

describe('GET /api/buyer/requests/{request_id}', () => {
  let testDb: TestD1Database;

  beforeEach(async () => {
    testDb = await setupTestDb();
  });

  afterEach(() => {
    testDb.close();
  });

  test('returns owner request', async () => {
    const buyerCookie = await loginAs(testDb, 'user_buyer');

    const res = await app.request(
      '/api/buyer/requests/request_coconut_1',
      { headers: { cookie: buyerCookie } },
      testEnv(testDb)
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as RequestData;
    expect(json.data.id).toBe('request_coconut_1');
    expect(json.data.buyer_user_id).toBe('user_buyer');
  });

  test('rejects other user with FORBIDDEN or NOT_FOUND', async () => {
    const sellerCookie = await loginAs(testDb, 'user_seller');

    const res = await app.request(
      '/api/buyer/requests/request_coconut_1',
      { headers: { cookie: sellerCookie } },
      testEnv(testDb)
    );
    expect([403, 404]).toContain(res.status);
    const json = (await res.json()) as ApiError;
    expect(['FORBIDDEN', 'NOT_FOUND']).toContain(json.error.code);
  });

  test('returns NOT_FOUND for nonexistent request', async () => {
    const buyerCookie = await loginAs(testDb, 'user_buyer');

    const res = await app.request(
      '/api/buyer/requests/request_nonexistent',
      { headers: { cookie: buyerCookie } },
      testEnv(testDb)
    );
    expect(res.status).toBe(404);
    const json = (await res.json()) as ApiError;
    expect(json.error.code).toBe('NOT_FOUND');
  });
});

describe('PATCH /api/buyer/requests/{request_id}', () => {
  let testDb: TestD1Database;

  beforeEach(async () => {
    testDb = await setupTestDb();
  });

  afterEach(() => {
    testDb.close();
  });

  test('updates fields for owner', async () => {
    const buyerCookie = await loginAs(testDb, 'user_buyer');

    const res = await app.request(
      '/api/buyer/requests/request_coconut_1',
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', cookie: buyerCookie },
        body: JSON.stringify({ title: 'Updated title', quantity_required: 200 }),
      },
      testEnv(testDb)
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as RequestData;
    expect(json.data.title).toBe('Updated title');
    expect(json.data.quantity_required).toBe(200);
  });

  test('updates collection DS join table', async () => {
    const buyerCookie = await loginAs(testDb, 'user_buyer');

    const res = await app.request(
      '/api/buyer/requests/request_coconut_1',
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', cookie: buyerCookie },
        body: JSON.stringify({ collection_ds_ids: ['ds_jaffna'] }),
      },
      testEnv(testDb)
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as RequestData;
    expect(json.data.collection_ds_ids).toEqual(['ds_jaffna']);
  });

  test('rejects update from other user', async () => {
    const sellerCookie = await loginAs(testDb, 'user_seller');

    const res = await app.request(
      '/api/buyer/requests/request_coconut_1',
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', cookie: sellerCookie },
        body: JSON.stringify({ title: 'Hacked' }),
      },
      testEnv(testDb)
    );
    expect([403, 404]).toContain(res.status);
    const json = (await res.json()) as ApiError;
    expect(['FORBIDDEN', 'NOT_FOUND']).toContain(json.error.code);
  });
});

describe('POST /api/buyer/requests/{request_id}/publish', () => {
  let testDb: TestD1Database;

  beforeEach(async () => {
    testDb = await setupTestDb();
  });

  afterEach(() => {
    testDb.close();
  });

  test('validates required fields and sets status published with published_at', async () => {
    const buyerCookie = await loginAs(testDb, 'user_buyer');

    // Create a valid draft first
    const createRes = await app.request(
      '/api/buyer/requests',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie: buyerCookie },
        body: JSON.stringify({ ...validRequestBody(), status: 'draft' }),
      },
      testEnv(testDb)
    );
    expect(createRes.status).toBe(201);
    const createJson = (await createRes.json()) as RequestData;
    const requestId = createJson.data.id;
    expect(createJson.data.status).toBe('draft');
    expect(createJson.data.published_at).toBeNull();

    // Publish it
    const publishRes = await app.request(
      `/api/buyer/requests/${requestId}/publish`,
      { method: 'POST', headers: { cookie: buyerCookie } },
      testEnv(testDb)
    );
    expect(publishRes.status).toBe(200);
    const publishJson = (await publishRes.json()) as RequestData;
    expect(publishJson.data.status).toBe('published');
    expect(publishJson.data.published_at).toBeTruthy();
  });

  test('invalid publish returns VALIDATION_ERROR with field errors', async () => {
    const buyerCookie = await loginAs(testDb, 'user_buyer');

    // Create a draft and then PATCH it to be invalid for publish
    const createRes = await app.request(
      '/api/buyer/requests',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie: buyerCookie },
        body: JSON.stringify({ ...validRequestBody(), status: 'draft' }),
      },
      testEnv(testDb)
    );
    expect(createRes.status).toBe(201);
    const createJson = (await createRes.json()) as RequestData;
    const requestId = createJson.data.id;

    // Patch quantity_unit to a value that does not match product default unit
    const patchRes = await app.request(
      `/api/buyer/requests/${requestId}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', cookie: buyerCookie },
        body: JSON.stringify({ quantity_unit: 'wrong' }),
      },
      testEnv(testDb)
    );
    expect(patchRes.status).toBe(200);

    const publishRes = await app.request(
      `/api/buyer/requests/${requestId}/publish`,
      { method: 'POST', headers: { cookie: buyerCookie } },
      testEnv(testDb)
    );
    expect(publishRes.status).toBe(400);
    const publishJson = (await publishRes.json()) as ApiError;
    expect(publishJson.error.code).toBe('VALIDATION_ERROR');
    expect(publishJson.error.fields).toBeDefined();
    expect(publishJson.error.fields!.quantity_unit).toBeDefined();
  });

  test('rejects publish from other user', async () => {
    const sellerCookie = await loginAs(testDb, 'user_seller');

    const res = await app.request(
      '/api/buyer/requests/request_coconut_1/publish',
      { method: 'POST', headers: { cookie: sellerCookie } },
      testEnv(testDb)
    );
    expect([403, 404]).toContain(res.status);
    const json = (await res.json()) as ApiError;
    expect(['FORBIDDEN', 'NOT_FOUND']).toContain(json.error.code);
  });
});

describe('POST /api/buyer/requests/{request_id}/pause', () => {
  let testDb: TestD1Database;

  beforeEach(async () => {
    testDb = await setupTestDb();
  });

  afterEach(() => {
    testDb.close();
  });

  test('sets status paused for owner', async () => {
    const buyerCookie = await loginAs(testDb, 'user_buyer');

    const res = await app.request(
      '/api/buyer/requests/request_coconut_1/pause',
      { method: 'POST', headers: { cookie: buyerCookie } },
      testEnv(testDb)
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as RequestData;
    expect(json.data.status).toBe('paused');
  });

  test('rejects pause from other user', async () => {
    const sellerCookie = await loginAs(testDb, 'user_seller');

    const res = await app.request(
      '/api/buyer/requests/request_coconut_1/pause',
      { method: 'POST', headers: { cookie: sellerCookie } },
      testEnv(testDb)
    );
    expect([403, 404]).toContain(res.status);
    const json = (await res.json()) as ApiError;
    expect(['FORBIDDEN', 'NOT_FOUND']).toContain(json.error.code);
  });
});

describe('DELETE /api/buyer/requests/{request_id}', () => {
  let testDb: TestD1Database;

  beforeEach(async () => {
    testDb = await setupTestDb();
  });

  afterEach(() => {
    testDb.close();
  });

  test('soft deletes an owner request and hides it from owner reads', async () => {
    const buyerCookie = await loginAs(testDb, 'user_buyer');

    const deleteRes = await app.request(
      '/api/buyer/requests/request_coconut_1',
      { method: 'DELETE', headers: { cookie: buyerCookie } },
      testEnv(testDb)
    );
    expect(deleteRes.status).toBe(204);

    const stored = await testDb
      .prepare("SELECT status FROM buy_requests WHERE id = 'request_coconut_1'")
      .first<{ status: string }>();
    expect(stored?.status).toBe('deleted');

    const listRes = await app.request(
      '/api/buyer/requests',
      { headers: { cookie: buyerCookie } },
      testEnv(testDb)
    );
    const list = (await listRes.json()) as ListResponse<{ id: string }>;
    expect(list.data.map((request) => request.id)).not.toContain('request_coconut_1');

    const getRes = await app.request(
      '/api/buyer/requests/request_coconut_1',
      { headers: { cookie: buyerCookie } },
      testEnv(testDb)
    );
    expect(getRes.status).toBe(404);

    const matchesRes = await app.request(
      '/api/buyer/requests/request_coconut_1/matches',
      { headers: { cookie: buyerCookie } },
      testEnv(testDb)
    );
    expect(matchesRes.status).toBe(404);

    const resumeRes = await app.request(
      '/api/buyer/requests/request_coconut_1/unpause',
      { method: 'POST', headers: { cookie: buyerCookie } },
      testEnv(testDb)
    );
    expect(resumeRes.status).toBe(404);
  });

  test('rejects deletion by a non-owner without changing the request', async () => {
    const sellerCookie = await loginAs(testDb, 'user_seller');

    const res = await app.request(
      '/api/buyer/requests/request_coconut_1',
      { method: 'DELETE', headers: { cookie: sellerCookie } },
      testEnv(testDb)
    );
    expect(res.status).toBe(403);

    const stored = await testDb
      .prepare("SELECT status FROM buy_requests WHERE id = 'request_coconut_1'")
      .first<{ status: string }>();
    expect(stored?.status).toBe('published');
  });

  test('rejects unauthenticated and missing requests', async () => {
    const unauthenticated = await app.request(
      '/api/buyer/requests/request_coconut_1',
      { method: 'DELETE' },
      testEnv(testDb)
    );
    expect(unauthenticated.status).toBe(401);

    const buyerCookie = await loginAs(testDb, 'user_buyer');
    const missing = await app.request(
      '/api/buyer/requests/request_missing',
      { method: 'DELETE', headers: { cookie: buyerCookie } },
      testEnv(testDb)
    );
    expect(missing.status).toBe(404);
  });
});

describe('Standing orders & auto-approve', () => {
  let testDb: TestD1Database;

  beforeEach(async () => {
    testDb = await setupTestDb();
  });

  afterEach(() => {
    testDb.close();
  });

  test('creates, updates, and persists recurrence and auto_approve flags', async () => {
    const cookie = await loginAs(testDb, 'user_buyer');
    const createRes = await app.request(
      '/api/buyer/requests',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie },
        body: JSON.stringify({
          ...validRequestBody(),
          recurrence: 'daily',
          auto_approve: true,
        }),
      },
      testEnv(testDb)
    );
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as {
      data: { id: string; recurrence: string; auto_approve: boolean };
    };
    expect(created.data.recurrence).toBe('daily');
    expect(created.data.auto_approve).toBe(true);

    const getRes = await app.request(
      `/api/buyer/requests/${created.data.id}`,
      { headers: { cookie } },
      testEnv(testDb)
    );
    expect(getRes.status).toBe(200);
    const fetched = (await getRes.json()) as {
      data: { recurrence: string; auto_approve: boolean };
    };
    expect(fetched.data.recurrence).toBe('daily');
    expect(fetched.data.auto_approve).toBe(true);

    const patchRes = await app.request(
      `/api/buyer/requests/${created.data.id}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', cookie },
        body: JSON.stringify({ recurrence: 'weekly', auto_approve: false }),
      },
      testEnv(testDb)
    );
    expect(patchRes.status).toBe(200);
    const patched = (await patchRes.json()) as {
      data: { recurrence: string; auto_approve: boolean };
    };
    expect(patched.data.recurrence).toBe('weekly');
    expect(patched.data.auto_approve).toBe(false);
  });

  test('rejects invalid recurrence values with 400', async () => {
    const cookie = await loginAs(testDb, 'user_buyer');
    const res = await app.request(
      '/api/buyer/requests',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie },
        body: JSON.stringify({
          ...validRequestBody(),
          recurrence: 'hourly',
        }),
      },
      testEnv(testDb)
    );
    expect(res.status).toBe(400);
    const body = (await res.json()) as ApiError;
    expect(body.error.code).toBe('VALIDATION_ERROR');
    expect(body.error.fields?.recurrence).toBeDefined();
  });
});
