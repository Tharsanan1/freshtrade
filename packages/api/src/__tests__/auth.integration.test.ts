import { describe, test, expect, beforeEach, afterEach } from 'vitest';
import { app } from '../index';
import { createTestDb } from '../test-helpers/d1';
import { seedTestData } from '../test-helpers/seed';
import type { TestD1Database } from '../test-helpers/d1';
import { applyAllMigrations } from '../test-helpers/migrations';
import { asD1, testEnv } from '../test-helpers/env';

type ApiError = { error: { code: string; message: string } };
type ApiUserData = {
  data: {
    id: string;
    email: string;
    display_name: string;
    avatar_url: string | null;
    preferred_language: string;
  };
};
type ApiBoolData = { data: boolean };
type ApiProtectedData = { data: { message: string; user: { id: string } } };
type AuthConfigData = { data: { google_enabled: boolean; dev_auth_enabled: boolean } };

function getCookieValue(setCookieHeader: string | null, name: string): string | null {
  if (!setCookieHeader) return null;
  const match = setCookieHeader.match(new RegExp(`${name}=([^;]+)`));
  return match ? match[1] : null;
}

async function setupTestDb(): Promise<TestD1Database> {
  const testDb = createTestDb();
  applyAllMigrations(testDb);
  await seedTestData(asD1(testDb));
  return testDb;
}

describe('GET /api/me', () => {
  let testDb: TestD1Database;

  beforeEach(async () => {
    testDb = await setupTestDb();
  });

  afterEach(() => {
    testDb.close();
  });

  test('returns UNAUTHENTICATED without session', async () => {
    const res = await app.request('/api/me', {}, testEnv(testDb));
    expect(res.status).toBe(401);
    const body = (await res.json()) as ApiError;
    expect(body.error.code).toBe('UNAUTHENTICATED');
  });

  test('returns current user with valid session cookie', async () => {
    // Create session via dev login
    const loginRes = await app.request(
      '/api/dev/login',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: 'user_seller' }),
      },
      testEnv(testDb)
    );
    expect(loginRes.status).toBe(200);
    const setCookie = loginRes.headers.get('set-cookie');
    expect(setCookie).toBeTruthy();

    // Use the cookie to get /api/me
    const res = await app.request(
      '/api/me',
      {
        headers: {
          cookie: setCookie!,
        },
      },
      testEnv(testDb)
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as ApiUserData;
    expect(body.data.id).toBe('user_seller');
    expect(body.data.email).toBe('seller@example.com');
    expect(body.data.display_name).toBe('Test Seller');
  });
});

describe('GET /api/session', () => {
  let testDb: TestD1Database;

  beforeEach(async () => {
    testDb = await setupTestDb();
  });

  afterEach(() => {
    testDb.close();
  });

  test('returns null without session instead of a browser-visible 401', async () => {
    const res = await app.request('/api/session', {}, testEnv(testDb));
    expect(res.status).toBe(200);
    const body = (await res.json()) as { data: null };
    expect(body.data).toBeNull();
  });

  test('returns current user with valid session cookie', async () => {
    const loginRes = await app.request(
      '/api/dev/login',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: 'user_seller' }),
      },
      testEnv(testDb)
    );
    const setCookie = loginRes.headers.get('set-cookie')!;

    const res = await app.request(
      '/api/session',
      { headers: { cookie: setCookie } },
      testEnv(testDb)
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as ApiUserData;
    expect(body.data.id).toBe('user_seller');
  });
});

