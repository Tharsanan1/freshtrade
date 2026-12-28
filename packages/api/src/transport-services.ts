import { Hono } from 'hono';
import type { Env } from './index';
import { requireAuth } from './auth/middleware';
import { isStaleEnd, isValidIsoDate } from './time';

const app = new Hono<Env>();
app.use('*', requireAuth);

type ServiceRow = {
  id: string;
  transporter_user_id: string;
  title: string;
  schedule_type: string;
  active_from: string;
  active_to: string;
  weekday_mask: number | null;
  directionality: string;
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

function validateDsIds(
  db: D1Database,
  ids: string[],
  fieldName: string,
  fields: Record<string, string>
): Promise<void> {
  return new Promise((resolve) => {
    if (ids.length === 0) {
      resolve();
      return;
    }
    const placeholders = ids.map(() => '?').join(',');
    db.prepare(`SELECT id FROM ds_divisions WHERE id IN (${placeholders})`)
      .bind(...ids)
      .all<{ id: string }>()
      .then((dsResult) => {
        const foundIds = new Set(dsResult.results.map((r) => r.id));
        const missing = ids.filter((id) => !foundIds.has(id));
        if (missing.length > 0) {
          fields[fieldName] = 'One or more DS divisions do not exist.';
        }
        resolve();
      });
  });
}

// POST /api/transporter/services
app.post('/', async (c) => {
  const user = c.get('user')!;
  const db = c.env.DB;
  const currentDate = c.get('currentDate');
  const body = (await c.req.json()) as Record<string, unknown>;

  const fields: Record<string, string> = {};

  const title = body.title;
  const scheduleType = body.schedule_type;
  const activeFrom = body.active_from;
  const activeTo = body.active_to;
  const weekdayMask = body.weekday_mask;
  const directionality = body.directionality;
  const pickupDsIds: string[] = Array.isArray(body.pickup_ds_ids)
    ? (body.pickup_ds_ids as string[])
    : [];
  const dropoffDsIds: string[] = Array.isArray(body.dropoff_ds_ids)
    ? (body.dropoff_ds_ids as string[])
    : [];
  const viaDsIds: string[] = Array.isArray(body.via_ds_ids) ? (body.via_ds_ids as string[]) : [];
  const notes = body.notes ?? null;
  const status = body.status ?? 'draft';

  if (!title || typeof title !== 'string') fields.title = 'Title is required.';
  if (!scheduleType || !['date_range', 'weekly_recurring'].includes(scheduleType as string))
    fields.schedule_type = 'Schedule type must be date_range or weekly_recurring.';
  if (!activeFrom || typeof activeFrom !== 'string')
    fields.active_from = 'Active from date is required.';
  else if (!isValidIsoDate(activeFrom)) fields.active_from = 'Use a valid YYYY-MM-DD date.';
  if (!activeTo || typeof activeTo !== 'string') fields.active_to = 'Active to date is required.';
  else if (!isValidIsoDate(activeTo)) fields.active_to = 'Use a valid YYYY-MM-DD date.';
  if (!directionality || !['one_way', 'bidirectional'].includes(directionality as string))
    fields.directionality = 'Directionality must be one_way or bidirectional.';

  if (isValidIsoDate(activeFrom) && isValidIsoDate(activeTo) && activeFrom > activeTo) {
    fields.active_to = 'Active to date must be on or after active from date.';
  }

  if (status === 'published' && isValidIsoDate(activeTo) && isStaleEnd(activeTo, currentDate)) {
    fields.active_to = 'Active to date must be today or later to publish.';
  }

  if (scheduleType === 'weekly_recurring') {
    if (typeof weekdayMask !== 'number' || weekdayMask < 1 || weekdayMask > 127) {
      fields.weekday_mask = 'Weekday mask must be between 1 and 127 for weekly recurring.';
    }
  }

  if (pickupDsIds.length === 0) {
    fields.pickup_ds_ids = 'At least one pickup DS division is required.';
  }

  if (dropoffDsIds.length === 0) {
    fields.dropoff_ds_ids = 'At least one drop-off DS division is required.';
  }

  // Validate DS ids
  if (pickupDsIds.length > 0) {
    await validateDsIds(db, pickupDsIds, 'pickup_ds_ids', fields);
  }
  if (dropoffDsIds.length > 0) {
    await validateDsIds(db, dropoffDsIds, 'dropoff_ds_ids', fields);
  }
  if (viaDsIds.length > 0) {
    await validateDsIds(db, viaDsIds, 'via_ds_ids', fields);
  }

  if (!status || !['draft', 'published'].includes(status as string))
    fields.status = 'Status must be draft or published.';

  if (Object.keys(fields).length > 0) {
    return c.json(validationError(fields), 400);
  }

  const nowIso = new Date().toISOString();
  const serviceId = crypto.randomUUID();
  const publishedAt = status === 'published' ? nowIso : null;

  await db
    .prepare(
      `INSERT INTO transport_services (id, transporter_user_id, title, schedule_type, active_from, active_to, weekday_mask, directionality, notes, status, created_at, updated_at, published_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      serviceId,
      user.id,
      title,
      scheduleType,
      activeFrom,
      activeTo,
      weekdayMask ?? null,
      directionality,
      notes,
      status,
      nowIso,
      nowIso,
      publishedAt
    )
    .run();

  for (const dsId of pickupDsIds) {
    await db
      .prepare(
        'INSERT INTO transport_service_pickup_ds (service_id, ds_division_id, created_at) VALUES (?, ?, ?)'
      )
      .bind(serviceId, dsId, nowIso)
      .run();
  }

  for (const dsId of dropoffDsIds) {
    await db
      .prepare(
        'INSERT INTO transport_service_dropoff_ds (service_id, ds_division_id, created_at) VALUES (?, ?, ?)'
      )
      .bind(serviceId, dsId, nowIso)
      .run();
  }

  for (const dsId of viaDsIds) {
    await db
      .prepare(
        'INSERT INTO transport_service_via_ds (service_id, ds_division_id, created_at) VALUES (?, ?, ?)'
      )
      .bind(serviceId, dsId, nowIso)
      .run();
  }

  const service = await db
    .prepare(
      `SELECT id, transporter_user_id, title, schedule_type, active_from, active_to, weekday_mask, directionality, notes, status, created_at, updated_at, published_at FROM transport_services WHERE id = ?`
    )
    .bind(serviceId)
    .first<ServiceRow>();

  const pickupResult = await db
    .prepare('SELECT ds_division_id FROM transport_service_pickup_ds WHERE service_id = ?')
    .bind(serviceId)
    .all<{ ds_division_id: string }>();

  const dropoffResult = await db
    .prepare('SELECT ds_division_id FROM transport_service_dropoff_ds WHERE service_id = ?')
    .bind(serviceId)
    .all<{ ds_division_id: string }>();

  const viaResult = await db
    .prepare('SELECT ds_division_id FROM transport_service_via_ds WHERE service_id = ?')
    .bind(serviceId)
    .all<{ ds_division_id: string }>();

  return c.json(
    {
      data: {
        ...service,
        pickup_ds_ids: pickupResult.results.map((r) => r.ds_division_id),
        dropoff_ds_ids: dropoffResult.results.map((r) => r.ds_division_id),
        via_ds_ids: viaResult.results.map((r) => r.ds_division_id),
      },
    },
    201
  );
});

// GET /api/transporter/services
app.get('/', async (c) => {
  const user = c.get('user')!;
  const db = c.env.DB;
  const statusFilter = c.req.query('status');

  const countSql = statusFilter
    ? `SELECT COUNT(*) as total FROM transport_services WHERE transporter_user_id = ? AND status <> 'deleted' AND status = ?`
    : `SELECT COUNT(*) as total FROM transport_services WHERE transporter_user_id = ? AND status <> 'deleted'`;
  let sql =
    "SELECT id, transporter_user_id, title, schedule_type, active_from, active_to, weekday_mask, directionality, notes, status, created_at, updated_at, published_at FROM transport_services WHERE transporter_user_id = ? AND status <> 'deleted'";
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
    .all<ServiceRow>();

  const serviceIds = result.results.map((r) => r.id);

  const pickupMap: Record<string, string[]> = {};
  const dropoffMap: Record<string, string[]> = {};
  const viaMap: Record<string, string[]> = {};

  if (serviceIds.length > 0) {
    const placeholders = serviceIds.map(() => '?').join(',');

    const pickupResult = await db
      .prepare(
        `SELECT service_id, ds_division_id FROM transport_service_pickup_ds WHERE service_id IN (${placeholders})`
      )
      .bind(...serviceIds)
      .all<{ service_id: string; ds_division_id: string }>();
    for (const row of pickupResult.results) {
      if (!pickupMap[row.service_id]) pickupMap[row.service_id] = [];
      pickupMap[row.service_id].push(row.ds_division_id);
    }

    const dropoffResult = await db
      .prepare(
        `SELECT service_id, ds_division_id FROM transport_service_dropoff_ds WHERE service_id IN (${placeholders})`
      )
      .bind(...serviceIds)
      .all<{ service_id: string; ds_division_id: string }>();
    for (const row of dropoffResult.results) {
      if (!dropoffMap[row.service_id]) dropoffMap[row.service_id] = [];
      dropoffMap[row.service_id].push(row.ds_division_id);
    }

    const viaResult = await db
      .prepare(
        `SELECT service_id, ds_division_id FROM transport_service_via_ds WHERE service_id IN (${placeholders})`
      )
      .bind(...serviceIds)
      .all<{ service_id: string; ds_division_id: string }>();
    for (const row of viaResult.results) {
      if (!viaMap[row.service_id]) viaMap[row.service_id] = [];
      viaMap[row.service_id].push(row.ds_division_id);
    }
  }

  const data = result.results.map((r) => ({
    ...r,
    pickup_ds_ids: pickupMap[r.id] ?? [],
    dropoff_ds_ids: dropoffMap[r.id] ?? [],
    via_ds_ids: viaMap[r.id] ?? [],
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

// GET /api/transporter/services/:service_id
app.get('/:service_id', async (c) => {
  const user = c.get('user')!;
  const db = c.env.DB;
  const serviceId = c.req.param('service_id');

  const service = await db
    .prepare(
      `SELECT id, transporter_user_id, title, schedule_type, active_from, active_to, weekday_mask, directionality, notes, status, created_at, updated_at, published_at FROM transport_services WHERE id = ? AND status <> 'deleted'`
    )
    .bind(serviceId)
    .first<ServiceRow>();

  if (!service) {
    return c.json({ error: { code: 'NOT_FOUND' as const, message: 'Service not found' } }, 404);
  }

  if (service.transporter_user_id !== user.id) {
    return c.json({ error: { code: 'FORBIDDEN' as const, message: 'Access denied' } }, 403);
  }

  const pickupResult = await db
    .prepare('SELECT ds_division_id FROM transport_service_pickup_ds WHERE service_id = ?')
    .bind(serviceId)
    .all<{ ds_division_id: string }>();

  const dropoffResult = await db
    .prepare('SELECT ds_division_id FROM transport_service_dropoff_ds WHERE service_id = ?')
    .bind(serviceId)
    .all<{ ds_division_id: string }>();

  const viaResult = await db
    .prepare('SELECT ds_division_id FROM transport_service_via_ds WHERE service_id = ?')
    .bind(serviceId)
    .all<{ ds_division_id: string }>();

  return c.json({
    data: {
      ...service,
      pickup_ds_ids: pickupResult.results.map((r) => r.ds_division_id),
      dropoff_ds_ids: dropoffResult.results.map((r) => r.ds_division_id),
      via_ds_ids: viaResult.results.map((r) => r.ds_division_id),
    },
  });
});

// PATCH /api/transporter/services/:service_id
app.patch('/:service_id', async (c) => {
  const user = c.get('user')!;
  const db = c.env.DB;
  const currentDate = c.get('currentDate');
  const serviceId = c.req.param('service_id');
  const body = (await c.req.json()) as Record<string, unknown>;

  const existing = await db
    .prepare(
      `SELECT id, transporter_user_id, title, schedule_type, active_from, active_to, weekday_mask, directionality, notes, status, created_at, updated_at, published_at FROM transport_services WHERE id = ? AND status <> 'deleted'`
    )
    .bind(serviceId)
    .first<ServiceRow>();

  if (!existing) {
    return c.json({ error: { code: 'NOT_FOUND' as const, message: 'Service not found' } }, 404);
  }

  if (existing.transporter_user_id !== user.id) {
    return c.json({ error: { code: 'FORBIDDEN' as const, message: 'Access denied' } }, 403);
  }

  const fields: Record<string, string> = {};
  const updates: string[] = [];
  const values: unknown[] = [];

  const addUpdate = (col: string, val: unknown) => {
    updates.push(`${col} = ?`);
    values.push(val);
  };

  const scheduleType = 'schedule_type' in body ? body.schedule_type : existing.schedule_type;
  const activeFrom = 'active_from' in body ? body.active_from : existing.active_from;
  const activeTo = 'active_to' in body ? body.active_to : existing.active_to;

  if ('title' in body) {
    addUpdate('title', body.title ?? null);
  }

  if ('schedule_type' in body) {
    if (
      !body.schedule_type ||
      !['date_range', 'weekly_recurring'].includes(body.schedule_type as string)
    ) {
      fields.schedule_type = 'Schedule type must be date_range or weekly_recurring.';
    } else {
      addUpdate('schedule_type', body.schedule_type);
    }
  }

  if ('active_from' in body) {
    if (!body.active_from || typeof body.active_from !== 'string') {
      fields.active_from = 'Active from date is required.';
    } else if (!isValidIsoDate(body.active_from)) {
      fields.active_from = 'Use a valid YYYY-MM-DD date.';
    } else {
      addUpdate('active_from', body.active_from);
    }
  }

  if ('active_to' in body) {
    if (!body.active_to || typeof body.active_to !== 'string') {
      fields.active_to = 'Active to date is required.';
    } else if (!isValidIsoDate(body.active_to)) {
      fields.active_to = 'Use a valid YYYY-MM-DD date.';
    } else {
      addUpdate('active_to', body.active_to);
    }
  }

  if ('active_from' in body || 'active_to' in body) {
    if (isValidIsoDate(activeFrom) && isValidIsoDate(activeTo) && activeFrom > activeTo) {
      fields.active_to = 'Active to date must be on or after active from date.';
    }
    if (
      isValidIsoDate(activeTo) &&
      existing.status !== 'draft' &&
      isStaleEnd(activeTo, currentDate)
    ) {
      fields.active_to = 'Active to date must be today or later for a published listing.';
    }
  }

  if ('weekday_mask' in body) {
    if (body.weekday_mask === null) {
      addUpdate('weekday_mask', null);
    } else if (
      typeof body.weekday_mask !== 'number' ||
      body.weekday_mask < 1 ||
      body.weekday_mask > 127
    ) {
      fields.weekday_mask = 'Weekday mask must be between 1 and 127 for weekly recurring.';
    } else {
      addUpdate('weekday_mask', body.weekday_mask);
    }
  }

  if ('schedule_type' in body || 'weekday_mask' in body) {
    const effectiveScheduleType =
      typeof scheduleType === 'string' ? scheduleType : existing.schedule_type;
    const effectiveWeekdayMask = 'weekday_mask' in body ? body.weekday_mask : existing.weekday_mask;
    if (effectiveScheduleType === 'weekly_recurring') {
      if (effectiveWeekdayMask === null || effectiveWeekdayMask === undefined) {
        fields.weekday_mask = 'Weekday mask is required for weekly recurring.';
      } else if (
        typeof effectiveWeekdayMask === 'number' &&
        (effectiveWeekdayMask < 1 || effectiveWeekdayMask > 127)
      ) {
        fields.weekday_mask = 'Weekday mask must be between 1 and 127 for weekly recurring.';
      }
    }
  }

  if ('directionality' in body) {
    if (
      !body.directionality ||
      !['one_way', 'bidirectional'].includes(body.directionality as string)
    ) {
      fields.directionality = 'Directionality must be one_way or bidirectional.';
    } else {
      addUpdate('directionality', body.directionality);
    }
  }

  let pickupDsIds: string[] | undefined = undefined;
  let dropoffDsIds: string[] | undefined = undefined;
  let viaDsIds: string[] | undefined = undefined;

  if ('pickup_ds_ids' in body) {
    pickupDsIds = Array.isArray(body.pickup_ds_ids) ? (body.pickup_ds_ids as string[]) : [];
    if (pickupDsIds.length === 0) {
      fields.pickup_ds_ids = 'At least one pickup DS division is required.';
    } else {
      await validateDsIds(db, pickupDsIds, 'pickup_ds_ids', fields);
    }
  }

  if ('dropoff_ds_ids' in body) {
    dropoffDsIds = Array.isArray(body.dropoff_ds_ids) ? (body.dropoff_ds_ids as string[]) : [];
    if (dropoffDsIds.length === 0) {
      fields.dropoff_ds_ids = 'At least one drop-off DS division is required.';
    } else {
      await validateDsIds(db, dropoffDsIds, 'dropoff_ds_ids', fields);
    }
  }

  if ('via_ds_ids' in body) {
    viaDsIds = Array.isArray(body.via_ds_ids) ? (body.via_ds_ids as string[]) : [];
    if (viaDsIds.length > 0) {
      await validateDsIds(db, viaDsIds, 'via_ds_ids', fields);
    }
  }

  if ('notes' in body) {
    addUpdate('notes', body.notes ?? null);
  }

  if (Object.keys(fields).length > 0) {
    return c.json(validationError(fields), 400);
  }

  const nowIso = new Date().toISOString();
  updates.push('updated_at = ?');
  values.push(nowIso);

  if (updates.length > 0) {
    const sql = `UPDATE transport_services SET ${updates.join(', ')} WHERE id = ?`;
    values.push(serviceId);
    await db
      .prepare(sql)
      .bind(...values)
      .run();
  }

  if (pickupDsIds !== undefined) {
    await db
      .prepare('DELETE FROM transport_service_pickup_ds WHERE service_id = ?')
      .bind(serviceId)
      .run();
    for (const dsId of pickupDsIds) {
      await db
        .prepare(
          'INSERT INTO transport_service_pickup_ds (service_id, ds_division_id, created_at) VALUES (?, ?, ?)'
        )
        .bind(serviceId, dsId, nowIso)
        .run();
    }
  }

  if (dropoffDsIds !== undefined) {
    await db
      .prepare('DELETE FROM transport_service_dropoff_ds WHERE service_id = ?')
      .bind(serviceId)
      .run();
    for (const dsId of dropoffDsIds) {
      await db
        .prepare(
          'INSERT INTO transport_service_dropoff_ds (service_id, ds_division_id, created_at) VALUES (?, ?, ?)'
        )
        .bind(serviceId, dsId, nowIso)
        .run();
    }
  }

  if (viaDsIds !== undefined) {
    await db
      .prepare('DELETE FROM transport_service_via_ds WHERE service_id = ?')
      .bind(serviceId)
      .run();
    for (const dsId of viaDsIds) {
      await db
        .prepare(
          'INSERT INTO transport_service_via_ds (service_id, ds_division_id, created_at) VALUES (?, ?, ?)'
        )
        .bind(serviceId, dsId, nowIso)
        .run();
    }
  }

  const service = await db
    .prepare(
      `SELECT id, transporter_user_id, title, schedule_type, active_from, active_to, weekday_mask, directionality, notes, status, created_at, updated_at, published_at FROM transport_services WHERE id = ?`
    )
    .bind(serviceId)
    .first<ServiceRow>();

  const pickupResult = await db
    .prepare('SELECT ds_division_id FROM transport_service_pickup_ds WHERE service_id = ?')
    .bind(serviceId)
    .all<{ ds_division_id: string }>();

  const dropoffResult = await db
    .prepare('SELECT ds_division_id FROM transport_service_dropoff_ds WHERE service_id = ?')
    .bind(serviceId)
    .all<{ ds_division_id: string }>();

  const viaResult = await db
    .prepare('SELECT ds_division_id FROM transport_service_via_ds WHERE service_id = ?')
    .bind(serviceId)
    .all<{ ds_division_id: string }>();

  return c.json({
    data: {
      ...service,
      pickup_ds_ids: pickupResult.results.map((r) => r.ds_division_id),
      dropoff_ds_ids: dropoffResult.results.map((r) => r.ds_division_id),
      via_ds_ids: viaResult.results.map((r) => r.ds_division_id),
    },
  });
});

// POST /api/transporter/services/:service_id/publish
app.post('/:service_id/publish', async (c) => {
  const user = c.get('user')!;
  const db = c.env.DB;
  const currentDate = c.get('currentDate');
  const serviceId = c.req.param('service_id');

  const service = await db
    .prepare(
      `SELECT id, transporter_user_id, title, schedule_type, active_from, active_to, weekday_mask, directionality, status FROM transport_services WHERE id = ? AND status <> 'deleted'`
    )
    .bind(serviceId)
    .first<ServiceRow>();

  if (!service) {
    return c.json({ error: { code: 'NOT_FOUND' as const, message: 'Service not found' } }, 404);
  }

  if (service.transporter_user_id !== user.id) {
    return c.json({ error: { code: 'FORBIDDEN' as const, message: 'Access denied' } }, 403);
  }

  if (service.status !== 'draft') {
    return c.json(
      {
        error: {
          code: 'CONFLICT' as const,
          message: 'Only draft services can be published. Renew or resume this service instead.',
        },
      },
      409
    );
  }

  const fields: Record<string, string> = {};

  if (!service.title) fields.title = 'Title is required.';
  if (!service.schedule_type || !['date_range', 'weekly_recurring'].includes(service.schedule_type))
    fields.schedule_type = 'Schedule type must be date_range or weekly_recurring.';
  if (!service.active_from) fields.active_from = 'Active from date is required.';
  else if (!isValidIsoDate(service.active_from))
    fields.active_from = 'Use a valid YYYY-MM-DD date.';
  if (!service.active_to) fields.active_to = 'Active to date is required.';
  else if (!isValidIsoDate(service.active_to)) fields.active_to = 'Use a valid YYYY-MM-DD date.';
  if (!service.directionality || !['one_way', 'bidirectional'].includes(service.directionality))
    fields.directionality = 'Directionality must be one_way or bidirectional.';

  if (
    isValidIsoDate(service.active_from) &&
    isValidIsoDate(service.active_to) &&
    service.active_from > service.active_to
  ) {
    fields.active_to = 'Active to date must be on or after active from date.';
  }

  if (isValidIsoDate(service.active_to) && isStaleEnd(service.active_to, currentDate)) {
    fields.active_to = 'Active to date must be today or later to publish.';
  }

  if (service.schedule_type === 'weekly_recurring') {
    if (
      service.weekday_mask === null ||
      service.weekday_mask === undefined ||
      service.weekday_mask < 1 ||
      service.weekday_mask > 127
    ) {
      fields.weekday_mask = 'Weekday mask must be between 1 and 127 for weekly recurring.';
    }
  }

  const pickupResult = await db
    .prepare('SELECT ds_division_id FROM transport_service_pickup_ds WHERE service_id = ?')
    .bind(serviceId)
    .all<{ ds_division_id: string }>();
  const pickupIds = pickupResult.results.map((r) => r.ds_division_id);
  if (pickupIds.length === 0) {
    fields.pickup_ds_ids = 'At least one pickup DS division is required.';
  } else {
    const placeholders = pickupIds.map(() => '?').join(',');
    const dsResult = await db
      .prepare(`SELECT id FROM ds_divisions WHERE id IN (${placeholders})`)
      .bind(...pickupIds)
      .all<{ id: string }>();
    const foundIds = new Set(dsResult.results.map((r) => r.id));
    const missing = pickupIds.filter((id) => !foundIds.has(id));
    if (missing.length > 0) {
      fields.pickup_ds_ids = 'One or more pickup DS divisions do not exist.';
    }
  }

  const dropoffResult = await db
    .prepare('SELECT ds_division_id FROM transport_service_dropoff_ds WHERE service_id = ?')
    .bind(serviceId)
    .all<{ ds_division_id: string }>();
  const dropoffIds = dropoffResult.results.map((r) => r.ds_division_id);
  if (dropoffIds.length === 0) {
    fields.dropoff_ds_ids = 'At least one drop-off DS division is required.';
  } else {
    const placeholders = dropoffIds.map(() => '?').join(',');
    const dsResult = await db
      .prepare(`SELECT id FROM ds_divisions WHERE id IN (${placeholders})`)
      .bind(...dropoffIds)
      .all<{ id: string }>();
    const foundIds = new Set(dsResult.results.map((r) => r.id));
    const missing = dropoffIds.filter((id) => !foundIds.has(id));
    if (missing.length > 0) {
      fields.dropoff_ds_ids = 'One or more drop-off DS divisions do not exist.';
    }
  }

  if (Object.keys(fields).length > 0) {
    return c.json(
      {
        error: {
          code: 'VALIDATION_ERROR' as const,
          message: 'Service cannot be published. Fix the fields below.',
          fields,
        },
      },
      400
    );
  }

  const nowIso = new Date().toISOString();
  await db
    .prepare(
      'UPDATE transport_services SET status = ?, published_at = ?, updated_at = ? WHERE id = ?'
    )
    .bind('published', nowIso, nowIso, serviceId)
    .run();

  const updated = await db
    .prepare(
      `SELECT id, transporter_user_id, title, schedule_type, active_from, active_to, weekday_mask, directionality, notes, status, created_at, updated_at, published_at FROM transport_services WHERE id = ?`
    )
    .bind(serviceId)
    .first<ServiceRow>();

  const viaResult = await db
    .prepare('SELECT ds_division_id FROM transport_service_via_ds WHERE service_id = ?')
    .bind(serviceId)
    .all<{ ds_division_id: string }>();

  return c.json({
    data: {
      ...updated,
      pickup_ds_ids: pickupIds,
      dropoff_ds_ids: dropoffIds,
      via_ds_ids: viaResult.results.map((r) => r.ds_division_id),
    },
  });
});

// POST /api/transporter/services/:service_id/pause
app.post('/:service_id/pause', async (c) => {
  const user = c.get('user')!;
  const db = c.env.DB;
  const serviceId = c.req.param('service_id');

  const service = await db
    .prepare(
      "SELECT id, transporter_user_id, status FROM transport_services WHERE id = ? AND status <> 'deleted'"
    )
    .bind(serviceId)
    .first<{ id: string; transporter_user_id: string; status: string }>();

  if (!service) {
    return c.json({ error: { code: 'NOT_FOUND' as const, message: 'Service not found' } }, 404);
  }

  if (service.transporter_user_id !== user.id) {
    return c.json({ error: { code: 'FORBIDDEN' as const, message: 'Access denied' } }, 403);
  }

  if (service.status !== 'published') {
    return c.json(
      {
        error: {
          code: 'CONFLICT' as const,
          message: 'Only published services can be paused.',
        },
      },
      409
    );
  }

  const nowIso = new Date().toISOString();
  await db
    .prepare('UPDATE transport_services SET status = ?, updated_at = ? WHERE id = ?')
    .bind('paused', nowIso, serviceId)
    .run();

  const updated = await db
    .prepare(
      `SELECT id, transporter_user_id, title, schedule_type, active_from, active_to, weekday_mask, directionality, notes, status, created_at, updated_at, published_at FROM transport_services WHERE id = ?`
    )
    .bind(serviceId)
    .first<ServiceRow>();

  const pickupResult = await db
    .prepare('SELECT ds_division_id FROM transport_service_pickup_ds WHERE service_id = ?')
    .bind(serviceId)
    .all<{ ds_division_id: string }>();

  const dropoffResult = await db
    .prepare('SELECT ds_division_id FROM transport_service_dropoff_ds WHERE service_id = ?')
    .bind(serviceId)
    .all<{ ds_division_id: string }>();

  const viaResult = await db
    .prepare('SELECT ds_division_id FROM transport_service_via_ds WHERE service_id = ?')
    .bind(serviceId)
    .all<{ ds_division_id: string }>();

  return c.json({
    data: {
      ...updated,
      pickup_ds_ids: pickupResult.results.map((r) => r.ds_division_id),
      dropoff_ds_ids: dropoffResult.results.map((r) => r.ds_division_id),
      via_ds_ids: viaResult.results.map((r) => r.ds_division_id),
    },
  });
});

// POST /api/transporter/services/:service_id/unpause
app.post('/:service_id/unpause', async (c) => {
  const user = c.get('user')!;
  const db = c.env.DB;
  const currentDate = c.get('currentDate');
  const serviceId = c.req.param('service_id');

  const service = await db
    .prepare(
      "SELECT id, transporter_user_id, status, published_at, active_from, active_to FROM transport_services WHERE id = ? AND status <> 'deleted'"
    )
    .bind(serviceId)
    .first<{
      id: string;
      transporter_user_id: string;
      status: string;
      published_at: string | null;
      active_from: string;
      active_to: string;
    }>();

  if (!service) {
    return c.json({ error: { code: 'NOT_FOUND' as const, message: 'Service not found' } }, 404);
  }

  if (service.transporter_user_id !== user.id) {
    return c.json({ error: { code: 'FORBIDDEN' as const, message: 'Access denied' } }, 403);
  }

  if (service.status !== 'paused') {
    return c.json(
      {
        error: {
          code: 'CONFLICT' as const,
          message: 'Only paused services can be resumed. Renew expired services instead.',
        },
      },
      409
    );
  }

  const resumeFields: Record<string, string> = {};
  if (!isValidIsoDate(service.active_from))
    resumeFields.active_from = 'Use a valid YYYY-MM-DD date.';
  if (!isValidIsoDate(service.active_to)) resumeFields.active_to = 'Use a valid YYYY-MM-DD date.';
  if (Object.keys(resumeFields).length > 0) {
    return c.json(
      {
        error: {
          code: 'VALIDATION_ERROR' as const,
          message: 'Service cannot be resumed. Fix the fields below.',
          fields: resumeFields,
        },
      },
      400
    );
  }

  if (isStaleEnd(service.active_to, currentDate)) {
    return c.json(
      {
        error: {
          code: 'VALIDATION_ERROR' as const,
          message: 'Service cannot be resumed. Fix the fields below.',
          fields: { active_to: 'Active to date must be today or later to resume.' },
        },
      },
      400
    );
  }

  const nowIso = new Date().toISOString();
  const publishedAt = service.published_at ?? nowIso;
  await db
    .prepare(
      'UPDATE transport_services SET status = ?, published_at = ?, updated_at = ? WHERE id = ?'
    )
    .bind('published', publishedAt, nowIso, serviceId)
    .run();

  const updated = await db
    .prepare(
      `SELECT id, transporter_user_id, title, schedule_type, active_from, active_to, weekday_mask, directionality, notes, status, created_at, updated_at, published_at FROM transport_services WHERE id = ?`
    )
    .bind(serviceId)
    .first<ServiceRow>();

  const pickupResult = await db
    .prepare('SELECT ds_division_id FROM transport_service_pickup_ds WHERE service_id = ?')
    .bind(serviceId)
    .all<{ ds_division_id: string }>();

  const dropoffResult = await db
    .prepare('SELECT ds_division_id FROM transport_service_dropoff_ds WHERE service_id = ?')
    .bind(serviceId)
    .all<{ ds_division_id: string }>();

  const viaResult = await db
    .prepare('SELECT ds_division_id FROM transport_service_via_ds WHERE service_id = ?')
    .bind(serviceId)
    .all<{ ds_division_id: string }>();

  return c.json({
    data: {
      ...updated,
      pickup_ds_ids: pickupResult.results.map((r) => r.ds_division_id),
      dropoff_ds_ids: dropoffResult.results.map((r) => r.ds_division_id),
      via_ds_ids: viaResult.results.map((r) => r.ds_division_id),
    },
  });
});

// POST /api/transporter/services/:service_id/renew
app.post('/:service_id/renew', async (c) => {
  const user = c.get('user')!;
  const db = c.env.DB;
  const currentDate = c.get('currentDate');
  const serviceId = c.req.param('service_id');

  const existing = await db
    .prepare(
      'SELECT id, transporter_user_id, status, active_to FROM transport_services WHERE id = ?'
    )
    .bind(serviceId)
    .first<{
      id: string;
      transporter_user_id: string;
      status: string;
      active_to: string;
    }>();

  if (!existing) {
    return c.json({ error: { code: 'NOT_FOUND' as const, message: 'Service not found' } }, 404);
  }
  if (existing.transporter_user_id !== user.id) {
    return c.json({ error: { code: 'FORBIDDEN' as const, message: 'Access denied' } }, 403);
  }

  const effectivelyExpired =
    existing.status === 'expired' ||
    (['published', 'paused'].includes(existing.status) &&
      isValidIsoDate(existing.active_to) &&
      isStaleEnd(existing.active_to, currentDate));

  if (!effectivelyExpired) {
    return c.json(
      {
        error: {
          code: 'CONFLICT' as const,
          message: 'Only expired services can be renewed.',
        },
      },
      409
    );
  }

  const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
  const fields: Record<string, string> = {};
  const activeFrom = body?.active_from;
  const activeTo = body?.active_to;

  if (body) {
    const allowedFields = new Set(['active_from', 'active_to']);
    for (const key of Object.keys(body)) {
      if (!allowedFields.has(key)) fields[key] = 'Unexpected field.';
    }
  }

  if (!activeFrom || typeof activeFrom !== 'string')
    fields.active_from = 'Active from date is required.';
  else if (!isValidIsoDate(activeFrom)) fields.active_from = 'Use a valid YYYY-MM-DD date.';
  if (!activeTo || typeof activeTo !== 'string') fields.active_to = 'Active to date is required.';
  else if (!isValidIsoDate(activeTo)) fields.active_to = 'Use a valid YYYY-MM-DD date.';

  if (isValidIsoDate(activeFrom) && activeFrom < currentDate)
    fields.active_from = 'Active from date must be today or later.';
  if (isValidIsoDate(activeFrom) && isValidIsoDate(activeTo) && activeFrom > activeTo) {
    fields.active_to = 'Active to date must be on or after active from date.';
  }

  if (Object.keys(fields).length > 0) {
    return c.json(validationError(fields), 400);
  }

  const nowIso = new Date().toISOString();
  await db
    .prepare(
      'UPDATE transport_services SET active_from = ?, active_to = ?, status = ?, published_at = ?, updated_at = ? WHERE id = ?'
    )
    .bind(activeFrom, activeTo, 'published', nowIso, nowIso, serviceId)
    .run();

  const updated = await db
    .prepare(
      `SELECT id, transporter_user_id, title, schedule_type, active_from, active_to, weekday_mask, directionality, notes, status, created_at, updated_at, published_at FROM transport_services WHERE id = ?`
    )
    .bind(serviceId)
    .first<ServiceRow>();

  if (!updated) {
    return c.json({ error: { code: 'NOT_FOUND' as const, message: 'Service not found' } }, 404);
  }

  const pickupResult = await db
    .prepare('SELECT ds_division_id FROM transport_service_pickup_ds WHERE service_id = ?')
    .bind(serviceId)
    .all<{ ds_division_id: string }>();
  const dropoffResult = await db
    .prepare('SELECT ds_division_id FROM transport_service_dropoff_ds WHERE service_id = ?')
    .bind(serviceId)
    .all<{ ds_division_id: string }>();
  const viaResult = await db
    .prepare('SELECT ds_division_id FROM transport_service_via_ds WHERE service_id = ?')
    .bind(serviceId)
    .all<{ ds_division_id: string }>();

  return c.json({
    data: {
      ...updated,
      pickup_ds_ids: pickupResult.results.map((r) => r.ds_division_id),
      dropoff_ds_ids: dropoffResult.results.map((r) => r.ds_division_id),
      via_ds_ids: viaResult.results.map((r) => r.ds_division_id),
    },
  });
});

// DELETE /api/transporter/services/:service_id
app.delete('/:service_id', async (c) => {
  const user = c.get('user')!;
  const db = c.env.DB;
  const serviceId = c.req.param('service_id');

  const service = await db
    .prepare(
      "SELECT id, transporter_user_id FROM transport_services WHERE id = ? AND status <> 'deleted'"
    )
    .bind(serviceId)
    .first<{ id: string; transporter_user_id: string }>();

  if (!service) {
    return c.json({ error: { code: 'NOT_FOUND' as const, message: 'Service not found' } }, 404);
  }
  if (service.transporter_user_id !== user.id) {
    return c.json({ error: { code: 'FORBIDDEN' as const, message: 'Access denied' } }, 403);
  }

  await db
    .prepare('UPDATE transport_services SET status = ?, updated_at = ? WHERE id = ?')
    .bind('deleted', new Date().toISOString(), serviceId)
    .run();

  return c.body(null, 204);
});

export default app;
