import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import type { Context } from 'hono';
import type { Env, SessionUser } from '../index';
import { createSession, setSessionCookie } from './session';
import { isDevEnv } from './dev-login';

const GOOGLE_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GOOGLE_USERINFO_URL = 'https://openidconnect.googleapis.com/v1/userinfo';
const OAUTH_STATE_TTL_MINUTES = 10;
const OAUTH_STATE_COOKIE_NAME = 'oauth_state';
const OAUTH_STATE_COOKIE_PATH = '/api/auth/google/callback';
const DUMMY_ORIGIN = 'https://freshtrade.invalid';

class AccountLinkConflictError extends Error {
  constructor() {
    super('This email is already linked to a different Google account');
    this.name = 'AccountLinkConflictError';
  }
}

type GoogleProfile = {
  sub: string;
  email: string;
  email_verified?: boolean;
  name?: string;
  picture?: string;
};

type OAuthState = {
  state: string;
  code_verifier: string;
  redirect_to: string | null;
};

function base64Url(bytes: Uint8Array): string {
  const binary = Array.from(bytes, (b) => String.fromCharCode(b)).join('');
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function randomToken(bytes = 32): string {
  const array = new Uint8Array(bytes);
  crypto.getRandomValues(array);
  return base64Url(array);
}

async function sha256Base64Url(value: string): Promise<string> {
  const data = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return base64Url(new Uint8Array(digest));
}

function getGoogleRedirectUri(c: Context<Env>): string {
  if (c.env.GOOGLE_REDIRECT_URI) return c.env.GOOGLE_REDIRECT_URI;
  return new URL('/api/auth/google/callback', c.req.url).toString();
}

function isGoogleAuthConfigured(c: Context<Env>): boolean {
  if (isDevEnv(c.env.APP_ENV) && c.env.GOOGLE_AUTH_TEST_PROFILE) return true;
  return Boolean(c.env.GOOGLE_CLIENT_ID && c.env.GOOGLE_CLIENT_SECRET);
}

function safeRedirectTo(value: string | undefined): string {
  if (
    !value ||
    !value.startsWith('/') ||
    value.startsWith('//') ||
    value.includes('\\') ||
    // eslint-disable-next-line no-control-regex
    /[\u0000-\u001f\u007f]/.test(value)
  ) {
    return '/';
  }
  try {
    const parsed = new URL(value, DUMMY_ORIGIN);
    if (parsed.origin !== DUMMY_ORIGIN) return '/';
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return '/';
  }
}

export function getAuthConfig(c: Context<Env>) {
  return c.json({
    data: {
      google_enabled: isGoogleAuthConfigured(c),
      dev_auth_enabled: isDevEnv(c.env.APP_ENV),
    },
  });
}

export async function handleGoogleStart(c: Context<Env>): Promise<Response> {
  if (!isGoogleAuthConfigured(c)) {
    return c.json(
      { error: { code: 'INTERNAL_ERROR', message: 'Google sign-in is not configured' } },
      503
    );
  }

  const state = randomToken();
  const codeVerifier = randomToken(48);
  const codeChallenge = await sha256Base64Url(codeVerifier);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + OAUTH_STATE_TTL_MINUTES * 60 * 1000).toISOString();
  const redirectTo = safeRedirectTo(c.req.query('redirect_to'));

  await c.env.DB.prepare(`DELETE FROM oauth_states WHERE expires_at <= ?`)
    .bind(now.toISOString())
    .run();

  await c.env.DB.prepare(
    `INSERT INTO oauth_states (state, provider, code_verifier, redirect_to, expires_at, created_at)
     VALUES (?, 'google', ?, ?, ?, ?)`
  )
    .bind(state, codeVerifier, redirectTo, expiresAt, now.toISOString())
    .run();

  setCookie(c, OAUTH_STATE_COOKIE_NAME, state, {
    httpOnly: true,
    secure: true,
    sameSite: 'Lax',
    maxAge: OAUTH_STATE_TTL_MINUTES * 60,
    path: OAUTH_STATE_COOKIE_PATH,
  });

  const url = new URL(GOOGLE_AUTH_URL);
  url.searchParams.set('client_id', c.env.GOOGLE_CLIENT_ID ?? 'test-google-client');
  url.searchParams.set('redirect_uri', getGoogleRedirectUri(c));
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', 'openid email profile');
  url.searchParams.set('state', state);
  url.searchParams.set('code_challenge', codeChallenge);
  url.searchParams.set('code_challenge_method', 'S256');
  url.searchParams.set('prompt', 'select_account');

  return c.redirect(url.toString(), 302);
}

async function takeOAuthState(db: D1Database, state: string): Promise<OAuthState | null> {
  return db
    .prepare(
      `DELETE FROM oauth_states
       WHERE state = ? AND provider = 'google' AND expires_at > ?
       RETURNING state, code_verifier, redirect_to`
    )
    .bind(state, new Date().toISOString())
    .first<OAuthState>();
}

