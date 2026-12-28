ALTER TABLE users ADD COLUMN marketplace_email_visible INTEGER NOT NULL DEFAULT 0
  CHECK (marketplace_email_visible IN (0, 1));

DELETE FROM user_contact_methods
WHERE kind IN ('phone', 'whatsapp')
  AND rowid NOT IN (
    SELECT rowid
    FROM (
      SELECT
        rowid,
        ROW_NUMBER() OVER (
          PARTITION BY user_id, kind
          ORDER BY updated_at DESC, rowid DESC
        ) AS channel_rank
      FROM user_contact_methods
      WHERE kind IN ('phone', 'whatsapp')
    )
    WHERE channel_rank = 1
  );

CREATE UNIQUE INDEX IF NOT EXISTS idx_user_contact_methods_marketplace_channel
  ON user_contact_methods(user_id, kind)
  WHERE kind IN ('phone', 'whatsapp');
