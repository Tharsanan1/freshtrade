export type Role = 'seller' | 'buyer' | 'transporter';

export type User = {
  id: string;
  email: string;
  display_name: string;
  avatar_url: string | null;
  preferred_language: string;
};

export type AuthConfig = {
  google_enabled: boolean;
  dev_auth_enabled: boolean;
};

export type Product = {
  id: string;
  slug: string;
  parent_id: string | null;
  name_en: string;
  name_si: string | null;
  name_ta: string | null;
  default_unit: string;
  category: string | null;
  status: string;
  aliases?: string[];
};

export type Province = {
  id: string;
  name_en: string;
  name_si: string | null;
  name_ta: string | null;
  ds_count: number;
};

export type District = {
  id: string;
  province_id: string;
  name_en: string;
  name_si: string | null;
  name_ta: string | null;
  ds_count: number;
};

export type DsDivision = {
  id: string;
  official_code: string | null;
  district_id: string;
  name_en: string;
  name_si: string | null;
  name_ta: string | null;
  centroid_lat: number | null;
  centroid_lng: number | null;
};

export type SellOffer = {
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
  delivery_ds_ids?: string[];
};

export type RequestRecurrence = 'one_time' | 'daily' | 'weekly' | 'monthly';

export type BuyRequest = {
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
  recurrence?: RequestRecurrence;
  auto_approve?: boolean;
  status: string;
  created_at: string;
  updated_at: string;
  published_at: string | null;
  collection_ds_ids?: string[];
};

export type TransportService = {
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
  pickup_ds_ids?: string[];
  dropoff_ds_ids?: string[];
  via_ds_ids?: string[];
};

export type MatchingReport = {
  product: {
    status: 'matched';
    product_id: string;
    name: string;
  };
  price: {
    status: 'matched' | 'gap' | 'unknown';
    seller_min_price_lkr_cents: number;
    buyer_max_price_lkr_cents: number;
    gap_lkr_cents: number;
    buyer_headroom_lkr_cents: number;
  };
  quantity: {
    status: 'full' | 'partial' | 'none';
    seller_available_quantity: number;
    buyer_required_quantity: number;
    matched_quantity: number;
    unit: string;
  };
  date: {
    status: 'overlap' | 'gap_before' | 'gap_after' | 'unknown';
    seller_available_from: string;
    seller_available_to: string;
    buyer_needed_from: string;
    buyer_needed_to: string;
    overlap_from: string | null;
    overlap_to: string | null;
    gap_days: number;
  };
  location: {
    status: 'direct' | 'transport_needed' | 'unknown';
    seller_side_ds_ids: string[];
    buyer_side_ds_ids: string[];
    direct_overlap_ds_ids: string[];
  };
  transport: {
    status: 'not_required' | 'available' | 'not_found' | 'not_checked';
    suggestions: TransportSuggestion[];
  };
  score: {
    value: number;
    label: 'Strong' | 'Good' | 'Negotiation needed' | 'Weak but relevant';
  };
  summary_labels: string[];
};

export type TransportSuggestion = {
  service_id: string;
  title: string;
  directionality: string;
  schedule_summary: string;
  matched_pickup_ds_ids: string[];
  matched_dropoff_ds_ids: string[];
  via_ds_ids: string[];
};

export type BuyerMatchResult = {
  sell_offer: SellOffer;
  report: MatchingReport;
};

export type SellerMatchResult = {
  buy_request: BuyRequest;
  report: MatchingReport;
};

export type ApiListResponse<T> = {
  data: T[];
  meta: {
    page: number;
    page_size: number;
    total: number;
    has_next: boolean;
  };
};

export type ContactMethod = {
  kind: string;
  label: string | null;
  value: string;
};

export type ContactChannelSettings = {
  value: string;
  marketplace_visible: boolean;
};

export type ContactSettings = {
  account_email: string;
  email_visible: boolean;
  phone: ContactChannelSettings | null;
  whatsapp: ContactChannelSettings | null;
};

export type ContactSettingsUpdate = Omit<ContactSettings, 'account_email'>;

export type ContactRevealResponse = {
  data: {
    owner: {
      id: string;
      display_name: string;
      email: string | null;
    };
    contacts: ContactMethod[];
    revealed_at: string;
  };
};

export type MarketplaceMode = 'sell' | 'buy' | 'transport';

