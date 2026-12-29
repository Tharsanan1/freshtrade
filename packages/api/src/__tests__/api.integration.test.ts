import { describe, test, expect, beforeEach, afterEach } from 'vitest';
import { app } from '../index';
import { createTestDb } from '../test-helpers/d1';
import { seedTestData } from '../test-helpers/seed';
import type { TestD1Database } from '../test-helpers/d1';
import { applyAllMigrations } from '../test-helpers/migrations';
import { asD1, testEnv } from '../test-helpers/env';
import fs from 'fs';
import path from 'path';

type ListResponse<T> = {
  data: T[];
  meta: { page: number; page_size: number; total: number; has_next: boolean };
};

type GeoJsonResponse = {
  type: string;
  features: Array<{
    type: string;
    geometry: { type: string };
    properties: { id: string; name_en: string };
  }>;
};

describe('D1 migrations and schema', () => {
  let testDb: TestD1Database;

  beforeEach(() => {
    testDb = createTestDb();
    applyAllMigrations(testDb);
  });

  afterEach(() => {
    testDb.close();
  });

  test('migration applies cleanly', async () => {
    const result = await testDb
      .prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")
      .all<{ name: string }>();
    const tableNames = result.results.map((r) => r.name);
    expect(tableNames).toContain('users');
    expect(tableNames).toContain('products');
    expect(tableNames).toContain('ds_divisions');
    expect(tableNames).toContain('sell_offers');
    expect(tableNames).toContain('buy_requests');
    expect(tableNames).toContain('transport_services');
    expect(tableNames).toContain('trade_deals');
    expect(tableNames).toContain('trade_ratings');
  });

  test('contact privacy migration safely consolidates legacy duplicate channels', async () => {
    const legacyDb = createTestDb();
    const migrationsDir = path.resolve(__dirname, '../../migrations');
    try {
      legacyDb.applyMigration(
        fs.readFileSync(path.join(migrationsDir, '0001_initial.sql'), 'utf-8')
      );
      legacyDb.applyMigration(
        fs.readFileSync(path.join(migrationsDir, '0002_google_auth.sql'), 'utf-8')
      );
      await legacyDb
        .prepare(
          `INSERT INTO users (id, email, display_name, preferred_language, created_at, updated_at)
           VALUES ('legacy_user', 'legacy@example.com', 'Legacy User', 'en', '2026-01-01', '2026-01-01')`
        )
        .run();
      await legacyDb
        .prepare(
          `INSERT INTO user_contact_methods
            (id, user_id, kind, label, value, marketplace_visible, created_at, updated_at)
           VALUES
            ('legacy_phone_2', 'legacy_user', 'phone', 'New', '0722222222', 1, '2026-02-01', '2026-02-01'),
            ('legacy_phone_1', 'legacy_user', 'phone', 'Old', '0711111111', 1, '2026-01-01', '2026-01-01')`
        )
        .run();

      legacyDb.applyMigration(
        fs.readFileSync(path.join(migrationsDir, '0003_contact_privacy.sql'), 'utf-8')
      );

      const phones = await legacyDb
        .prepare(
          "SELECT value FROM user_contact_methods WHERE user_id = 'legacy_user' AND kind = 'phone'"
        )
        .all<{ value: string }>();
      expect(phones.results).toEqual([{ value: '0722222222' }]);
    } finally {
      legacyDb.close();
    }
  });

  test('test D1 batch rolls back earlier writes when a later statement fails', async () => {
    const first = testDb
      .prepare(
        `INSERT INTO users (id, email, display_name, preferred_language, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .bind('batch_user', 'batch@example.com', 'Batch User', 'en', '2026-01-01', '2026-01-01');
    const duplicate = testDb
      .prepare(
        `INSERT INTO users (id, email, display_name, preferred_language, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .bind('batch_user', 'other@example.com', 'Other User', 'en', '2026-01-01', '2026-01-01');

    await expect(testDb.batch([first, duplicate])).rejects.toThrow();
    const row = await testDb
      .prepare('SELECT id FROM users WHERE id = ?')
      .bind('batch_user')
      .first<{ id: string }>();
    expect(row).toBeNull();
  });

  test('seed data inserts without errors', async () => {
    await seedTestData(asD1(testDb));
    const products = await testDb.prepare('SELECT id FROM products').all<{ id: string }>();
    expect(products.results.length).toBeGreaterThanOrEqual(2);
  });

  test('seed SQL can be applied twice without errors', async () => {
    const seedPath = path.resolve(__dirname, '../../scripts/seed-data.sql');
    const seedSql = fs.readFileSync(seedPath, 'utf-8');
    // First application
    testDb.applyMigration(seedSql);
    await testDb
      .prepare('UPDATE users SET marketplace_email_visible = 0 WHERE id = ?')
      .bind('user_seller')
      .run();
    await testDb
      .prepare('UPDATE user_contact_methods SET value = ? WHERE user_id = ? AND kind = ?')
      .bind('0770000000', 'user_seller', 'phone')
      .run();
    // Second application verifies idempotency and repairs stale local fixtures.
    testDb.applyMigration(seedSql);
    const products = await testDb.prepare('SELECT id FROM products').all<{ id: string }>();
    expect(products.results.length).toBe(82);
    const users = await testDb.prepare('SELECT id FROM users').all<{ id: string }>();
    expect(users.results.length).toBe(3);
    const seller = await testDb
      .prepare('SELECT marketplace_email_visible FROM users WHERE id = ?')
      .bind('user_seller')
      .first<{ marketplace_email_visible: number }>();
    expect(seller?.marketplace_email_visible).toBe(1);
    const sellerPhone = await testDb
      .prepare("SELECT value FROM user_contact_methods WHERE user_id = ? AND kind = 'phone'")
      .bind('user_seller')
      .first<{ value: string }>();
    expect(sellerPhone?.value).toBe('+94771234567');
  });
});

describe('GET /api/products', () => {
  let testDb: TestD1Database;

  beforeEach(async () => {
    testDb = createTestDb();
    applyAllMigrations(testDb);
    await seedTestData(asD1(testDb));
  });

  afterEach(() => {
    testDb.close();
  });

  test('returns all products', async () => {
    const res = await app.request('/api/products', {}, testEnv(testDb));
    expect(res.status).toBe(200);
    const body = (await res.json()) as ListResponse<{ slug: string; aliases: string[] }>;
    expect(body.data).toBeInstanceOf(Array);
    expect(body.data.length).toBeGreaterThanOrEqual(2);
    expect(body.data.every((p) => Array.isArray(p.aliases))).toBe(true);
    const slugs = body.data.map((p) => p.slug);
    expect(slugs).toContain('coconut');
    expect(slugs).toContain('rice');
  });

  test('filters by status', async () => {
    const res = await app.request('/api/products?status=active', {}, testEnv(testDb));
    expect(res.status).toBe(200);
    const body = (await res.json()) as ListResponse<{ status: string }>;
    expect(body.data.length).toBeGreaterThanOrEqual(2);
    for (const product of body.data) {
      expect(product.status).toBe('active');
    }
  });

  test('searches by q', async () => {
    const res = await app.request('/api/products?q=coconut', {}, testEnv(testDb));
    expect(res.status).toBe(200);
    const body = (await res.json()) as ListResponse<{ name_en: string }>;
    expect(body.data.length).toBeGreaterThanOrEqual(1);
    const names = body.data.map((p) => p.name_en.toLowerCase());
    expect(names.some((n) => n.includes('coconut'))).toBe(true);
  });

  test('finds Keeri Samba by alias kirisamba', async () => {
    const res = await app.request('/api/products?q=kirisamba', {}, testEnv(testDb));
    expect(res.status).toBe(200);
    const body = (await res.json()) as ListResponse<{
      id: string;
      name_en: string;
      aliases: string[];
    }>;
    const keeri = body.data.find(
      (p) => p.id === 'prod_rice_keeri_samba' && p.name_en === 'Keeri Samba'
    );
    expect(keeri).toBeDefined();
    expect(keeri?.aliases).toEqual(expect.arrayContaining(['kirisamba', 'keerisamba']));
  });

  test('returns empty array when no matches', async () => {
    const res = await app.request('/api/products?q=nonexistentproduct123', {}, testEnv(testDb));
    expect(res.status).toBe(200);
    const body = (await res.json()) as ListResponse<unknown>;
    expect(body.data).toEqual([]);
  });
});

describe('GET /api/geo/ds-divisions', () => {
  let testDb: TestD1Database;

  beforeEach(async () => {
    testDb = createTestDb();
    applyAllMigrations(testDb);
    await seedTestData(asD1(testDb));
  });

  afterEach(() => {
    testDb.close();
  });

  test('returns all DS divisions', async () => {
    const res = await app.request('/api/geo/ds-divisions', {}, testEnv(testDb));
    expect(res.status).toBe(200);
    const body = (await res.json()) as ListResponse<{ id: string }>;
    expect(body.data).toBeInstanceOf(Array);
    expect(body.data.length).toBeGreaterThanOrEqual(4);
    const ids = body.data.map((d) => d.id);
    expect(ids).toContain('ds_colombo');
    expect(ids).toContain('ds_galle');
    expect(ids).toContain('ds_jaffna');
    expect(ids).toContain('ds_colombo_thimbirigasyaya');
  });

  test('filters by district_id', async () => {
    const res = await app.request(
      '/api/geo/ds-divisions?district_id=dist_colombo',
      {},
      testEnv(testDb)
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as ListResponse<{ id: string }>;
    expect(body.data.length).toBe(2);
    const ids = body.data.map((d) => d.id);
    expect(ids).toContain('ds_colombo');
    expect(ids).toContain('ds_colombo_thimbirigasyaya');
  });

  test('filters by province_id', async () => {
    const res = await app.request(
      '/api/geo/ds-divisions?province_id=prov_southern',
      {},
      testEnv(testDb)
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as ListResponse<{ id: string }>;
    expect(body.data.length).toBe(1);
    expect(body.data[0].id).toBe('ds_galle');
  });

  test('searches by q', async () => {
    const res = await app.request('/api/geo/ds-divisions?q=jaffna', {}, testEnv(testDb));
    expect(res.status).toBe(200);
    const body = (await res.json()) as ListResponse<{ name_en: string }>;
    expect(body.data.length).toBeGreaterThanOrEqual(1);
    const names = body.data.map((d) => d.name_en.toLowerCase());
    expect(names.some((n) => n.includes('jaffna'))).toBe(true);
  });

  test('returns empty array when no matches', async () => {
    const res = await app.request('/api/geo/ds-divisions?q=nonexistentds123', {}, testEnv(testDb));
    expect(res.status).toBe(200);
    const body = (await res.json()) as ListResponse<unknown>;
    expect(body.data).toEqual([]);
  });
});

describe('GET /api/geo/ds-divisions.geojson', () => {
  let testDb: TestD1Database;

  beforeEach(async () => {
    testDb = createTestDb();
    applyAllMigrations(testDb);
    await seedTestData(asD1(testDb));
  });

  afterEach(() => {
    testDb.close();
  });

  test('returns valid GeoJSON FeatureCollection', async () => {
    const res = await app.request('/api/geo/ds-divisions.geojson', {}, testEnv(testDb));
    expect(res.status).toBe(200);
    const body = (await res.json()) as GeoJsonResponse;
    expect(body.type).toBe('FeatureCollection');
    expect(body.features).toBeInstanceOf(Array);
    expect(body.features.length).toBeGreaterThanOrEqual(4);
  });

  test('GeoJSON IDs match DS metadata', async () => {
    const res = await app.request('/api/geo/ds-divisions.geojson', {}, testEnv(testDb));
    expect(res.status).toBe(200);
    const body = (await res.json()) as GeoJsonResponse;
    const geoIds = body.features.map((f) => f.properties.id);

    const dsRes = await app.request('/api/geo/ds-divisions', {}, testEnv(testDb));
    const dsBody = (await dsRes.json()) as ListResponse<{ id: string }>;
    const dsIds = dsBody.data.map((d) => d.id);

    for (const id of dsIds) {
      expect(geoIds).toContain(id);
    }
  });

  test('each feature has geometry and properties', async () => {
    const res = await app.request('/api/geo/ds-divisions.geojson', {}, testEnv(testDb));
    expect(res.status).toBe(200);
    const body = (await res.json()) as GeoJsonResponse;
    for (const feature of body.features) {
      expect(feature.type).toBe('Feature');
      expect(feature.geometry).toBeDefined();
      expect(feature.geometry.type).toBeDefined();
      expect(feature.properties).toBeDefined();
      expect(feature.properties.id).toBeDefined();
      expect(feature.properties.name_en).toBeDefined();
    }
  });
});

describe('GET /api/geo/provinces', () => {
  let testDb: TestD1Database;

  beforeEach(async () => {
    testDb = createTestDb();
    applyAllMigrations(testDb);
    await seedTestData(asD1(testDb));
  });

  afterEach(() => {
    testDb.close();
  });

  test('returns all provinces with ds_count', async () => {
    const res = await app.request('/api/geo/provinces', {}, testEnv(testDb));
    expect(res.status).toBe(200);
    const body = (await res.json()) as ListResponse<{
      id: string;
      name_en: string;
      ds_count: number;
    }>;
    expect(body.data).toBeInstanceOf(Array);
    expect(body.data.length).toBe(9);
    const western = body.data.find((p) => p.id === 'prov_western');
    expect(western).toBeDefined();
    expect(western!.ds_count).toBe(2);
  });
});

describe('GET /api/geo/districts', () => {
  let testDb: TestD1Database;

  beforeEach(async () => {
    testDb = createTestDb();
    applyAllMigrations(testDb);
    await seedTestData(asD1(testDb));
  });

  afterEach(() => {
    testDb.close();
  });

  test('returns all districts with ds_count', async () => {
    const res = await app.request('/api/geo/districts', {}, testEnv(testDb));
    expect(res.status).toBe(200);
    const body = (await res.json()) as ListResponse<{
      id: string;
      name_en: string;
      province_id: string;
      ds_count: number;
    }>;
    expect(body.data).toBeInstanceOf(Array);
    expect(body.data.length).toBe(25);
    const colombo = body.data.find((d) => d.id === 'dist_colombo');
    expect(colombo).toBeDefined();
    expect(colombo!.province_id).toBe('prov_western');
    expect(colombo!.ds_count).toBe(2);
  });

  test('filters by province_id', async () => {
    const res = await app.request(
      '/api/geo/districts?province_id=prov_western',
      {},
      testEnv(testDb)
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as ListResponse<{ id: string }>;
    expect(body.data.length).toBe(3);
    const ids = body.data.map((d) => d.id);
    expect(ids).toContain('dist_colombo');
  });
});

describe('Seed data completeness', () => {
  let testDb: TestD1Database;

  beforeEach(async () => {
    testDb = createTestDb();
    applyAllMigrations(testDb);
    await seedTestData(asD1(testDb));
  });

  afterEach(() => {
    testDb.close();
  });

  test('coconut product exists with correct unit', async () => {
    const result = await testDb
      .prepare("SELECT * FROM products WHERE slug = 'coconut'")
      .first<{ id: string; default_unit: string }>();
    expect(result).not.toBeNull();
    expect(result!.default_unit).toBe('piece');
  });

  test('rice product exists with correct unit', async () => {
    const result = await testDb
      .prepare("SELECT * FROM products WHERE slug = 'rice'")
      .first<{ id: string; default_unit: string }>();
    expect(result).not.toBeNull();
    expect(result!.default_unit).toBe('kg');
  });

  test('sample DS divisions exist', async () => {
    const result = await testDb.prepare('SELECT id FROM ds_divisions').all<{ id: string }>();
    const ids = result.results.map((r) => r.id);
    expect(ids).toContain('ds_colombo');
    expect(ids).toContain('ds_galle');
    expect(ids).toContain('ds_jaffna');
  });

  test('seller offer for coconuts at Rs. 10 exists', async () => {
    const result = await testDb
      .prepare("SELECT * FROM sell_offers WHERE product_id = 'prod_coconut_thambili'")
      .first<{ min_price_lkr_cents: number; quantity_available: number }>();
    expect(result).not.toBeNull();
    expect(result!.min_price_lkr_cents).toBe(1000);
    expect(result!.quantity_available).toBe(100);
  });

  test('buyer request for coconuts at Rs. 8 exists', async () => {
    const result = await testDb
      .prepare(
        "SELECT * FROM buy_requests WHERE product_id = 'prod_coconut_thambili' AND max_price_lkr_cents = 800"
      )
      .first<{ max_price_lkr_cents: number; quantity_required: number }>();
    expect(result).not.toBeNull();
    expect(result!.quantity_required).toBe(20);
  });

  test('buyer request for coconuts at Rs. 11 exists', async () => {
    const result = await testDb
      .prepare(
        "SELECT * FROM buy_requests WHERE product_id = 'prod_coconut_thambili' AND max_price_lkr_cents = 1100"
      )
      .first<{ max_price_lkr_cents: number; quantity_required: number }>();
    expect(result).not.toBeNull();
    expect(result!.quantity_required).toBe(20);
  });

  test('transporter service connects seller-side to buyer-side DS divisions', async () => {
    const result = await testDb
      .prepare("SELECT * FROM transport_services WHERE id = 'transport_galle_colombo'")
      .first<{ id: string; status: string }>();
    expect(result).not.toBeNull();
    expect(result!.status).toBe('published');

    const pickups = await testDb
      .prepare(
        "SELECT ds_division_id FROM transport_service_pickup_ds WHERE service_id = 'transport_galle_colombo'"
      )
      .all<{ ds_division_id: string }>();
    const pickupsIds = pickups.results.map((r) => r.ds_division_id);
    expect(pickupsIds).toContain('ds_galle');

    const dropoffs = await testDb
      .prepare(
        "SELECT ds_division_id FROM transport_service_dropoff_ds WHERE service_id = 'transport_galle_colombo'"
      )
      .all<{ ds_division_id: string }>();
    const dropoffIds = dropoffs.results.map((r) => r.ds_division_id);
    expect(dropoffIds).toContain('ds_colombo');
  });
});

describe('POST /api/contact-reveals', () => {
  let testDb: TestD1Database;

  beforeEach(async () => {
    testDb = createTestDb();
    applyAllMigrations(testDb);
    await seedTestData(asD1(testDb));
  });

  afterEach(() => {
    testDb.close();
  });

  test('reveals seller contact for a buyer', async () => {
    // Log in as buyer
    const loginRes = await app.request(
      '/api/dev/login',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: 'user_buyer' }),
      },
      testEnv(testDb)
    );
    await loginRes.json();
    const cookie = loginRes.headers.get('set-cookie') || '';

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
    const body = (await res.json()) as {
      data: {
        owner: { id: string; display_name: string; email: string };
        contacts: { kind: string; label: string | null; value: string }[];
      };
    };
    expect(body.data.owner.id).toBe('user_seller');
    expect(body.data.owner.display_name).toBe('Test Seller');
    expect(body.data.contacts.length).toBeGreaterThanOrEqual(1);
    expect(body.data.contacts[0].value).toBe('+94771234567');
  });

  test('prevents self-reveal', async () => {
    const loginRes = await app.request(
      '/api/dev/login',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: 'user_seller' }),
      },
      testEnv(testDb)
    );
    const cookie = loginRes.headers.get('set-cookie') || '';

    const res = await app.request(
      '/api/contact-reveals',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookie },
        body: JSON.stringify({ target_type: 'sell_offer', target_id: 'offer_coconut_1' }),
      },
      testEnv(testDb)
    );
    expect(res.status).toBe(403);
  });

  test('returns 404 for nonexistent target', async () => {
    const loginRes = await app.request(
      '/api/dev/login',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: 'user_buyer' }),
      },
      testEnv(testDb)
    );
    const cookie = loginRes.headers.get('set-cookie') || '';

    const res = await app.request(
      '/api/contact-reveals',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookie },
        body: JSON.stringify({ target_type: 'sell_offer', target_id: 'nonexistent' }),
      },
      testEnv(testDb)
    );
    expect(res.status).toBe(404);
  });

  test('is idempotent — second reveal returns same data without error', async () => {
    const loginRes = await app.request(
      '/api/dev/login',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: 'user_buyer' }),
      },
      testEnv(testDb)
    );
    const cookie = loginRes.headers.get('set-cookie') || '';

    // First reveal
    await app.request(
      '/api/contact-reveals',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookie },
        body: JSON.stringify({ target_type: 'sell_offer', target_id: 'offer_coconut_1' }),
      },
      testEnv(testDb)
    );

    // Second reveal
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
    const body = (await res.json()) as {
      data: { owner: { id: string }; contacts: { value: string }[] };
    };
    expect(body.data.owner.id).toBe('user_seller');
  });
});