describe('POST /api/dev/login', () => {
  let testDb: TestD1Database;

  beforeEach(async () => {
    testDb = await setupTestDb();
  });

  afterEach(() => {
    testDb.close();
  });

  test('creates a session cookie and returns current user when APP_ENV is test', async () => {
    const res = await app.request(
      '/api/dev/login',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: 'user_seller' }),
      },
      testEnv(testDb)
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as ApiUserData;
    expect(body.data.id).toBe('user_seller');
    expect(body.data.email).toBe('seller@example.com');

    const setCookie = res.headers.get('set-cookie');
    expect(setCookie).toBeTruthy();
    const token = getCookieValue(setCookie, 'session_token');
    expect(token).toBeTruthy();
    expect(token!.length).toBeGreaterThan(0);
  });

  test('creates a session cookie when APP_ENV is local', async () => {
    const res = await app.request(
      '/api/dev/login',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: 'user_buyer' }),
      },
      { DB: asD1(testDb), APP_ENV: 'local' }
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as ApiUserData;
    expect(body.data.id).toBe('user_buyer');

    const setCookie = res.headers.get('set-cookie');
    expect(setCookie).toBeTruthy();
  });

  test('dev login is disabled when APP_ENV is production', async () => {
    const res = await app.request(
      '/api/dev/login',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: 'user_seller' }),
      },
      { DB: asD1(testDb), APP_ENV: 'production' }
    );
    expect(res.status).toBe(403);
    const body = (await res.json()) as ApiError;
    expect(body.error.code).toBe('FORBIDDEN');
  });

  test('dev login returns NOT_FOUND for nonexistent user', async () => {
    const res = await app.request(
      '/api/dev/login',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: 'nonexistent_user' }),
      },
      testEnv(testDb)
    );
    expect(res.status).toBe(404);
    const body = (await res.json()) as ApiError;
    expect(body.error.code).toBe('NOT_FOUND');
  });
});