export type MarketplaceListing = {
  id: string;
  mode: MarketplaceMode;
  product?: {
    id: string;
    name_en: string;
    name_si: string | null;
    name_ta: string | null;
  };
  owner: {
    id: string;
    display_name: string;
  };
  title: string | null;
  quantity?: number;
  unit?: string;
  price_lkr_cents?: number;
  schedule_type?: string;
  directionality?: string;
  date_from: string;
  date_to: string;
  location_summary: string;
  published_at: string;
  created_at: string;
};

export type ApiError = {
  error: {
    code: string;
    message: string;
    fields?: Record<string, string>;
  };
};

export type DistrictMarketSignal = 'clearing' | 'price_gap' | 'seller_ask_only' | 'buyer_bid_only';

export type DistrictPriceSummary = {
  district_id: string;
  district_name: string;
  ds_ids: string[];
  sell_offer_count: number;
  buy_request_count: number;
  supply_qty: number;
  demand_qty: number;
  unit: string | null;
  min_ask_lkr_cents: number | null;
  max_ask_lkr_cents: number | null;
  max_bid_lkr_cents: number | null;
  market_signal: DistrictMarketSignal;
};

export type ProductPriceSummary = {
  product_id: string;
  product_name_en: string;
  unit: string | null;
  sell_offer_count: number;
  buy_request_count: number;
  min_ask_lkr_cents: number | null;
  max_bid_lkr_cents: number | null;
  district_count: number;
};

export type DemandPoolSummary = {
  product_id: string;
  product_name_en: string;
  ds_id: string;
  ds_name: string;
  district_id: string;
  district_name: string;
  request_count: number;
  buyer_count: number;
  standing_count: number;
  total_qty: number;
  unit: string;
  weighted_avg_bid_lkr_cents: number;
  max_bid_lkr_cents: number;
};

export type MarketPriceBoard = {
  scope: {
    product_id: string | null;
    product_name: string | null;
    unit: string | null;
  };
  summary: {
    active_sell_offers: number;
    active_buy_requests: number;
    total_supply_qty: number;
    total_demand_qty: number;
    lowest_ask_lkr_cents: number | null;
    median_ask_lkr_cents: number | null;
    highest_bid_lkr_cents: number | null;
    spread_lkr_cents: number | null;
    district_count: number;
  };
  by_district: DistrictPriceSummary[];
  by_product: ProductPriceSummary[];
  demand_pools?: DemandPoolSummary[];
};

export type TransportFeePayer = 'buyer' | 'seller' | 'split';
export type DealStatus = 'proposed' | 'confirmed' | 'picked_up' | 'delivered' | 'cancelled';

export type PartyRatingSummary = {
  avg: number | null;
  count: number;
};

export type DealRatingEntry = {
  ratee_user_id: string;
  ratee_role: Role;
  score: number;
  comment: string | null;
  created_at: string;
};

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

export type TradeDeal = {
  id: string;
  sell_offer_id: string;
  buy_request_id: string;
  transport_service_id: string | null;
  product_id: string;
  product_name_en: string;
  seller_user_id: string;
  seller_name: string;
  buyer_user_id: string;
  buyer_name: string;
  transporter_user_id: string | null;
  transporter_name: string | null;
  transport_service_title: string | null;
  initiated_by_user_id: string;
  quantity: number;
  quantity_unit: string;
  unit_price_lkr_cents: number;
  goods_total_lkr_cents: number;
  transport_fee_lkr_cents: number;
  transport_fee_payer: TransportFeePayer;
  pickup_ds_id: string;
  pickup_ds_name: string;
  dropoff_ds_id: string;
  dropoff_ds_name: string;
  seller_confirmed_at: string | null;
  buyer_confirmed_at: string | null;
  transporter_confirmed_at: string | null;
  buyer_auto_approved?: boolean;
  status: DealStatus;
  pickup_code: string | null;
  delivery_code: string | null;
  picked_up_at: string | null;
  delivered_at: string | null;
  cancelled_at: string | null;
  cancelled_by_user_id: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  my_role: Role;
  awaiting_my_confirmation: boolean;
  party_ratings?: {
    seller: PartyRatingSummary;
    buyer: PartyRatingSummary;
    transporter: PartyRatingSummary | null;
  };
  my_ratings?: DealRatingEntry[];
  settlement: DealSettlement;
};

export type CreateTradeDealInput = {
  sell_offer_id: string;
  buy_request_id: string;
  transport_service_id?: string | null;
  quantity: number;
  unit_price_lkr_cents: number;
  transport_fee_lkr_cents?: number;
  transport_fee_payer?: TransportFeePayer;
  notes?: string;
};
