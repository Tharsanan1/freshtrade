import { Hono } from 'hono';
import { requireAuth } from './auth/middleware';
import type { Env } from './index';

const app = new Hono<Env>();
app.use('*', requireAuth);

type ContactKind = 'phone' | 'whatsapp';
type ContactInput = { value: string; marketplace_visible: boolean } | null;
type ContactRow = {
  kind: ContactKind;
  value: string;
  marketplace_visible: number;
};

function validationError(fields: Record<string, string>) {
  return {
    error: { code: 'VALIDATION_ERROR' as const, message: 'Some fields need attention.', fields },
  };
}

function normalizeSriLankanPhone(value: string): string | null {
  const compact = value.trim().replace(/[\s()-]/g, '');
  if (!/^\+?\d+$/.test(compact)) return null;

  const digits = compact.replace(/^\+/, '');
  if (/^0\d{9}$/.test(digits)) return `+94${digits.slice(1)}`;
  if (/^94\d{9}$/.test(digits)) return `+${digits}`;
  return null;
}

function parseChannel(
  body: Record<string, unknown>,
  kind: ContactKind,
  fields: Record<string, string>
): ContactInput {
  const raw = body[kind];
  const label = kind === 'phone' ? 'phone number' : 'WhatsApp number';

  if (raw === null) return null;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    fields[kind] = `Enter a ${label} or clear it.`;
    return null;
  }

  const value = (raw as Record<string, unknown>).value;
  const visible = (raw as Record<string, unknown>).marketplace_visible;
  let normalized: string | null = null;

  if (typeof value !== 'string' || !(normalized = normalizeSriLankanPhone(value))) {
    fields[`${kind}.value`] = 'Enter a valid Sri Lankan phone number.';
  }
  if (typeof visible !== 'boolean') {
    fields[`${kind}.marketplace_visible`] =
      kind === 'phone'
        ? 'Choose whether to show this phone number.'
        : 'Choose whether to show this WhatsApp number.';
  }

  if (!normalized || typeof visible !== 'boolean') return null;
  return { value: normalized, marketplace_visible: visible };
}

async function loadSettings(db: D1Database, userId: string) {
  const account = await db
    .prepare('SELECT email, marketplace_email_visible FROM users WHERE id = ?')
    .bind(userId)
    .first<{ email: string; marketplace_email_visible: number }>();

  if (!account) return null;

  const result = await db
    .prepare(
      `SELECT kind, value, marketplace_visible
       FROM user_contact_methods
       WHERE user_id = ? AND kind IN ('phone', 'whatsapp')
       ORDER BY kind`
    )
    .bind(userId)
    .all<ContactRow>();
  const channels = new Map(result.results.map((row) => [row.kind, row]));

  function channel(kind: ContactKind) {
    const row = channels.get(kind);
    return row ? { value: row.value, marketplace_visible: row.marketplace_visible === 1 } : null;
  }

  return {
    account_email: account.email,
    email_visible: account.marketplace_email_visible === 1,
    phone: channel('phone'),
    whatsapp: channel('whatsapp'),
  };
}

function replaceChannelStatement(
  db: D1Database,
  userId: string,
  kind: ContactKind,
  channel: ContactInput,
  now: string
): D1PreparedStatement {
  if (!channel) {
    return db
      .prepare('DELETE FROM user_contact_methods WHERE user_id = ? AND kind = ?')
      .bind(userId, kind);
  }

  const label = kind === 'phone' ? 'Phone' : 'WhatsApp';
  return db
    .prepare(
      `INSERT INTO user_contact_methods
        (id, user_id, kind, label, value, marketplace_visible, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id, kind) WHERE kind IN ('phone', 'whatsapp')
       DO UPDATE SET
         label = excluded.label,
         value = excluded.value,
         marketplace_visible = excluded.marketplace_visible,
         updated_at = excluded.updated_at`
    )
    .bind(
      crypto.randomUUID(),
      userId,
      kind,
      label,
      channel.value,
      channel.marketplace_visible ? 1 : 0,
      now,
      now
    );
}

app.get('/', async (c) => {
  const settings = await loadSettings(c.env.DB, c.get('user')!.id);
  if (!settings) {
    return c.json({ error: { code: 'NOT_FOUND', message: 'Account not found' } }, 404);
  }
  return c.json({ data: settings });
});

app.put('/', async (c) => {
  let body: Record<string, unknown>;
  try {
    const parsed = (await c.req.json()) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return c.json(
        { error: { code: 'BAD_REQUEST', message: 'JSON body must be an object' } },
        400
      );
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return c.json({ error: { code: 'BAD_REQUEST', message: 'Invalid JSON body' } }, 400);
  }

  const fields: Record<string, string> = {};
  for (const key of Object.keys(body)) {
    if (!['email_visible', 'phone', 'whatsapp'].includes(key)) {
      fields[key] = 'Unexpected field.';
    }
  }
  if (typeof body.email_visible !== 'boolean') {
    fields.email_visible = 'Choose whether to show your account email.';
  }
  const phone = parseChannel(body, 'phone', fields);
  const whatsapp = parseChannel(body, 'whatsapp', fields);

  if (Object.keys(fields).length > 0) return c.json(validationError(fields), 400);

  const userId = c.get('user')!.id;
  const now = new Date().toISOString();
  await c.env.DB.batch([
    c.env.DB.prepare(
      'UPDATE users SET marketplace_email_visible = ?, updated_at = ? WHERE id = ?'
    ).bind(body.email_visible ? 1 : 0, now, userId),
    replaceChannelStatement(c.env.DB, userId, 'phone', phone, now),
    replaceChannelStatement(c.env.DB, userId, 'whatsapp', whatsapp, now),
  ]);

  const settings = await loadSettings(c.env.DB, userId);
  return c.json({ data: settings });
});

export default app;
