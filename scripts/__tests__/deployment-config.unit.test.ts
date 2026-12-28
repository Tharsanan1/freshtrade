import { describe, expect, test } from 'vitest';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  REQUIRED_PRODUCTION_CONFIG,
  findMissingProductionConfig,
} from '../check-production-config.mjs';

describe('production deployment configuration', () => {
  test('defines every Cloudflare, Google OAuth, and smoke-test value', () => {
    expect(REQUIRED_PRODUCTION_CONFIG).toEqual([
      'CLOUDFLARE_API_TOKEN',
      'CLOUDFLARE_ACCOUNT_ID',
      'CLOUDFLARE_D1_DATABASE_ID',
      'CLOUDFLARE_PAGES_PROJECT_NAME',
      'CLOUDFLARE_WORKER_NAME',
      'GOOGLE_CLIENT_ID',
      'GOOGLE_CLIENT_SECRET',
      'GOOGLE_REDIRECT_URI',
      'PRODUCTION_BASE_URL',
    ]);
  });

  test('reports all absent and false presence flags in contract order', () => {
    expect(
      findMissingProductionConfig({
        HAS_CLOUDFLARE_API_TOKEN: 'true',
        HAS_CLOUDFLARE_ACCOUNT_ID: 'false',
        HAS_GOOGLE_CLIENT_ID: 'true',
      })
    ).toEqual([
      'CLOUDFLARE_ACCOUNT_ID',
      'CLOUDFLARE_D1_DATABASE_ID',
      'CLOUDFLARE_PAGES_PROJECT_NAME',
      'CLOUDFLARE_WORKER_NAME',
      'GOOGLE_CLIENT_SECRET',
      'GOOGLE_REDIRECT_URI',
      'PRODUCTION_BASE_URL',
    ]);
  });

  test('accepts a complete production configuration', () => {
    const env = Object.fromEntries(
      REQUIRED_PRODUCTION_CONFIG.map((name) => [`HAS_${name}`, 'true'])
    );
    expect(findMissingProductionConfig(env)).toEqual([]);
  });

  test('exits unsuccessfully and reports every missing value when run directly', () => {
    const scriptPath = fileURLToPath(new URL('../check-production-config.mjs', import.meta.url));
    const result = spawnSync(process.execPath, [scriptPath], {
      encoding: 'utf8',
      env: {},
    });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain('Production deployment is not configured');
    for (const name of REQUIRED_PRODUCTION_CONFIG) expect(result.stderr).toContain(`- ${name}`);
  });

  test('write-production-wrangler disables workers.dev on the production Worker', async () => {
    const { readFileSync } = await import('node:fs');
    const scriptPath = fileURLToPath(new URL('../write-production-wrangler.mjs', import.meta.url));
    const script = readFileSync(scriptPath, 'utf8');
    expect(script).toContain('workers_dev = false');
  });
});
