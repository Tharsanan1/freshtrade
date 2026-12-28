import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { app } from '../index';
import { createTestDb, type TestD1Database } from '../test-helpers/d1';
import { asD1 } from '../test-helpers/env';
import { applyAllMigrations } from '../test-helpers/migrations';
import { seedTestData } from '../test-helpers/seed';

function envFor(db: TestD1Database) {
  return {
    DB: asD1(db),
    APP_ENV: 'test',
    TEST_CURRENT_DATE: '2026-05-01',
  };
}

async function loginAs(db: TestD1Database, userId: string): Promise<string> {
  const res = await app.request(
    '/api/dev/login',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ user_id: userId }),
    },
    envFor(db)
  );
  expect(res.status).toBe(200);
  const cookie = res.headers.get('set-cookie');
  if (!cookie) throw new Error('Expected session cookie');
  return cookie.split(';')[0];
}

describe('Trade deals API (/api/deals)', () => {
  let testDb: TestD1Database;

  beforeEach(async () => {
    testDb = createTestDb();
    applyAllMigrations(testDb);
    await seedTestData(asD1(testDb));
  });

  afterEach(() => {
    testDb.close();
  });

  test('completes full 3-way deal lifecycle with role-scoped handoff codes and 50/50 split', async () => {
    const sellerCookie = await loginAs(testDb, 'user_seller');
    const buyerCookie = await loginAs(testDb, 'user_buyer');
    const transporterCookie = await loginAs(testDb, 'user_transporter');

    // Seller proposes 5 King Coconuts at Rs. 100 with Galle->Colombo transport fee Rs. 20 split 50/50.
    const createRes = await app.request(
      '/api/deals',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: sellerCookie },
        body: JSON.stringify({
          sell_offer_id: 'offer_coconut_1',
          buy_request_id: 'request_coconut_2',
          transport_service_id: 'transport_galle_colombo',
          quantity: 5,
          unit_price_lkr_cents: 10000,
          transport_fee_lkr_cents: 2000,
          transport_fee_payer: 'split',
          notes: 'Morning pickup',
        }),
      },
      envFor(testDb)
    );
    expect(createRes.status).toBe(201);
    const createdBody = (await createRes.json()) as {
      data: {
        id: string;
        status: string;
        awaiting_my_confirmation: boolean;
        pickup_code: string | null;
        delivery_code: string | null;
        settlement: {
          seller_net_payout_cents: number;
          buyer_total_due_cents: number;
          transporter_advance_cents: number;
          transporter_settlement_cents: number;
        };
      };
    };
    const dealId = createdBody.data.id;
    expect(createdBody.data.status).toBe('proposed');
    expect(createdBody.data.awaiting_my_confirmation).toBe(false);
    expect(createdBody.data.pickup_code).toBeNull();
    expect(createdBody.data.delivery_code).toBeNull();
    expect(createdBody.data.settlement.seller_net_payout_cents).toBe(49000);
    expect(createdBody.data.settlement.buyer_total_due_cents).toBe(51000);
    expect(createdBody.data.settlement.transporter_advance_cents).toBe(49000);
    expect(createdBody.data.settlement.transporter_settlement_cents).toBe(51000);

    // Duplicate active deal rejected with 409
    const dupRes = await app.request(
      '/api/deals',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: sellerCookie },
        body: JSON.stringify({
          sell_offer_id: 'offer_coconut_1',
          buy_request_id: 'request_coconut_2',
          quantity: 5,
          unit_price_lkr_cents: 10000,
        }),
      },
      envFor(testDb)
    );
    expect(dupRes.status).toBe(409);

    // Buyer confirms -> still proposed waiting for transporter
    const buyerConfirm = await app.request(
      `/api/deals/${dealId}/confirm`,
      { method: 'POST', headers: { Cookie: buyerCookie } },
      envFor(testDb)
    );
    expect(buyerConfirm.status).toBe(200);
    const afterBuyer = (await buyerConfirm.json()) as { data: { status: string } };
    expect(afterBuyer.data.status).toBe('proposed');

    // Transporter confirms -> now confirmed!
    const transConfirm = await app.request(
      `/api/deals/${dealId}/confirm`,
      { method: 'POST', headers: { Cookie: transporterCookie } },
      envFor(testDb)
    );
    expect(transConfirm.status).toBe(200);
    const afterTrans = (await transConfirm.json()) as {
      data: { status: string; pickup_code: string | null; delivery_code: string | null };
    };
    expect(afterTrans.data.status).toBe('confirmed');
    // Transporter NEVER sees pickup/delivery codes.
    expect(afterTrans.data.pickup_code).toBeNull();
    expect(afterTrans.data.delivery_code).toBeNull();

    // Seller sees pickup code (and NOT delivery code)
    const sellerList = await app.request(
      '/api/deals?role=seller',
      { headers: { Cookie: sellerCookie } },
      envFor(testDb)
    );
    const sellerDeal = (
      (await sellerList.json()) as {
        data: Array<{ pickup_code: string | null; delivery_code: string | null }>;
      }
    ).data[0];
    expect(sellerDeal.pickup_code).toMatch(/^\d{4}$/);
    expect(sellerDeal.delivery_code).toBeNull();

    // Wrong pickup code by transporter -> 400
    const badPickup = await app.request(
      `/api/deals/${dealId}/pickup`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: transporterCookie },
        body: JSON.stringify({ code: '0000' }),
      },
      envFor(testDb)
    );
    expect(badPickup.status).toBe(400);

    // Correct pickup code by transporter -> picked_up
    const goodPickup = await app.request(
      `/api/deals/${dealId}/pickup`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: transporterCookie },
        body: JSON.stringify({ code: sellerDeal.pickup_code }),
      },
      envFor(testDb)
    );
    expect(goodPickup.status).toBe(200);
    expect(((await goodPickup.json()) as { data: { status: string } }).data.status).toBe(
      'picked_up'
    );

    // Cannot cancel after pickup -> 409
    const cancelAfterPickup = await app.request(
      `/api/deals/${dealId}/cancel`,
      { method: 'POST', headers: { Cookie: sellerCookie } },
      envFor(testDb)
    );
    expect(cancelAfterPickup.status).toBe(409);

    // Buyer sees delivery code (and NOT pickup code)
    const buyerList = await app.request(
      '/api/deals?role=buyer',
      { headers: { Cookie: buyerCookie } },
      envFor(testDb)
    );
    const buyerDeal = (
      (await buyerList.json()) as {
        data: Array<{ pickup_code: string | null; delivery_code: string | null }>;
      }
    ).data[0];
    expect(buyerDeal.pickup_code).toBeNull();
    expect(buyerDeal.delivery_code).toMatch(/^\d{4}$/);

    // Transporter completes delivery with valid delivery code -> delivered
    const badDeliver = await app.request(
      `/api/deals/${dealId}/deliver`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: transporterCookie },
        body: JSON.stringify({ code: '0000' }),
      },
      envFor(testDb)
    );
    expect(badDeliver.status).toBe(400);

    const goodDeliver = await app.request(
      `/api/deals/${dealId}/deliver`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: transporterCookie },
        body: JSON.stringify({ code: buyerDeal.delivery_code }),
      },
      envFor(testDb)
    );
    expect(goodDeliver.status).toBe(200);
    expect(((await goodDeliver.json()) as { data: { status: string } }).data.status).toBe(
      'delivered'
    );
  });

  test('enforces auth, participant guards, fee limit, and cancel rules', async () => {
    // Unauthenticated rejected with 401
    const unauth = await app.request('/api/deals', {}, envFor(testDb));
    expect(unauth.status).toBe(401);

    const sellerCookie = await loginAs(testDb, 'user_seller');
    const transporterCookie = await loginAs(testDb, 'user_transporter');

    // Non-participant transporter cannot propose a deal
    const forbidden = await app.request(
      '/api/deals',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: transporterCookie },
        body: JSON.stringify({
          sell_offer_id: 'offer_coconut_1',
          buy_request_id: 'request_coconut_2',
          quantity: 5,
          unit_price_lkr_cents: 1000,
        }),
      },
      envFor(testDb)
    );
    expect(forbidden.status).toBe(403);

    // Seller fee share exceeding goods total rejected with 400
    const badFee = await app.request(
      '/api/deals',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: sellerCookie },
        body: JSON.stringify({
          sell_offer_id: 'offer_coconut_1',
          buy_request_id: 'request_coconut_2',
          transport_service_id: 'transport_galle_colombo',
          quantity: 1,
          unit_price_lkr_cents: 1000,
          transport_fee_lkr_cents: 2000,
          transport_fee_payer: 'seller',
        }),
      },
      envFor(testDb)
    );
    expect(badFee.status).toBe(400);

    // Direct handover deal can be proposed and cancelled while proposed
    const directRes = await app.request(
      '/api/deals',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: sellerCookie },
        body: JSON.stringify({
          sell_offer_id: 'offer_coconut_2',
          buy_request_id: 'request_coconut_1',
          quantity: 5,
          unit_price_lkr_cents: 900,
        }),
      },
      envFor(testDb)
    );
    expect(directRes.status).toBe(201);
    const directId = ((await directRes.json()) as { data: { id: string } }).data.id;

    const cancelRes = await app.request(
      `/api/deals/${directId}/cancel`,
      { method: 'POST', headers: { Cookie: sellerCookie } },
      envFor(testDb)
    );
    expect(cancelRes.status).toBe(200);
    expect(((await cancelRes.json()) as { data: { status: string } }).data.status).toBe(
      'cancelled'
    );
  });

  test('locks transporter pickup and delivery codes after 5 invalid attempts while allowing direct party confirmation', async () => {
    const sellerCookie = await loginAs(testDb, 'user_seller');
    const buyerCookie = await loginAs(testDb, 'user_buyer');
    const transporterCookie = await loginAs(testDb, 'user_transporter');

    const createRes = await app.request(
      '/api/deals',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: sellerCookie },
        body: JSON.stringify({
          sell_offer_id: 'offer_coconut_1',
          buy_request_id: 'request_coconut_2',
          transport_service_id: 'transport_galle_colombo',
          quantity: 5,
          unit_price_lkr_cents: 10000,
          transport_fee_lkr_cents: 2000,
          transport_fee_payer: 'split',
        }),
      },
      envFor(testDb)
    );
    const dealId = ((await createRes.json()) as { data: { id: string } }).data.id;

    await app.request(
      `/api/deals/${dealId}/confirm`,
      { method: 'POST', headers: { Cookie: buyerCookie } },
      envFor(testDb)
    );
    await app.request(
      `/api/deals/${dealId}/confirm`,
      { method: 'POST', headers: { Cookie: transporterCookie } },
      envFor(testDb)
    );

    const sellerList = await app.request(
      '/api/deals?role=seller',
      { headers: { Cookie: sellerCookie } },
      envFor(testDb)
    );
    const pickupCode = ((await sellerList.json()) as { data: Array<{ pickup_code: string }> })
      .data[0].pickup_code;

    // 4 wrong attempts -> 400, 5th wrong attempt -> 429 lockout
    for (let i = 0; i < 4; i++) {
      const res = await app.request(
        `/api/deals/${dealId}/pickup`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: transporterCookie },
          body: JSON.stringify({ code: '0000' }),
        },
        envFor(testDb)
      );
      expect(res.status).toBe(400);
    }
    const fifthPickup = await app.request(
      `/api/deals/${dealId}/pickup`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: transporterCookie },
        body: JSON.stringify({ code: '0000' }),
      },
      envFor(testDb)
    );
    expect(fifthPickup.status).toBe(429);

    // Even the real code is blocked for the locked-out transporter
    const lockedPickup = await app.request(
      `/api/deals/${dealId}/pickup`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: transporterCookie },
        body: JSON.stringify({ code: pickupCode }),
      },
      envFor(testDb)
    );
    expect(lockedPickup.status).toBe(429);

    // Seller can still confirm pickup directly
    const sellerPickup = await app.request(
      `/api/deals/${dealId}/pickup`,
      { method: 'POST', headers: { Cookie: sellerCookie } },
      envFor(testDb)
    );
    expect(sellerPickup.status).toBe(200);

    // Repeat lockout check on delivery code
    const buyerList = await app.request(
      '/api/deals?role=buyer',
      { headers: { Cookie: buyerCookie } },
      envFor(testDb)
    );
    const deliveryCode = ((await buyerList.json()) as { data: Array<{ delivery_code: string }> })
      .data[0].delivery_code;

    for (let i = 0; i < 4; i++) {
      const res = await app.request(
        `/api/deals/${dealId}/deliver`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: transporterCookie },
          body: JSON.stringify({ code: '0000' }),
        },
        envFor(testDb)
      );
      expect(res.status).toBe(400);
    }
    const fifthDeliver = await app.request(
      `/api/deals/${dealId}/deliver`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: transporterCookie },
        body: JSON.stringify({ code: '0000' }),
      },
      envFor(testDb)
    );
    expect(fifthDeliver.status).toBe(429);

    const lockedDeliver = await app.request(
      `/api/deals/${dealId}/deliver`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: transporterCookie },
        body: JSON.stringify({ code: deliveryCode }),
      },
      envFor(testDb)
    );
    expect(lockedDeliver.status).toBe(429);

    const buyerDeliver = await app.request(
      `/api/deals/${dealId}/deliver`,
      { method: 'POST', headers: { Cookie: buyerCookie } },
      envFor(testDb)
    );
    expect(buyerDeliver.status).toBe(200);
  });

  test('rejects deals with self-transporter or expired listings', async () => {
    const sellerCookie = await loginAs(testDb, 'user_seller');

    // Make transport_galle_colombo owned by the seller
    await testDb
      .prepare('UPDATE transport_services SET transporter_user_id = ? WHERE id = ?')
      .bind('user_seller', 'transport_galle_colombo')
      .run();

    const selfTransportRes = await app.request(
      '/api/deals',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: sellerCookie },
        body: JSON.stringify({
          sell_offer_id: 'offer_coconut_1',
          buy_request_id: 'request_coconut_2',
          transport_service_id: 'transport_galle_colombo',
          quantity: 5,
          unit_price_lkr_cents: 1000,
          transport_fee_lkr_cents: 500,
          transport_fee_payer: 'buyer',
        }),
      },
      envFor(testDb)
    );
    expect(selfTransportRes.status).toBe(400);

    // Expire offer_coconut_2 relative to TEST_CURRENT_DATE (2026-05-01)
    await testDb
      .prepare('UPDATE sell_offers SET available_to = ? WHERE id = ?')
      .bind('2026-04-30', 'offer_coconut_2')
      .run();

    const expiredOfferRes = await app.request(
      '/api/deals',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: sellerCookie },
        body: JSON.stringify({
          sell_offer_id: 'offer_coconut_2',
          buy_request_id: 'request_coconut_1',
          quantity: 5,
          unit_price_lkr_cents: 900,
        }),
      },
      envFor(testDb)
    );
    expect(expiredOfferRes.status).toBe(409);
  });
});
