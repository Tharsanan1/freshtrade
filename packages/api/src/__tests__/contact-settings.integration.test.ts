import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { app } from '../index';
import { createTestDb, type TestD1Database } from '../test-helpers/d1';
import { applyAllMigrations } from '../test-helpers/migrations';
import { clearTestData, seedTestData, SEED_TIMESTAMP } from '../test-helpers/seed';
import { asD1, testEnv } from '../test-helpers/env';

async function loginAs(testDb: TestD1Database, userId: string): Promise<string> {
  const response = await app.request(
    '/api/dev/login',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ user_id: userId }),
    },
    testEnv(testDb)
  );
  expect(response.status).toBe(200);
  return response.headers.get('set-cookie')!;
}

type Channel = { value: string; marketplace_visible: boolean };
type SettingsData = {
  account_email: string;
  email_visible: boolean;
  phone: Channel | null;
  whatsapp: Channel | null;
};

describe('contact settings API', () => {
  let testDb: TestD1Database;

  beforeEach(async () => {
    testDb = createTestDb();
    applyAllMigrations(testDb);
    await seedTestData(asD1(testDb));
  });

  afterEach(async () => {
    await clearTestData(asD1(testDb));
    testDb.close();
  });

  test('requires a session to read or update contact settings', async () => {
    const getResponse = await app.request('/api/me/contact-settings', {}, testEnv(testDb));
    const putResponse = await app.request(
      '/api/me/contact-settings',
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email_visible: false, phone: null, whatsapp: null }),
      },
      testEnv(testDb)
    );

    expect(getResponse.status).toBe(401);
    expect(putResponse.status).toBe(401);
  });

  test('rejects a non-object JSON body instead of returning an internal error', async () => {
    const cookie = await loginAs(testDb, 'user_seller');
    const response = await app.request(
      '/api/me/contact-settings',
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Cookie: cookie },
        body: 'null',
      },
      testEnv(testDb)
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: { code: 'BAD_REQUEST', message: 'JSON body must be an object' },
    });
  });

  test('returns the signed-in user account email and saved marketplace channels', async () => {
    const cookie = await loginAs(testDb, 'user_seller');
    const response = await app.request(
      '/api/me/contact-settings',
      { headers: { Cookie: cookie } },
      testEnv(testDb)
    );

    expect(response.status).toBe(200);
    const body = (await response.json()) as { data: SettingsData };
    expect(body.data).toEqual({
      account_email: 'seller@example.com',
      email_visible: true,
      phone: { value: '+94771234567', marketplace_visible: true },
      whatsapp: null,
    });
  });

  test('keeps a newly created account private until the owner opts in', async () => {
    await asD1(testDb)
      .prepare(
        `INSERT INTO users (id, email, display_name, preferred_language, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .bind(
        'user_private',
        'private@example.com',
        'Private User',
        'en',
        SEED_TIMESTAMP,
        SEED_TIMESTAMP
      )
      .run();
    const cookie = await loginAs(testDb, 'user_private');

    const response = await app.request(
      '/api/me/contact-settings',
      { headers: { Cookie: cookie } },
      testEnv(testDb)
    );
    const body = (await response.json()) as { data: SettingsData };

    expect(response.status).toBe(200);
    expect(body.data).toEqual({
      account_email: 'private@example.com',
      email_visible: false,
      phone: null,
      whatsapp: null,
    });
  });

  test('normalizes and idempotently replaces phone and WhatsApp settings', async () => {
    const cookie = await loginAs(testDb, 'user_seller');
    const input = {
      email_visible: false,
      phone: { value: '077 111 2233', marketplace_visible: true },
      whatsapp: { value: '+94 (77) 444-5566', marketplace_visible: false },
    };

    for (let attempt = 0; attempt < 2; attempt += 1) {
      const response = await app.request(
        '/api/me/contact-settings',
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', Cookie: cookie },
          body: JSON.stringify(input),
        },
        testEnv(testDb)
      );
      expect(response.status).toBe(200);
      const body = (await response.json()) as { data: SettingsData };
      expect(body.data).toEqual({
        account_email: 'seller@example.com',
        email_visible: false,
        phone: { value: '+94771112233', marketplace_visible: true },
        whatsapp: { value: '+94774445566', marketplace_visible: false },
      });
    }

    const rows = await asD1(testDb)
      .prepare(
        `SELECT kind, value, marketplace_visible
         FROM user_contact_methods
         WHERE user_id = ? AND kind IN ('phone', 'whatsapp')
         ORDER BY kind`
      )
      .bind('user_seller')
      .all<{ kind: string; value: string; marketplace_visible: number }>();
    expect(rows.results).toEqual([
      { kind: 'phone', value: '+94771112233', marketplace_visible: 1 },
      { kind: 'whatsapp', value: '+94774445566', marketplace_visible: 0 },
    ]);
  });

  test('rejects malformed channels without changing the saved settings', async () => {
    const cookie = await loginAs(testDb, 'user_seller');
    const response = await app.request(
      '/api/me/contact-settings',
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Cookie: cookie },
        body: JSON.stringify({
          email_visible: true,
          phone: { value: 'call me', marketplace_visible: true },
          whatsapp: { value: '0771234567', marketplace_visible: 'yes' },
        }),
      },
      testEnv(testDb)
    );

    expect(response.status).toBe(400);
    const body = (await response.json()) as {
      error: { code: string; fields: Record<string, string> };
    };
    expect(body.error.code).toBe('VALIDATION_ERROR');
    expect(body.error.fields).toEqual({
      'phone.value': 'Enter a valid Sri Lankan phone number.',
      'whatsapp.marketplace_visible': 'Choose whether to show this WhatsApp number.',
    });

    const settingsResponse = await app.request(
      '/api/me/contact-settings',
      { headers: { Cookie: cookie } },
      testEnv(testDb)
    );
    const settings = (await settingsResponse.json()) as { data: SettingsData };
    expect(settings.data.phone).toEqual({
      value: '+94771234567',
      marketplace_visible: true,
    });
    expect(settings.data.whatsapp).toBeNull();
  });

  test('removes cleared channels and reveals only owner-approved details', async () => {
    const sellerCookie = await loginAs(testDb, 'user_seller');
    const buyerCookie = await loginAs(testDb, 'user_buyer');

    const saveResponse = await app.request(
      '/api/me/contact-settings',
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Cookie: sellerCookie },
        body: JSON.stringify({
          email_visible: false,
          phone: null,
          whatsapp: { value: '077 222 3344', marketplace_visible: true },
        }),
      },
      testEnv(testDb)
    );
    expect(saveResponse.status).toBe(200);

    const revealResponse = await app.request(
      '/api/contact-reveals',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: buyerCookie },
        body: JSON.stringify({ target_type: 'sell_offer', target_id: 'offer_coconut_1' }),
      },
      testEnv(testDb)
    );
    expect(revealResponse.status).toBe(200);
    const reveal = (await revealResponse.json()) as {
      data: {
        owner: { id: string; display_name: string; email: string | null };
        contacts: Array<{ kind: string; value: string }>;
      };
    };
    expect(reveal.data.owner).toEqual({
      id: 'user_seller',
      display_name: 'Test Seller',
      email: null,
    });
    expect(reveal.data.contacts).toEqual([
      { kind: 'whatsapp', label: 'WhatsApp', value: '+94772223344' },
    ]);
  });
});
