import type { MiddlewareHandler } from 'hono';
import type { Env } from '../index';
import { getSessionToken, validateSession } from './session';

export const authMiddleware: MiddlewareHandler<Env> = async (c, next) => {
  const token = getSessionToken(c);
  if (token) {
    const user = await validateSession(c.env.DB, token);
    if (user) {
      c.set('user', user);
    }
  }
  await next();
};

export const requireAuth: MiddlewareHandler<Env> = async (c, next) => {
  const user = c.get('user');
  if (!user) {
    return c.json({ error: { code: 'UNAUTHENTICATED', message: 'Authentication required' } }, 401);
  }
  await next();
};
