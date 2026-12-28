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

type ServiceData = {
  data: {
    id: string;
    transporter_user_id: string;
    title: string;
    schedule_type: string;
    active_from: string;
    active_to: string;
    weekday_mask: number | null;
    directionality: string;
    pickup_ds_ids: string[];
    dropoff_ds_ids: string[];
    via_ds_ids: string[];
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

function validServiceBody() {
  return {
    title: 'Monday coconut route',
    schedule_type: 'weekly_recurring',
    active_from: '2026-06-01',
    active_to: '2026-12-31',
    weekday_mask: 1,
    directionality: 'one_way',
    pickup_ds_ids: ['ds_galle'],
    dropoff_ds_ids: ['ds_colombo'],
    via_ds_ids: ['ds_colombo_thimbirigasyaya'],
    notes: 'Small lorry available',
    status: 'draft',
  };
}

describe('Transport Service endpoints - unauthenticated', () => {
  let testDb: TestD1Database;

  beforeEach(async () => {
    testDb = await setupTestDb();
  });

  afterEach(() => {
    testDb.close();
  });

  test('POST /api/transporter/services rejects UNAUTHENTICATED', async () => {
    const res = await app.request(
      '/api/transporter/services',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(validServiceBody()),
      },
      testEnv(testDb)
    );
    expect(res.status).toBe(401);
    const body = (await res.json()) as ApiError;
    expect(body.error.code).toBe('UNAUTHENTICATED');
  });

  test('GET /api/transporter/services rejects UNAUTHENTICATED', async () => {
    const res = await app.request('/api/transporter/services', {}, testEnv(testDb));
    expect(res.status).toBe(401);
    const body = (await res.json()) as ApiError;
    expect(body.error.code).toBe('UNAUTHENTICATED');
  });

  test('GET /api/transporter/services/{service_id} rejects UNAUTHENTICATED', async () => {
    const res = await app.request(
      '/api/transporter/services/transport_galle_colombo',
      {},
      testEnv(testDb)
    );
    expect(res.status).toBe(401);
    const body = (await res.json()) as ApiError;
    expect(body.error.code).toBe('UNAUTHENTICATED');
  });

  test('PATCH /api/transporter/services/{service_id} rejects UNAUTHENTICATED', async () => {
    const res = await app.request(
      '/api/transporter/services/transport_galle_colombo',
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

  test('POST /api/transporter/services/{service_id}/publish rejects UNAUTHENTICATED', async () => {
    const res = await app.request(
      '/api/transporter/services/transport_galle_colombo/publish',
      { method: 'POST' },
      testEnv(testDb)
    );
    expect(res.status).toBe(401);
    const body = (await res.json()) as ApiError;
    expect(body.error.code).toBe('UNAUTHENTICATED');
  });

  test('POST /api/transporter/services/{service_id}/pause rejects UNAUTHENTICATED', async () => {
    const res = await app.request(
      '/api/transporter/services/transport_galle_colombo/pause',
      { method: 'POST' },
      testEnv(testDb)
    );
    expect(res.status).toBe(401);
    const body = (await res.json()) as ApiError;
    expect(body.error.code).toBe('UNAUTHENTICATED');
  });
});

describe('POST /api/transporter/services', () => {
  let testDb: TestD1Database;

  beforeEach(async () => {
    testDb = await setupTestDb();
  });

  afterEach(() => {
    testDb.close();
  });

  test('creates service using session user, ignoring body user_id', async () => {
    const cookie = await loginAs(testDb, 'user_transporter');
    const body = { ...validServiceBody(), user_id: 'user_seller' };

    const res = await app.request(
      '/api/transporter/services',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie },
        body: JSON.stringify(body),
      },
      testEnv(testDb)
    );
    expect(res.status).toBe(201);
    const json = (await res.json()) as ServiceData;
    expect(json.data.transporter_user_id).toBe('user_transporter');
    expect(json.data.title).toBe('Monday coconut route');
    expect(json.data.status).toBe('draft');
  });

  test('returns validation error for missing required fields', async () => {
    const cookie = await loginAs(testDb, 'user_transporter');
    const res = await app.request(
      '/api/transporter/services',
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

  test('returns validation error for missing title', async () => {
    const cookie = await loginAs(testDb, 'user_transporter');
    const res = await app.request(
      '/api/transporter/services',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie },
        body: JSON.stringify({ ...validServiceBody(), title: '' }),
      },
      testEnv(testDb)
    );
    expect(res.status).toBe(400);
    const json = (await res.json()) as ApiError;
    expect(json.error.code).toBe('VALIDATION_ERROR');
    expect(json.error.fields?.title).toBeDefined();
  });

  test('returns validation error for invalid schedule_type', async () => {
    const cookie = await loginAs(testDb, 'user_transporter');
    const res = await app.request(
      '/api/transporter/services',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie },
        body: JSON.stringify({ ...validServiceBody(), schedule_type: 'invalid' }),
      },
      testEnv(testDb)
    );
    expect(res.status).toBe(400);
    const json = (await res.json()) as ApiError;
    expect(json.error.code).toBe('VALIDATION_ERROR');
    expect(json.error.fields?.schedule_type).toBeDefined();
  });

  test('returns validation error for missing active_from', async () => {
    const cookie = await loginAs(testDb, 'user_transporter');
    const res = await app.request(
      '/api/transporter/services',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie },
        body: JSON.stringify({ ...validServiceBody(), active_from: '' }),
      },
      testEnv(testDb)
    );
    expect(res.status).toBe(400);
    const json = (await res.json()) as ApiError;
    expect(json.error.code).toBe('VALIDATION_ERROR');
    expect(json.error.fields?.active_from).toBeDefined();
  });

  test('returns validation error for missing active_to', async () => {
    const cookie = await loginAs(testDb, 'user_transporter');
    const res = await app.request(
      '/api/transporter/services',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie },
        body: JSON.stringify({ ...validServiceBody(), active_to: '' }),
      },
      testEnv(testDb)
    );
    expect(res.status).toBe(400);
    const json = (await res.json()) as ApiError;
    expect(json.error.code).toBe('VALIDATION_ERROR');
    expect(json.error.fields?.active_to).toBeDefined();
  });

  test('returns validation error for invalid date range', async () => {
    const cookie = await loginAs(testDb, 'user_transporter');
    const res = await app.request(
      '/api/transporter/services',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie },
        body: JSON.stringify({
          ...validServiceBody(),
          active_from: '2026-12-31',
          active_to: '2026-06-01',
        }),
      },
      testEnv(testDb)
    );
    expect(res.status).toBe(400);
    const json = (await res.json()) as ApiError;
    expect(json.error.code).toBe('VALIDATION_ERROR');
    expect(json.error.fields?.active_to).toBeDefined();
  });

  test('weekly_recurring requires weekday_mask between 1 and 127', async () => {
    const cookie = await loginAs(testDb, 'user_transporter');

    // weekday_mask = 0 should fail
    const res0 = await app.request(
      '/api/transporter/services',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie },
        body: JSON.stringify({ ...validServiceBody(), weekday_mask: 0 }),
      },
      testEnv(testDb)
    );
    expect(res0.status).toBe(400);
    const json0 = (await res0.json()) as ApiError;
    expect(json0.error.code).toBe('VALIDATION_ERROR');
    expect(json0.error.fields?.weekday_mask).toBeDefined();

    // weekday_mask = 128 should fail
    const res128 = await app.request(
      '/api/transporter/services',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie },
        body: JSON.stringify({ ...validServiceBody(), weekday_mask: 128 }),
      },
      testEnv(testDb)
    );
    expect(res128.status).toBe(400);
    const json128 = (await res128.json()) as ApiError;
    expect(json128.error.code).toBe('VALIDATION_ERROR');
    expect(json128.error.fields?.weekday_mask).toBeDefined();

    // weekday_mask = 1 should succeed
    const res1 = await app.request(
      '/api/transporter/services',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie },
        body: JSON.stringify({ ...validServiceBody(), weekday_mask: 1 }),
      },
      testEnv(testDb)
    );
    expect(res1.status).toBe(201);
  });

  test('date_range allows null weekday_mask', async () => {
    const cookie = await loginAs(testDb, 'user_transporter');
    const res = await app.request(
      '/api/transporter/services',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie },
        body: JSON.stringify({
          ...validServiceBody(),
          schedule_type: 'date_range',
          weekday_mask: null,
        }),
      },
      testEnv(testDb)
    );
    expect(res.status).toBe(201);
    const json = (await res.json()) as ServiceData;
    expect(json.data.schedule_type).toBe('date_range');
    expect(json.data.weekday_mask).toBeNull();
  });

  test('returns validation error for invalid directionality', async () => {
    const cookie = await loginAs(testDb, 'user_transporter');
    const res = await app.request(
      '/api/transporter/services',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie },
        body: JSON.stringify({ ...validServiceBody(), directionality: 'invalid' }),
      },
      testEnv(testDb)
    );
    expect(res.status).toBe(400);
    const json = (await res.json()) as ApiError;
    expect(json.error.code).toBe('VALIDATION_ERROR');
    expect(json.error.fields?.directionality).toBeDefined();
  });

  test('returns validation error for missing pickup_ds_ids', async () => {
    const cookie = await loginAs(testDb, 'user_transporter');
    const res = await app.request(
      '/api/transporter/services',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie },
        body: JSON.stringify({ ...validServiceBody(), pickup_ds_ids: [] }),
      },
      testEnv(testDb)
    );
    expect(res.status).toBe(400);
    const json = (await res.json()) as ApiError;
    expect(json.error.code).toBe('VALIDATION_ERROR');
    expect(json.error.fields?.pickup_ds_ids).toBeDefined();
  });

  test('returns validation error for missing dropoff_ds_ids', async () => {
    const cookie = await loginAs(testDb, 'user_transporter');
    const res = await app.request(
      '/api/transporter/services',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie },
        body: JSON.stringify({ ...validServiceBody(), dropoff_ds_ids: [] }),
      },
      testEnv(testDb)
    );
    expect(res.status).toBe(400);
    const json = (await res.json()) as ApiError;
    expect(json.error.code).toBe('VALIDATION_ERROR');
    expect(json.error.fields?.dropoff_ds_ids).toBeDefined();
  });

  test('returns validation error for invalid pickup/dropoff/via DS ids', async () => {
    const cookie = await loginAs(testDb, 'user_transporter');

    // Invalid pickup
    const resPickup = await app.request(
      '/api/transporter/services',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie },
        body: JSON.stringify({ ...validServiceBody(), pickup_ds_ids: ['ds_nonexistent'] }),
      },
      testEnv(testDb)
    );
    expect(resPickup.status).toBe(400);
    const jsonPickup = (await resPickup.json()) as ApiError;
    expect(jsonPickup.error.code).toBe('VALIDATION_ERROR');
    expect(jsonPickup.error.fields?.pickup_ds_ids).toBeDefined();

    // Invalid dropoff
    const resDropoff = await app.request(
      '/api/transporter/services',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie },
        body: JSON.stringify({ ...validServiceBody(), dropoff_ds_ids: ['ds_nonexistent'] }),
      },
      testEnv(testDb)
    );
    expect(resDropoff.status).toBe(400);
    const jsonDropoff = (await resDropoff.json()) as ApiError;
    expect(jsonDropoff.error.code).toBe('VALIDATION_ERROR');
    expect(jsonDropoff.error.fields?.dropoff_ds_ids).toBeDefined();

    // Invalid via
    const resVia = await app.request(
      '/api/transporter/services',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie },
        body: JSON.stringify({ ...validServiceBody(), via_ds_ids: ['ds_nonexistent'] }),
      },
      testEnv(testDb)
    );
    expect(resVia.status).toBe(400);
    const jsonVia = (await resVia.json()) as ApiError;
    expect(jsonVia.error.code).toBe('VALIDATION_ERROR');
    expect(jsonVia.error.fields?.via_ds_ids).toBeDefined();
  });

  test('can create with status published if valid', async () => {
    const cookie = await loginAs(testDb, 'user_transporter');
    const body = { ...validServiceBody(), status: 'published' };

    const res = await app.request(
      '/api/transporter/services',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie },
        body: JSON.stringify(body),
      },
      testEnv(testDb)
    );
    expect(res.status).toBe(201);
    const json = (await res.json()) as ServiceData;
    expect(json.data.status).toBe('published');
    expect(json.data.published_at).toBeTruthy();
  });

  test('rejects publish-at-create if validation fails', async () => {
    const cookie = await loginAs(testDb, 'user_transporter');
    const body = { ...validServiceBody(), status: 'published', title: '' };

    const res = await app.request(
      '/api/transporter/services',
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

describe('GET /api/transporter/services', () => {
  let testDb: TestD1Database;

  beforeEach(async () => {
    testDb = await setupTestDb();
  });

  afterEach(() => {
    testDb.close();
  });

  test('returns only current user services', async () => {
    const transporterCookie = await loginAs(testDb, 'user_transporter');

    const res = await app.request(
      '/api/transporter/services',
      { headers: { cookie: transporterCookie } },
      testEnv(testDb)
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as ListResponse<{ transporter_user_id: string }>;
    expect(json.data.length).toBeGreaterThanOrEqual(1);
    for (const service of json.data) {
      expect(service.transporter_user_id).toBe('user_transporter');
    }
  });

  test('returns empty list for user with no services', async () => {
    const sellerCookie = await loginAs(testDb, 'user_seller');

    const res = await app.request(
      '/api/transporter/services',
      { headers: { cookie: sellerCookie } },
      testEnv(testDb)
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as ListResponse<{ transporter_user_id: string }>;
    expect(json.data.length).toBe(0);
  });

  test('filters by status', async () => {
    const transporterCookie = await loginAs(testDb, 'user_transporter');

    const res = await app.request(
      '/api/transporter/services?status=published',
      { headers: { cookie: transporterCookie } },
      testEnv(testDb)
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as ListResponse<{ status: string }>;
    for (const service of json.data) {
      expect(service.status).toBe('published');
    }
  });
});

describe('GET /api/transporter/services/{service_id}', () => {
  let testDb: TestD1Database;

  beforeEach(async () => {
    testDb = await setupTestDb();
  });

  afterEach(() => {
    testDb.close();
  });

  test('returns owner service', async () => {
    const transporterCookie = await loginAs(testDb, 'user_transporter');

    const res = await app.request(
      '/api/transporter/services/transport_galle_colombo',
      { headers: { cookie: transporterCookie } },
      testEnv(testDb)
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as ServiceData;
    expect(json.data.id).toBe('transport_galle_colombo');
    expect(json.data.transporter_user_id).toBe('user_transporter');
  });

  test('rejects other user with FORBIDDEN or NOT_FOUND', async () => {
    const sellerCookie = await loginAs(testDb, 'user_seller');

    const res = await app.request(
      '/api/transporter/services/transport_galle_colombo',
      { headers: { cookie: sellerCookie } },
      testEnv(testDb)
    );
    expect([403, 404]).toContain(res.status);
    const json = (await res.json()) as ApiError;
    expect(['FORBIDDEN', 'NOT_FOUND']).toContain(json.error.code);
  });

  test('returns NOT_FOUND for nonexistent service', async () => {
    const transporterCookie = await loginAs(testDb, 'user_transporter');

    const res = await app.request(
      '/api/transporter/services/transport_nonexistent',
      { headers: { cookie: transporterCookie } },
      testEnv(testDb)
    );
    expect(res.status).toBe(404);
    const json = (await res.json()) as ApiError;
    expect(json.error.code).toBe('NOT_FOUND');
  });
});

describe('PATCH /api/transporter/services/{service_id}', () => {
  let testDb: TestD1Database;

  beforeEach(async () => {
    testDb = await setupTestDb();
  });

  afterEach(() => {
    testDb.close();
  });

  test('updates fields for owner', async () => {
    const transporterCookie = await loginAs(testDb, 'user_transporter');

    const res = await app.request(
      '/api/transporter/services/transport_galle_colombo',
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', cookie: transporterCookie },
        body: JSON.stringify({ title: 'Updated title', directionality: 'bidirectional' }),
      },
      testEnv(testDb)
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as ServiceData;
    expect(json.data.title).toBe('Updated title');
    expect(json.data.directionality).toBe('bidirectional');
  });

  test('updates pickup/dropoff/via DS join tables', async () => {
    const transporterCookie = await loginAs(testDb, 'user_transporter');

    const res = await app.request(
      '/api/transporter/services/transport_galle_colombo',
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', cookie: transporterCookie },
        body: JSON.stringify({
          pickup_ds_ids: ['ds_jaffna'],
          dropoff_ds_ids: ['ds_colombo_thimbirigasyaya'],
          via_ds_ids: ['ds_galle'],
        }),
      },
      testEnv(testDb)
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as ServiceData;
    expect(json.data.pickup_ds_ids).toEqual(['ds_jaffna']);
    expect(json.data.dropoff_ds_ids).toEqual(['ds_colombo_thimbirigasyaya']);
    expect(json.data.via_ds_ids).toEqual(['ds_galle']);
  });

  test('rejects update from other user', async () => {
    const sellerCookie = await loginAs(testDb, 'user_seller');

    const res = await app.request(
      '/api/transporter/services/transport_galle_colombo',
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

  test('returns validation error for invalid fields on update', async () => {
    const transporterCookie = await loginAs(testDb, 'user_transporter');

    const res = await app.request(
      '/api/transporter/services/transport_galle_colombo',
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', cookie: transporterCookie },
        body: JSON.stringify({ active_from: '2026-12-31', active_to: '2026-01-01' }),
      },
      testEnv(testDb)
    );
    expect(res.status).toBe(400);
    const json = (await res.json()) as ApiError;
    expect(json.error.code).toBe('VALIDATION_ERROR');
    expect(json.error.fields?.active_to).toBeDefined();
  });
});

describe('POST /api/transporter/services/{service_id}/publish', () => {
  let testDb: TestD1Database;

  beforeEach(async () => {
    testDb = await setupTestDb();
  });

  afterEach(() => {
    testDb.close();
  });

  test('validates required fields and sets status published with published_at', async () => {
    const transporterCookie = await loginAs(testDb, 'user_transporter');

    // Create a valid draft first
    const createRes = await app.request(
      '/api/transporter/services',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie: transporterCookie },
        body: JSON.stringify({ ...validServiceBody(), status: 'draft' }),
      },
      testEnv(testDb)
    );
    expect(createRes.status).toBe(201);
    const createJson = (await createRes.json()) as ServiceData;
    const serviceId = createJson.data.id;
    expect(createJson.data.status).toBe('draft');
    expect(createJson.data.published_at).toBeNull();

    // Publish it
    const publishRes = await app.request(
      `/api/transporter/services/${serviceId}/publish`,
      { method: 'POST', headers: { cookie: transporterCookie } },
      testEnv(testDb)
    );
    expect(publishRes.status).toBe(200);
    const publishJson = (await publishRes.json()) as ServiceData;
    expect(publishJson.data.status).toBe('published');
    expect(publishJson.data.published_at).toBeTruthy();
  });

  test('invalid publish returns VALIDATION_ERROR with field errors', async () => {
    const transporterCookie = await loginAs(testDb, 'user_transporter');

    // Create a draft
    const createRes = await app.request(
      '/api/transporter/services',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie: transporterCookie },
        body: JSON.stringify({ ...validServiceBody(), status: 'draft' }),
      },
      testEnv(testDb)
    );
    expect(createRes.status).toBe(201);
    const createJson = (await createRes.json()) as ServiceData;
    const serviceId = createJson.data.id;

    // Patch title to empty to make it invalid for publish
    const patchRes = await app.request(
      `/api/transporter/services/${serviceId}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', cookie: transporterCookie },
        body: JSON.stringify({ title: '' }),
      },
      testEnv(testDb)
    );
    expect(patchRes.status).toBe(200);

    const publishRes = await app.request(
      `/api/transporter/services/${serviceId}/publish`,
      { method: 'POST', headers: { cookie: transporterCookie } },
      testEnv(testDb)
    );
    expect(publishRes.status).toBe(400);
    const publishJson = (await publishRes.json()) as ApiError;
    expect(publishJson.error.code).toBe('VALIDATION_ERROR');
    expect(publishJson.error.fields).toBeDefined();
    expect(publishJson.error.fields!.title).toBeDefined();
  });

  test('rejects publish from other user', async () => {
    const sellerCookie = await loginAs(testDb, 'user_seller');

    const res = await app.request(
      '/api/transporter/services/transport_galle_colombo/publish',
      { method: 'POST', headers: { cookie: sellerCookie } },
      testEnv(testDb)
    );
    expect([403, 404]).toContain(res.status);
    const json = (await res.json()) as ApiError;
    expect(['FORBIDDEN', 'NOT_FOUND']).toContain(json.error.code);
  });
});

describe('POST /api/transporter/services/{service_id}/pause', () => {
  let testDb: TestD1Database;

  beforeEach(async () => {
    testDb = await setupTestDb();
  });

  afterEach(() => {
    testDb.close();
  });

  test('sets status paused for owner', async () => {
    const transporterCookie = await loginAs(testDb, 'user_transporter');

    const res = await app.request(
      '/api/transporter/services/transport_galle_colombo/pause',
      { method: 'POST', headers: { cookie: transporterCookie } },
      testEnv(testDb)
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as ServiceData;
    expect(json.data.status).toBe('paused');
  });

  test('rejects pause from other user', async () => {
    const sellerCookie = await loginAs(testDb, 'user_seller');

    const res = await app.request(
      '/api/transporter/services/transport_galle_colombo/pause',
      { method: 'POST', headers: { cookie: sellerCookie } },
      testEnv(testDb)
    );
    expect([403, 404]).toContain(res.status);
    const json = (await res.json()) as ApiError;
    expect(['FORBIDDEN', 'NOT_FOUND']).toContain(json.error.code);
  });
});

describe('DELETE /api/transporter/services/{service_id}', () => {
  let testDb: TestD1Database;

  beforeEach(async () => {
    testDb = await setupTestDb();
  });

  afterEach(() => {
    testDb.close();
  });

  test('soft deletes an owner service and hides it from owner reads', async () => {
    const transporterCookie = await loginAs(testDb, 'user_transporter');

    const deleteRes = await app.request(
      '/api/transporter/services/transport_galle_colombo',
      { method: 'DELETE', headers: { cookie: transporterCookie } },
      testEnv(testDb)
    );
    expect(deleteRes.status).toBe(204);

    const stored = await testDb
      .prepare("SELECT status FROM transport_services WHERE id = 'transport_galle_colombo'")
      .first<{ status: string }>();
    expect(stored?.status).toBe('deleted');

    const listRes = await app.request(
      '/api/transporter/services',
      { headers: { cookie: transporterCookie } },
      testEnv(testDb)
    );
    const list = (await listRes.json()) as ListResponse<{ id: string }>;
    expect(list.data.map((service) => service.id)).not.toContain('transport_galle_colombo');

    const getRes = await app.request(
      '/api/transporter/services/transport_galle_colombo',
      { headers: { cookie: transporterCookie } },
      testEnv(testDb)
    );
    expect(getRes.status).toBe(404);

    const resumeRes = await app.request(
      '/api/transporter/services/transport_galle_colombo/unpause',
      { method: 'POST', headers: { cookie: transporterCookie } },
      testEnv(testDb)
    );
    expect(resumeRes.status).toBe(404);
  });

  test('rejects deletion by a non-owner without changing the service', async () => {
    const sellerCookie = await loginAs(testDb, 'user_seller');

    const res = await app.request(
      '/api/transporter/services/transport_galle_colombo',
      { method: 'DELETE', headers: { cookie: sellerCookie } },
      testEnv(testDb)
    );
    expect(res.status).toBe(403);

    const stored = await testDb
      .prepare("SELECT status FROM transport_services WHERE id = 'transport_galle_colombo'")
      .first<{ status: string }>();
    expect(stored?.status).toBe('published');
  });

  test('rejects unauthenticated and missing services', async () => {
    const unauthenticated = await app.request(
      '/api/transporter/services/transport_galle_colombo',
      { method: 'DELETE' },
      testEnv(testDb)
    );
    expect(unauthenticated.status).toBe(401);

    const transporterCookie = await loginAs(testDb, 'user_transporter');
    const missing = await app.request(
      '/api/transporter/services/service_missing',
      { method: 'DELETE', headers: { cookie: transporterCookie } },
      testEnv(testDb)
    );
    expect(missing.status).toBe(404);
  });
});
