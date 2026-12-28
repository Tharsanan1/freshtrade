PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS trade_deals (
  id TEXT PRIMARY KEY,
  sell_offer_id TEXT NOT NULL,
  buy_request_id TEXT NOT NULL,
  transport_service_id TEXT,
  product_id TEXT NOT NULL,
  seller_user_id TEXT NOT NULL,
  buyer_user_id TEXT NOT NULL,
  transporter_user_id TEXT,
  initiated_by_user_id TEXT NOT NULL,
  quantity REAL NOT NULL CHECK (quantity > 0),
  quantity_unit TEXT NOT NULL,
  unit_price_lkr_cents INTEGER NOT NULL CHECK (unit_price_lkr_cents >= 0),
  goods_total_lkr_cents INTEGER NOT NULL CHECK (goods_total_lkr_cents >= 0),
  transport_fee_lkr_cents INTEGER NOT NULL DEFAULT 0 CHECK (transport_fee_lkr_cents >= 0),
  transport_fee_payer TEXT NOT NULL DEFAULT 'buyer' CHECK (transport_fee_payer IN ('buyer', 'seller', 'split')),
  pickup_ds_id TEXT NOT NULL,
  dropoff_ds_id TEXT NOT NULL,
  seller_confirmed_at TEXT,
  buyer_confirmed_at TEXT,
  transporter_confirmed_at TEXT,
  status TEXT NOT NULL DEFAULT 'proposed' CHECK (
    status IN ('proposed', 'confirmed', 'picked_up', 'delivered', 'cancelled')
  ),
  pickup_code TEXT NOT NULL,
  delivery_code TEXT NOT NULL,
  picked_up_at TEXT,
  delivered_at TEXT,
  cancelled_at TEXT,
  cancelled_by_user_id TEXT,
  notes TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (sell_offer_id) REFERENCES sell_offers(id) ON DELETE CASCADE,
  FOREIGN KEY (buy_request_id) REFERENCES buy_requests(id) ON DELETE CASCADE,
  FOREIGN KEY (transport_service_id) REFERENCES transport_services(id) ON DELETE SET NULL,
  FOREIGN KEY (product_id) REFERENCES products(id),
  FOREIGN KEY (seller_user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (buyer_user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (transporter_user_id) REFERENCES users(id) ON DELETE SET NULL,
  FOREIGN KEY (initiated_by_user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (pickup_ds_id) REFERENCES ds_divisions(id),
  FOREIGN KEY (dropoff_ds_id) REFERENCES ds_divisions(id)
);

CREATE INDEX IF NOT EXISTS idx_trade_deals_seller ON trade_deals(seller_user_id, status);
CREATE INDEX IF NOT EXISTS idx_trade_deals_buyer ON trade_deals(buyer_user_id, status);
CREATE INDEX IF NOT EXISTS idx_trade_deals_transporter ON trade_deals(transporter_user_id, status);
CREATE INDEX IF NOT EXISTS idx_trade_deals_pair_status ON trade_deals(sell_offer_id, buy_request_id, status);
