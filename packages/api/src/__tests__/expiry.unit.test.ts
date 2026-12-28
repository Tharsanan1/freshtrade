import { describe, test, expect, beforeEach, afterEach } from 'vitest';
import { createTestDb } from '../test-helpers/d1';
import { applyAllMigrations } from '../test-helpers/migrations';
import { seedTestData } from '../test-helpers/seed';
import { asD1 } from '../test-helpers/env';
import { runExpirySweep } from '../expiry';
import type { TestD1Database } from '../test-helpers/d1';

async function setupTestDb(): Promise<TestD1Database> {
  const testDb = createTestDb();
  applyAllMigrations(testDb);
  await seedTestData(asD1(testDb));
  return testDb;
}

type StatusRow = { status: string };

async function statusOf(db: TestD1Database, table: string, id: string): Promise<string | null> {
  const row = await db
    .prepare(`SELECT status FROM ${table} WHERE id = ?`)
    .bind(id)
    .first<StatusRow>();
  return row?.status ?? null;
}

async function updatedArrayOf(
  db: TestD1Database,
  table: string,
  id: string
): Promise<string | null> {
  const row = await db
    .prepare(`SELECT updated_at FROM ${table} WHERE id = ?`)
    .bind(id)
    .first<{ updated_at: string }>();
  return row?.updated_at ?? null;
}

