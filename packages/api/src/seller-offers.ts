import { Hono } from 'hono';
import type { Env } from './index';
import { requireAuth } from './auth/middleware';
import { matchForSeller } from './matching';
import { isStaleEnd, isValidIsoDate } from './time';
import {
  loadSellOffer,
  loadPublishedBuyRequestsForVariety,
  loadPublishedTransportServices,
} from './matching/db-loader';

const app = new Hono<Env>();
app.use('*', requireAuth);

type OfferRow = {
  id: string;
  seller_user_id: string;
  product_id: string;
  title: string | null;
  quantity_available: number;
  quantity_unit: string;
  min_price_lkr_cents: number;
  available_from: string;
  available_to: string;
  origin_ds_id: string;
  notes: string | null;
  status: string;
  created_at: string;
  updated_at: string;
  published_at: string | null;
};

function validationError(fields: Record<string, string>) {
  return {
    error: { code: 'VALIDATION_ERROR' as const, message: 'Some fields need attention.', fields },
  };
}

async function validateLeafProduct(
  db: D1Database,
  productId: string
): Promise<{ valid: boolean; product?: { id: string; default_unit: string; status: string } }> {
  const product = await db
    .prepare('SELECT id, default_unit, status FROM products WHERE id = ?')
    .bind(productId)
    .first<{ id: string; default_unit: string; status: string }>();
  if (!product) return { valid: false };
  if (product.status !== 'active') return { valid: false };
  // A leaf product is either a child (has parent_id) OR a parent with no children
  const hasChildren = await db
    .prepare('SELECT 1 FROM products WHERE parent_id = ? LIMIT 1')
    .bind(productId)
    .first();
  if (hasChildren) return { valid: false }; // parent with children is not a leaf
  return { valid: true, product };
}

