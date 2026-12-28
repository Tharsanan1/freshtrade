import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import type { Context } from 'hono';
import type { Env, SessionUser } from '../index';

const SESSION_COOKIE_NAME = 'session_token';
const SESSION_EXPIRY_DAYS = 7;

export function generateSessionToken(): string {
  const array = new Uint8Array(32);
  crypto.getRandomValues(array);
  // base64url encode
  const binary = Array.from(array, (b) => String.fromCharCode(b)).join('');
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function hashToken(token: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(token);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function createSession(
  db: D1Database,
  userId: string
): Promise<{ token: string; expiresAt: string }> {
  const token = generateSessionToken();
  const tokenHash = await hashToken(token);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_EXPIRY_DAYS * 24 * 60 * 60 * 1000);
  const expiresAtIso = expiresAt.toISOString();
  const nowIso = now.toISOString();

  await db
    .prepare(
      `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at, last_seen_at) VALUES (?, ?, ?, ?, ?, ?)`
    )
    .bind(generateSessionToken(), userId, tokenHash, expiresAtIso, nowIso, nowIso)
    .run();

  return { token, expiresAt: expiresAtIso };
}

export async function validateSession(db: D1Database, token: string): Promise<SessionUser | null> {
  const tokenHash = await hashToken(token);
  const nowIso = new Date().toISOString();

  const session = await db
    .prepare(
      `SELECT s.user_id, u.email, u.display_name, u.avatar_url, u.preferred_language
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ? AND s.expires_at > ?`
    )
    .bind(tokenHash, nowIso)
    .first<{
      user_id: string;
      email: string;
      display_name: string;
      avatar_url: string | null;
      preferred_language: string;
    }>();

  if (!session) return null;

  return {
    id: session.user_id,
    email: session.email,
    display_name: session.display_name,
    avatar_url: session.avatar_url,
    preferred_language: session.preferred_language,
  };
}

export async function deleteSession(db: D1Database, token: string): Promise<void> {
  const tokenHash = await hashToken(token);
  await db.prepare(`DELETE FROM sessions WHERE token_hash = ?`).bind(tokenHash).run();
}

export function getSessionToken(c: Context<Env>): string | undefined {
  return getCookie(c, SESSION_COOKIE_NAME);
}

export function setSessionCookie(c: Context<Env>, token: string, expiresAt: string): void {
  const maxAge = Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000);
  setCookie(c, SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: true,
    sameSite: 'Lax',
    maxAge: maxAge > 0 ? maxAge : SESSION_EXPIRY_DAYS * 24 * 60 * 60,
    path: '/',
  });
}

export function clearSessionCookie(c: Context<Env>): void {
  deleteCookie(c, SESSION_COOKIE_NAME, {
    path: '/',
    httpOnly: true,
    secure: true,
    sameSite: 'Lax',
  });
}