describe('Google OAuth endpoints', () => {
  let testDb: TestD1Database;

  beforeEach(async () => {
    testDb = await setupTestDb();
  });

  afterEach(() => {
    testDb.close();
  });

  test('auth config exposes Google and dev auth capability by environment', async () => {
    const localRes = await app.request(
      '/api/auth/config',
      {},
      {
        DB: asD1(testDb),
        APP_ENV: 'local',
        GOOGLE_AUTH_TEST_PROFILE: JSON.stringify({
          sub: 'google_1',
          email: 'google@example.com',
          email_verified: true,
        }),
      }
    );
    expect(localRes.status).toBe(200);
    const localBody = (await localRes.json()) as AuthConfigData;
    expect(localBody.data).toEqual({ google_enabled: true, dev_auth_enabled: true });

    const productionRes = await app.request(
      '/api/auth/config',
      {},
      {
        DB: asD1(testDb),
        APP_ENV: 'production',
        GOOGLE_CLIENT_ID: 'client-id',
        GOOGLE_CLIENT_SECRET: 'client-secret',
      }
    );
    const productionBody = (await productionRes.json()) as AuthConfigData;
    expect(productionBody.data).toEqual({ google_enabled: true, dev_auth_enabled: false });
  });

  test('Google start is unavailable when OAuth is not configured', async () => {
    const res = await app.request(
      '/api/auth/google/start',
      {},
      { DB: asD1(testDb), APP_ENV: 'production' }
    );
    expect(res.status).toBe(503);
    const body = (await res.json()) as ApiError;
    expect(body.error.message).toMatch(/not configured/i);
  });

  test('Google start stores state and redirects to Google with PKCE', async () => {
    const res = await app.request(
      '/api/auth/google/start?redirect_to=/workspace',
      {},
      {
        DB: asD1(testDb),
        APP_ENV: 'production',
        GOOGLE_CLIENT_ID: 'client-id',
        GOOGLE_CLIENT_SECRET: 'client-secret',
        GOOGLE_REDIRECT_URI: 'https://app.example.com/api/auth/google/callback',
      }
    );
    expect(res.status).toBe(302);
    const location = res.headers.get('location');
    expect(location).toBeTruthy();

    const redirectUrl = new URL(location!);
    expect(redirectUrl.origin).toBe('https://accounts.google.com');
    expect(redirectUrl.searchParams.get('client_id')).toBe('client-id');
    expect(redirectUrl.searchParams.get('redirect_uri')).toBe(
      'https://app.example.com/api/auth/google/callback'
    );
    expect(redirectUrl.searchParams.get('code_challenge_method')).toBe('S256');

    const stored = await testDb
      .prepare('SELECT state, redirect_to, code_verifier FROM oauth_states WHERE state = ?')
      .bind(redirectUrl.searchParams.get('state'))
      .first<{ state: string; redirect_to: string; code_verifier: string }>();
    expect(stored?.redirect_to).toBe('/workspace');
    expect(stored?.code_verifier.length).toBeGreaterThan(40);
  });

  test('Google callback rejects invalid state', async () => {
    const res = await app.request(
      '/api/auth/google/callback?state=missing&code=code',
      {},
      {
        DB: asD1(testDb),
        APP_ENV: 'test',
        GOOGLE_AUTH_TEST_PROFILE: JSON.stringify({
          sub: 'google_missing',
          email: 'missing@example.com',
          email_verified: true,
        }),
      }
    );
    expect(res.status).toBe(403);
    const body = (await res.json()) as ApiError;
    expect(body.error.code).toBe('FORBIDDEN');
  });

  test('Google callback rejects unverified Google email', async () => {
    const startRes = await app.request(
      '/api/auth/google/start',
      {},
      {
        DB: asD1(testDb),
        APP_ENV: 'test',
        GOOGLE_AUTH_TEST_PROFILE: JSON.stringify({
          sub: 'google_unverified',
          email: 'unverified@example.com',
          email_verified: false,
        }),
      }
    );
    const state = new URL(startRes.headers.get('location')!).searchParams.get('state');
    const oauthCookie = `oauth_state=${getCookieValue(startRes.headers.get('set-cookie'), 'oauth_state')}`;

    const res = await app.request(
      `/api/auth/google/callback?state=${state}&code=test-code`,
      { headers: { cookie: oauthCookie } },
      {
        DB: asD1(testDb),
        APP_ENV: 'test',
        GOOGLE_AUTH_TEST_PROFILE: JSON.stringify({
          sub: 'google_unverified',
          email: 'unverified@example.com',
          email_verified: false,
        }),
      }
    );
    expect(res.status).toBe(403);
    const body = (await res.json()) as ApiError;
    expect(body.error.message).toMatch(/not verified/i);
  });

  test('Google callback rejects missing email_verified claim', async () => {
    const profile = {
      sub: 'google_missing_verified',
      email: 'missingverified@example.com',
    };
    const startRes = await app.request(
      '/api/auth/google/start',
      {},
      {
        DB: asD1(testDb),
        APP_ENV: 'test',
        GOOGLE_AUTH_TEST_PROFILE: JSON.stringify(profile),
      }
    );
    const state = new URL(startRes.headers.get('location')!).searchParams.get('state');
    const oauthCookie = `oauth_state=${getCookieValue(startRes.headers.get('set-cookie'), 'oauth_state')}`;

    const res = await app.request(
      `/api/auth/google/callback?state=${state}&code=test-code`,
      { headers: { cookie: oauthCookie } },
      {
        DB: asD1(testDb),
        APP_ENV: 'test',
        GOOGLE_AUTH_TEST_PROFILE: JSON.stringify(profile),
      }
    );
    expect(res.status).toBe(403);
    const body = (await res.json()) as ApiError;
    expect(body.error.message).toMatch(/not verified/i);
  });

  test('Google start sanitizes backslash and protocol-relative redirect_to values', async () => {
    for (const badRedirect of ['/\\evil.com', '//evil.com', 'https://evil.com']) {
      const startRes = await app.request(
        `/api/auth/google/start?redirect_to=${encodeURIComponent(badRedirect)}`,
        {},
        {
          DB: asD1(testDb),
          APP_ENV: 'production',
          GOOGLE_CLIENT_ID: 'client-id',
          GOOGLE_CLIENT_SECRET: 'client-secret',
          GOOGLE_REDIRECT_URI: 'https://app.example.com/api/auth/google/callback',
        }
      );
      expect(startRes.status).toBe(302);
      const state = new URL(startRes.headers.get('location')!).searchParams.get('state');
      const stored = await testDb
        .prepare('SELECT redirect_to FROM oauth_states WHERE state = ?')
        .bind(state)
        .first<{ redirect_to: string }>();
      expect(stored?.redirect_to).toBe('/');
    }
  });

  test('Google callback rejects missing or mismatched oauth_state cookie', async () => {
    const profile = {
      sub: 'google_csrf',
      email: 'csrf@example.com',
      email_verified: true,
    };
    const startRes = await app.request(
      '/api/auth/google/start',
      {},
      {
        DB: asD1(testDb),
        APP_ENV: 'test',
        GOOGLE_AUTH_TEST_PROFILE: JSON.stringify(profile),
      }
    );
    const state = new URL(startRes.headers.get('location')!).searchParams.get('state');

    const missingCookieRes = await app.request(
      `/api/auth/google/callback?state=${state}&code=test-code`,
      {},
      {
        DB: asD1(testDb),
        APP_ENV: 'test',
        GOOGLE_AUTH_TEST_PROFILE: JSON.stringify(profile),
      }
    );
    expect(missingCookieRes.status).toBe(403);

    const mismatchedCookieRes = await app.request(
      `/api/auth/google/callback?state=${state}&code=test-code`,
      { headers: { cookie: 'oauth_state=wrong-state' } },
      {
        DB: asD1(testDb),
        APP_ENV: 'test',
        GOOGLE_AUTH_TEST_PROFILE: JSON.stringify(profile),
      }
    );
    expect(mismatchedCookieRes.status).toBe(403);
  });

  test('Google callback creates a user and session for a verified Google profile', async () => {
    const profile = {
      sub: 'google_new_user',
      email: 'new.google@example.com',
      email_verified: true,
      name: 'New Google User',
      picture: 'https://example.com/avatar.png',
    };

    const startRes = await app.request(
      '/api/auth/google/start?redirect_to=/workspace',
      {},
      {
        DB: asD1(testDb),
        APP_ENV: 'test',
        GOOGLE_AUTH_TEST_PROFILE: JSON.stringify(profile),
      }
    );
    const state = new URL(startRes.headers.get('location')!).searchParams.get('state');
    const oauthCookie = `oauth_state=${getCookieValue(startRes.headers.get('set-cookie'), 'oauth_state')}`;

    const res = await app.request(
      `/api/auth/google/callback?state=${state}&code=test-code`,
      { headers: { cookie: oauthCookie } },
      {
        DB: asD1(testDb),
        APP_ENV: 'test',
        GOOGLE_AUTH_TEST_PROFILE: JSON.stringify(profile),
      }
    );
    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toBe('/workspace');
    const setCookie = res.headers.get('set-cookie');
    const sessionToken = getCookieValue(setCookie, 'session_token');
    expect(sessionToken).toBeTruthy();

    const sessionRes = await app.request(
      '/api/session',
      { headers: { cookie: `session_token=${sessionToken}` } },
      testEnv(testDb)
    );
    const sessionBody = (await sessionRes.json()) as ApiUserData;
    expect(sessionBody.data.email).toBe('new.google@example.com');
    expect(sessionBody.data.display_name).toBe('New Google User');
    expect(sessionBody.data.avatar_url).toBe('https://example.com/avatar.png');
  });

  test('Google callback links an existing email account and refuses overwriting a different google_sub', async () => {
    const profile = {
      sub: 'google_existing_seller',
      email: 'seller@example.com',
      email_verified: true,
      name: 'Seller From Google',
    };

    const startRes = await app.request(
      '/api/auth/google/start',
      {},
      {
        DB: asD1(testDb),
        APP_ENV: 'test',
        GOOGLE_AUTH_TEST_PROFILE: JSON.stringify(profile),
      }
    );
    const state = new URL(startRes.headers.get('location')!).searchParams.get('state');
    const oauthCookie = `oauth_state=${getCookieValue(startRes.headers.get('set-cookie'), 'oauth_state')}`;

    const res = await app.request(
      `/api/auth/google/callback?state=${state}&code=test-code`,
      { headers: { cookie: oauthCookie } },
      {
        DB: asD1(testDb),
        APP_ENV: 'test',
        GOOGLE_AUTH_TEST_PROFILE: JSON.stringify(profile),
      }
    );
    expect(res.status).toBe(302);

    const seller = await testDb
      .prepare('SELECT id, google_sub, display_name FROM users WHERE email = ?')
      .bind('seller@example.com')
      .first<{ id: string; google_sub: string; display_name: string }>();
    expect(seller).toEqual({
      id: 'user_seller',
      google_sub: 'google_existing_seller',
      display_name: 'Seller From Google',
    });

    const userCount = await testDb
      .prepare('SELECT COUNT(*) AS count FROM users')
      .first<{ count: number }>();
    expect(userCount?.count).toBe(3);

    // A different google_sub claiming the same email must be rejected without overwriting google_sub.
    const hijackProfile = {
      sub: 'google_different_sub',
      email: 'seller@example.com',
      email_verified: true,
      name: 'Hijack Attempt',
    };
    const hijackStart = await app.request(
      '/api/auth/google/start',
      {},
      {
        DB: asD1(testDb),
        APP_ENV: 'test',
        GOOGLE_AUTH_TEST_PROFILE: JSON.stringify(hijackProfile),
      }
    );
    const hijackState = new URL(hijackStart.headers.get('location')!).searchParams.get('state');
    const hijackCookie = `oauth_state=${getCookieValue(hijackStart.headers.get('set-cookie'), 'oauth_state')}`;
    const hijackRes = await app.request(
      `/api/auth/google/callback?state=${hijackState}&code=test-code`,
      { headers: { cookie: hijackCookie } },
      {
        DB: asD1(testDb),
        APP_ENV: 'test',
        GOOGLE_AUTH_TEST_PROFILE: JSON.stringify(hijackProfile),
      }
    );
    expect(hijackRes.status).toBe(403);

    const unchanged = await testDb
      .prepare('SELECT google_sub FROM users WHERE id = ?')
      .bind('user_seller')
      .first<{ google_sub: string }>();
    expect(unchanged?.google_sub).toBe('google_existing_seller');
  });
});

