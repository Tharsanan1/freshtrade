export type ID = string;
export type ISODate = string;
export type ISODateTime = string;
export type MoneyLkrCents = number;

export type ListingStatus =
  | 'draft'
  | 'published'
  | 'paused'
  | 'fulfilled'
  | 'expired'
  | 'cancelled'
  | 'deleted';

export type ProductStatus = 'active' | 'inactive';
export type ContactKind = 'phone' | 'whatsapp' | 'email' | 'other';
export type ScheduleType = 'date_range' | 'weekly_recurring';
export type Directionality = 'one_way' | 'bidirectional';

export type User = {
  id: ID;
  email: string;
  display_name: string;
  avatar_url: string | null;
  preferred_language: 'en' | 'si' | 'ta';
  created_at: ISODateTime;
  updated_at: ISODateTime;
};

export type UserContactMethod = {
  id: ID;
  user_id: ID;
  kind: ContactKind;
  label: string | null;
  value: string;
  marketplace_visible: boolean;
  created_at: ISODateTime;
  updated_at: ISODateTime;
};

export type Product = {
  id: ID;
  slug: string;
  name_en: string;
  name_si: string | null;
  name_ta: string | null;
  default_unit: string;
  status: ProductStatus;
  created_at: ISODateTime;
  updated_at: ISODateTime;
};

export type DsDivision = {
  id: ID;
  official_code: string | null;
  district_id: ID;
  name_en: string;
  name_si: string | null;
  name_ta: string | null;
  centroid_lat: number | null;
  centroid_lng: number | null;
  geometry_version: string | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
};

export type SellOffer = {
  id: ID;
  seller_user_id: ID;
  product_id: ID;
  title: string | null;
  quantity_available: number;
  quantity_unit: string;
  min_price_lkr_cents: MoneyLkrCents;
  available_from: ISODate;
  available_to: ISODate;
  origin_ds_id: ID;
  delivery_ds_ids: ID[];
  notes: string | null;
  status: ListingStatus;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  published_at: ISODateTime | null;
};

export type BuyRequest = {
  id: ID;
  buyer_user_id: ID;
  product_id: ID;
  title: string | null;
  quantity_required: number;
  quantity_unit: string;
  max_price_lkr_cents: MoneyLkrCents;
  needed_from: ISODate;
  needed_to: ISODate;
  collection_ds_ids: ID[];
  acceptable_varieties: ID[];
  notes: string | null;
  status: ListingStatus;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  published_at: ISODateTime | null;
};

export type TransportService = {
  id: ID;
  transporter_user_id: ID;
  title: string;
  schedule_type: ScheduleType;
  active_from: ISODate;
  active_to: ISODate;
  weekday_mask: number | null;
  directionality: Directionality;
  pickup_ds_ids: ID[];
  dropoff_ds_ids: ID[];
  via_ds_ids: ID[];
  notes: string | null;
  status: ListingStatus;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  published_at: ISODateTime | null;
};

// Renewal inputs. Each domain uses its explicit from/to field names. Both are
// required. New start must be >= today (Asia/Colombo calendar); end >= start.
// Renew is allowed only when the persisted/effective listing is expired,
// including a stale published or paused row whose inclusive end date is before
// today. Deleted/cancelled/fulfilled and current listings return 409 CONFLICT.
export type SellOfferRenewInput = {
  available_from: ISODate;
  available_to: ISODate;
};

export type BuyRequestRenewInput = {
  needed_from: ISODate;
  needed_to: ISODate;
};

export type TransportServiceRenewInput = {
  active_from: ISODate;
  active_to: ISODate;
};

export type PriceCompatibility = {
  status: 'matched' | 'gap' | 'unknown';
  seller_min_price_lkr_cents: MoneyLkrCents;
  buyer_max_price_lkr_cents: MoneyLkrCents;
  gap_lkr_cents: MoneyLkrCents;
  buyer_headroom_lkr_cents: MoneyLkrCents;
};

export type QuantityCompatibility = {
  status: 'full' | 'partial' | 'none';
  seller_available_quantity: number;
  buyer_required_quantity: number;
  matched_quantity: number;
  unit: string;
};

export type DateCompatibility = {
  status: 'overlap' | 'gap_before' | 'gap_after' | 'unknown';
  seller_available_from: ISODate;
  seller_available_to: ISODate;
  buyer_needed_from: ISODate;
  buyer_needed_to: ISODate;
  overlap_from: ISODate | null;
  overlap_to: ISODate | null;
  gap_days: number;
};

export type LocationCompatibility = {
  status: 'direct' | 'transport_needed' | 'unknown';
  seller_side_ds_ids: ID[];
  buyer_side_ds_ids: ID[];
  direct_overlap_ds_ids: ID[];
};

export type TransportSuggestion = {
  service_id: ID;
  title: string;
  directionality: Directionality;
  schedule_summary: string;
  matched_pickup_ds_ids: ID[];
  matched_dropoff_ds_ids: ID[];
  via_ds_ids: ID[];
};

export type TransportCompatibility = {
  status: 'not_required' | 'available' | 'not_found' | 'not_checked';
  suggestions: TransportSuggestion[];
};

export type MatchScore = {
  value: number;
  label: 'Strong' | 'Good' | 'Negotiation needed' | 'Weak but relevant';
};

export type MatchingReport = {
  product: {
    status: 'matched';
    product_id: ID;
    name: string;
  };
  price: PriceCompatibility;
  quantity: QuantityCompatibility;
  date: DateCompatibility;
  location: LocationCompatibility;
  transport: TransportCompatibility;
  score: MatchScore;
  summary_labels: string[];
};

export type BuyerMatchResult = {
  sell_offer: SellOffer;
  report: MatchingReport;
};

export type SellerMatchResult = {
  buy_request: BuyRequest;
  report: MatchingReport;
};
