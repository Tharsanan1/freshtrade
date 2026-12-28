import { Hono } from 'hono';
import { authMiddleware, requireAuth } from './auth/middleware';
import { handleDevLogin, isDevEnv } from './auth/dev-login';
import { getSessionToken, deleteSession, clearSessionCookie } from './auth/session';
import { getAuthConfig, handleGoogleCallback, handleGoogleStart } from './auth/google';
import { getCurrentDate } from './time';
import { runExpirySweepFromEnv } from './expiry';
import sellerOffers from './seller-offers';
import buyerRequests from './buyer-requests';
import transportServices from './transport-services';
import contactReveals from './contact-reveals';
import marketplace from './marketplace';
import contactSettings from './contact-settings';
import deals from './deals';

export type Env = {
  Bindings: {
    DB: D1Database;
    APP_ENV?: string;
    TEST_CURRENT_DATE?: string;
    GOOGLE_CLIENT_ID?: string;
    GOOGLE_CLIENT_SECRET?: string;
    GOOGLE_REDIRECT_URI?: string;
    GOOGLE_AUTH_TEST_PROFILE?: string;
  };
  Variables: {
    user?: SessionUser;
    currentDate: string;
  };
};

export type SessionUser = {
  id: string;
  email: string;
  display_name: string;
  avatar_url: string | null;
  preferred_language: string;
};

const app = new Hono<Env>();

function getAllowedCorsOrigins(env: Env['Bindings']): Set<string> {
  const origins = new Set<string>();
  if (isDevEnv(env.APP_ENV)) {
    origins.add('http://localhost:5173');
    origins.add('http://127.0.0.1:5173');
  }
  if (env.GOOGLE_REDIRECT_URI) {
    try {
      origins.add(new URL(env.GOOGLE_REDIRECT_URI).origin);
    } catch {
      // Ignore invalid configured URI
    }
  }
  return origins;
}

