import { getCurrentDate } from './time';

export type ExpirySweepCounts = {
  sell_offers: number;
  buy_requests: number;
  transport_services: number;
};

export async function runExpirySweep(
  db: Pick<D1Database, 'prepare' | 'batch'>,
  currentDate: string
): Promise<ExpirySweepCounts> {
  const nowIso = new Date().toISOString();

  const [sellResult, buyResult, transportResult] = await db.batch([
    db
      .prepare(
        `UPDATE sell_offers
       SET status = 'expired', updated_at = ?
       WHERE status IN ('published', 'paused') AND available_to < ?`
      )
      .bind(nowIso, currentDate),
    db
      .prepare(
        `UPDATE buy_requests
       SET status = 'expired', updated_at = ?
       WHERE status IN ('published', 'paused') AND needed_to < ?`
      )
      .bind(nowIso, currentDate),
    db
      .prepare(
        `UPDATE transport_services
       SET status = 'expired', updated_at = ?
       WHERE status IN ('published', 'paused') AND active_to < ?`
      )
      .bind(nowIso, currentDate),
  ]);

  return {
    sell_offers: sellResult.meta?.changes ?? 0,
    buy_requests: buyResult.meta?.changes ?? 0,
    transport_services: transportResult.meta?.changes ?? 0,
  };
}

export async function runExpirySweepFromEnv(
  db: Pick<D1Database, 'prepare' | 'batch'>,
  env: { APP_ENV?: string; TEST_CURRENT_DATE?: string }
): Promise<ExpirySweepCounts> {
  return runExpirySweep(db, getCurrentDate(env));
}
