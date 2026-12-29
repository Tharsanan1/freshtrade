import { Hono } from 'hono';
import type { Env } from './index';
import { requireAuth } from './auth/middleware';

const app = new Hono<Env>();
app.use('*', requireAuth);

const MAX_HANDOFF_CODE_ATTEMPTS = 5;

export type TransportFeePayer = 'buyer' | 'seller' | 'split';
export type DealStatus = 'proposed' | 'confirmed' | 'picked_up' | 'delivered' | 'cancelled';

export type DealSettlement = {
  goods_total_lkr_cents: number;
  transport_fee_lkr_cents: number;
  transport_fee_payer: TransportFeePayer;
  seller_transport_share_cents: number;
  buyer_transport_share_cents: number;
  seller_net_payout_cents: number;
  buyer_total_due_cents: number;
  transporter_advance_cents: number;
  transporter_settlement_cents: number;
};

type RawDealRow = {
  id: string;
  sell_offer_id: string;
  buy_request_id: string;
  transport_service_id: string | null;
  product_id: string;
  seller_user_id: string;
  buyer_user_id: string;
  transporter_user_id: string | null;
  initiated_by_user_id: string;
  quantity: number;
  quantity_unit: string;
  unit_price_lkr_cents: number;
  goods_total_lkr_cents: number;
  transport_fee_lkr_cents: number;
  transport_fee_payer: TransportFeePayer;
  pickup_ds_id: string;
  dropoff_ds_id: string;
  seller_confirmed_at: string | null;
  buyer_confirmed_at: string | null;
  transporter_confirmed_at: string | null;
  status: DealStatus;
  pickup_code: string;
  delivery_code: string;
  pickup_code_attempts: number;
  delivery_code_attempts: number;
  picked_up_at: string | null;
  delivered_at: string | null;
  cancelled_at: string | null;
  cancelled_by_user_id: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  product_name_en: string;
  seller_name: string;
  buyer_name: string;
  transporter_name: string | null;
  transport_service_title: string | null;
  pickup_ds_name: string;
  dropoff_ds_name: string;
};

export function computeDealSettlement(
  goodsTotalCents: number,
  transportFeeCents: number,
  feePayer: TransportFeePayer,
  hasTransporter: boolean
): DealSettlement {
  if (!hasTransporter) {
    return {
      goods_total_lkr_cents: goodsTotalCents,
      transport_fee_lkr_cents: 0,
      transport_fee_payer: feePayer,
      seller_transport_share_cents: 0,
      buyer_transport_share_cents: 0,
      seller_net_payout_cents: goodsTotalCents,
      buyer_total_due_cents: goodsTotalCents,
      transporter_advance_cents: 0,
      transporter_settlement_cents: 0,
    };
  }

  let sellerShare = 0;
  let buyerShare = 0;
  if (feePayer === 'buyer') {
    buyerShare = transportFeeCents;
  } else if (feePayer === 'seller') {
    sellerShare = transportFeeCents;
  } else {
    sellerShare = Math.floor(transportFeeCents / 2);
    buyerShare = transportFeeCents - sellerShare;
  }

  const sellerNetPayout = goodsTotalCents - sellerShare;
  const buyerTotalDue = goodsTotalCents + buyerShare;

  return {
    goods_total_lkr_cents: goodsTotalCents,
    transport_fee_lkr_cents: transportFeeCents,
    transport_fee_payer: feePayer,
    seller_transport_share_cents: sellerShare,
    buyer_transport_share_cents: buyerShare,
    seller_net_payout_cents: sellerNetPayout,
    buyer_total_due_cents: buyerTotalDue,
    transporter_advance_cents: sellerNetPayout,
    transporter_settlement_cents: buyerTotalDue,
  };
}

function generateHandoffCode(): string {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return String(1000 + (arr[0] % 9000));
}

function validationError(fields: Record<string, string>, message = 'Some fields need attention.') {
  return { error: { code: 'VALIDATION_ERROR' as const, message, fields } };
}

function roleForUser(row: RawDealRow, userId: string): 'seller' | 'buyer' | 'transporter' {
  if (row.seller_user_id === userId) return 'seller';
  if (row.buyer_user_id === userId) return 'buyer';
  return 'transporter';
}

type RatingSummary = {
  avg: number | null;
  count: number;
};

type DealRatingEntry = {
  ratee_user_id: string;
  ratee_role: 'seller' | 'buyer' | 'transporter';
  score: number;
  comment: string | null;
  created_at: string;
};

const EMPTY_RATING: RatingSummary = { avg: null, count: 0 };

