import type { D1Database } from '@cloudflare/workers-types';
import type { SellOffer, BuyRequest, TransportService } from './index';

type OfferRow = {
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
};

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
  status: string;
  created_at: string;
  updated_at: string;
  published_at: string | null;
};

type TransportRow = {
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

export async function loadSellOffer(db: D1Database, offerId: string): Promise<SellOffer | null> {
  const row = await db
    .prepare(
      `SELECT id, seller_user_id, product_id, title, quantity_available, quantity_unit, min_price_lkr_cents, available_from, available_to, origin_ds_id, notes, status, created_at, updated_at, published_at FROM sell_offers WHERE id = ? AND status <> 'deleted'`
    )
    .bind(offerId)
    .first<OfferRow>();
  if (!row) return null;

  const dsResult = await db
    .prepare('SELECT ds_division_id FROM sell_offer_delivery_ds WHERE offer_id = ?')
    .bind(offerId)
    .all<{ ds_division_id: string }>();

  return {
    ...row,
    status: row.status as SellOffer['status'],
    delivery_ds_ids: dsResult.results.map((r) => r.ds_division_id),
  };
}

export async function loadBuyRequest(
  db: D1Database,
  requestId: string
): Promise<BuyRequest | null> {
  const row = await db
    .prepare(
      `SELECT id, buyer_user_id, product_id, title, quantity_required, quantity_unit, max_price_lkr_cents, needed_from, needed_to, notes, status, created_at, updated_at, published_at FROM buy_requests WHERE id = ? AND status <> 'deleted'`
    )
    .bind(requestId)
    .first<RequestRow>();
  if (!row) return null;

  const dsResult = await db
    .prepare('SELECT ds_division_id FROM buy_request_collection_ds WHERE request_id = ?')
    .bind(requestId)
    .all<{ ds_division_id: string }>();

  return {
    ...row,
    status: row.status as BuyRequest['status'],
    collection_ds_ids: dsResult.results.map((r) => r.ds_division_id),
  };
}

export async function loadPublishedSellOffersForVarieties(
  db: D1Database,
  varietyIds: string[],
  currentDate: string
): Promise<SellOffer[]> {
  if (varietyIds.length === 0) return [];
  const placeholders = varietyIds.map(() => '?').join(',');
  const rows = await db
    .prepare(
      `SELECT id, seller_user_id, product_id, title, quantity_available, quantity_unit, min_price_lkr_cents, available_from, available_to, origin_ds_id, notes, status, created_at, updated_at, published_at FROM sell_offers WHERE status = 'published' AND available_to >= ? AND product_id IN (${placeholders})`
    )
    .bind(currentDate, ...varietyIds)
    .all<OfferRow>();

  if (rows.results.length === 0) return [];

  const offerIds = rows.results.map((r) => r.id);
  const dsPlaceholders = offerIds.map(() => '?').join(',');
  const dsResult = await db
    .prepare(
      `SELECT offer_id, ds_division_id FROM sell_offer_delivery_ds WHERE offer_id IN (${dsPlaceholders})`
    )
    .bind(...offerIds)
    .all<{ offer_id: string; ds_division_id: string }>();

  const dsMap: Record<string, string[]> = {};
  for (const r of dsResult.results) {
    if (!dsMap[r.offer_id]) dsMap[r.offer_id] = [];
    dsMap[r.offer_id].push(r.ds_division_id);
  }

  return rows.results.map((r) => ({
    ...r,
    status: r.status as SellOffer['status'],
    delivery_ds_ids: dsMap[r.id] ?? [],
  }));
}

export async function loadPublishedBuyRequestsForVariety(
  db: D1Database,
  varietyId: string,
  currentDate: string
): Promise<BuyRequest[]> {
  // Match buyers who explicitly list this variety in buyer_request_products,
  // OR buyers whose buy_requests.product_id equals this variety directly (fallback).
  const rows = await db
    .prepare(
      `SELECT br.id, br.buyer_user_id, br.product_id, br.title, br.quantity_required, br.quantity_unit, br.max_price_lkr_cents, br.needed_from, br.needed_to, br.notes, br.status, br.created_at, br.updated_at, br.published_at
       FROM buy_requests br
       LEFT JOIN buyer_request_products brp ON br.id = brp.request_id AND brp.product_id = ?
       WHERE br.status = 'published' AND br.needed_to >= ? AND (br.product_id = ? OR brp.product_id IS NOT NULL)
       GROUP BY br.id`
    )
    .bind(varietyId, currentDate, varietyId)
    .all<RequestRow>();

  if (rows.results.length === 0) return [];

  const requestIds = rows.results.map((r) => r.id);
  const placeholders = requestIds.map(() => '?').join(',');
  const dsResult = await db
    .prepare(
      `SELECT request_id, ds_division_id FROM buy_request_collection_ds WHERE request_id IN (${placeholders})`
    )
    .bind(...requestIds)
    .all<{ request_id: string; ds_division_id: string }>();

  const dsMap: Record<string, string[]> = {};
  for (const r of dsResult.results) {
    if (!dsMap[r.request_id]) dsMap[r.request_id] = [];
    dsMap[r.request_id].push(r.ds_division_id);
  }

  return rows.results.map((r) => ({
    ...r,
    status: r.status as BuyRequest['status'],
    collection_ds_ids: dsMap[r.id] ?? [],
  }));
}

export async function loadPublishedTransportServices(
  db: D1Database,
  currentDate: string
): Promise<TransportService[]> {
  const rows = await db
    .prepare(
      `SELECT id, transporter_user_id, title, schedule_type, active_from, active_to, weekday_mask, directionality, notes, status, created_at, updated_at, published_at FROM transport_services WHERE status = 'published' AND active_to >= ?`
    )
    .bind(currentDate)
    .all<TransportRow>();

  if (rows.results.length === 0) return [];

  const serviceIds = rows.results.map((r) => r.id);
  const placeholders = serviceIds.map(() => '?').join(',');

  const pickupResult = await db
    .prepare(
      `SELECT service_id, ds_division_id FROM transport_service_pickup_ds WHERE service_id IN (${placeholders})`
    )
    .bind(...serviceIds)
    .all<{ service_id: string; ds_division_id: string }>();

  const dropoffResult = await db
    .prepare(
      `SELECT service_id, ds_division_id FROM transport_service_dropoff_ds WHERE service_id IN (${placeholders})`
    )
    .bind(...serviceIds)
    .all<{ service_id: string; ds_division_id: string }>();

  const viaResult = await db
    .prepare(
      `SELECT service_id, ds_division_id FROM transport_service_via_ds WHERE service_id IN (${placeholders})`
    )
    .bind(...serviceIds)
    .all<{ service_id: string; ds_division_id: string }>();

  const pickupMap: Record<string, string[]> = {};
  for (const r of pickupResult.results) {
    if (!pickupMap[r.service_id]) pickupMap[r.service_id] = [];
    pickupMap[r.service_id].push(r.ds_division_id);
  }

  const dropoffMap: Record<string, string[]> = {};
  for (const r of dropoffResult.results) {
    if (!dropoffMap[r.service_id]) dropoffMap[r.service_id] = [];
    dropoffMap[r.service_id].push(r.ds_division_id);
  }

  const viaMap: Record<string, string[]> = {};
  for (const r of viaResult.results) {
    if (!viaMap[r.service_id]) viaMap[r.service_id] = [];
    viaMap[r.service_id].push(r.ds_division_id);
  }

  return rows.results.map((r) => ({
    ...r,
    status: r.status as TransportService['status'],
    schedule_type: r.schedule_type as TransportService['schedule_type'],
    directionality: r.directionality as TransportService['directionality'],
    pickup_ds_ids: pickupMap[r.id] ?? [],
    dropoff_ds_ids: dropoffMap[r.id] ?? [],
    via_ds_ids: viaMap[r.id] ?? [],
  }));
}