app.use('*', async (c, next) => {
  const origin = c.req.header('origin');
  const allowed = origin ? getAllowedCorsOrigins(c.env).has(origin) : false;

  if (c.req.method === 'OPTIONS') {
    if (allowed && origin) {
      c.header('Access-Control-Allow-Origin', origin);
      c.header('Vary', 'Origin');
      c.header('Access-Control-Allow-Credentials', 'true');
      c.header('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      c.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    }
    return c.body(null, 204);
  }

  await next();

  if (allowed && origin) {
    c.header('Access-Control-Allow-Origin', origin);
    c.header('Vary', 'Origin');
    c.header('Access-Control-Allow-Credentials', 'true');
  }
  c.header('X-Content-Type-Options', 'nosniff');
  c.header('X-Frame-Options', 'DENY');
  c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
});
app.use('*', authMiddleware);
app.use('*', async (c, next) => {
  c.set('currentDate', getCurrentDate(c.env));
  await next();
});

app.get('/api/health', (c) => {
  return c.json({ status: 'ok', service: 'freesandhai-api' });
});

// GET /api/products?q=&status=active
app.get('/api/products', async (c) => {
  const db = c.env.DB;
  const q = c.req.query('q');
  const status = c.req.query('status');
  const category = c.req.query('category');

  let sql = `SELECT id, slug, parent_id, name_en, name_si, name_ta, default_unit, category, status, created_at, updated_at FROM products WHERE 1=1`;
  const params: (string | null)[] = [];

  if (status) {
    sql += ` AND status = ?`;
    params.push(status);
  }

  if (category) {
    sql += ` AND category = ?`;
    params.push(category);
  }

  if (q) {
    sql += ` AND (name_en LIKE ? OR name_si LIKE ? OR name_ta LIKE ? OR EXISTS (SELECT 1 FROM product_aliases pa WHERE pa.product_id = products.id AND pa.alias LIKE ?))`;
    const like = `%${q}%`;
    params.push(like, like, like, like);
  }

  sql += ` ORDER BY category ASC, parent_id ASC NULLS FIRST, name_en ASC`;

  const result = await db
    .prepare(sql)
    .bind(...params)
    .all<{
      id: string;
      slug: string;
      parent_id: string | null;
      name_en: string;
      name_si: string | null;
      name_ta: string | null;
      default_unit: string;
      category: string | null;
      status: string;
      created_at: string;
      updated_at: string;
    }>();

  const aliasResult = await db
    .prepare(`SELECT product_id, alias FROM product_aliases ORDER BY alias ASC`)
    .all<{ product_id: string; alias: string }>();
  const aliasesByProduct = new Map<string, string[]>();
  for (const row of aliasResult.results) {
    const list = aliasesByProduct.get(row.product_id);
    if (list) list.push(row.alias);
    else aliasesByProduct.set(row.product_id, [row.alias]);
  }
  const data = result.results.map((product) => ({
    ...product,
    aliases: aliasesByProduct.get(product.id) ?? [],
  }));

  return c.json({
    data,
    meta: {
      page: 1,
      page_size: data.length,
      total: data.length,
      has_next: false,
    },
  });
});

// GET /api/geo/ds-divisions?q=&district_id=&province_id=
app.get('/api/geo/ds-divisions', async (c) => {
  const db = c.env.DB;
  const q = c.req.query('q');
  const districtId = c.req.query('district_id');
  const provinceId = c.req.query('province_id');

  let sql = `SELECT ds.id, ds.official_code, ds.district_id, ds.name_en, ds.name_si, ds.name_ta, ds.centroid_lat, ds.centroid_lng, ds.created_at, ds.updated_at FROM ds_divisions ds WHERE 1=1`;
  const params: (string | null)[] = [];

  if (districtId) {
    sql += ` AND ds.district_id = ?`;
    params.push(districtId);
  }

  if (provinceId) {
    sql += ` AND ds.district_id IN (SELECT id FROM districts WHERE province_id = ?)`;
    params.push(provinceId);
  }

  if (q) {
    sql += ` AND (ds.id LIKE ? OR ds.name_en LIKE ? OR ds.name_si LIKE ? OR ds.name_ta LIKE ?)`;
    const like = `%${q}%`;
    params.push(like, like, like, like);
  }

  sql += ` ORDER BY ds.name_en ASC`;

  const result = await db
    .prepare(sql)
    .bind(...params)
    .all<{
      id: string;
      official_code: string | null;
      district_id: string;
      name_en: string;
      name_si: string | null;
      name_ta: string | null;
      centroid_lat: number | null;
      centroid_lng: number | null;
      created_at: string;
      updated_at: string;
    }>();

  return c.json({
    data: result.results,
    meta: {
      page: 1,
      page_size: result.results.length,
      total: result.results.length,
      has_next: false,
    },
  });
});

// GET /api/geo/provinces
app.get('/api/geo/provinces', async (c) => {
  const db = c.env.DB;

  const result = await db
    .prepare(
      `SELECT
        p.id,
        p.name_en,
        p.name_si,
        p.name_ta,
        COUNT(ds.id) AS ds_count
      FROM provinces p
      LEFT JOIN districts d ON d.province_id = p.id
      LEFT JOIN ds_divisions ds ON ds.district_id = d.id
      GROUP BY p.id
      ORDER BY p.name_en ASC`
    )
    .all<{
      id: string;
      name_en: string;
      name_si: string | null;
      name_ta: string | null;
      ds_count: number;
    }>();

  return c.json({
    data: result.results,
    meta: {
      page: 1,
      page_size: result.results.length,
      total: result.results.length,
      has_next: false,
    },
  });
});

// GET /api/geo/districts
app.get('/api/geo/districts', async (c) => {
  const db = c.env.DB;
  const provinceId = c.req.query('province_id');

  let sql = `SELECT
    d.id,
    d.province_id,
    d.name_en,
    d.name_si,
    d.name_ta,
    COUNT(ds.id) AS ds_count
  FROM districts d
  LEFT JOIN ds_divisions ds ON ds.district_id = d.id
  WHERE 1=1`;
  const params: (string | null)[] = [];

  if (provinceId) {
    sql += ` AND d.province_id = ?`;
    params.push(provinceId);
  }

  sql += ` GROUP BY d.id ORDER BY d.name_en ASC`;

  const result = await db
    .prepare(sql)
    .bind(...params)
    .all<{
      id: string;
      province_id: string;
      name_en: string;
      name_si: string | null;
      name_ta: string | null;
      ds_count: number;
    }>();

  return c.json({
    data: result.results,
    meta: {
      page: 1,
      page_size: result.results.length,
      total: result.results.length,
      has_next: false,
    },
  });
});

// GET /api/geo/ds-divisions.geojson
app.get('/api/geo/ds-divisions.geojson', async (c) => {
  const db = c.env.DB;

  const result = await db
    .prepare(
      `SELECT id, name_en, name_si, name_ta, centroid_lat, centroid_lng FROM ds_divisions ORDER BY name_en ASC`
    )
    .all<{
      id: string;
      name_en: string;
      name_si: string | null;
      name_ta: string | null;
      centroid_lat: number | null;
      centroid_lng: number | null;
    }>();

  const features = result.results.map((ds) => {
    const lat = ds.centroid_lat ?? 7.0;
    const lng = ds.centroid_lng ?? 80.0;
    // Create a small square polygon around the centroid (approx 5km)
    const delta = 0.045;
    return {
      type: 'Feature' as const,
      properties: {
        id: ds.id,
        name_en: ds.name_en,
        name_si: ds.name_si,
        name_ta: ds.name_ta,
      },
      geometry: {
        type: 'Polygon' as const,
        coordinates: [
          [
            [lng - delta, lat - delta],
            [lng + delta, lat - delta],
            [lng + delta, lat + delta],
            [lng - delta, lat + delta],
            [lng - delta, lat - delta],
          ],
        ],
      },
    };
  });

  return c.json({
    type: 'FeatureCollection' as const,
    features,
  });
});

// GET /api/me
app.get('/api/me', requireAuth, (c) => {
  const user = c.get('user');
  return c.json({ data: user });
});

// GET /api/auth/config
app.get('/api/auth/config', (c) => {
  return getAuthConfig(c);
});

// GET /api/auth/google/start
app.get('/api/auth/google/start', async (c) => {
  return handleGoogleStart(c);
});

// GET /api/auth/google/callback
app.get('/api/auth/google/callback', async (c) => {
  return handleGoogleCallback(c);
});

// GET /api/session
app.get('/api/session', (c) => {
  const user = c.get('user') ?? null;
  return c.json({ data: user });
});

// POST /api/auth/logout
app.post('/api/auth/logout', async (c) => {
  const token = getSessionToken(c);
  if (token) {
    await deleteSession(c.env.DB, token);
  }
  clearSessionCookie(c);
  return c.json({ data: true });
});

// POST /api/dev/login
app.post('/api/dev/login', async (c) => {
  return handleDevLogin(c);
});

app.all('/api/protected-test', async (c, next) => {
  if (!isDevEnv(c.env.APP_ENV)) {
    return c.notFound();
  }
  return next();
});

// GET /api/protected-test
app.get('/api/protected-test', requireAuth, (c) => {
  const user = c.get('user');
  return c.json({ data: { message: 'ok', user } });
});

// POST /api/protected-test
app.post('/api/protected-test', requireAuth, async (c) => {
  const user = c.get('user');
  return c.json({ data: { message: 'ok', user } });
});

app.route('/api/seller/offers', sellerOffers);
app.route('/api/buyer/requests', buyerRequests);
app.route('/api/transporter/services', transportServices);
app.route('/api/contact-reveals', contactReveals);
app.route('/api/me/contact-settings', contactSettings);
app.route('/api/marketplace', marketplace);
app.route('/api/deals', deals);

app.notFound((c) => {
  return c.json({ error: { code: 'NOT_FOUND', message: 'Not found' } }, 404);
});

app.onError((err, c) => {
  console.error(err);
  return c.json({ error: { code: 'INTERNAL_ERROR', message: 'Internal server error' } }, 500);
});

export { app };

export default {
  fetch: app.fetch,
  async scheduled(controller: ScheduledController, env: Env['Bindings']): Promise<void> {
    const counts = await runExpirySweepFromEnv(env.DB, env);
    console.log(
      JSON.stringify({
        event: 'expiry_sweep',
        cron: controller.cron,
        sell_offers: counts.sell_offers,
        buy_requests: counts.buy_requests,
        transport_services: counts.transport_services,
      })
    );
  },
};