function formatDeal(
  row: RawDealRow,
  currentUserId: string,
  ratingsMap: Map<string, RatingSummary> = new Map(),
  myRatingsByDeal: Map<string, DealRatingEntry[]> = new Map()
) {
  const myRole = roleForUser(row, currentUserId);
  const myConfirmedAt =
    myRole === 'seller'
      ? row.seller_confirmed_at
      : myRole === 'buyer'
        ? row.buyer_confirmed_at
        : row.transporter_confirmed_at;

  const showPickupCode = currentUserId === row.seller_user_id && row.status === 'confirmed';
  const showDeliveryCode =
    currentUserId === row.buyer_user_id &&
    (row.status === 'picked_up' || (row.status === 'confirmed' && !row.transporter_user_id));

  return {
    id: row.id,
    sell_offer_id: row.sell_offer_id,
    buy_request_id: row.buy_request_id,
    transport_service_id: row.transport_service_id,
    product_id: row.product_id,
    product_name_en: row.product_name_en,
    seller_user_id: row.seller_user_id,
    seller_name: row.seller_name,
    buyer_user_id: row.buyer_user_id,
    buyer_name: row.buyer_name,
    transporter_user_id: row.transporter_user_id,
    transporter_name: row.transporter_name,
    transport_service_title: row.transport_service_title,
    initiated_by_user_id: row.initiated_by_user_id,
    quantity: row.quantity,
    quantity_unit: row.quantity_unit,
    unit_price_lkr_cents: row.unit_price_lkr_cents,
    goods_total_lkr_cents: row.goods_total_lkr_cents,
    transport_fee_lkr_cents: row.transport_fee_lkr_cents,
    transport_fee_payer: row.transport_fee_payer,
    pickup_ds_id: row.pickup_ds_id,
    pickup_ds_name: row.pickup_ds_name,
    dropoff_ds_id: row.dropoff_ds_id,
    dropoff_ds_name: row.dropoff_ds_name,
    seller_confirmed_at: row.seller_confirmed_at,
    buyer_confirmed_at: row.buyer_confirmed_at,
    transporter_confirmed_at: row.transporter_confirmed_at,
    buyer_auto_approved: Boolean(
      row.initiated_by_user_id === row.seller_user_id &&
      row.buyer_confirmed_at &&
      row.buyer_confirmed_at === row.created_at
    ),
    status: row.status,
    pickup_code: showPickupCode ? row.pickup_code : null,
    delivery_code: showDeliveryCode ? row.delivery_code : null,
    picked_up_at: row.picked_up_at,
    delivered_at: row.delivered_at,
    cancelled_at: row.cancelled_at,
    cancelled_by_user_id: row.cancelled_by_user_id,
    notes: row.notes,
    created_at: row.created_at,
    updated_at: row.updated_at,
    my_role: myRole,
    awaiting_my_confirmation: row.status === 'proposed' && myConfirmedAt === null,
    party_ratings: {
      seller: ratingsMap.get(row.seller_user_id) ?? EMPTY_RATING,
      buyer: ratingsMap.get(row.buyer_user_id) ?? EMPTY_RATING,
      transporter: row.transporter_user_id
        ? (ratingsMap.get(row.transporter_user_id) ?? EMPTY_RATING)
        : null,
    },
    my_ratings: myRatingsByDeal.get(row.id) ?? [],
    settlement: computeDealSettlement(
      row.goods_total_lkr_cents,
      row.transport_fee_lkr_cents,
      row.transport_fee_payer,
      Boolean(row.transporter_user_id)
    ),
  };
}

async function hydrateDealsWithRatings(db: D1Database, rows: RawDealRow[], currentUserId: string) {
  if (rows.length === 0) return [];

  const userIds = new Set<string>();
  const dealIds: string[] = [];
  for (const row of rows) {
    userIds.add(row.seller_user_id);
    userIds.add(row.buyer_user_id);
    if (row.transporter_user_id) userIds.add(row.transporter_user_id);
    dealIds.push(row.id);
  }

  const ratingsMap = new Map<string, RatingSummary>();
  const myRatingsByDeal = new Map<string, DealRatingEntry[]>();

  const uniqueUserIds = [...userIds];
  if (uniqueUserIds.length > 0) {
    for (let i = 0; i < uniqueUserIds.length; i += 80) {
      const chunk = uniqueUserIds.slice(i, i + 80);
      const ph = chunk.map(() => '?').join(',');
      const agg = await db
        .prepare(
          `SELECT ratee_user_id, ROUND(AVG(score), 1) AS avg_score, COUNT(*) AS rating_count
           FROM trade_ratings
           WHERE ratee_user_id IN (${ph})
           GROUP BY ratee_user_id`
        )
        .bind(...chunk)
        .all<{ ratee_user_id: string; avg_score: number; rating_count: number }>();
      for (const r of agg.results) {
        ratingsMap.set(r.ratee_user_id, {
          avg: Number(r.avg_score),
          count: Number(r.rating_count),
        });
      }
    }
  }

  for (let i = 0; i < dealIds.length; i += 80) {
    const chunk = dealIds.slice(i, i + 80);
    const ph = chunk.map(() => '?').join(',');
    const mine = await db
      .prepare(
        `SELECT deal_id, ratee_user_id, ratee_role, score, comment, created_at
         FROM trade_ratings
         WHERE rater_user_id = ? AND deal_id IN (${ph})`
      )
      .bind(currentUserId, ...chunk)
      .all<DealRatingEntry & { deal_id: string }>();
    for (const entry of mine.results) {
      const list = myRatingsByDeal.get(entry.deal_id) ?? [];
      list.push({
        ratee_user_id: entry.ratee_user_id,
        ratee_role: entry.ratee_role,
        score: entry.score,
        comment: entry.comment,
        created_at: entry.created_at,
      });
      myRatingsByDeal.set(entry.deal_id, list);
    }
  }

  return rows.map((row) => formatDeal(row, currentUserId, ratingsMap, myRatingsByDeal));
}