// POST /api/seller/offers
app.post('/', async (c) => {
  const user = c.get('user')!;
  const db = c.env.DB;
  const currentDate = c.get('currentDate');
  const body = (await c.req.json()) as Record<string, unknown>;

  const fields: Record<string, string> = {};

  const productId = body.product_id;
  const title = body.title ?? null;
  const quantityAvailable = body.quantity_available;
  const quantityUnit = body.quantity_unit;
  const minPrice = body.min_price_lkr_cents;
  const availableFrom = body.available_from;
  const availableTo = body.available_to;
  const originDsId = body.origin_ds_id;
  const deliveryDsIds: string[] = Array.isArray(body.delivery_ds_ids)
    ? (body.delivery_ds_ids as string[])
    : [];
  const notes = body.notes ?? null;
  const status = body.status ?? 'draft';

  if (!productId || typeof productId !== 'string') fields.product_id = 'Product is required.';
  if (quantityAvailable === undefined || quantityAvailable === null)
    fields.quantity_available = 'Quantity is required.';
  if (!quantityUnit || typeof quantityUnit !== 'string') fields.quantity_unit = 'Unit is required.';
  if (minPrice === undefined || minPrice === null)
    fields.min_price_lkr_cents = 'Price is required.';
  if (!availableFrom || typeof availableFrom !== 'string')
    fields.available_from = 'Start date is required.';
  else if (!isValidIsoDate(availableFrom)) fields.available_from = 'Use a valid YYYY-MM-DD date.';
  if (!availableTo || typeof availableTo !== 'string')
    fields.available_to = 'End date is required.';
  else if (!isValidIsoDate(availableTo)) fields.available_to = 'Use a valid YYYY-MM-DD date.';
  if (!originDsId || typeof originDsId !== 'string')
    fields.origin_ds_id = 'Origin DS division is required.';
  if (!status || !['draft', 'published'].includes(status as string))
    fields.status = 'Status must be draft or published.';

  if (typeof quantityAvailable === 'number' && quantityAvailable <= 0) {
    fields.quantity_available = 'Quantity must be greater than 0.';
  } else if (
    quantityAvailable !== undefined &&
    quantityAvailable !== null &&
    typeof quantityAvailable !== 'number'
  ) {
    fields.quantity_available = 'Quantity must be a number.';
  }

  if (typeof minPrice === 'number' && minPrice < 0) {
    fields.min_price_lkr_cents = 'Price must be zero or greater.';
  } else if (minPrice !== undefined && minPrice !== null && typeof minPrice !== 'number') {
    fields.min_price_lkr_cents = 'Price must be a number.';
  }

  if (isValidIsoDate(availableFrom) && isValidIsoDate(availableTo) && availableFrom > availableTo) {
    fields.available_to = 'End date must be on or after start date.';
  }

  if (
    status === 'published' &&
    isValidIsoDate(availableTo) &&
    isStaleEnd(availableTo, currentDate)
  ) {
    fields.available_to = 'End date must be today or later to publish.';
  }

  let product: { id: string; default_unit: string; status: string } | null = null;
  if (typeof productId === 'string') {
    const leafCheck = await validateLeafProduct(db, productId);
    if (!leafCheck.valid) {
      fields.product_id = 'Please select a specific variety.';
    } else {
      product = leafCheck.product!;
    }
  }

  const effectiveUnit = typeof quantityUnit === 'string' ? quantityUnit : '';
  if (product && effectiveUnit && effectiveUnit !== product.default_unit) {
    fields.quantity_unit = `Unit must be ${product.default_unit}.`;
  }

  if (typeof originDsId === 'string') {
    const ds = await db
      .prepare('SELECT id FROM ds_divisions WHERE id = ?')
      .bind(originDsId)
      .first<{ id: string }>();
    if (!ds) fields.origin_ds_id = 'DS division does not exist.';
  }

  if (deliveryDsIds.length > 0) {
    const placeholders = deliveryDsIds.map(() => '?').join(',');
    const dsResult = await db
      .prepare(`SELECT id FROM ds_divisions WHERE id IN (${placeholders})`)
      .bind(...deliveryDsIds)
      .all<{ id: string }>();
    const foundIds = new Set(dsResult.results.map((r) => r.id));
    const missing = deliveryDsIds.filter((id) => !foundIds.has(id));
    if (missing.length > 0) {
      fields.delivery_ds_ids = 'One or more delivery DS divisions do not exist.';
    }
  }

  if (Object.keys(fields).length > 0) {
    return c.json(validationError(fields), 400);
  }

  const nowIso = new Date().toISOString();
  const offerId = crypto.randomUUID();
  const publishedAt = status === 'published' ? nowIso : null;

  await db
    .prepare(
      `INSERT INTO sell_offers (id, seller_user_id, product_id, title, quantity_available, quantity_unit, min_price_lkr_cents, available_from, available_to, origin_ds_id, notes, status, created_at, updated_at, published_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      offerId,
      user.id,
      productId,
      title,
      quantityAvailable,
      quantityUnit,
      minPrice,
      availableFrom,
      availableTo,
      originDsId,
      notes,
      status,
      nowIso,
      nowIso,
      publishedAt
    )
    .run();

  for (const dsId of deliveryDsIds) {
    await db
      .prepare(
        'INSERT INTO sell_offer_delivery_ds (offer_id, ds_division_id, created_at) VALUES (?, ?, ?)'
      )
      .bind(offerId, dsId, nowIso)
      .run();
  }

  const offer = await db
    .prepare(
      `SELECT id, seller_user_id, product_id, title, quantity_available, quantity_unit, min_price_lkr_cents, available_from, available_to, origin_ds_id, notes, status, created_at, updated_at, published_at FROM sell_offers WHERE id = ?`
    )
    .bind(offerId)
    .first<OfferRow>();

  const deliveryResult = await db
    .prepare('SELECT ds_division_id FROM sell_offer_delivery_ds WHERE offer_id = ?')
    .bind(offerId)
    .all<{ ds_division_id: string }>();

  return c.json(
    {
      data: {
        ...offer,
        delivery_ds_ids: deliveryResult.results.map((r) => r.ds_division_id),
      },
    },
    201
  );
});

// GET /api/seller/offers
app.get('/', async (c) => {
  const user = c.get('user')!;
  const db = c.env.DB;
  const statusFilter = c.req.query('status');

  const countSql = statusFilter
    ? `SELECT COUNT(*) as total FROM sell_offers WHERE seller_user_id = ? AND status <> 'deleted' AND status = ?`
    : `SELECT COUNT(*) as total FROM sell_offers WHERE seller_user_id = ? AND status <> 'deleted'`;
  let sql =
    "SELECT id, seller_user_id, product_id, title, quantity_available, quantity_unit, min_price_lkr_cents, available_from, available_to, origin_ds_id, notes, status, created_at, updated_at, published_at FROM sell_offers WHERE seller_user_id = ? AND status <> 'deleted'";
  const params: (string | null)[] = [user.id];
  const countParams: (string | null)[] = [user.id];

  if (statusFilter) {
    sql += ' AND status = ?';
    params.push(statusFilter);
    countParams.push(statusFilter);
  }

  sql += ' ORDER BY created_at DESC';

  const page = parseInt(c.req.query('page') ?? '1', 10);
  const pageSize = parseInt(c.req.query('page_size') ?? '20', 10);
  const limit = Math.max(1, Math.min(pageSize, 100));
  const offset = (Math.max(1, page) - 1) * limit;

  sql += ' LIMIT ? OFFSET ?';
  params.push(String(limit), String(offset));

  const countResult = await db
    .prepare(countSql)
    .bind(...countParams)
    .first<{ total: number }>();
  const total = countResult?.total ?? 0;

  const result = await db
    .prepare(sql)
    .bind(...params)
    .all<OfferRow>();

  const offerIds = result.results.map((r) => r.id);
  const deliveryMap: Record<string, string[]> = {};
  if (offerIds.length > 0) {
    const placeholders = offerIds.map(() => '?').join(',');
    const dsResult = await db
      .prepare(
        `SELECT offer_id, ds_division_id FROM sell_offer_delivery_ds WHERE offer_id IN (${placeholders})`
      )
      .bind(...offerIds)
      .all<{ offer_id: string; ds_division_id: string }>();
    for (const row of dsResult.results) {
      if (!deliveryMap[row.offer_id]) deliveryMap[row.offer_id] = [];
      deliveryMap[row.offer_id].push(row.ds_division_id);
    }
  }

  const data = result.results.map((r) => ({
    ...r,
    delivery_ds_ids: deliveryMap[r.id] ?? [],
  }));

  return c.json({
    data,
    meta: {
      page,
      page_size: limit,
      total,
      has_next: offset + result.results.length < total,
    },
  });
});

// GET /api/seller/offers/:offer_id
app.get('/:offer_id', async (c) => {
  const user = c.get('user')!;
  const db = c.env.DB;
  const offerId = c.req.param('offer_id');

  const offer = await db
    .prepare(
      `SELECT id, seller_user_id, product_id, title, quantity_available, quantity_unit, min_price_lkr_cents, available_from, available_to, origin_ds_id, notes, status, created_at, updated_at, published_at FROM sell_offers WHERE id = ? AND status <> 'deleted'`
    )
    .bind(offerId)
    .first<OfferRow>();

  if (!offer) {
    return c.json({ error: { code: 'NOT_FOUND' as const, message: 'Offer not found' } }, 404);
  }

  if (offer.seller_user_id !== user.id) {
    return c.json({ error: { code: 'FORBIDDEN' as const, message: 'Access denied' } }, 403);
  }

  const deliveryResult = await db
    .prepare('SELECT ds_division_id FROM sell_offer_delivery_ds WHERE offer_id = ?')
    .bind(offerId)
    .all<{ ds_division_id: string }>();

  return c.json({
    data: {
      ...offer,
      delivery_ds_ids: deliveryResult.results.map((r) => r.ds_division_id),
    },
  });
});

// PATCH /api/seller/offers/:offer_id
app.patch('/:offer_id', async (c) => {
  const user = c.get('user')!;
  const db = c.env.DB;
  const currentDate = c.get('currentDate');
  const offerId = c.req.param('offer_id');
  const body = (await c.req.json()) as Record<string, unknown>;

  const existing = await db
    .prepare(
      `SELECT id, seller_user_id, product_id, title, quantity_available, quantity_unit, min_price_lkr_cents, available_from, available_to, origin_ds_id, notes, status, created_at, updated_at, published_at FROM sell_offers WHERE id = ? AND status <> 'deleted'`
    )
    .bind(offerId)
    .first<OfferRow>();

  if (!existing) {
    return c.json({ error: { code: 'NOT_FOUND' as const, message: 'Offer not found' } }, 404);
  }

  if (existing.seller_user_id !== user.id) {
    return c.json({ error: { code: 'FORBIDDEN' as const, message: 'Access denied' } }, 403);
  }

  const fields: Record<string, string> = {};
  const updates: string[] = [];
  const values: unknown[] = [];

  const addUpdate = (col: string, val: unknown) => {
    updates.push(`${col} = ?`);
    values.push(val);
  };

  const productId = 'product_id' in body ? body.product_id : existing.product_id;
  const quantityUnit = 'quantity_unit' in body ? body.quantity_unit : existing.quantity_unit;
  const availableFrom = 'available_from' in body ? body.available_from : existing.available_from;
  const availableTo = 'available_to' in body ? body.available_to : existing.available_to;
  const originDsId = 'origin_ds_id' in body ? body.origin_ds_id : existing.origin_ds_id;
  const minPrice =
    'min_price_lkr_cents' in body ? body.min_price_lkr_cents : existing.min_price_lkr_cents;
  const quantityAvailable =
    'quantity_available' in body ? body.quantity_available : existing.quantity_available;

  if ('product_id' in body) {
    if (!body.product_id || typeof body.product_id !== 'string') {
      fields.product_id = 'Product is required.';
    } else {
      const leafCheck = await validateLeafProduct(db, body.product_id as string);
      if (!leafCheck.valid) {
        fields.product_id = 'Please select a specific variety.';
      }
    }
  }

  if ('quantity_available' in body) {
    if (typeof quantityAvailable !== 'number' || quantityAvailable <= 0) {
      fields.quantity_available = 'Quantity must be greater than 0.';
    }
  }

  if ('min_price_lkr_cents' in body) {
    if (typeof minPrice !== 'number' || minPrice < 0) {
      fields.min_price_lkr_cents = 'Price must be zero or greater.';
    }
  }

  if ('available_from' in body) {
    if (!availableFrom || typeof availableFrom !== 'string') {
      fields.available_from = 'Start date is required.';
    } else if (!isValidIsoDate(availableFrom)) {
      fields.available_from = 'Use a valid YYYY-MM-DD date.';
    }
  }

  if ('available_to' in body) {
    if (!availableTo || typeof availableTo !== 'string') {
      fields.available_to = 'End date is required.';
    } else if (!isValidIsoDate(availableTo)) {
      fields.available_to = 'Use a valid YYYY-MM-DD date.';
    }
  }

  if ('available_from' in body || 'available_to' in body) {
    if (
      isValidIsoDate(availableFrom) &&
      isValidIsoDate(availableTo) &&
      availableFrom > availableTo
    ) {
      fields.available_to = 'End date must be on or after start date.';
    }
    if (
      isValidIsoDate(availableTo) &&
      existing.status !== 'draft' &&
      isStaleEnd(availableTo, currentDate)
    ) {
      fields.available_to = 'End date must be today or later for a published listing.';
    }
  }

  if ('origin_ds_id' in body) {
    if (!originDsId || typeof originDsId !== 'string') {
      fields.origin_ds_id = 'Origin DS division is required.';
    } else {
      const ds = await db
        .prepare('SELECT id FROM ds_divisions WHERE id = ?')
        .bind(originDsId)
        .first<{ id: string }>();
      if (!ds) fields.origin_ds_id = 'DS division does not exist.';
    }
  }

  let deliveryDsIds: string[] | undefined = undefined;
  if ('delivery_ds_ids' in body) {
    deliveryDsIds = Array.isArray(body.delivery_ds_ids) ? (body.delivery_ds_ids as string[]) : [];
    if (deliveryDsIds.length > 0) {
      const placeholders = deliveryDsIds.map(() => '?').join(',');
      const dsResult = await db
        .prepare(`SELECT id FROM ds_divisions WHERE id IN (${placeholders})`)
        .bind(...deliveryDsIds)
        .all<{ id: string }>();
      const foundIds = new Set(dsResult.results.map((r) => r.id));
      const missing = deliveryDsIds.filter((id) => !foundIds.has(id));
      if (missing.length > 0) {
        fields.delivery_ds_ids = 'One or more delivery DS divisions do not exist.';
      }
    }
  }

  if (Object.keys(fields).length > 0) {
    return c.json(validationError(fields), 400);
  }

  if ('product_id' in body) addUpdate('product_id', productId);
  if ('title' in body) addUpdate('title', body.title ?? null);
  if ('quantity_available' in body) addUpdate('quantity_available', quantityAvailable);
  if ('quantity_unit' in body) addUpdate('quantity_unit', quantityUnit);
  if ('min_price_lkr_cents' in body) addUpdate('min_price_lkr_cents', minPrice);
  if ('available_from' in body) addUpdate('available_from', availableFrom);
  if ('available_to' in body) addUpdate('available_to', availableTo);
  if ('origin_ds_id' in body) addUpdate('origin_ds_id', originDsId);
  if ('notes' in body) addUpdate('notes', body.notes ?? null);

  const nowIso = new Date().toISOString();
  updates.push('updated_at = ?');
  values.push(nowIso);

  if (updates.length > 0) {
    const sql = `UPDATE sell_offers SET ${updates.join(', ')} WHERE id = ?`;
    values.push(offerId);
    await db
      .prepare(sql)
      .bind(...values)
      .run();
  }

  if (deliveryDsIds !== undefined) {
    await db.prepare('DELETE FROM sell_offer_delivery_ds WHERE offer_id = ?').bind(offerId).run();
    for (const dsId of deliveryDsIds) {
      await db
        .prepare(
          'INSERT INTO sell_offer_delivery_ds (offer_id, ds_division_id, created_at) VALUES (?, ?, ?)'
        )
        .bind(offerId, dsId, nowIso)
        .run();
    }
  }

  const offer = await db
    .prepare(
      `SELECT id, seller_user_id, product_id, title, quantity_available, quantity_unit, min_price_lkr_cents, available_from, available_to, origin_ds_id, notes, status, created_at, updated_at, published_at FROM sell_offers WHERE id = ?`
    )
    .bind(offerId)
    .first<OfferRow>();

  const deliveryResult = await db
    .prepare('SELECT ds_division_id FROM sell_offer_delivery_ds WHERE offer_id = ?')
    .bind(offerId)
    .all<{ ds_division_id: string }>();

  return c.json({
    data: {
      ...offer,
      delivery_ds_ids: deliveryResult.results.map((r) => r.ds_division_id),
    },
  });
});

// POST /api/seller/offers/:offer_id/publish
app.post('/:offer_id/publish', async (c) => {
  const user = c.get('user')!;
  const db = c.env.DB;
  const currentDate = c.get('currentDate');
  const offerId = c.req.param('offer_id');

  const offer = await db
    .prepare(
      `SELECT id, seller_user_id, product_id, quantity_available, quantity_unit, min_price_lkr_cents, available_from, available_to, origin_ds_id, status FROM sell_offers WHERE id = ? AND status <> 'deleted'`
    )
    .bind(offerId)
    .first<OfferRow>();

  if (!offer) {
    return c.json({ error: { code: 'NOT_FOUND' as const, message: 'Offer not found' } }, 404);
  }

  if (offer.seller_user_id !== user.id) {
    return c.json({ error: { code: 'FORBIDDEN' as const, message: 'Access denied' } }, 403);
  }

  if (offer.status !== 'draft') {
    return c.json(
      {
        error: {
          code: 'CONFLICT' as const,
          message: 'Only draft offers can be published. Renew or resume this offer instead.',
        },
      },
      409
    );
  }

  const fields: Record<string, string> = {};

  if (!offer.product_id) fields.product_id = 'Product is required.';
  if (typeof offer.quantity_available !== 'number' || offer.quantity_available <= 0)
    fields.quantity_available = 'Quantity must be greater than 0.';
  if (!offer.quantity_unit) fields.quantity_unit = 'Unit is required.';
  if (typeof offer.min_price_lkr_cents !== 'number' || offer.min_price_lkr_cents < 0)
    fields.min_price_lkr_cents = 'Price must be zero or greater.';
  if (!offer.available_from) fields.available_from = 'Start date is required.';
  else if (!isValidIsoDate(offer.available_from))
    fields.available_from = 'Use a valid YYYY-MM-DD date.';
  if (!offer.available_to) fields.available_to = 'End date is required.';
  else if (!isValidIsoDate(offer.available_to))
    fields.available_to = 'Use a valid YYYY-MM-DD date.';
  if (!offer.origin_ds_id) fields.origin_ds_id = 'Origin DS division is required.';

  if (offer.product_id) {
    const leafCheck = await validateLeafProduct(db, offer.product_id);
    if (!leafCheck.valid) {
      fields.product_id = 'Please select a specific variety.';
    } else if (offer.quantity_unit !== leafCheck.product!.default_unit) {
      fields.quantity_unit = `Unit must be ${leafCheck.product!.default_unit}.`;
    }
  }

  if (offer.origin_ds_id) {
    const ds = await db
      .prepare('SELECT id FROM ds_divisions WHERE id = ?')
      .bind(offer.origin_ds_id)
      .first<{ id: string }>();
    if (!ds) fields.origin_ds_id = 'DS division does not exist.';
  }

  const deliveryResult = await db
    .prepare('SELECT ds_division_id FROM sell_offer_delivery_ds WHERE offer_id = ?')
    .bind(offerId)
    .all<{ ds_division_id: string }>();
  const deliveryIds = deliveryResult.results.map((r) => r.ds_division_id);
  if (deliveryIds.length > 0) {
    const placeholders = deliveryIds.map(() => '?').join(',');
    const dsResult = await db
      .prepare(`SELECT id FROM ds_divisions WHERE id IN (${placeholders})`)
      .bind(...deliveryIds)
      .all<{ id: string }>();
    const foundIds = new Set(dsResult.results.map((r) => r.id));
    const missing = deliveryIds.filter((id) => !foundIds.has(id));
    if (missing.length > 0) {
      fields.delivery_ds_ids = 'One or more delivery DS divisions do not exist.';
    }
  }

  if (
    isValidIsoDate(offer.available_from) &&
    isValidIsoDate(offer.available_to) &&
    offer.available_from > offer.available_to
  ) {
    fields.available_to = 'End date must be on or after start date.';
  }

  if (isValidIsoDate(offer.available_to) && isStaleEnd(offer.available_to, currentDate)) {
    fields.available_to = 'End date must be today or later to publish.';
  }

  if (Object.keys(fields).length > 0) {
    return c.json(
      {
        error: {
          code: 'VALIDATION_ERROR' as const,
          message: 'Offer cannot be published. Fix the fields below.',
          fields,
        },
      },
      400
    );
  }

  const nowIso = new Date().toISOString();
  await db
    .prepare('UPDATE sell_offers SET status = ?, published_at = ?, updated_at = ? WHERE id = ?')
    .bind('published', nowIso, nowIso, offerId)
    .run();

  const updated = await db
    .prepare(
      `SELECT id, seller_user_id, product_id, title, quantity_available, quantity_unit, min_price_lkr_cents, available_from, available_to, origin_ds_id, notes, status, created_at, updated_at, published_at FROM sell_offers WHERE id = ?`
    )
    .bind(offerId)
    .first<OfferRow>();

  return c.json({
    data: {
      ...updated,
      delivery_ds_ids: deliveryIds,
    },
  });
});

// POST /api/seller/offers/:offer_id/pause
app.post('/:offer_id/pause', async (c) => {
  const user = c.get('user')!;
  const db = c.env.DB;
  const offerId = c.req.param('offer_id');

  const offer = await db
    .prepare(
      "SELECT id, seller_user_id, status FROM sell_offers WHERE id = ? AND status <> 'deleted'"
    )
    .bind(offerId)
    .first<{ id: string; seller_user_id: string; status: string }>();

  if (!offer) {
    return c.json({ error: { code: 'NOT_FOUND' as const, message: 'Offer not found' } }, 404);
  }

  if (offer.seller_user_id !== user.id) {
    return c.json({ error: { code: 'FORBIDDEN' as const, message: 'Access denied' } }, 403);
  }

  if (offer.status !== 'published') {
    return c.json(
      {
        error: {
          code: 'CONFLICT' as const,
          message: 'Only published offers can be paused.',
        },
      },
      409
    );
  }

  const nowIso = new Date().toISOString();
  await db
    .prepare('UPDATE sell_offers SET status = ?, updated_at = ? WHERE id = ?')
    .bind('paused', nowIso, offerId)
    .run();

  const updated = await db
    .prepare(
      `SELECT id, seller_user_id, product_id, title, quantity_available, quantity_unit, min_price_lkr_cents, available_from, available_to, origin_ds_id, notes, status, created_at, updated_at, published_at FROM sell_offers WHERE id = ?`
    )
    .bind(offerId)
    .first<OfferRow>();

  const deliveryResult = await db
    .prepare('SELECT ds_division_id FROM sell_offer_delivery_ds WHERE offer_id = ?')
    .bind(offerId)
    .all<{ ds_division_id: string }>();

  return c.json({
    data: {
      ...updated,
      delivery_ds_ids: deliveryResult.results.map((r) => r.ds_division_id),
    },
  });
});

// POST /api/seller/offers/:offer_id/unpause
app.post('/:offer_id/unpause', async (c) => {
  const user = c.get('user')!;
  const db = c.env.DB;
  const currentDate = c.get('currentDate');
  const offerId = c.req.param('offer_id');

  const offer = await db
    .prepare(
      "SELECT id, seller_user_id, status, published_at, available_from, available_to FROM sell_offers WHERE id = ? AND status <> 'deleted'"
    )
    .bind(offerId)
    .first<{
      id: string;
      seller_user_id: string;
      status: string;
      published_at: string | null;
      available_from: string;
      available_to: string;
    }>();

  if (!offer) {
    return c.json({ error: { code: 'NOT_FOUND' as const, message: 'Offer not found' } }, 404);
  }

  if (offer.seller_user_id !== user.id) {
    return c.json({ error: { code: 'FORBIDDEN' as const, message: 'Access denied' } }, 403);
  }

  if (offer.status !== 'paused') {
    return c.json(
      {
        error: {
          code: 'CONFLICT' as const,
          message: 'Only paused offers can be resumed. Renew expired offers instead.',
        },
      },
      409
    );
  }

  const resumeFields: Record<string, string> = {};
  if (!isValidIsoDate(offer.available_from))
    resumeFields.available_from = 'Use a valid YYYY-MM-DD date.';
  if (!isValidIsoDate(offer.available_to))
    resumeFields.available_to = 'Use a valid YYYY-MM-DD date.';
  if (Object.keys(resumeFields).length > 0) {
    return c.json(
      {
        error: {
          code: 'VALIDATION_ERROR' as const,
          message: 'Offer cannot be resumed. Fix the fields below.',
          fields: resumeFields,
        },
      },
      400
    );
  }

  if (isStaleEnd(offer.available_to, currentDate)) {
    return c.json(
      {
        error: {
          code: 'VALIDATION_ERROR' as const,
          message: 'Offer cannot be resumed. Fix the fields below.',
          fields: { available_to: 'End date must be today or later to resume.' },
        },
      },
      400
    );
  }

  const nowIso = new Date().toISOString();
  const publishedAt = offer.published_at ?? nowIso;
  await db
    .prepare('UPDATE sell_offers SET status = ?, published_at = ?, updated_at = ? WHERE id = ?')
    .bind('published', publishedAt, nowIso, offerId)
    .run();

  const updated = await db
    .prepare(
      `SELECT id, seller_user_id, product_id, title, quantity_available, quantity_unit, min_price_lkr_cents, available_from, available_to, origin_ds_id, notes, status, created_at, updated_at, published_at FROM sell_offers WHERE id = ?`
    )
    .bind(offerId)
    .first<OfferRow>();

  const deliveryResult = await db
    .prepare('SELECT ds_division_id FROM sell_offer_delivery_ds WHERE offer_id = ?')
    .bind(offerId)
    .all<{ ds_division_id: string }>();

  return c.json({
    data: {
      ...updated,
      delivery_ds_ids: deliveryResult.results.map((r) => r.ds_division_id),
    },
  });
});

// POST /api/seller/offers/:offer_id/renew
app.post('/:offer_id/renew', async (c) => {
  const user = c.get('user')!;
  const db = c.env.DB;
  const currentDate = c.get('currentDate');
  const offerId = c.req.param('offer_id');

  const existing = await db
    .prepare('SELECT id, seller_user_id, status, available_to FROM sell_offers WHERE id = ?')
    .bind(offerId)
    .first<{
      id: string;
      seller_user_id: string;
      status: string;
      available_to: string;
    }>();

  if (!existing) {
    return c.json({ error: { code: 'NOT_FOUND' as const, message: 'Offer not found' } }, 404);
  }
  if (existing.seller_user_id !== user.id) {
    return c.json({ error: { code: 'FORBIDDEN' as const, message: 'Access denied' } }, 403);
  }

  const effectivelyExpired =
    existing.status === 'expired' ||
    (['published', 'paused'].includes(existing.status) &&
      isValidIsoDate(existing.available_to) &&
      isStaleEnd(existing.available_to, currentDate));

  if (!effectivelyExpired) {
    return c.json(
      {
        error: {
          code: 'CONFLICT' as const,
          message: 'Only expired offers can be renewed.',
        },
      },
      409
    );
  }

  const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
  const fields: Record<string, string> = {};
  const availableFrom = body?.available_from;
  const availableTo = body?.available_to;

  if (body) {
    const allowedFields = new Set(['available_from', 'available_to']);
    for (const key of Object.keys(body)) {
      if (!allowedFields.has(key)) fields[key] = 'Unexpected field.';
    }
  }

  if (!availableFrom || typeof availableFrom !== 'string')
    fields.available_from = 'Start date is required.';
  else if (!isValidIsoDate(availableFrom)) fields.available_from = 'Use a valid YYYY-MM-DD date.';
  if (!availableTo || typeof availableTo !== 'string')
    fields.available_to = 'End date is required.';
  else if (!isValidIsoDate(availableTo)) fields.available_to = 'Use a valid YYYY-MM-DD date.';

  if (isValidIsoDate(availableFrom) && availableFrom < currentDate)
    fields.available_from = 'Start date must be today or later.';
  if (isValidIsoDate(availableFrom) && isValidIsoDate(availableTo) && availableFrom > availableTo) {
    fields.available_to = 'End date must be on or after start date.';
  }

  if (Object.keys(fields).length > 0) {
    return c.json(validationError(fields), 400);
  }

  const nowIso = new Date().toISOString();
  await db
    .prepare(
      'UPDATE sell_offers SET available_from = ?, available_to = ?, status = ?, published_at = ?, updated_at = ? WHERE id = ?'
    )
    .bind(availableFrom, availableTo, 'published', nowIso, nowIso, offerId)
    .run();

  const updated = await db
    .prepare(
      `SELECT id, seller_user_id, product_id, title, quantity_available, quantity_unit, min_price_lkr_cents, available_from, available_to, origin_ds_id, notes, status, created_at, updated_at, published_at FROM sell_offers WHERE id = ?`
    )
    .bind(offerId)
    .first<OfferRow>();

  if (!updated) {
    return c.json({ error: { code: 'NOT_FOUND' as const, message: 'Offer not found' } }, 404);
  }

  const deliveryResult = await db
    .prepare('SELECT ds_division_id FROM sell_offer_delivery_ds WHERE offer_id = ?')
    .bind(offerId)
    .all<{ ds_division_id: string }>();

  return c.json({
    data: {
      ...updated,
      delivery_ds_ids: deliveryResult.results.map((r) => r.ds_division_id),
    },
  });
});

// DELETE /api/seller/offers/:offer_id
app.delete('/:offer_id', async (c) => {
  const user = c.get('user')!;
  const db = c.env.DB;
  const offerId = c.req.param('offer_id');

  const offer = await db
    .prepare("SELECT id, seller_user_id FROM sell_offers WHERE id = ? AND status <> 'deleted'")
    .bind(offerId)
    .first<{ id: string; seller_user_id: string }>();

  if (!offer) {
    return c.json({ error: { code: 'NOT_FOUND' as const, message: 'Offer not found' } }, 404);
  }
  if (offer.seller_user_id !== user.id) {
    return c.json({ error: { code: 'FORBIDDEN' as const, message: 'Access denied' } }, 403);
  }

  await db
    .prepare('UPDATE sell_offers SET status = ?, updated_at = ? WHERE id = ?')
    .bind('deleted', new Date().toISOString(), offerId)
    .run();

  return c.body(null, 204);
});

// GET /api/seller/offers/:offer_id/matches
app.get('/:offer_id/matches', async (c) => {
  const user = c.get('user')!;
  const db = c.env.DB;
  const currentDate = c.get('currentDate');
  const offerId = c.req.param('offer_id');

  const sellOffer = await loadSellOffer(db, offerId);
  if (!sellOffer) {
    return c.json({ error: { code: 'NOT_FOUND' as const, message: 'Offer not found' } }, 404);
  }
  if (sellOffer.seller_user_id !== user.id) {
    return c.json({ error: { code: 'FORBIDDEN' as const, message: 'Access denied' } }, 403);
  }

  if (sellOffer.status !== 'published' || isStaleEnd(sellOffer.available_to, currentDate)) {
    return c.json(
      {
        error: {
          code: 'CONFLICT' as const,
          message:
            'This offer is not currently available for matching. Renew or unpause an active, non-stale offer to find buyers.',
        },
      },
      409
    );
  }

  const buyRequests = await loadPublishedBuyRequestsForVariety(
    db,
    sellOffer.product_id,
    currentDate
  );
  const transportServices = await loadPublishedTransportServices(db, currentDate);
  const results = matchForSeller(sellOffer, buyRequests, transportServices);

  const page = parseInt(c.req.query('page') ?? '1', 10);
  const pageSize = parseInt(c.req.query('page_size') ?? '20', 10);
  const limit = Math.max(1, Math.min(pageSize, 100));
  const offset = (Math.max(1, page) - 1) * limit;

  const paginated = results.slice(offset, offset + limit);

  return c.json({
    data: paginated,
    meta: {
      page,
      page_size: limit,
      total: results.length,
      has_next: offset + paginated.length < results.length,
    },
  });
});

export default app;
