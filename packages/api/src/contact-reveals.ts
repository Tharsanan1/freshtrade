import { Hono } from 'hono';
import { requireAuth } from './auth/middleware';
import type { Env } from './index';

const app = new Hono<Env>();

// POST /api/contact-reveals
// Body: { target_type: 'sell_offer' | 'buy_request' | 'transport_service', target_id: string }
app.post('/', requireAuth, async (c) => {
  const user = c.get('user')!;
  const db = c.env.DB;
  const currentDate = c.get('currentDate');

  let body: { target_type?: string; target_id?: string };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: { code: 'BAD_REQUEST', message: 'Invalid JSON body' } }, 400);
  }

  const targetType = body.target_type;
  const targetId = body.target_id;

  if (
    !targetType ||
    !targetId ||
    !['sell_offer', 'buy_request', 'transport_service'].includes(targetType)
  ) {
    return c.json(
      { error: { code: 'BAD_REQUEST', message: 'target_type and target_id are required' } },
      400
    );
  }

  // Resolve owner user_id from the target listing. A stale-published row (end
  // date before the Asia/Colombo calendar today) is treated as unavailable, so
  // public stale contact reveal remains 404.
  let ownerUserId: string | null = null;

  if (targetType === 'sell_offer') {
    const row = await db
      .prepare(
        "SELECT seller_user_id as user_id FROM sell_offers WHERE id = ? AND status = 'published' AND available_to >= ?"
      )
      .bind(targetId, currentDate)
      .first<{ user_id: string }>();
    if (!row) {
      return c.json({ error: { code: 'NOT_FOUND', message: 'Sell offer not found' } }, 404);
    }
    ownerUserId = row.user_id;
  } else if (targetType === 'buy_request') {
    const row = await db
      .prepare(
        "SELECT buyer_user_id as user_id FROM buy_requests WHERE id = ? AND status = 'published' AND needed_to >= ?"
      )
      .bind(targetId, currentDate)
      .first<{ user_id: string }>();
    if (!row) {
      return c.json({ error: { code: 'NOT_FOUND', message: 'Buy request not found' } }, 404);
    }
    ownerUserId = row.user_id;
  } else if (targetType === 'transport_service') {
    const row = await db
      .prepare(
        "SELECT transporter_user_id as user_id FROM transport_services WHERE id = ? AND status = 'published' AND active_to >= ?"
      )
      .bind(targetId, currentDate)
      .first<{ user_id: string }>();
    if (!row) {
      return c.json({ error: { code: 'NOT_FOUND', message: 'Transport service not found' } }, 404);
    }
    ownerUserId = row.user_id;
  }

  if (!ownerUserId) {
    return c.json({ error: { code: 'NOT_FOUND', message: 'Target not found' } }, 404);
  }

  // Prevent self-reveal
  if (ownerUserId === user.id) {
    return c.json({ error: { code: 'FORBIDDEN', message: 'Cannot reveal your own contact' } }, 403);
  }

  // Record the reveal (idempotent — if already revealed, just return contacts)
  const existingReveal = await db
    .prepare(
      'SELECT id FROM contact_reveals WHERE viewer_user_id = ? AND target_type = ? AND target_id = ?'
    )
    .bind(user.id, targetType, targetId)
    .first<{ id: string }>();

  if (!existingReveal) {
    const revealId = crypto.randomUUID();
    const now = new Date().toISOString();
    await db
      .prepare(
        'INSERT INTO contact_reveals (id, viewer_user_id, target_type, target_id, created_at) VALUES (?, ?, ?, ?, ?)'
      )
      .bind(revealId, user.id, targetType, targetId, now)
      .run();
  }

  // Fetch owner user info
  const owner = await db
    .prepare('SELECT id, display_name, email, marketplace_email_visible FROM users WHERE id = ?')
    .bind(ownerUserId)
    .first<{
      id: string;
      display_name: string;
      email: string;
      marketplace_email_visible: number;
    }>();

  if (!owner) {
    return c.json({ error: { code: 'NOT_FOUND', message: 'Owner user not found' } }, 404);
  }

  // Fetch visible contact methods for the owner
  const contactsResult = await db
    .prepare(
      'SELECT kind, label, value FROM user_contact_methods WHERE user_id = ? AND marketplace_visible = 1 ORDER BY kind ASC'
    )
    .bind(ownerUserId)
    .all<{ kind: string; label: string | null; value: string }>();

  return c.json({
    data: {
      owner: {
        id: owner.id,
        display_name: owner.display_name,
        email: owner.marketplace_email_visible === 1 ? owner.email : null,
      },
      contacts: contactsResult.results,
      revealed_at: new Date().toISOString(),
    },
  });
});

export default app;
