PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  google_sub TEXT UNIQUE,
  email TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  avatar_url TEXT,
  preferred_language TEXT NOT NULL DEFAULT 'en',
  marketplace_email_visible INTEGER NOT NULL DEFAULT 0 CHECK (marketplace_email_visible IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  last_login_at TEXT
);

CREATE TABLE IF NOT EXISTS user_contact_methods (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('phone', 'whatsapp', 'email', 'other')),
  label TEXT,
  value TEXT NOT NULL,
  marketplace_visible INTEGER NOT NULL DEFAULT 0 CHECK (marketplace_visible IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_user_contact_methods_user
  ON user_contact_methods(user_id);

CREATE UNIQUE INDEX IF NOT EXISTS idx_user_contact_methods_marketplace_channel
  ON user_contact_methods(user_id, kind)
  WHERE kind IN ('phone', 'whatsapp');

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  last_seen_at TEXT,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_sessions_user
  ON sessions(user_id);

CREATE INDEX IF NOT EXISTS idx_sessions_expires
  ON sessions(expires_at);

CREATE TABLE IF NOT EXISTS oauth_states (
  state TEXT PRIMARY KEY,
  provider TEXT NOT NULL CHECK (provider IN ('google')),
  code_verifier TEXT NOT NULL,
  redirect_to TEXT,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_oauth_states_expires
  ON oauth_states(expires_at);

CREATE TABLE IF NOT EXISTS provinces (
  id TEXT PRIMARY KEY,
  name_en TEXT NOT NULL,
  name_si TEXT,
  name_ta TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS districts (
  id TEXT PRIMARY KEY,
  province_id TEXT NOT NULL,
  name_en TEXT NOT NULL,
  name_si TEXT,
  name_ta TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (province_id) REFERENCES provinces(id)
);

CREATE INDEX IF NOT EXISTS idx_districts_province
  ON districts(province_id);

CREATE TABLE IF NOT EXISTS ds_divisions (
  id TEXT PRIMARY KEY,
  official_code TEXT UNIQUE,
  district_id TEXT NOT NULL,
  name_en TEXT NOT NULL,
  name_si TEXT,
  name_ta TEXT,
  centroid_lat REAL,
  centroid_lng REAL,
  geometry_version TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (district_id) REFERENCES districts(id)
);

CREATE INDEX IF NOT EXISTS idx_ds_divisions_district
  ON ds_divisions(district_id);

CREATE INDEX IF NOT EXISTS idx_ds_divisions_name_en
  ON ds_divisions(name_en);

CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  parent_id TEXT REFERENCES products(id),
  name_en TEXT NOT NULL,
  name_si TEXT,
  name_ta TEXT,
  default_unit TEXT NOT NULL,
  category TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (parent_id) REFERENCES products(id)
);

CREATE INDEX IF NOT EXISTS idx_products_status
  ON products(status);

CREATE INDEX IF NOT EXISTS idx_products_category
  ON products(category);

CREATE INDEX IF NOT EXISTS idx_products_parent
  ON products(parent_id);

CREATE TABLE IF NOT EXISTS product_aliases (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL,
  alias TEXT NOT NULL,
  language TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_product_aliases_product
  ON product_aliases(product_id);

CREATE INDEX IF NOT EXISTS idx_product_aliases_alias
  ON product_aliases(alias);

CREATE TABLE IF NOT EXISTS sell_offers (
  id TEXT PRIMARY KEY,
  seller_user_id TEXT NOT NULL,
  product_id TEXT NOT NULL,
  title TEXT,
  quantity_available REAL NOT NULL CHECK (quantity_available > 0),
  quantity_unit TEXT NOT NULL,
  min_price_lkr_cents INTEGER NOT NULL CHECK (min_price_lkr_cents >= 0),
  available_from TEXT NOT NULL,
  available_to TEXT NOT NULL,
  origin_ds_id TEXT NOT NULL,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'paused', 'fulfilled', 'expired', 'cancelled', 'deleted')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  published_at TEXT,
  FOREIGN KEY (seller_user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (product_id) REFERENCES products(id),
  FOREIGN KEY (origin_ds_id) REFERENCES ds_divisions(id)
);

CREATE INDEX IF NOT EXISTS idx_sell_offers_owner
  ON sell_offers(seller_user_id);

CREATE INDEX IF NOT EXISTS idx_sell_offers_product_status
  ON sell_offers(product_id, status);

CREATE INDEX IF NOT EXISTS idx_sell_offers_dates
  ON sell_offers(available_from, available_to);

CREATE INDEX IF NOT EXISTS idx_sell_offers_origin
  ON sell_offers(origin_ds_id);

CREATE TABLE IF NOT EXISTS sell_offer_delivery_ds (
  offer_id TEXT NOT NULL,
  ds_division_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (offer_id, ds_division_id),
  FOREIGN KEY (offer_id) REFERENCES sell_offers(id) ON DELETE CASCADE,
  FOREIGN KEY (ds_division_id) REFERENCES ds_divisions(id)
);

CREATE INDEX IF NOT EXISTS idx_sell_offer_delivery_ds_division
  ON sell_offer_delivery_ds(ds_division_id);

CREATE TABLE IF NOT EXISTS buy_requests (
  id TEXT PRIMARY KEY,
  buyer_user_id TEXT NOT NULL,
  product_id TEXT NOT NULL,
  title TEXT,
  quantity_required REAL NOT NULL CHECK (quantity_required > 0),
  quantity_unit TEXT NOT NULL,
  max_price_lkr_cents INTEGER NOT NULL CHECK (max_price_lkr_cents >= 0),
  needed_from TEXT NOT NULL,
  needed_to TEXT NOT NULL,
  notes TEXT,
  recurrence TEXT NOT NULL DEFAULT 'one_time' CHECK (recurrence IN ('one_time', 'daily', 'weekly', 'monthly')),
  auto_approve INTEGER NOT NULL DEFAULT 0 CHECK (auto_approve IN (0, 1)),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'paused', 'fulfilled', 'expired', 'cancelled', 'deleted')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  published_at TEXT,
  FOREIGN KEY (buyer_user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (product_id) REFERENCES products(id)
);

CREATE INDEX IF NOT EXISTS idx_buy_requests_owner
  ON buy_requests(buyer_user_id);

CREATE INDEX IF NOT EXISTS idx_buy_requests_product_status
  ON buy_requests(product_id, status);

CREATE INDEX IF NOT EXISTS idx_buy_requests_dates
  ON buy_requests(needed_from, needed_to);

CREATE TABLE IF NOT EXISTS buy_request_collection_ds (
  request_id TEXT NOT NULL,
  ds_division_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (request_id, ds_division_id),
  FOREIGN KEY (request_id) REFERENCES buy_requests(id) ON DELETE CASCADE,
  FOREIGN KEY (ds_division_id) REFERENCES ds_divisions(id)
);

CREATE INDEX IF NOT EXISTS idx_buy_request_collection_ds_division
  ON buy_request_collection_ds(ds_division_id);

CREATE TABLE IF NOT EXISTS buyer_request_products (
  request_id TEXT NOT NULL,
  product_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (request_id, product_id),
  FOREIGN KEY (request_id) REFERENCES buy_requests(id) ON DELETE CASCADE,
  FOREIGN KEY (product_id) REFERENCES products(id)
);

CREATE INDEX IF NOT EXISTS idx_buyer_request_products_request
  ON buyer_request_products(request_id);

CREATE INDEX IF NOT EXISTS idx_buyer_request_products_product
  ON buyer_request_products(product_id);

CREATE TABLE IF NOT EXISTS transport_services (
  id TEXT PRIMARY KEY,
  transporter_user_id TEXT NOT NULL,
  title TEXT NOT NULL,
  schedule_type TEXT NOT NULL CHECK (schedule_type IN ('date_range', 'weekly_recurring')),
  active_from TEXT NOT NULL,
  active_to TEXT NOT NULL,
  weekday_mask INTEGER CHECK (weekday_mask IS NULL OR (weekday_mask >= 1 AND weekday_mask <= 127)),
  directionality TEXT NOT NULL DEFAULT 'one_way' CHECK (directionality IN ('one_way', 'bidirectional')),
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'paused', 'fulfilled', 'expired', 'cancelled', 'deleted')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  published_at TEXT,
  FOREIGN KEY (transporter_user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_transport_services_owner
  ON transport_services(transporter_user_id);

CREATE INDEX IF NOT EXISTS idx_transport_services_status_dates
  ON transport_services(status, active_from, active_to);

CREATE TABLE IF NOT EXISTS transport_service_pickup_ds (
  service_id TEXT NOT NULL,
  ds_division_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (service_id, ds_division_id),
  FOREIGN KEY (service_id) REFERENCES transport_services(id) ON DELETE CASCADE,
  FOREIGN KEY (ds_division_id) REFERENCES ds_divisions(id)
);

CREATE INDEX IF NOT EXISTS idx_transport_service_pickup_ds_division
  ON transport_service_pickup_ds(ds_division_id);

CREATE TABLE IF NOT EXISTS transport_service_dropoff_ds (
  service_id TEXT NOT NULL,
  ds_division_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (service_id, ds_division_id),
  FOREIGN KEY (service_id) REFERENCES transport_services(id) ON DELETE CASCADE,
  FOREIGN KEY (ds_division_id) REFERENCES ds_divisions(id)
);

CREATE INDEX IF NOT EXISTS idx_transport_service_dropoff_ds_division
  ON transport_service_dropoff_ds(ds_division_id);

CREATE TABLE IF NOT EXISTS transport_service_via_ds (
  service_id TEXT NOT NULL,
  ds_division_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (service_id, ds_division_id),
  FOREIGN KEY (service_id) REFERENCES transport_services(id) ON DELETE CASCADE,
  FOREIGN KEY (ds_division_id) REFERENCES ds_divisions(id)
);

CREATE INDEX IF NOT EXISTS idx_transport_service_via_ds_division
  ON transport_service_via_ds(ds_division_id);

CREATE TABLE IF NOT EXISTS contact_reveals (
  id TEXT PRIMARY KEY,
  viewer_user_id TEXT NOT NULL,
  target_type TEXT NOT NULL CHECK (target_type IN ('sell_offer', 'buy_request', 'transport_service')),
  target_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (viewer_user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_contact_reveals_viewer
  ON contact_reveals(viewer_user_id);

CREATE INDEX IF NOT EXISTS idx_contact_reveals_target
  ON contact_reveals(target_type, target_id);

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
  pickup_code_attempts INTEGER NOT NULL DEFAULT 0,
  delivery_code_attempts INTEGER NOT NULL DEFAULT 0,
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

CREATE TABLE IF NOT EXISTS trade_ratings (
  id TEXT PRIMARY KEY,
  deal_id TEXT NOT NULL,
  rater_user_id TEXT NOT NULL,
  ratee_user_id TEXT NOT NULL,
  ratee_role TEXT NOT NULL CHECK (ratee_role IN ('seller', 'buyer', 'transporter')),
  score INTEGER NOT NULL CHECK (score BETWEEN 1 AND 5),
  comment TEXT,
  created_at TEXT NOT NULL,
  UNIQUE (deal_id, rater_user_id, ratee_user_id),
  FOREIGN KEY (deal_id) REFERENCES trade_deals(id) ON DELETE CASCADE,
  FOREIGN KEY (rater_user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (ratee_user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_trade_ratings_ratee ON trade_ratings(ratee_user_id);
CREATE INDEX IF NOT EXISTS idx_trade_ratings_deal ON trade_ratings(deal_id);
