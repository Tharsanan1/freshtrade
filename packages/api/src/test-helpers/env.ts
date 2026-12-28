import type { TestD1Database } from './d1';

export const TEST_CURRENT_DATE = '2026-06-03';

export function asD1(db: TestD1Database): D1Database {
  return db as unknown as D1Database;
}

export function testEnv(db: TestD1Database): {
  DB: D1Database;
  APP_ENV: string;
  TEST_CURRENT_DATE: string;
} {
  return { DB: asD1(db), APP_ENV: 'test', TEST_CURRENT_DATE };
}
