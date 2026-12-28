import { afterEach, describe, expect, test, vi } from 'vitest';
import { ApiClientError, deleteSellerOffer, searchMarketplace } from './api';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('API failure messages', () => {
  test.each([
    [401, 'Sign in to continue.'],
    [403, 'You do not have permission to do that.'],
    [404, 'This item is no longer available. Refresh and try again.'],
    [409, 'This item changed. Refresh and try again.'],
    [429, 'Too many requests. Wait a moment and try again.'],
    [503, 'FreshTrade is temporarily unavailable. Try again.'],
    [418, 'The request could not be completed. Try again.'],
  ])('provides recovery guidance for an unstructured HTTP %i response', (status, message) => {
    const error = new ApiClientError({ error: { code: 'UNSTRUCTURED', message: '' } }, status);

    expect(error.message).toBe(message);
  });

  test('preserves specific structured guidance from the API', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            error: {
              code: 'INVALID_STATUS',
              message: 'Only paused offers can be resumed. Renew expired offers instead.',
            },
          }),
          { status: 409, headers: { 'content-type': 'application/json' } }
        )
      )
    );

    await expect(searchMarketplace({})).rejects.toMatchObject({
      message: 'Only paused offers can be resumed. Renew expired offers instead.',
      status: 409,
    });
  });

  test('replaces structured infrastructure diagnostics with recovery guidance', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            error: {
              code: 'UPSTREAM_ERROR',
              message: 'D1_ERROR: database connection failed in iad',
            },
          }),
          { status: 502, headers: { 'content-type': 'application/json' } }
        )
      )
    );

    await expect(searchMarketplace({})).rejects.toMatchObject({
      message: 'FreshTrade is temporarily unavailable. Try again.',
      status: 502,
    });
  });

  test('replaces an unstructured server response with actionable language', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response('<h1>upstream failure</h1>', {
          status: 500,
          headers: { 'content-type': 'text/html' },
        })
      )
    );

    try {
      await searchMarketplace({});
      throw new Error('Expected the marketplace request to fail');
    } catch (error) {
      expect(error).toBeInstanceOf(ApiClientError);
      expect(error).toMatchObject({
        message: 'FreshTrade is temporarily unavailable. Try again.',
        status: 500,
      });
      expect((error as Error).message).not.toMatch(/HTTP|500|upstream/i);
    }
  });

  test('replaces browser network details with a recovery instruction', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));

    await expect(searchMarketplace({})).rejects.toThrow(
      'Connection lost. Check your connection and try again.'
    );
  });

  test('rejects an HTTP 200 HTML fallback with a structured 502 ApiClientError', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response('<!doctype html><div id="root"></div>', {
          status: 200,
          headers: { 'content-type': 'text/html' },
        })
      )
    );

    await expect(searchMarketplace({})).rejects.toMatchObject({
      name: 'Error',
      status: 502,
      message: 'FreshTrade is temporarily unavailable. Try again.',
    });
  });

  test('returns undefined for HTTP 204 No Content responses', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 204 })));

    await expect(deleteSellerOffer('offer-1')).resolves.toBeUndefined();
  });
});
