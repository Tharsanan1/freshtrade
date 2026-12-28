import type { Context } from 'hono';
import type { Env } from '../index';
import { createSession, setSessionCookie } from './session';

export function isDevEnv(appEnv: string | undefined): boolean {
  return appEnv === 'local' || appEnv === 'test';
}

export async function handleDevLogin(c: Context<Env>): Promise<Response> {
  const appEnv = c.env.APP_ENV;
  if (!isDevEnv(appEnv)) {
    return c.json({ error: { code: 'FORBIDDEN', message: 'Dev login is disabled' } }, 403);
  }

  const body = await c.req.json<{ user_id?: string }>();
  const userId = body?.user_id;

  if (!userId) {
    return c.json({ error: { code: 'VALIDATION_ERROR', message: 'user_id is required' } }, 400);
  }

  const user = await c.env.DB.prepare(
    `SELECT id, email, display_name, avatar_url, preferred_language FROM users WHERE id = ?`
  )
    .bind(userId)
    .first<{
      id: string;
      email: string;
      display_name: string;
      avatar_url: string | null;
      preferred_language: string;
    }>();

  if (!user) {
    return c.json({ error: { code: 'NOT_FOUND', message: 'User not found' } }, 404);
  }

  const { token, expiresAt } = await createSession(c.env.DB, user.id);
  setSessionCookie(c, token, expiresAt);

  return c.json({
    data: {
      id: user.id,
      email: user.email,
      display_name: user.display_name,
      avatar_url: user.avatar_url,
      preferred_language: user.preferred_language,
    },
  });
}
