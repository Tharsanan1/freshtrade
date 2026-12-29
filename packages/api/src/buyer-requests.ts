import { Hono } from 'hono';
import type { Env } from './index';
import { requireAuth } from './auth/middleware';
import { matchForBuyer } from './matching';
import { isStaleEnd, isValidIsoDate } from './time';
import {
  loadBuyRequest,
  loadPublishedSellOffersForVarieties,
  loadPublishedTransportServices,
} from './matching/db-loader';

const app = new Hono<Env>();
app.use('*', requireAuth);

const VALID_RECURRENCES = new Set(['one_time', 'daily', 'weekly', 'monthly']);

type RequestRow = {
  id: string;
  buyer_user_id: string;
  product_id: string;
  title: string | null;
  quantity_required: number;
  quantity_unit: string;
  max_price_lkr_cents: number;
  needed_from: string;
  needed_to: string;
  notes: string | null;
  recurrence: 'one_time' | 'daily' | 'weekly' | 'monthly';
  auto_approve: number;
  status: string;
  created_at: string;
  updated_at: string;
  published_at: string | null;
};

function formatRequestRow(r: RequestRow) {
  return {
    ...r,
    recurrence: r.recurrence ?? 'one_time',
    auto_approve: Boolean(r.auto_approve),
  };
}

function validationError(fields: Record<string, string>) {
  return {
    error: { code: 'VALIDATION_ERROR' as const, message: 'Some fields need attention.', fields },
  };
}