const DEAL_SELECT_SQL = `
  SELECT
    td.*,
    p.name_en AS product_name_en,
    su.display_name AS seller_name,
    bu.display_name AS buyer_name,
    tu.display_name AS transporter_name,
    ts.title AS transport_service_title,
    pds.name_en AS pickup_ds_name,
    dds.name_en AS dropoff_ds_name
  FROM trade_deals td
  JOIN products p ON p.id = td.product_id
  JOIN users su ON su.id = td.seller_user_id
  JOIN users bu ON bu.id = td.buyer_user_id
  LEFT JOIN users tu ON tu.id = td.transporter_user_id
  LEFT JOIN transport_services ts ON ts.id = td.transport_service_id
  JOIN ds_divisions pds ON pds.id = td.pickup_ds_id
  JOIN ds_divisions dds ON dds.id = td.dropoff_ds_id
`;

async function fetchHydratedDeal(db: D1Database, dealId: string): Promise<RawDealRow | null> {
  return db.prepare(`${DEAL_SELECT_SQL} WHERE td.id = ?`).bind(dealId).first<RawDealRow>();
}

function isParticipant(row: RawDealRow, userId: string): boolean {
  return (
    row.seller_user_id === userId ||
    row.buyer_user_id === userId ||
    row.transporter_user_id === userId
  );
}

async function productsAreCompatible(
  db: D1Database,
  sellProductId: string,
  buyRequestId: string,
  buyPrimaryProductId: string
): Promise<boolean> {
  if (sellProductId === buyPrimaryProductId) return true;

  const extra = await db
    .prepare('SELECT 1 FROM buyer_request_products WHERE request_id = ? AND product_id = ? LIMIT 1')
    .bind(buyRequestId, sellProductId)
    .first();
  if (extra) return true;

  const ancestorMatch = await db
    .prepare(
      `WITH RECURSIVE descendants(id) AS (
        SELECT id FROM products WHERE id = ?
        UNION ALL
        SELECT p.id FROM products p JOIN descendants d ON p.parent_id = d.id
      )
      SELECT 1 FROM descendants WHERE id = ? LIMIT 1`
    )
    .bind(buyPrimaryProductId, sellProductId)
    .first();
  return Boolean(ancestorMatch);
}

