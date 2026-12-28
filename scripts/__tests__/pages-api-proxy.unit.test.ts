import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, test, vi } from 'vitest';
import { onRequest } from '../../functions/api/[[path]]';

const root = resolve(__dirname, '../..');

describe('Cloudflare Pages API proxy function', () => {
  test('forwards /api/* requests to env.API and preserves redirects and Set-Cookie headers', async () => {
    const request = new Request(
      'https://freshtrade.pages.dev/api/auth/google/start?redirect_to=%2F',
      {
        method: 'GET',
        redirect: 'manual',
      }
    );
    const upstreamHeaders = new Headers({
      location: 'https://accounts.google.com/o/oauth2/v2/auth?client_id=abc',
    });
    upstreamHeaders.append('set-cookie', 'session_token=tok123; Path=/; HttpOnly; Secure');
    const upstreamResponse = new Response(null, { status: 302, headers: upstreamHeaders });
    const fetchSpy = vi.fn().mockResolvedValue(upstreamResponse);

    const response = await onRequest({
      request,
      env: { API: { fetch: fetchSpy } },
    });

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy).toHaveBeenCalledWith(request);
    expect(response.status).toBe(302);
    expect(response.headers.get('location')).toBe(
      'https://accounts.google.com/o/oauth2/v2/auth?client_id=abc'
    );
    expect(response.headers.get('set-cookie')).toContain('session_token=tok123');
  });

  test('returns 503 JSON error when API service binding is missing', async () => {
    const request = new Request('https://freshtrade.pages.dev/api/health');

    const response = await onRequest({ request, env: {} });

    expect(response.status).toBe(503);
    expect(response.headers.get('content-type')).toContain('application/json');
    await expect(response.json()).resolves.toEqual({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'API service binding is not configured',
      },
    });
  });

  test('root wrangler.toml binds API service to freesandhai-api for Pages output', () => {
    const wranglerToml = readFileSync(resolve(root, 'wrangler.toml'), 'utf-8');
    expect(wranglerToml).toContain('pages_build_output_dir = "packages/web/dist"');
    expect(wranglerToml).toContain('[[services]]');
    expect(wranglerToml).toContain('binding = "API"');
    expect(wranglerToml).toContain('service = "freesandhai-api"');
  });
});