describe('POST /api/auth/logout', () => {
  let testDb: TestD1Database;

  beforeEach(async () => {
    testDb = await setupTestDb();
  });

  afterEach(() => {
    testDb.close();
  });

  test('clears the session cookie', async () => {
    // Login first
    const loginRes = await app.request(
      '/api/dev/login',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: 'user_seller' }),
      },
      testEnv(testDb)
    );
    const setCookie = loginRes.headers.get('set-cookie')!;

    // Verify session works
    const meRes1 = await app.request(
      '/api/me',
      { headers: { cookie: setCookie } },
      testEnv(testDb)
    );
    expect(meRes1.status).toBe(200);

    // Logout
    const logoutRes = await app.request(
      '/api/auth/logout',
      {
        method: 'POST',
        headers: { cookie: setCookie },
      },
      testEnv(testDb)
    );
    expect(logoutRes.status).toBe(200);
    const logoutBody = (await logoutRes.json()) as ApiBoolData;
    expect(logoutBody.data).toBe(true);

    const logoutSetCookie = logoutRes.headers.get('set-cookie');
    expect(logoutSetCookie).toBeTruthy();
    expect(logoutSetCookie).toContain('session_token=');
    expect(logoutSetCookie).toContain('Max-Age=0');

    // Verify session no longer works
    const meRes2 = await app.request(
      '/api/me',
      { headers: { cookie: setCookie } },
      testEnv(testDb)
    );
    expect(meRes2.status).toBe(401);
  });
});