async function parseJsonBody(req: Request): Promise<Record<string, unknown> | null> {
  try {
    const parsed = await req.json();
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

// GET /api/deals?role=seller|buyer|transporter
app.get('/', async (c) => {
  const user = c.get('user')!;
  const db = c.env.DB;
  const role = c.req.query('role');

  let filterSql = '(td.seller_user_id = ? OR td.buyer_user_id = ? OR td.transporter_user_id = ?)';
  const params: string[] = [user.id, user.id, user.id];

  if (role === 'seller') {
    filterSql = 'td.seller_user_id = ?';
    params.length = 0;
    params.push(user.id);
  } else if (role === 'buyer') {
    filterSql = 'td.buyer_user_id = ?';
    params.length = 0;
    params.push(user.id);
  } else if (role === 'transporter') {
    filterSql = 'td.transporter_user_id = ?';
    params.length = 0;
    params.push(user.id);
  }

  const rows = await db
    .prepare(
      `${DEAL_SELECT_SQL}
       WHERE ${filterSql}
       ORDER BY
         CASE td.status
           WHEN 'proposed' THEN 0
           WHEN 'confirmed' THEN 1
           WHEN 'picked_up' THEN 2
           WHEN 'delivered' THEN 3
           ELSE 4
         END ASC,
         td.updated_at DESC`
    )
    .bind(...params)
    .all<RawDealRow>();

  return c.json({
    data: await hydrateDealsWithRatings(db, rows.results, user.id),
  });
});

// POST /api/deals
app.post('/', async (c) => {
  const user = c.get('user')!;
  const db = c.env.DB;
  const body = await parseJsonBody(c.req.raw);
  if (!body) {
    return c.json(validationError({ body: 'Invalid JSON request body.' }), 400);
  }

  const sellOfferId = typeof body.sell_offer_id === 'string' ? body.sell_offer_id.trim() : '';
  const buyRequestId = typeof body.buy_request_id === 'string' ? body.buy_request_id.trim() : '';
  const transportServiceId =
    typeof body.transport_service_id === 'string' && body.transport_service_id.trim().length > 0
      ? body.transport_service_id.trim()
      : null;
  const quantity = typeof body.quantity === 'number' ? body.quantity : Number(body.quantity);
  const unitPriceCents =
    typeof body.unit_price_lkr_cents === 'number'
      ? body.unit_price_lkr_cents
      : Number(body.unit_price_lkr_cents);
  const rawFee =
    body.transport_fee_lkr_cents === undefined || body.transport_fee_lkr_cents === null
      ? 0
      : Number(body.transport_fee_lkr_cents);
  const feePayerRaw =
    typeof body.transport_fee_payer === 'string' ? body.transport_fee_payer : 'buyer';
  const notes =
    typeof body.notes === 'string' && body.notes.trim().length > 0 ? body.notes.trim() : null;

  const fields: Record<string, string> = {};
  if (!sellOfferId) fields.sell_offer_id = 'Sell offer is required.';
  if (!buyRequestId) fields.buy_request_id = 'Buy request is required.';
  if (!Number.isFinite(quantity) || quantity <= 0) {
    fields.quantity = 'Quantity must be greater than zero.';
  }
  if (!Number.isInteger(unitPriceCents) || unitPriceCents < 0) {
    fields.unit_price_lkr_cents = 'Agreed unit price must be a non-negative integer in cents.';
  }
  if (!Number.isInteger(rawFee) || rawFee < 0) {
    fields.transport_fee_lkr_cents = 'Transport fee must be a non-negative integer in cents.';
  }
  if (feePayerRaw !== 'buyer' && feePayerRaw !== 'seller' && feePayerRaw !== 'split') {
    fields.transport_fee_payer = 'Transport fee payer must be buyer, seller, or split.';
  }
  if (Object.keys(fields).length > 0) {
    return c.json(validationError(fields), 400);
  }

  const feePayer = feePayerRaw as TransportFeePayer;

  const currentDate = c.get('currentDate');

  const sellOffer = await db
    .prepare(
      'SELECT id, seller_user_id, product_id, quantity_unit, origin_ds_id, available_to, status FROM sell_offers WHERE id = ?'
    )
    .bind(sellOfferId)
    .first<{
      id: string;
      seller_user_id: string;
      product_id: string;
      quantity_unit: string;
      origin_ds_id: string;
      available_to: string;
      status: string;
    }>();
  if (!sellOffer) {
    return c.json({ error: { code: 'NOT_FOUND', message: 'Sell offer not found.' } }, 404);
  }

  const buyRequest = await db
    .prepare(
      'SELECT id, buyer_user_id, product_id, quantity_required, max_price_lkr_cents, auto_approve, needed_to, status FROM buy_requests WHERE id = ?'
    )
    .bind(buyRequestId)
    .first<{
      id: string;
      buyer_user_id: string;
      product_id: string;
      quantity_required: number;
      max_price_lkr_cents: number;
      auto_approve: number;
      needed_to: string;
      status: string;
    }>();
  if (!buyRequest) {
    return c.json({ error: { code: 'NOT_FOUND', message: 'Buy request not found.' } }, 404);
  }

  if (user.id !== sellOffer.seller_user_id && user.id !== buyRequest.buyer_user_id) {
    return c.json(
      {
        error: {
          code: 'FORBIDDEN',
          message: 'Only the matched seller or buyer can propose a deal.',
        },
      },
      403
    );
  }

  if (sellOffer.seller_user_id === buyRequest.buyer_user_id) {
    return c.json(
      validationError(
        { buy_request_id: 'Cannot propose a trade deal with your own listing.' },
        'Cannot propose a trade deal with your own listing.'
      ),
      400
    );
  }

  if (sellOffer.status !== 'published' || buyRequest.status !== 'published') {
    return c.json(
      {
        error: {
          code: 'CONFLICT',
          message: 'Both the sell offer and buy request must be published to propose a deal.',
        },
      },
      409
    );
  }

  if (sellOffer.available_to < currentDate || buyRequest.needed_to < currentDate) {
    return c.json(
      {
        error: {
          code: 'CONFLICT',
          message: 'Expired listings cannot be used to propose a trade deal.',
        },
      },
      409
    );
  }

  const compatible = await productsAreCompatible(
    db,
    sellOffer.product_id,
    buyRequest.id,
    buyRequest.product_id
  );
  if (!compatible) {
    return c.json(
      validationError(
        { sell_offer_id: 'Selected offer and request are for incompatible products.' },
        'Selected offer and request are for incompatible products.'
      ),
      400
    );
  }

  let transporterUserId: string | null = null;
  if (transportServiceId) {
    const svc = await db
      .prepare(
        'SELECT id, transporter_user_id, active_to, status FROM transport_services WHERE id = ?'
      )
      .bind(transportServiceId)
      .first<{
        id: string;
        transporter_user_id: string;
        active_to: string | null;
        status: string;
      }>();
    if (!svc) {
      return c.json({ error: { code: 'NOT_FOUND', message: 'Transport service not found.' } }, 404);
    }
    if (svc.status !== 'published') {
      return c.json(
        { error: { code: 'CONFLICT', message: 'Selected transport service is not published.' } },
        409
      );
    }
    if (svc.active_to !== null && svc.active_to < currentDate) {
      return c.json(
        { error: { code: 'CONFLICT', message: 'Selected transport service has expired.' } },
        409
      );
    }
    if (
      svc.transporter_user_id === sellOffer.seller_user_id ||
      svc.transporter_user_id === buyRequest.buyer_user_id
    ) {
      return c.json(
        validationError(
          {
            transport_service_id: 'Transporter must be a separate party from the seller and buyer.',
          },
          'Transporter must be a separate party from the seller and buyer.'
        ),
        400
      );
    }
    transporterUserId = svc.transporter_user_id;
  }

  const effectiveFeeCents = transportServiceId ? rawFee : 0;
  const goodsTotalCents = Math.round(quantity * unitPriceCents);
  const settlement = computeDealSettlement(
    goodsTotalCents,
    effectiveFeeCents,
    feePayer,
    Boolean(transporterUserId)
  );
  if (settlement.seller_transport_share_cents > goodsTotalCents) {
    return c.json(
      validationError(
        {
          transport_fee_lkr_cents:
            'Seller transport share cannot exceed the total value of the goods.',
        },
        'Seller transport share cannot exceed the total value of the goods.'
      ),
      400
    );
  }

  const duplicate = await db
    .prepare(
      `SELECT id FROM trade_deals
       WHERE sell_offer_id = ? AND buy_request_id = ?
         AND status IN ('proposed', 'confirmed', 'picked_up')
       LIMIT 1`
    )
    .bind(sellOfferId, buyRequestId)
    .first<{ id: string }>();
  if (duplicate) {
    return c.json(
      {
        error: {
          code: 'CONFLICT',
          message: 'An active trade deal already exists for this offer and request.',
        },
      },
      409
    );
  }

  const dropoffRow = await db
    .prepare(
      `SELECT ds_division_id FROM buy_request_collection_ds
       WHERE request_id = ?
       ORDER BY created_at ASC, ds_division_id ASC
       LIMIT 1`
    )
    .bind(buyRequestId)
    .first<{ ds_division_id: string }>();
  const dropoffDsId = dropoffRow?.ds_division_id ?? sellOffer.origin_ds_id;

  const dealId = `deal_${crypto.randomUUID()}`;
  const now = new Date().toISOString();
  const sellerConfirmedAt = user.id === sellOffer.seller_user_id ? now : null;
  const maxBuyerBudgetCents = Math.round(quantity * buyRequest.max_price_lkr_cents);
  const shouldAutoApproveBuyer =
    user.id === sellOffer.seller_user_id &&
    buyRequest.auto_approve === 1 &&
    unitPriceCents <= buyRequest.max_price_lkr_cents &&
    settlement.buyer_total_due_cents <= maxBuyerBudgetCents &&
    quantity <= buyRequest.quantity_required;
  const buyerConfirmedAt =
    user.id === buyRequest.buyer_user_id || shouldAutoApproveBuyer ? now : null;
  const initialStatus: DealStatus =
    sellerConfirmedAt && buyerConfirmedAt && !transporterUserId ? 'confirmed' : 'proposed';
  const pickupCode = generateHandoffCode();
  const deliveryCode = generateHandoffCode();

  await db
    .prepare(
      `INSERT INTO trade_deals (
        id, sell_offer_id, buy_request_id, transport_service_id, product_id,
        seller_user_id, buyer_user_id, transporter_user_id, initiated_by_user_id,
        quantity, quantity_unit, unit_price_lkr_cents, goods_total_lkr_cents,
        transport_fee_lkr_cents, transport_fee_payer, pickup_ds_id, dropoff_ds_id,
        seller_confirmed_at, buyer_confirmed_at, transporter_confirmed_at,
        status, pickup_code, delivery_code, notes, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      dealId,
      sellOfferId,
      buyRequestId,
      transportServiceId,
      sellOffer.product_id,
      sellOffer.seller_user_id,
      buyRequest.buyer_user_id,
      transporterUserId,
      user.id,
      quantity,
      sellOffer.quantity_unit,
      unitPriceCents,
      goodsTotalCents,
      effectiveFeeCents,
      feePayer,
      sellOffer.origin_ds_id,
      dropoffDsId,
      sellerConfirmedAt,
      buyerConfirmedAt,
      initialStatus,
      pickupCode,
      deliveryCode,
      notes,
      now,
      now
    )
    .run();

  const created = await fetchHydratedDeal(db, dealId);
  const [hydrated] = await hydrateDealsWithRatings(db, [created!], user.id);
  return c.json({ data: hydrated }, 201);
});

// POST /api/deals/:id/confirm
app.post('/:id/confirm', async (c) => {
  const user = c.get('user')!;
  const db = c.env.DB;
  const deal = await fetchHydratedDeal(db, c.req.param('id'));
  if (!deal) {
    return c.json({ error: { code: 'NOT_FOUND', message: 'Trade deal not found.' } }, 404);
  }
  if (!isParticipant(deal, user.id)) {
    return c.json({ error: { code: 'FORBIDDEN', message: 'Access denied.' } }, 403);
  }
  if (deal.status !== 'proposed') {
    return c.json(
      { error: { code: 'CONFLICT', message: 'Only proposed deals can be confirmed.' } },
      409
    );
  }

  const confirmColumn =
    user.id === deal.seller_user_id
      ? 'seller_confirmed_at'
      : user.id === deal.buyer_user_id
        ? 'buyer_confirmed_at'
        : 'transporter_confirmed_at';

  const now = new Date().toISOString();
  const [confirmRes] = await db.batch([
    db
      .prepare(
        `UPDATE trade_deals
         SET ${confirmColumn} = COALESCE(${confirmColumn}, ?), updated_at = ?
         WHERE id = ? AND status = 'proposed'`
      )
      .bind(now, now, deal.id),
    db
      .prepare(
        `UPDATE trade_deals
         SET status = 'confirmed', updated_at = ?
         WHERE id = ?
           AND status = 'proposed'
           AND seller_confirmed_at IS NOT NULL
           AND buyer_confirmed_at IS NOT NULL
           AND (transporter_user_id IS NULL OR transporter_confirmed_at IS NOT NULL)`
      )
      .bind(now, deal.id),
  ]);
  if ((confirmRes.meta?.changes ?? 0) === 0) {
    return c.json(
      { error: { code: 'CONFLICT', message: 'Only proposed deals can be confirmed.' } },
      409
    );
  }

  const updated = await fetchHydratedDeal(db, deal.id);
  const [hydrated] = await hydrateDealsWithRatings(db, [updated!], user.id);
  return c.json({ data: hydrated });
});

// POST /api/deals/:id/pickup
app.post('/:id/pickup', async (c) => {
  const user = c.get('user')!;
  const db = c.env.DB;
  const deal = await fetchHydratedDeal(db, c.req.param('id'));
  if (!deal) {
    return c.json({ error: { code: 'NOT_FOUND', message: 'Trade deal not found.' } }, 404);
  }
  if (user.id !== deal.seller_user_id && user.id !== deal.transporter_user_id) {
    return c.json(
      {
        error: {
          code: 'FORBIDDEN',
          message: 'Only the seller or assigned transporter can confirm pickup.',
        },
      },
      403
    );
  }
  if (deal.status !== 'confirmed') {
    return c.json(
      { error: { code: 'CONFLICT', message: 'Pickup can only be recorded for confirmed deals.' } },
      409
    );
  }

  const now = new Date().toISOString();
  if (user.id !== deal.seller_user_id) {
    if (deal.pickup_code_attempts >= MAX_HANDOFF_CODE_ATTEMPTS) {
      return c.json(
        {
          error: {
            code: 'TOO_MANY_REQUESTS',
            message:
              'Too many invalid pickup code attempts. Ask the seller to confirm pickup directly.',
          },
        },
        429
      );
    }

    const body = await parseJsonBody(c.req.raw);
    const code = typeof body?.code === 'string' ? body.code.trim() : '';
    if (!code || code !== deal.pickup_code) {
      await db
        .prepare(
          `UPDATE trade_deals
           SET pickup_code_attempts = pickup_code_attempts + 1, updated_at = ?
           WHERE id = ? AND status = 'confirmed'`
        )
        .bind(now, deal.id)
        .run();
      if (deal.pickup_code_attempts + 1 >= MAX_HANDOFF_CODE_ATTEMPTS) {
        return c.json(
          {
            error: {
              code: 'TOO_MANY_REQUESTS',
              message:
                'Too many invalid pickup code attempts. Ask the seller to confirm pickup directly.',
            },
          },
          429
        );
      }
      return c.json(
        validationError({ code: 'Pickup code does not match.' }, 'Pickup code does not match.'),
        400
      );
    }
  }

  const pickupRes = await db
    .prepare(
      `UPDATE trade_deals
       SET status = 'picked_up', picked_up_at = ?, updated_at = ?
       WHERE id = ? AND status = 'confirmed'`
    )
    .bind(now, now, deal.id)
    .run();
  if ((pickupRes.meta?.changes ?? 0) === 0) {
    return c.json(
      { error: { code: 'CONFLICT', message: 'Pickup can only be recorded for confirmed deals.' } },
      409
    );
  }

  const updated = await fetchHydratedDeal(db, deal.id);
  const [hydrated] = await hydrateDealsWithRatings(db, [updated!], user.id);
  return c.json({ data: hydrated });
});

// POST /api/deals/:id/deliver
app.post('/:id/deliver', async (c) => {
  const user = c.get('user')!;
  const db = c.env.DB;
  const deal = await fetchHydratedDeal(db, c.req.param('id'));
  if (!deal) {
    return c.json({ error: { code: 'NOT_FOUND', message: 'Trade deal not found.' } }, 404);
  }
  if (user.id !== deal.buyer_user_id && user.id !== deal.transporter_user_id) {
    return c.json(
      {
        error: {
          code: 'FORBIDDEN',
          message: 'Only the buyer or assigned transporter can confirm delivery.',
        },
      },
      403
    );
  }
  const canDeliver =
    deal.status === 'picked_up' || (deal.status === 'confirmed' && !deal.transporter_user_id);
  if (!canDeliver) {
    return c.json(
      {
        error: {
          code: 'CONFLICT',
          message:
            'Delivery can only be confirmed after pickup (or for confirmed direct handovers).',
        },
      },
      409
    );
  }

  const now = new Date().toISOString();
  if (user.id !== deal.buyer_user_id) {
    if (deal.delivery_code_attempts >= MAX_HANDOFF_CODE_ATTEMPTS) {
      return c.json(
        {
          error: {
            code: 'TOO_MANY_REQUESTS',
            message:
              'Too many invalid delivery code attempts. Ask the buyer to confirm delivery directly.',
          },
        },
        429
      );
    }

    const body = await parseJsonBody(c.req.raw);
    const code = typeof body?.code === 'string' ? body.code.trim() : '';
    if (!code || code !== deal.delivery_code) {
      await db
        .prepare(
          `UPDATE trade_deals
           SET delivery_code_attempts = delivery_code_attempts + 1, updated_at = ?
           WHERE id = ? AND status = 'picked_up'`
        )
        .bind(now, deal.id)
        .run();
      if (deal.delivery_code_attempts + 1 >= MAX_HANDOFF_CODE_ATTEMPTS) {
        return c.json(
          {
            error: {
              code: 'TOO_MANY_REQUESTS',
              message:
                'Too many invalid delivery code attempts. Ask the buyer to confirm delivery directly.',
            },
          },
          429
        );
      }
      return c.json(
        validationError({ code: 'Delivery code does not match.' }, 'Delivery code does not match.'),
        400
      );
    }
  }

  const deliverRes = await db
    .prepare(
      `UPDATE trade_deals
       SET status = 'delivered', delivered_at = ?, updated_at = ?
       WHERE id = ? AND (status = 'picked_up' OR (status = 'confirmed' AND transporter_user_id IS NULL))`
    )
    .bind(now, now, deal.id)
    .run();
  if ((deliverRes.meta?.changes ?? 0) === 0) {
    return c.json(
      {
        error: {
          code: 'CONFLICT',
          message:
            'Delivery can only be confirmed after pickup (or for confirmed direct handovers).',
        },
      },
      409
    );
  }

  const updated = await fetchHydratedDeal(db, deal.id);
  const [hydrated] = await hydrateDealsWithRatings(db, [updated!], user.id);
  return c.json({ data: hydrated });
});

// POST /api/deals/:id/cancel
app.post('/:id/cancel', async (c) => {
  const user = c.get('user')!;
  const db = c.env.DB;
  const deal = await fetchHydratedDeal(db, c.req.param('id'));
  if (!deal) {
    return c.json({ error: { code: 'NOT_FOUND', message: 'Trade deal not found.' } }, 404);
  }
  if (!isParticipant(deal, user.id)) {
    return c.json({ error: { code: 'FORBIDDEN', message: 'Access denied.' } }, 403);
  }
  if (deal.status !== 'proposed' && deal.status !== 'confirmed') {
    return c.json(
      {
        error: {
          code: 'CONFLICT',
          message: 'Only proposed or confirmed deals can be cancelled.',
        },
      },
      409
    );
  }

  const now = new Date().toISOString();
  const cancelRes = await db
    .prepare(
      `UPDATE trade_deals
       SET status = 'cancelled',
           cancelled_at = ?,
           cancelled_by_user_id = ?,
           updated_at = ?
       WHERE id = ? AND status IN ('proposed', 'confirmed')`
    )
    .bind(now, user.id, now, deal.id)
    .run();
  if ((cancelRes.meta?.changes ?? 0) === 0) {
    return c.json(
      {
        error: {
          code: 'CONFLICT',
          message: 'Only proposed or confirmed deals can be cancelled.',
        },
      },
      409
    );
  }

  const updated = await fetchHydratedDeal(db, deal.id);
  const [hydrated] = await hydrateDealsWithRatings(db, [updated!], user.id);
  return c.json({ data: hydrated });
});

// POST /api/deals/:id/rate
app.post('/:id/rate', async (c) => {
  const user = c.get('user')!;
  const db = c.env.DB;
  const deal = await fetchHydratedDeal(db, c.req.param('id'));
  if (!deal) {
    return c.json({ error: { code: 'NOT_FOUND', message: 'Trade deal not found.' } }, 404);
  }
  if (!isParticipant(deal, user.id)) {
    return c.json({ error: { code: 'FORBIDDEN', message: 'Access denied.' } }, 403);
  }
  if (deal.status !== 'delivered') {
    return c.json(
      { error: { code: 'CONFLICT', message: 'Only delivered deals can be rated.' } },
      409
    );
  }

  const body = await parseJsonBody(c.req.raw);
  if (!body) {
    return c.json(validationError({ body: 'Invalid JSON request body.' }), 400);
  }

  const rateeUserId = typeof body.ratee_user_id === 'string' ? body.ratee_user_id.trim() : '';
  const score = typeof body.score === 'number' ? body.score : Number(body.score);
  const commentRaw = typeof body.comment === 'string' ? body.comment.trim() : '';

  if (!rateeUserId) {
    return c.json(validationError({ ratee_user_id: 'Participant to rate is required.' }), 400);
  }
  if (rateeUserId === user.id) {
    return c.json(validationError({ ratee_user_id: 'You cannot rate yourself.' }), 400);
  }

  let rateeRole: 'seller' | 'buyer' | 'transporter' | null = null;
  if (rateeUserId === deal.seller_user_id) rateeRole = 'seller';
  else if (rateeUserId === deal.buyer_user_id) rateeRole = 'buyer';
  else if (deal.transporter_user_id && rateeUserId === deal.transporter_user_id) {
    rateeRole = 'transporter';
  }
  if (!rateeRole) {
    return c.json(
      validationError({
        ratee_user_id: 'Selected user is not a counterparty on this deal.',
      }),
      400
    );
  }

  if (!Number.isInteger(score) || score < 1 || score > 5) {
    return c.json(
      validationError({ score: 'Rating score must be a whole number from 1 to 5.' }),
      400
    );
  }

  if (commentRaw.length > 240) {
    return c.json(validationError({ comment: 'Comment must be 240 characters or fewer.' }), 400);
  }

  const existing = await db
    .prepare(
      `SELECT id FROM trade_ratings WHERE deal_id = ? AND rater_user_id = ? AND ratee_user_id = ?`
    )
    .bind(deal.id, user.id, rateeUserId)
    .first<{ id: string }>();
  if (existing) {
    return c.json(
      {
        error: {
          code: 'CONFLICT',
          message: 'You have already rated this participant for this deal.',
        },
      },
      409
    );
  }

  const now = new Date().toISOString();
  try {
    await db
      .prepare(
        `INSERT INTO trade_ratings (id, deal_id, rater_user_id, ratee_user_id, ratee_role, score, comment, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        `rating_${crypto.randomUUID()}`,
        deal.id,
        user.id,
        rateeUserId,
        rateeRole,
        score,
        commentRaw.length > 0 ? commentRaw : null,
        now
      )
      .run();
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (message.toUpperCase().includes('UNIQUE')) {
      return c.json(
        {
          error: {
            code: 'CONFLICT',
            message: 'You have already rated this participant for this deal.',
          },
        },
        409
      );
    }
    throw err;
  }

  const updated = await fetchHydratedDeal(db, deal.id);
  const [hydrated] = await hydrateDealsWithRatings(db, [updated!], user.id);
  return c.json({ data: hydrated }, 201);
});

export default app;