async function fetchGoogleProfile(c: Context<Env>, code: string, state: OAuthState) {
  if (isDevEnv(c.env.APP_ENV) && c.env.GOOGLE_AUTH_TEST_PROFILE) {
    return JSON.parse(c.env.GOOGLE_AUTH_TEST_PROFILE) as GoogleProfile;
  }

  const tokenRes = await fetch(GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: c.env.GOOGLE_CLIENT_ID ?? '',
      client_secret: c.env.GOOGLE_CLIENT_SECRET ?? '',
      code,
      code_verifier: state.code_verifier,
      grant_type: 'authorization_code',
      redirect_uri: getGoogleRedirectUri(c),
    }),
  });

  if (!tokenRes.ok) {
    throw new Error(`Google token exchange failed with HTTP ${tokenRes.status}`);
  }

  const tokenBody = (await tokenRes.json()) as { access_token?: string };
  if (!tokenBody.access_token) {
    throw new Error('Google token exchange did not return an access token');
  }

  const profileRes = await fetch(GOOGLE_USERINFO_URL, {
    headers: { Authorization: `Bearer ${tokenBody.access_token}` },
  });

  if (!profileRes.ok) {
    throw new Error(`Google profile fetch failed with HTTP ${profileRes.status}`);
  }

  return (await profileRes.json()) as GoogleProfile;
}

function validateGoogleProfile(profile: GoogleProfile): string | null {
  if (!profile.sub) return 'Google profile is missing subject';
  if (!profile.email) return 'Google profile is missing email';
  if (profile.email_verified !== true) return 'Google email is not verified';
  return null;
}

async function upsertGoogleUser(db: D1Database, profile: GoogleProfile): Promise<SessionUser> {
  const now = new Date().toISOString();
  const existingBySub = await db
    .prepare(
      `SELECT id, email, display_name, avatar_url, preferred_language
       FROM users
       WHERE google_sub = ?`
    )
    .bind(profile.sub)
    .first<SessionUser>();

  const displayName = profile.name?.trim() || profile.email;
  const avatarUrl = profile.picture ?? null;

  if (existingBySub) {
    await db
      .prepare(
        `UPDATE users
         SET email = ?, display_name = ?, avatar_url = ?, updated_at = ?, last_login_at = ?
         WHERE id = ?`
      )
      .bind(profile.email, displayName, avatarUrl, now, now, existingBySub.id)
      .run();
    return {
      ...existingBySub,
      email: profile.email,
      display_name: displayName,
      avatar_url: avatarUrl,
    };
  }

  const existingByEmail = await db
    .prepare(
      `SELECT id, google_sub, email, display_name, avatar_url, preferred_language
       FROM users
       WHERE email = ?`
    )
    .bind(profile.email)
    .first<SessionUser & { google_sub: string | null }>();

  if (existingByEmail) {
    if (existingByEmail.google_sub && existingByEmail.google_sub !== profile.sub) {
      throw new AccountLinkConflictError();
    }

    const updated = await db
      .prepare(
        `UPDATE users
         SET google_sub = ?, display_name = ?, avatar_url = ?, updated_at = ?, last_login_at = ?
         WHERE id = ? AND google_sub IS NULL`
      )
      .bind(profile.sub, displayName, avatarUrl, now, now, existingByEmail.id)
      .run();

    if ((updated.meta?.changes ?? 0) === 0) {
      throw new AccountLinkConflictError();
    }

    return {
      id: existingByEmail.id,
      email: existingByEmail.email,
      display_name: displayName,
      avatar_url: avatarUrl,
      preferred_language: existingByEmail.preferred_language,
    };
  }

  const id = `user_${randomToken(18)}`;
  await db
    .prepare(
      `INSERT INTO users
       (id, google_sub, email, display_name, avatar_url, preferred_language, created_at, updated_at, last_login_at)
       VALUES (?, ?, ?, ?, ?, 'en', ?, ?, ?)`
    )
    .bind(id, profile.sub, profile.email, displayName, avatarUrl, now, now, now)
    .run();

  return {
    id,
    email: profile.email,
    display_name: displayName,
    avatar_url: avatarUrl,
    preferred_language: 'en',
  };
}

export async function handleGoogleCallback(c: Context<Env>): Promise<Response> {
  const cookieState = getCookie(c, OAUTH_STATE_COOKIE_NAME);
  deleteCookie(c, OAUTH_STATE_COOKIE_NAME, {
    path: OAUTH_STATE_COOKIE_PATH,
    httpOnly: true,
    secure: true,
    sameSite: 'Lax',
  });

  const stateValue = c.req.query('state');
  const code = c.req.query('code');

  if (!stateValue || !code) {
    return c.json(
      { error: { code: 'VALIDATION_ERROR', message: 'Google callback requires state and code' } },
      400
    );
  }

  if (!cookieState || cookieState !== stateValue) {
    return c.json(
      { error: { code: 'FORBIDDEN', message: 'Google sign-in state is invalid' } },
      403
    );
  }

  const state = await takeOAuthState(c.env.DB, stateValue);
  if (!state) {
    return c.json(
      { error: { code: 'FORBIDDEN', message: 'Google sign-in state is invalid' } },
      403
    );
  }

  try {
    const profile = await fetchGoogleProfile(c, code, state);
    const profileError = validateGoogleProfile(profile);
    if (profileError) {
      return c.json({ error: { code: 'FORBIDDEN', message: profileError } }, 403);
    }

    const user = await upsertGoogleUser(c.env.DB, profile);
    const session = await createSession(c.env.DB, user.id);
    setSessionCookie(c, session.token, session.expiresAt);

    return c.redirect(state.redirect_to ?? '/', 302);
  } catch (err) {
    if (err instanceof AccountLinkConflictError) {
      return c.json({ error: { code: 'FORBIDDEN', message: err.message } }, 403);
    }
    console.error(err);
    return c.json({ error: { code: 'INTERNAL_ERROR', message: 'Google sign-in failed' } }, 502);
  }
}