// POST /api/buyer/requests
app.post('/', async (c) => {
  const user = c.get('user')!;
  const db = c.env.DB;
  const currentDate = c.get('currentDate');
  const body = (await c.req.json()) as Record<string, unknown>;

  const fields: Record<string, string> = {};

  const productId = body.product_id;
  const title = body.title ?? null;
  const quantityRequired = body.quantity_required;
  const quantityUnit = body.quantity_unit;
  const maxPrice = body.max_price_lkr_cents;
  const neededFrom = body.needed_from;
  const neededTo = body.needed_to;
  const collectionDsIds: string[] = Array.isArray(body.collection_ds_ids)
    ? (body.collection_ds_ids as string[])
    : [];
  const notes = body.notes ?? null;
  const status = body.status ?? 'draft';
  const recurrence = body.recurrence === undefined ? 'one_time' : body.recurrence;
  const autoApprove = body.auto_approve === undefined ? false : body.auto_approve;

  if (typeof recurrence !== 'string' || !VALID_RECURRENCES.has(recurrence)) {
    fields.recurrence = 'Order frequency must be one_time, daily, weekly, or monthly.';
  }
  if (typeof autoApprove !== 'boolean') {
    fields.auto_approve = 'Auto-approve must be true or false.';
  }

  if (!productId || typeof productId !== 'string') fields.product_id = 'Product is required.';
  if (quantityRequired === undefined || quantityRequired === null)
    fields.quantity_required = 'Quantity is required.';
  if (!quantityUnit || typeof quantityUnit !== 'string') fields.quantity_unit = 'Unit is required.';
  if (maxPrice === undefined || maxPrice === null)
    fields.max_price_lkr_cents = 'Price is required.';
  if (!neededFrom || typeof neededFrom !== 'string') fields.needed_from = 'Start date is required.';
  else if (!isValidIsoDate(neededFrom)) fields.needed_from = 'Use a valid YYYY-MM-DD date.';
  if (!neededTo || typeof neededTo !== 'string') fields.needed_to = 'End date is required.';
  else if (!isValidIsoDate(neededTo)) fields.needed_to = 'Use a valid YYYY-MM-DD date.';
  if (!status || !['draft', 'published'].includes(status as string))
    fields.status = 'Status must be draft or published.';

  if (typeof quantityRequired === 'number' && quantityRequired <= 0) {
    fields.quantity_required = 'Quantity must be greater than 0.';
  } else if (
    quantityRequired !== undefined &&
    quantityRequired !== null &&
    typeof quantityRequired !== 'number'
  ) {
    fields.quantity_required = 'Quantity must be a number.';
  }

  if (typeof maxPrice === 'number' && maxPrice < 0) {
    fields.max_price_lkr_cents = 'Price must be zero or greater.';
  } else if (maxPrice !== undefined && maxPrice !== null && typeof maxPrice !== 'number') {
    fields.max_price_lkr_cents = 'Price must be a number.';
  }

  if (isValidIsoDate(neededFrom) && isValidIsoDate(neededTo) && neededFrom > neededTo) {
    fields.needed_to = 'End date must be on or after start date.';
  }

  if (status === 'published' && isValidIsoDate(neededTo) && isStaleEnd(neededTo, currentDate)) {
    fields.needed_to = 'End date must be today or later to publish.';
  }

  const acceptableVarietyIds: string[] = Array.isArray(body.acceptable_variety_ids)
    ? (body.acceptable_variety_ids as string[])
    : [];

  let product: { id: string; default_unit: string; status: string } | null = null;
  if (typeof productId === 'string') {
    product = await db
      .prepare('SELECT id, default_unit, status FROM products WHERE id = ?')
      .bind(productId)
      .first<{ id: string; default_unit: string; status: string }>();
    if (!product) {
      fields.product_id = 'Product does not exist.';
    } else if (product.status !== 'active') {
      fields.product_id = 'Product is not active.';
    }
  }

  const effectiveUnit = typeof quantityUnit === 'string' ? quantityUnit : '';
  if (product && effectiveUnit && effectiveUnit !== product.default_unit) {
    fields.quantity_unit = `Unit must be ${product.default_unit}.`;
  }

  if (collectionDsIds.length > 0) {
    const placeholders = collectionDsIds.map(() => '?').join(',');
    const dsResult = await db
      .prepare(`SELECT id FROM ds_divisions WHERE id IN (${placeholders})`)
      .bind(...collectionDsIds)
      .all<{ id: string }>();
    const foundIds = new Set(dsResult.results.map((r) => r.id));
    const missing = collectionDsIds.filter((id) => !foundIds.has(id));
    if (missing.length > 0) {
      fields.collection_ds_ids = 'One or more collection DS divisions do not exist.';
    }
  }

  if (acceptableVarietyIds.length > 0) {
    const placeholders = acceptableVarietyIds.map(() => '?').join(',');
    const varietyResult = await db
      .prepare(`SELECT id FROM products WHERE id IN (${placeholders}) AND parent_id IS NOT NULL`)
      .bind(...acceptableVarietyIds)
      .all<{ id: string }>();
    const foundIds = new Set(varietyResult.results.map((r) => r.id));
    const missing = acceptableVarietyIds.filter((id) => !foundIds.has(id));
    if (missing.length > 0) {
      fields.acceptable_variety_ids = 'One or more varieties are invalid.';
    }
  }

  if (Object.keys(fields).length > 0) {
    return c.json(validationError(fields), 400);
  }

  const nowIso = new Date().toISOString();
  const requestId = crypto.randomUUID();
  const publishedAt = status === 'published' ? nowIso : null;

  await db
    .prepare(
      `INSERT INTO buy_requests (id, buyer_user_id, product_id, title, quantity_required, quantity_unit, max_price_lkr_cents, needed_from, needed_to, notes, recurrence, auto_approve, status, created_at, updated_at, published_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      requestId,
      user.id,
      productId,
      title,
      quantityRequired,
      quantityUnit,
      maxPrice,
      neededFrom,
      neededTo,
      notes,
      recurrence,
      autoApprove ? 1 : 0,
      status,
      nowIso,
      nowIso,
      publishedAt
    )
    .run();

  for (const dsId of collectionDsIds) {
    await db
      .prepare(
        'INSERT INTO buy_request_collection_ds (request_id, ds_division_id, created_at) VALUES (?, ?, ?)'
      )
      .bind(requestId, dsId, nowIso)
      .run();
  }

  const varietyIdsToStore =
    acceptableVarietyIds.length > 0 ? acceptableVarietyIds : [productId as string];
  for (const vId of varietyIdsToStore) {
    await db
      .prepare(
        'INSERT OR IGNORE INTO buyer_request_products (request_id, product_id, created_at) VALUES (?, ?, ?)'
      )
      .bind(requestId, vId, nowIso)
      .run();
  }

  const request = await db
    .prepare(
      `SELECT id, buyer_user_id, product_id, title, quantity_required, quantity_unit, max_price_lkr_cents, needed_from, needed_to, notes, recurrence, auto_approve, status, created_at, updated_at, published_at FROM buy_requests WHERE id = ?`
    )
    .bind(requestId)
    .first<RequestRow>();

  const collectionResult = await db
    .prepare('SELECT ds_division_id FROM buy_request_collection_ds WHERE request_id = ?')
    .bind(requestId)
    .all<{ ds_division_id: string }>();

  const varietyResult = await db
    .prepare('SELECT product_id FROM buyer_request_products WHERE request_id = ?')
    .bind(requestId)
    .all<{ product_id: string }>();

  return c.json(
    {
      data: {
        ...formatRequestRow(request!),
        collection_ds_ids: collectionResult.results.map((r) => r.ds_division_id),
        acceptable_varieties: varietyResult.results.map((r) => r.product_id),
      },
    },
    201
  );
});

// GET /api/buyer/requests
app.get('/', async (c) => {
  const user = c.get('user')!;
  const db = c.env.DB;
  const statusFilter = c.req.query('status');

  const countSql = statusFilter
    ? `SELECT COUNT(*) as total FROM buy_requests WHERE buyer_user_id = ? AND status <> 'deleted' AND status = ?`
    : `SELECT COUNT(*) as total FROM buy_requests WHERE buyer_user_id = ? AND status <> 'deleted'`;
  let sql =
    "SELECT id, buyer_user_id, product_id, title, quantity_required, quantity_unit, max_price_lkr_cents, needed_from, needed_to, notes, recurrence, auto_approve, status, created_at, updated_at, published_at FROM buy_requests WHERE buyer_user_id = ? AND status <> 'deleted'";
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
    .all<RequestRow>();

  const requestIds = result.results.map((r) => r.id);
  const collectionMap: Record<string, string[]> = {};
  if (requestIds.length > 0) {
    const placeholders = requestIds.map(() => '?').join(',');
    const dsResult = await db
      .prepare(
        `SELECT request_id, ds_division_id FROM buy_request_collection_ds WHERE request_id IN (${placeholders})`
      )
      .bind(...requestIds)
      .all<{ request_id: string; ds_division_id: string }>();
    for (const row of dsResult.results) {
      if (!collectionMap[row.request_id]) collectionMap[row.request_id] = [];
      collectionMap[row.request_id].push(row.ds_division_id);
    }
  }

  const data = result.results.map((r) => ({
    ...formatRequestRow(r),
    collection_ds_ids: collectionMap[r.id] ?? [],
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

// GET /api/buyer/requests/:request_id
app.get('/:request_id', async (c) => {
  const user = c.get('user')!;
  const db = c.env.DB;
  const requestId = c.req.param('request_id');

  const request = await db
    .prepare(
      `SELECT id, buyer_user_id, product_id, title, quantity_required, quantity_unit, max_price_lkr_cents, needed_from, needed_to, notes, recurrence, auto_approve, status, created_at, updated_at, published_at FROM buy_requests WHERE id = ? AND status <> 'deleted'`
    )
    .bind(requestId)
    .first<RequestRow>();

  if (!request) {
    return c.json({ error: { code: 'NOT_FOUND' as const, message: 'Request not found' } }, 404);
  }

  if (request.buyer_user_id !== user.id) {
    return c.json({ error: { code: 'FORBIDDEN' as const, message: 'Access denied' } }, 403);
  }

  const collectionResult = await db
    .prepare('SELECT ds_division_id FROM buy_request_collection_ds WHERE request_id = ?')
    .bind(requestId)
    .all<{ ds_division_id: string }>();

  return c.json({
    data: {
      ...formatRequestRow(request),
      collection_ds_ids: collectionResult.results.map((r) => r.ds_division_id),
    },
  });
});

// PATCH /api/buyer/requests/:request_id
app.patch('/:request_id', async (c) => {
  const user = c.get('user')!;
  const db = c.env.DB;
  const currentDate = c.get('currentDate');
  const requestId = c.req.param('request_id');
  const body = (await c.req.json()) as Record<string, unknown>;

  const existing = await db
    .prepare(
      `SELECT id, buyer_user_id, product_id, title, quantity_required, quantity_unit, max_price_lkr_cents, needed_from, needed_to, notes, recurrence, auto_approve, status, created_at, updated_at, published_at FROM buy_requests WHERE id = ? AND status <> 'deleted'`
    )
    .bind(requestId)
    .first<RequestRow>();

  if (!existing) {
    return c.json({ error: { code: 'NOT_FOUND' as const, message: 'Request not found' } }, 404);
  }

  if (existing.buyer_user_id !== user.id) {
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
  const neededFrom = 'needed_from' in body ? body.needed_from : existing.needed_from;
  const neededTo = 'needed_to' in body ? body.needed_to : existing.needed_to;
  const maxPrice =
    'max_price_lkr_cents' in body ? body.max_price_lkr_cents : existing.max_price_lkr_cents;
  const quantityRequired =
    'quantity_required' in body ? body.quantity_required : existing.quantity_required;

  if ('recurrence' in body) {
    if (typeof body.recurrence !== 'string' || !VALID_RECURRENCES.has(body.recurrence)) {
      fields.recurrence = 'Order frequency must be one_time, daily, weekly, or monthly.';
    }
  }
  if ('auto_approve' in body && typeof body.auto_approve !== 'boolean') {
    fields.auto_approve = 'Auto-approve must be true or false.';
  }

  if ('product_id' in body) {
    if (!body.product_id || typeof body.product_id !== 'string') {
      fields.product_id = 'Product is required.';
    } else {
      const product = await db
        .prepare('SELECT id, default_unit, status FROM products WHERE id = ?')
        .bind(body.product_id)
        .first<{ id: string; default_unit: string; status: string }>();
      if (!product) fields.product_id = 'Product does not exist.';
      else if (product.status !== 'active') fields.product_id = 'Product is not active.';
    }
  }

  if ('quantity_required' in body) {
    if (typeof quantityRequired !== 'number' || quantityRequired <= 0) {
      fields.quantity_required = 'Quantity must be greater than 0.';
    }
  }

  if ('max_price_lkr_cents' in body) {
    if (typeof maxPrice !== 'number' || maxPrice < 0) {
      fields.max_price_lkr_cents = 'Price must be zero or greater.';
    }
  }

  if ('needed_from' in body) {
    if (!neededFrom || typeof neededFrom !== 'string') {
      fields.needed_from = 'Start date is required.';
    } else if (!isValidIsoDate(neededFrom)) {
      fields.needed_from = 'Use a valid YYYY-MM-DD date.';
    }
  }

  if ('needed_to' in body) {
    if (!neededTo || typeof neededTo !== 'string') {
      fields.needed_to = 'End date is required.';
    } else if (!isValidIsoDate(neededTo)) {
      fields.needed_to = 'Use a valid YYYY-MM-DD date.';
    }
  }

  if ('needed_from' in body || 'needed_to' in body) {
    if (isValidIsoDate(neededFrom) && isValidIsoDate(neededTo) && neededFrom > neededTo) {
      fields.needed_to = 'End date must be on or after start date.';
    }
    if (
      isValidIsoDate(neededTo) &&
      existing.status !== 'draft' &&
      isStaleEnd(neededTo, currentDate)
    ) {
      fields.needed_to = 'End date must be today or later for a published listing.';
    }
  }

  let collectionDsIds: string[] | undefined = undefined;
  if ('collection_ds_ids' in body) {
    collectionDsIds = Array.isArray(body.collection_ds_ids)
      ? (body.collection_ds_ids as string[])
      : [];
    if (collectionDsIds.length > 0) {
      const placeholders = collectionDsIds.map(() => '?').join(',');
      const dsResult = await db
        .prepare(`SELECT id FROM ds_divisions WHERE id IN (${placeholders})`)
        .bind(...collectionDsIds)
        .all<{ id: string }>();
      const foundIds = new Set(dsResult.results.map((r) => r.id));
      const missing = collectionDsIds.filter((id) => !foundIds.has(id));
      if (missing.length > 0) {
        fields.collection_ds_ids = 'One or more collection DS divisions do not exist.';
      }
    }
  }

  if (Object.keys(fields).length > 0) {
    return c.json(validationError(fields), 400);
  }

  if ('product_id' in body) addUpdate('product_id', productId);
  if ('title' in body) addUpdate('title', body.title ?? null);
  if ('quantity_required' in body) addUpdate('quantity_required', quantityRequired);
  if ('quantity_unit' in body) addUpdate('quantity_unit', quantityUnit);
  if ('max_price_lkr_cents' in body) addUpdate('max_price_lkr_cents', maxPrice);
  if ('needed_from' in body) addUpdate('needed_from', neededFrom);
  if ('needed_to' in body) addUpdate('needed_to', neededTo);
  if ('notes' in body) addUpdate('notes', body.notes ?? null);
  if ('recurrence' in body) addUpdate('recurrence', body.recurrence);
  if ('auto_approve' in body) addUpdate('auto_approve', body.auto_approve ? 1 : 0);

  const nowIso = new Date().toISOString();
  updates.push('updated_at = ?');
  values.push(nowIso);

  if (updates.length > 0) {
    const sql = `UPDATE buy_requests SET ${updates.join(', ')} WHERE id = ?`;
    values.push(requestId);
    await db
      .prepare(sql)
      .bind(...values)
      .run();
  }

  if (collectionDsIds !== undefined) {
    await db
      .prepare('DELETE FROM buy_request_collection_ds WHERE request_id = ?')
      .bind(requestId)
      .run();
    for (const dsId of collectionDsIds) {
      await db
        .prepare(
          'INSERT INTO buy_request_collection_ds (request_id, ds_division_id, created_at) VALUES (?, ?, ?)'
        )
        .bind(requestId, dsId, nowIso)
        .run();
    }
  }

  const request = await db
    .prepare(
      `SELECT id, buyer_user_id, product_id, title, quantity_required, quantity_unit, max_price_lkr_cents, needed_from, needed_to, notes, recurrence, auto_approve, status, created_at, updated_at, published_at FROM buy_requests WHERE id = ?`
    )
    .bind(requestId)
    .first<RequestRow>();

  const collectionResult = await db
    .prepare('SELECT ds_division_id FROM buy_request_collection_ds WHERE request_id = ?')
    .bind(requestId)
    .all<{ ds_division_id: string }>();

  return c.json({
    data: {
      ...formatRequestRow(request!),
      collection_ds_ids: collectionResult.results.map((r) => r.ds_division_id),
    },
  });
});

// POST /api/buyer/requests/:request_id/publish
app.post('/:request_id/publish', async (c) => {
  const user = c.get('user')!;
  const db = c.env.DB;
  const currentDate = c.get('currentDate');
  const requestId = c.req.param('request_id');

  const request = await db
    .prepare(
      `SELECT id, buyer_user_id, product_id, quantity_required, quantity_unit, max_price_lkr_cents, needed_from, needed_to, status FROM buy_requests WHERE id = ? AND status <> 'deleted'`
    )
    .bind(requestId)
    .first<RequestRow>();

  if (!request) {
    return c.json({ error: { code: 'NOT_FOUND' as const, message: 'Request not found' } }, 404);
  }

  if (request.buyer_user_id !== user.id) {
    return c.json({ error: { code: 'FORBIDDEN' as const, message: 'Access denied' } }, 403);
  }

  if (request.status !== 'draft') {
    return c.json(
      {
        error: {
          code: 'CONFLICT' as const,
          message: 'Only draft requests can be published. Renew or resume this request instead.',
        },
      },
      409
    );
  }

  const fields: Record<string, string> = {};

  if (!request.product_id) fields.product_id = 'Product is required.';
  if (typeof request.quantity_required !== 'number' || request.quantity_required <= 0)
    fields.quantity_required = 'Quantity must be greater than 0.';
  if (!request.quantity_unit) fields.quantity_unit = 'Unit is required.';
  if (typeof request.max_price_lkr_cents !== 'number' || request.max_price_lkr_cents < 0)
    fields.max_price_lkr_cents = 'Price must be zero or greater.';
  if (!request.needed_from) fields.needed_from = 'Start date is required.';
  else if (!isValidIsoDate(request.needed_from))
    fields.needed_from = 'Use a valid YYYY-MM-DD date.';
  if (!request.needed_to) fields.needed_to = 'End date is required.';
  else if (!isValidIsoDate(request.needed_to)) fields.needed_to = 'Use a valid YYYY-MM-DD date.';

  if (request.product_id) {
    const product = await db
      .prepare('SELECT id, default_unit, status FROM products WHERE id = ?')
      .bind(request.product_id)
      .first<{ id: string; default_unit: string; status: string }>();
    if (!product) fields.product_id = 'Product does not exist.';
    else if (product.status !== 'active') fields.product_id = 'Product is not active.';
    else if (request.quantity_unit !== product.default_unit)
      fields.quantity_unit = `Unit must be ${product.default_unit}.`;
  }

  const collectionResult = await db
    .prepare('SELECT ds_division_id FROM buy_request_collection_ds WHERE request_id = ?')
    .bind(requestId)
    .all<{ ds_division_id: string }>();
  const collectionIds = collectionResult.results.map((r) => r.ds_division_id);
  if (collectionIds.length === 0) {
    fields.collection_ds_ids = 'At least one collection DS division is required.';
  } else {
    const placeholders = collectionIds.map(() => '?').join(',');
    const dsResult = await db
      .prepare(`SELECT id FROM ds_divisions WHERE id IN (${placeholders})`)
      .bind(...collectionIds)
      .all<{ id: string }>();
    const foundIds = new Set(dsResult.results.map((r) => r.id));
    const missing = collectionIds.filter((id) => !foundIds.has(id));
    if (missing.length > 0) {
      fields.collection_ds_ids = 'One or more collection DS divisions do not exist.';
    }
  }

  if (
    isValidIsoDate(request.needed_from) &&
    isValidIsoDate(request.needed_to) &&
    request.needed_from > request.needed_to
  ) {
    fields.needed_to = 'End date must be on or after start date.';
  }

  if (isValidIsoDate(request.needed_to) && isStaleEnd(request.needed_to, currentDate)) {
    fields.needed_to = 'End date must be today or later to publish.';
  }

  if (Object.keys(fields).length > 0) {
    return c.json(
      {
        error: {
          code: 'VALIDATION_ERROR' as const,
          message: 'Request cannot be published. Fix the fields below.',
          fields,
        },
      },
      400
    );
  }

  const nowIso = new Date().toISOString();
  await db
    .prepare('UPDATE buy_requests SET status = ?, published_at = ?, updated_at = ? WHERE id = ?')
    .bind('published', nowIso, nowIso, requestId)
    .run();

  const updated = await db
    .prepare(
      `SELECT id, buyer_user_id, product_id, title, quantity_required, quantity_unit, max_price_lkr_cents, needed_from, needed_to, notes, recurrence, auto_approve, status, created_at, updated_at, published_at FROM buy_requests WHERE id = ?`
    )
    .bind(requestId)
    .first<RequestRow>();

  return c.json({
    data: {
      ...formatRequestRow(updated!),
      collection_ds_ids: collectionIds,
    },
  });
});

// POST /api/buyer/requests/:request_id/pause
app.post('/:request_id/pause', async (c) => {
  const user = c.get('user')!;
  const db = c.env.DB;
  const requestId = c.req.param('request_id');

  const request = await db
    .prepare(
      "SELECT id, buyer_user_id, status FROM buy_requests WHERE id = ? AND status <> 'deleted'"
    )
    .bind(requestId)
    .first<{ id: string; buyer_user_id: string; status: string }>();

  if (!request) {
    return c.json({ error: { code: 'NOT_FOUND' as const, message: 'Request not found' } }, 404);
  }

  if (request.buyer_user_id !== user.id) {
    return c.json({ error: { code: 'FORBIDDEN' as const, message: 'Access denied' } }, 403);
  }

  if (request.status !== 'published') {
    return c.json(
      {
        error: {
          code: 'CONFLICT' as const,
          message: 'Only published requests can be paused.',
        },
      },
      409
    );
  }

  const nowIso = new Date().toISOString();
  await db
    .prepare('UPDATE buy_requests SET status = ?, updated_at = ? WHERE id = ?')
    .bind('paused', nowIso, requestId)
    .run();

  const updated = await db
    .prepare(
      `SELECT id, buyer_user_id, product_id, title, quantity_required, quantity_unit, max_price_lkr_cents, needed_from, needed_to, notes, recurrence, auto_approve, status, created_at, updated_at, published_at FROM buy_requests WHERE id = ?`
    )
    .bind(requestId)
    .first<RequestRow>();

  const collectionResult = await db
    .prepare('SELECT ds_division_id FROM buy_request_collection_ds WHERE request_id = ?')
    .bind(requestId)
    .all<{ ds_division_id: string }>();

  return c.json({
    data: {
      ...formatRequestRow(updated!),
      collection_ds_ids: collectionResult.results.map((r) => r.ds_division_id),
    },
  });
});

// POST /api/buyer/requests/:request_id/unpause
app.post('/:request_id/unpause', async (c) => {
  const user = c.get('user')!;
  const db = c.env.DB;
  const currentDate = c.get('currentDate');
  const requestId = c.req.param('request_id');

  const request = await db
    .prepare(
      "SELECT id, buyer_user_id, status, published_at, needed_from, needed_to FROM buy_requests WHERE id = ? AND status <> 'deleted'"
    )
    .bind(requestId)
    .first<{
      id: string;
      buyer_user_id: string;
      status: string;
      published_at: string | null;
      needed_from: string;
      needed_to: string;
    }>();

  if (!request) {
    return c.json({ error: { code: 'NOT_FOUND' as const, message: 'Request not found' } }, 404);
  }

  if (request.buyer_user_id !== user.id) {
    return c.json({ error: { code: 'FORBIDDEN' as const, message: 'Access denied' } }, 403);
  }

  if (request.status !== 'paused') {
    return c.json(
      {
        error: {
          code: 'CONFLICT' as const,
          message: 'Only paused requests can be resumed. Renew expired requests instead.',
        },
      },
      409
    );
  }

  const resumeFields: Record<string, string> = {};
  if (!isValidIsoDate(request.needed_from))
    resumeFields.needed_from = 'Use a valid YYYY-MM-DD date.';
  if (!isValidIsoDate(request.needed_to)) resumeFields.needed_to = 'Use a valid YYYY-MM-DD date.';
  if (Object.keys(resumeFields).length > 0) {
    return c.json(
      {
        error: {
          code: 'VALIDATION_ERROR' as const,
          message: 'Request cannot be resumed. Fix the fields below.',
          fields: resumeFields,
        },
      },
      400
    );
  }

  if (isStaleEnd(request.needed_to, currentDate)) {
    return c.json(
      {
        error: {
          code: 'VALIDATION_ERROR' as const,
          message: 'Request cannot be resumed. Fix the fields below.',
          fields: { needed_to: 'End date must be today or later to resume.' },
        },
      },
      400
    );
  }

  const nowIso = new Date().toISOString();
  const publishedAt = request.published_at ?? nowIso;
  await db
    .prepare('UPDATE buy_requests SET status = ?, published_at = ?, updated_at = ? WHERE id = ?')
    .bind('published', publishedAt, nowIso, requestId)
    .run();

  const updated = await db
    .prepare(
      `SELECT id, buyer_user_id, product_id, title, quantity_required, quantity_unit, max_price_lkr_cents, needed_from, needed_to, notes, recurrence, auto_approve, status, created_at, updated_at, published_at FROM buy_requests WHERE id = ?`
    )
    .bind(requestId)
    .first<RequestRow>();

  const collectionResult = await db
    .prepare('SELECT ds_division_id FROM buy_request_collection_ds WHERE request_id = ?')
    .bind(requestId)
    .all<{ ds_division_id: string }>();

  return c.json({
    data: {
      ...formatRequestRow(updated!),
      collection_ds_ids: collectionResult.results.map((r) => r.ds_division_id),
    },
  });
});

// POST /api/buyer/requests/:request_id/renew
app.post('/:request_id/renew', async (c) => {
  const user = c.get('user')!;
  const db = c.env.DB;
  const currentDate = c.get('currentDate');
  const requestId = c.req.param('request_id');

  const existing = await db
    .prepare('SELECT id, buyer_user_id, status, needed_to FROM buy_requests WHERE id = ?')
    .bind(requestId)
    .first<{
      id: string;
      buyer_user_id: string;
      status: string;
      needed_to: string;
    }>();

  if (!existing) {
    return c.json({ error: { code: 'NOT_FOUND' as const, message: 'Request not found' } }, 404);
  }
  if (existing.buyer_user_id !== user.id) {
    return c.json({ error: { code: 'FORBIDDEN' as const, message: 'Access denied' } }, 403);
  }

  const effectivelyExpired =
    existing.status === 'expired' ||
    (['published', 'paused'].includes(existing.status) &&
      isValidIsoDate(existing.needed_to) &&
      isStaleEnd(existing.needed_to, currentDate));

  if (!effectivelyExpired) {
    return c.json(
      {
        error: {
          code: 'CONFLICT' as const,
          message: 'Only expired requests can be renewed.',
        },
      },
      409
    );
  }

  const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
  const fields: Record<string, string> = {};
  const neededFrom = body?.needed_from;
  const neededTo = body?.needed_to;

  if (body) {
    const allowedFields = new Set(['needed_from', 'needed_to']);
    for (const key of Object.keys(body)) {
      if (!allowedFields.has(key)) fields[key] = 'Unexpected field.';
    }
  }

  if (!neededFrom || typeof neededFrom !== 'string') fields.needed_from = 'Start date is required.';
  else if (!isValidIsoDate(neededFrom)) fields.needed_from = 'Use a valid YYYY-MM-DD date.';
  if (!neededTo || typeof neededTo !== 'string') fields.needed_to = 'End date is required.';
  else if (!isValidIsoDate(neededTo)) fields.needed_to = 'Use a valid YYYY-MM-DD date.';

  if (isValidIsoDate(neededFrom) && neededFrom < currentDate)
    fields.needed_from = 'Start date must be today or later.';
  if (isValidIsoDate(neededFrom) && isValidIsoDate(neededTo) && neededFrom > neededTo) {
    fields.needed_to = 'End date must be on or after start date.';
  }

  if (Object.keys(fields).length > 0) {
    return c.json(validationError(fields), 400);
  }

  const nowIso = new Date().toISOString();
  await db
    .prepare(
      'UPDATE buy_requests SET needed_from = ?, needed_to = ?, status = ?, published_at = ?, updated_at = ? WHERE id = ?'
    )
    .bind(neededFrom, neededTo, 'published', nowIso, nowIso, requestId)
    .run();

  const updated = await db
    .prepare(
      `SELECT id, buyer_user_id, product_id, title, quantity_required, quantity_unit, max_price_lkr_cents, needed_from, needed_to, notes, recurrence, auto_approve, status, created_at, updated_at, published_at FROM buy_requests WHERE id = ?`
    )
    .bind(requestId)
    .first<RequestRow>();

  if (!updated) {
    return c.json({ error: { code: 'NOT_FOUND' as const, message: 'Request not found' } }, 404);
  }

  const collectionResult = await db
    .prepare('SELECT ds_division_id FROM buy_request_collection_ds WHERE request_id = ?')
    .bind(requestId)
    .all<{ ds_division_id: string }>();

  const varietyResult = await db
    .prepare('SELECT product_id FROM buyer_request_products WHERE request_id = ?')
    .bind(requestId)
    .all<{ product_id: string }>();

  return c.json({
    data: {
      ...formatRequestRow(updated),
      collection_ds_ids: collectionResult.results.map((r) => r.ds_division_id),
      acceptable_varieties: varietyResult.results.map((r) => r.product_id),
    },
  });
});

// DELETE /api/buyer/requests/:request_id
app.delete('/:request_id', async (c) => {
  const user = c.get('user')!;
  const db = c.env.DB;
  const requestId = c.req.param('request_id');

  const request = await db
    .prepare("SELECT id, buyer_user_id FROM buy_requests WHERE id = ? AND status <> 'deleted'")
    .bind(requestId)
    .first<{ id: string; buyer_user_id: string }>();

  if (!request) {
    return c.json({ error: { code: 'NOT_FOUND' as const, message: 'Request not found' } }, 404);
  }
  if (request.buyer_user_id !== user.id) {
    return c.json({ error: { code: 'FORBIDDEN' as const, message: 'Access denied' } }, 403);
  }

  await db
    .prepare('UPDATE buy_requests SET status = ?, updated_at = ? WHERE id = ?')
    .bind('deleted', new Date().toISOString(), requestId)
    .run();

  return c.body(null, 204);
});

// GET /api/buyer/requests/:request_id/matches
app.get('/:request_id/matches', async (c) => {
  const user = c.get('user')!;
  const db = c.env.DB;
  const currentDate = c.get('currentDate');
  const requestId = c.req.param('request_id');

  const buyRequest = await loadBuyRequest(db, requestId);
  if (!buyRequest) {
    return c.json({ error: { code: 'NOT_FOUND' as const, message: 'Request not found' } }, 404);
  }
  if (buyRequest.buyer_user_id !== user.id) {
    return c.json({ error: { code: 'FORBIDDEN' as const, message: 'Access denied' } }, 403);
  }

  if (buyRequest.status !== 'published' || isStaleEnd(buyRequest.needed_to, currentDate)) {
    return c.json(
      {
        error: {
          code: 'CONFLICT' as const,
          message:
            'This request is not currently available for matching. Renew or unpause an active, non-stale request to find sellers.',
        },
      },
      409
    );
  }

  // Load acceptable varieties from join table; fallback to product_id itself
  const varietyRows = await db
    .prepare('SELECT product_id FROM buyer_request_products WHERE request_id = ?')
    .bind(requestId)
    .all<{ product_id: string }>();
  const varietyIds = varietyRows.results.map((r) => r.product_id);
  const effectiveVarietyIds = varietyIds.length > 0 ? varietyIds : [buyRequest.product_id];

  const sellOffers = await loadPublishedSellOffersForVarieties(
    db,
    effectiveVarietyIds,
    currentDate
  );
  const transportServices = await loadPublishedTransportServices(db, currentDate);
  const results = matchForBuyer(buyRequest, sellOffers, transportServices);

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