describe('runExpirySweep', () => {
  let testDb: TestD1Database;

  beforeEach(async () => {
    testDb = await setupTestDb();
  });

  afterEach(() => {
    testDb.close();
  });

  test('expires published sell offer whose available_to is before today (strict inclusive boundary: equal is kept)', async () => {
    // offer_coconut_1: 2026-06-01..2026-06-10, published. today=2026-06-03 -> not stale
    const result = await runExpirySweep(asD1(testDb), '2026-06-03');
    expect(result.sell_offers).toBe(0);
    expect(await statusOf(testDb, 'sell_offers', 'offer_coconut_1')).toBe('published');

    // today=2026-06-11 -> 2026-06-10 < 2026-06-11 stale
    const result2 = await runExpirySweep(asD1(testDb), '2026-06-11');
    expect(result2.sell_offers).toBeGreaterThanOrEqual(1);
    expect(await statusOf(testDb, 'sell_offers', 'offer_coconut_1')).toBe('expired');
  });

  test('strict inclusive boundary: end date equal to today is NOT expired', async () => {
    // offer_coconut_1 ends 2026-06-10; today=2026-06-10 -> not stale (inclusive)
    const before = await updatedArrayOf(testDb, 'sell_offers', 'offer_coconut_1');
    const result = await runExpirySweep(asD1(testDb), '2026-06-10');
    expect(result.sell_offers).toBe(0);
    expect(await statusOf(testDb, 'sell_offers', 'offer_coconut_1')).toBe('published');
    const after = await updatedArrayOf(testDb, 'sell_offers', 'offer_coconut_1');
    expect(after).toBe(before);
  });

  test('expires paused sell offer whose end date is before today', async () => {
    await testDb
      .prepare("UPDATE sell_offers SET status = 'paused' WHERE id = 'offer_coconut_1'")
      .run();
    const result = await runExpirySweep(asD1(testDb), '2026-06-11');
    expect(result.sell_offers).toBeGreaterThanOrEqual(1);
    expect(await statusOf(testDb, 'sell_offers', 'offer_coconut_1')).toBe('expired');
  });

  test('expires published and paused buy requests whose needed_to is before today', async () => {
    // request_coconut_1: 2026-06-02..2026-06-05 published; request_coconut_2: 2026-06-01..2026-06-10 published
    await testDb
      .prepare("UPDATE buy_requests SET status = 'paused' WHERE id = 'request_coconut_1'")
      .run();
    const result = await runExpirySweep(asD1(testDb), '2026-06-11');
    expect(result.buy_requests).toBeGreaterThanOrEqual(2);
    expect(await statusOf(testDb, 'buy_requests', 'request_coconut_1')).toBe('expired');
    expect(await statusOf(testDb, 'buy_requests', 'request_coconut_2')).toBe('expired');
  });

  test('expires published and paused transport services whose active_to is before today', async () => {
    // transport_galle_colombo: 2026-01-01..2026-12-31 published -> not stale at 2026-06-11
    const notStale = await runExpirySweep(asD1(testDb), '2026-06-11');
    expect(notStale.transport_services).toBe(0);

    // Make a stale transport service
    await testDb
      .prepare(
        "UPDATE transport_services SET active_to = '2026-06-02' WHERE id = 'transport_galle_colombo'"
      )
      .run();
    const result = await runExpirySweep(asD1(testDb), '2026-06-03');
    expect(result.transport_services).toBe(1);
    expect(await statusOf(testDb, 'transport_services', 'transport_galle_colombo')).toBe('expired');
  });

  test('does not touch draft, fulfilled, cancelled, or deleted rows', async () => {
    await testDb
      .prepare("UPDATE sell_offers SET status = 'draft' WHERE id = 'offer_coconut_1'")
      .run();
    await testDb
      .prepare("UPDATE buy_requests SET status = 'fulfilled' WHERE id = 'request_coconut_1'")
      .run();
    const result = await runExpirySweep(asD1(testDb), '2026-06-11');
    // Other published stale rows may expire; the protected rows must not.
    expect(await statusOf(testDb, 'sell_offers', 'offer_coconut_1')).toBe('draft');
    expect(await statusOf(testDb, 'buy_requests', 'request_coconut_1')).toBe('fulfilled');
    // The sweep should have skipped at least these two: count is less than the
    // total of stale published+paused rows that would otherwise include them.
    expect(result.sell_offers).toBeLessThanOrEqual(2); // offer_coconut_2 + offer_rice_1
  });

  test('is idempotent: running twice does not double-count or change rows already expired', async () => {
    const first = await runExpirySweep(asD1(testDb), '2026-06-11');
    const firstUpdated = await updatedArrayOf(testDb, 'sell_offers', 'offer_coconut_1');

    const second = await runExpirySweep(asD1(testDb), '2026-06-11');
    const secondUpdated = await updatedArrayOf(testDb, 'sell_offers', 'offer_coconut_1');

    expect(second.sell_offers).toBe(0);
    expect(second.buy_requests).toBe(0);
    expect(second.transport_services).toBe(0);
    // updated_at should not change on the second no-op sweep for already-expired rows
    expect(secondUpdated).toBe(firstUpdated);
    expect(first.sell_offers).toBeGreaterThanOrEqual(1);
  });

  test('updates updated_at when a row is expired', async () => {
    const before = await updatedArrayOf(testDb, 'sell_offers', 'offer_coconut_1');
    await runExpirySweep(asD1(testDb), '2026-06-11');
    const after = await updatedArrayOf(testDb, 'sell_offers', 'offer_coconut_1');
    expect(after).not.toBe(before);
  });

  test('rolls back every listing table when one expiry update fails', async () => {
    await testDb
      .prepare(
        "UPDATE transport_services SET active_to = '2026-06-10' WHERE id = 'transport_galle_colombo'"
      )
      .run();
    await testDb.exec(`
      CREATE TRIGGER reject_transport_expiry
      BEFORE UPDATE OF status ON transport_services
      WHEN NEW.status = 'expired'
      BEGIN
        SELECT RAISE(ABORT, 'forced expiry failure');
      END;
    `);

    await expect(runExpirySweep(asD1(testDb), '2026-06-11')).rejects.toThrow(
      'forced expiry failure'
    );

    expect(await statusOf(testDb, 'sell_offers', 'offer_coconut_1')).toBe('published');
    expect(await statusOf(testDb, 'buy_requests', 'request_coconut_1')).toBe('published');
    expect(await statusOf(testDb, 'transport_services', 'transport_galle_colombo')).toBe(
      'published'
    );
  });
});