describe('Protected route sample', () => {
  let testDb: TestD1Database;

  beforeEach(async () => {
    testDb = await setupTestDb();
  });

  afterEach(() => {
    testDb.close();
  });

  test('rejects missing auth', async () => {
    const res = await app.request('/api/protected-test', {}, testEnv(testDb));
    expect(res.status).toBe(401);
    const body = (await res.json()) as ApiError;
    expect(body.error.code).toBe('UNAUTHENTICATED');
  });

  test('does not expose sample protected route outside local and test environments', async () => {
    const res = await app.request(
      '/api/protected-test',
      {},
      { DB: asD1(testDb), APP_ENV: 'production' }
    );
    expect(res.status).toBe(404);
  });

  test('allows authenticated access', async () => {
    const loginRes = await app.request(
      '/api/dev/login',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: 'user_buyer' }),
      },
      testEnv(testDb)
    );
    const setCookie = loginRes.headers.get('set-cookie')!;

    const res = await app.request(
      '/api/protected-test',
      { headers: { cookie: setCookie } },
      testEnv(testDb)
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as ApiProtectedData;
    expect(body.data.user.id).toBe('user_buyer');
  });
});

describe('user_id from request body is not trusted on protected endpoints', () => {
  let testDb: TestD1Database;

  beforeEach(async () => {
    testDb = await setupTestDb();
  });

  afterEach(() => {
    testDb.close();
  });

  test('protected route uses session user, not body user_id', async () => {
    // Log in as user_buyer
    const loginRes = await app.request(
      '/api/dev/login',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: 'user_buyer' }),
      },
      testEnv(testDb)
    );
    const setCookie = loginRes.headers.get('set-cookie')!;

    // Call protected route with a different user_id in the body (should be ignored)
    const res = await app.request(
      '/api/protected-test',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          cookie: setCookie,
        },
        body: JSON.stringify({ user_id: 'user_seller' }),
      },
      testEnv(testDb)
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as ApiProtectedData;
    // The returned user should be from the session (user_buyer), not the body
    expect(body.data.user.id).toBe('user_buyer');
  });
});
