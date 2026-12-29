import { Hono } from 'hono';
import type { Env } from './index';

const app = new Hono<Env>();

function parseIntParam(v: string | undefined, fallback: number): number {
  const n = parseInt(v ?? '', 10);
  return Number.isNaN(n) ? fallback : n;
}

function compactDsSummary(name: unknown, count: unknown): string {
  const normalizedName = typeof name === 'string' ? name.trim() : '';
  const total = typeof count === 'number' ? count : Number(count);
  const displayName = normalizedName || 'Location not specified';

  return Number.isFinite(total) && total > 1 ? `${displayName} (+${total - 1} more)` : displayName;
}

async function resolveLeafProductIds(db: D1Database, productId: string): Promise<string[]> {
  // Use recursive CTE to find all leaf descendants at any depth.
  // If the product itself has no children, it's a leaf and we return just itself.
  const rows = await db
    .prepare(
      `WITH RECURSIVE descendants(id) AS (
        SELECT id FROM products WHERE id = ?
        UNION ALL
        SELECT p.id FROM products p JOIN descendants d ON p.parent_id = d.id
      )
      SELECT d.id FROM descendants d
      WHERE d.id NOT IN (SELECT parent_id FROM products WHERE parent_id IS NOT NULL)`
    )
    .bind(productId)
    .all<{ id: string }>();
  return rows.results.map((r) => r.id);
}

type ListingFilters = {
  productId?: string;
  productIds?: string[];
  dsIds: string[];
  minPrice?: number;
  maxPrice?: number;
  dateFrom?: string;
  dateTo?: string;
};

async function fetchSellListings(
  db: D1Database,
  filters: ListingFilters,
  sortBy: string,
  sortOrder: string,
  currentDate: string
) {
  const whereParts: string[] = ["so.status = 'published'", 'so.available_to >= ?'];
  const params: (string | number)[] = [currentDate];

  if (filters.productIds && filters.productIds.length > 0) {
    const ph = filters.productIds.map(() => '?').join(',');
    whereParts.push(`so.product_id IN (${ph})`);
    params.push(...filters.productIds);
  } else if (filters.productId) {
    const leafIds = await resolveLeafProductIds(db, filters.productId);
    const ph = leafIds.map(() => '?').join(',');
    whereParts.push(`so.product_id IN (${ph})`);
    params.push(...leafIds);
  }
  if (filters.minPrice !== undefined) {
    whereParts.push('so.min_price_lkr_cents >= ?');
    params.push(filters.minPrice);
  }
  if (filters.maxPrice !== undefined) {
    whereParts.push('so.min_price_lkr_cents <= ?');
    params.push(filters.maxPrice);
  }
  if (filters.dateFrom) {
    whereParts.push('so.available_to >= ?');
    params.push(filters.dateFrom);
  }
  if (filters.dateTo) {
    whereParts.push('so.available_from <= ?');
    params.push(filters.dateTo);
  }
  if (filters.dsIds.length > 0) {
    const dsPh = filters.dsIds.map(() => '?').join(',');
    whereParts.push(
      `(so.origin_ds_id IN (${dsPh}) OR so.id IN (SELECT offer_id FROM sell_offer_delivery_ds WHERE ds_division_id IN (${dsPh})))`
    );
    params.push(...filters.dsIds, ...filters.dsIds);
  }

  const whereSql = `WHERE ${whereParts.join(' AND ')}`;
  const orderDir = sortOrder === 'asc' ? 'ASC' : 'DESC';
  let orderSql = '';
  if (sortBy === 'price') {
    orderSql = `ORDER BY so.min_price_lkr_cents ${orderDir}`;
  } else if (sortBy === 'quantity') {
    orderSql = `ORDER BY so.quantity_available ${orderDir}`;
  } else {
    orderSql = `ORDER BY so.published_at ${orderDir}`;
  }

  const countResult = await db
    .prepare(`SELECT COUNT(*) as total FROM sell_offers so ${whereSql}`)
    .bind(...params)
    .first<{ total: number }>();

  const dataResult = await db
    .prepare(
      `SELECT
        so.id,
        so.seller_user_id as owner_id,
        so.product_id,
        so.title,
        so.quantity_available,
        so.quantity_unit,
        so.min_price_lkr_cents,
        so.available_from,
        so.available_to,
        so.published_at,
        so.created_at,
        p.name_en as product_name_en,
        p.name_si as product_name_si,
        p.name_ta as product_name_ta,
        u.display_name as owner_display_name,
        ds.name_en as origin_ds_name,
        (SELECT COUNT(*) FROM sell_offer_delivery_ds WHERE offer_id = so.id) as delivery_ds_count
      FROM sell_offers so
      JOIN products p ON p.id = so.product_id
      JOIN users u ON u.id = so.seller_user_id
      JOIN ds_divisions ds ON ds.id = so.origin_ds_id
      ${whereSql}
      ${orderSql}`
    )
    .bind(...params)
    .all<Record<string, unknown>>();

  const listings = dataResult.results.map((row) => {
    const deliveryCount = Number(row.delivery_ds_count);
    const deliverySuffix =
      Number.isFinite(deliveryCount) && deliveryCount > 0
        ? ` (+${deliveryCount} delivery ${deliveryCount === 1 ? 'area' : 'areas'})`
        : '';

    return {
      id: row.id as string,
      mode: 'sell' as const,
      owner: {
        id: row.owner_id as string,
        display_name: row.owner_display_name as string,
      },
      title: (row.title as string | null) ?? null,
      product: {
        id: row.product_id as string,
        name_en: row.product_name_en as string,
        name_si: (row.product_name_si as string | null) ?? null,
        name_ta: (row.product_name_ta as string | null) ?? null,
      },
      quantity: row.quantity_available as number,
      unit: row.quantity_unit as string,
      price_lkr_cents: row.min_price_lkr_cents as number,
      date_from: row.available_from as string,
      date_to: row.available_to as string,
      location_summary: `${row.origin_ds_name as string}${deliverySuffix}`,
      published_at: row.published_at as string,
      created_at: row.created_at as string,
    };
  });

  return { total: countResult?.total ?? 0, listings };
}

async function fetchBuyListings(
  db: D1Database,
  filters: ListingFilters,
  sortBy: string,
  sortOrder: string,
  currentDate: string
) {
  const whereParts: string[] = ["br.status = 'published'", 'br.needed_to >= ?'];
  const params: (string | number)[] = [currentDate];

  if (filters.productIds && filters.productIds.length > 0) {
    const ph = filters.productIds.map(() => '?').join(',');
    whereParts.push(
      `(br.product_id IN (${ph}) OR br.id IN (SELECT request_id FROM buyer_request_products WHERE product_id IN (${ph})))`
    );
    params.push(...filters.productIds, ...filters.productIds);
  } else if (filters.productId) {
    const leafIds = await resolveLeafProductIds(db, filters.productId);
    const ph = leafIds.map(() => '?').join(',');
    whereParts.push(
      `(br.product_id IN (${ph}) OR br.id IN (SELECT request_id FROM buyer_request_products WHERE product_id IN (${ph})))`
    );
    params.push(...leafIds, ...leafIds);
  }
  if (filters.minPrice !== undefined) {
    whereParts.push('br.max_price_lkr_cents >= ?');
    params.push(filters.minPrice);
  }
  if (filters.maxPrice !== undefined) {
    whereParts.push('br.max_price_lkr_cents <= ?');
    params.push(filters.maxPrice);
  }
  if (filters.dateFrom) {
    whereParts.push('br.needed_to >= ?');
    params.push(filters.dateFrom);
  }
  if (filters.dateTo) {
    whereParts.push('br.needed_from <= ?');
    params.push(filters.dateTo);
  }
  if (filters.dsIds.length > 0) {
    const dsPh = filters.dsIds.map(() => '?').join(',');
    whereParts.push(
      `br.id IN (SELECT request_id FROM buy_request_collection_ds WHERE ds_division_id IN (${dsPh}))`
    );
    params.push(...filters.dsIds);
  }

  const whereSql = `WHERE ${whereParts.join(' AND ')}`;
  const orderDir = sortOrder === 'asc' ? 'ASC' : 'DESC';
  let orderSql = '';
  if (sortBy === 'price') {
    orderSql = `ORDER BY br.max_price_lkr_cents ${orderDir}`;
  } else if (sortBy === 'quantity') {
    orderSql = `ORDER BY br.quantity_required ${orderDir}`;
  } else {
    orderSql = `ORDER BY br.published_at ${orderDir}`;
  }

  const countResult = await db
    .prepare(`SELECT COUNT(*) as total FROM buy_requests br ${whereSql}`)
    .bind(...params)
    .first<{ total: number }>();

  const dataResult = await db
    .prepare(
      `WITH collection_summary AS (
        SELECT
          collection.request_id,
          MIN(ds.name_en) as collection_ds_name,
          COUNT(*) as collection_ds_count
        FROM buy_request_collection_ds collection
        JOIN ds_divisions ds ON ds.id = collection.ds_division_id
        GROUP BY collection.request_id
      )
      SELECT
        br.id,
        br.buyer_user_id as owner_id,
        br.product_id,
        br.title,
        br.quantity_required,
        br.quantity_unit,
        br.max_price_lkr_cents,
        br.needed_from,
        br.needed_to,
        br.published_at,
        br.created_at,
        p.name_en as product_name_en,
        p.name_si as product_name_si,
        p.name_ta as product_name_ta,
        u.display_name as owner_display_name,
        collection_summary.collection_ds_name,
        collection_summary.collection_ds_count
      FROM buy_requests br
      JOIN products p ON p.id = br.product_id
      JOIN users u ON u.id = br.buyer_user_id
      LEFT JOIN collection_summary ON collection_summary.request_id = br.id
      ${whereSql}
      ${orderSql}`
    )
    .bind(...params)
    .all<Record<string, unknown>>();

  const listings = dataResult.results.map((row) => ({
    id: row.id as string,
    mode: 'buy' as const,
    owner: {
      id: row.owner_id as string,
      display_name: row.owner_display_name as string,
    },
    title: (row.title as string | null) ?? null,
    product: {
      id: row.product_id as string,
      name_en: row.product_name_en as string,
      name_si: (row.product_name_si as string | null) ?? null,
      name_ta: (row.product_name_ta as string | null) ?? null,
    },
    quantity: row.quantity_required as number,
    unit: row.quantity_unit as string,
    price_lkr_cents: row.max_price_lkr_cents as number,
    date_from: row.needed_from as string,
    date_to: row.needed_to as string,
    location_summary: compactDsSummary(row.collection_ds_name, row.collection_ds_count),
    published_at: row.published_at as string,
    created_at: row.created_at as string,
  }));

  return { total: countResult?.total ?? 0, listings };
}

async function fetchTransportListings(
  db: D1Database,
  filters: ListingFilters,
  sortBy: string,
  sortOrder: string,
  currentDate: string
) {
  const whereParts: string[] = ["ts.status = 'published'", 'ts.active_to >= ?'];
  const params: (string | number)[] = [currentDate];

  if (filters.dateFrom) {
    whereParts.push('ts.active_to >= ?');
    params.push(filters.dateFrom);
  }
  if (filters.dateTo) {
    whereParts.push('ts.active_from <= ?');
    params.push(filters.dateTo);
  }
  if (filters.dsIds.length > 0) {
    const dsPh = filters.dsIds.map(() => '?').join(',');
    whereParts.push(
      `ts.id IN (SELECT service_id FROM transport_service_pickup_ds WHERE ds_division_id IN (${dsPh}) UNION SELECT service_id FROM transport_service_dropoff_ds WHERE ds_division_id IN (${dsPh}))`
    );
    params.push(...filters.dsIds, ...filters.dsIds);
  }

  const whereSql = `WHERE ${whereParts.join(' AND ')}`;
  const orderDir = sortOrder === 'asc' ? 'ASC' : 'DESC';
  const orderSql = `ORDER BY ts.published_at ${orderDir}`;

  const countResult = await db
    .prepare(`SELECT COUNT(*) as total FROM transport_services ts ${whereSql}`)
    .bind(...params)
    .first<{ total: number }>();

  const dataResult = await db
    .prepare(
      `WITH pickup_summary AS (
        SELECT
          pickup.service_id,
          MIN(ds.name_en) as pickup_ds_name,
          COUNT(*) as pickup_ds_count
        FROM transport_service_pickup_ds pickup
        JOIN ds_divisions ds ON ds.id = pickup.ds_division_id
        GROUP BY pickup.service_id
      ),
      dropoff_summary AS (
        SELECT
          dropoff.service_id,
          MIN(ds.name_en) as dropoff_ds_name,
          COUNT(*) as dropoff_ds_count
        FROM transport_service_dropoff_ds dropoff
        JOIN ds_divisions ds ON ds.id = dropoff.ds_division_id
        GROUP BY dropoff.service_id
      ),
      via_summary AS (
        SELECT
          via.service_id,
          MIN(ds.name_en) as via_ds_name,
          COUNT(*) as via_ds_count
        FROM transport_service_via_ds via
        JOIN ds_divisions ds ON ds.id = via.ds_division_id
        GROUP BY via.service_id
      )
      SELECT
        ts.id,
        ts.transporter_user_id as owner_id,
        ts.title,
        ts.schedule_type,
        ts.active_from,
        ts.active_to,
        ts.directionality,
        ts.published_at,
        ts.created_at,
        u.display_name as owner_display_name,
        pickup_summary.pickup_ds_name,
        pickup_summary.pickup_ds_count,
        dropoff_summary.dropoff_ds_name,
        dropoff_summary.dropoff_ds_count,
        via_summary.via_ds_name,
        via_summary.via_ds_count
      FROM transport_services ts
      JOIN users u ON u.id = ts.transporter_user_id
      LEFT JOIN pickup_summary ON pickup_summary.service_id = ts.id
      LEFT JOIN dropoff_summary ON dropoff_summary.service_id = ts.id
      LEFT JOIN via_summary ON via_summary.service_id = ts.id
      ${whereSql}
      ${orderSql}`
    )
    .bind(...params)
    .all<Record<string, unknown>>();

  const listings = dataResult.results.map((row) => {
    const pickupSummary = compactDsSummary(row.pickup_ds_name, row.pickup_ds_count);
    const dropoffSummary = compactDsSummary(row.dropoff_ds_name, row.dropoff_ds_count);
    const viaCount = Number(row.via_ds_count);
    const viaSummary =
      Number.isFinite(viaCount) && viaCount > 0
        ? ` via ${compactDsSummary(row.via_ds_name, viaCount)}`
        : '';

    return {
      id: row.id as string,
      mode: 'transport' as const,
      owner: {
        id: row.owner_id as string,
        display_name: row.owner_display_name as string,
      },
      title: row.title as string,
      schedule_type: row.schedule_type as string,
      directionality: row.directionality as string,
      date_from: row.active_from as string,
      date_to: row.active_to as string,
      location_summary: `${pickupSummary} → ${dropoffSummary}${viaSummary}`,
      published_at: row.published_at as string,
      created_at: row.created_at as string,
    };
  });

  return { total: countResult?.total ?? 0, listings };
}

app.get('/listings', async (c) => {
  const db = c.env.DB;
  const currentDate = c.get('currentDate');
  const mode = c.req.query('mode');

  const productId = c.req.query('product_id') ?? undefined;
  const productIdsParam = c.req.query('product_ids') ?? '';
  const productIds = productIdsParam ? productIdsParam.split(',').filter(Boolean) : undefined;
  const dsIdsParam = c.req.query('ds_ids') ?? '';
  const dsIds = dsIdsParam.split(',').filter(Boolean);
  const minPrice = c.req.query('min_price');
  const maxPrice = c.req.query('max_price');
  const dateFrom = c.req.query('available_from') ?? undefined;
  const dateTo = c.req.query('available_to') ?? undefined;
  const sortBy = c.req.query('sort_by') ?? 'published_at';
  const sortOrder = c.req.query('sort_order') ?? 'desc';
  const page = parseIntParam(c.req.query('page'), 1);
  const pageSize = parseIntParam(c.req.query('page_size'), 20);
  const limit = Math.max(1, Math.min(pageSize, 100));
  const offset = (Math.max(1, page) - 1) * limit;

  const filters: ListingFilters = {
    productId,
    productIds,
    dsIds,
    minPrice: minPrice !== undefined ? parseInt(minPrice, 10) : undefined,
    maxPrice: maxPrice !== undefined ? parseInt(maxPrice, 10) : undefined,
    dateFrom,
    dateTo,
  };

  const modes =
    mode && ['sell', 'buy', 'transport'].includes(mode)
      ? [mode as 'sell' | 'buy' | 'transport']
      : ['sell', 'buy', 'transport'];

  let total = 0;
  const allListings: Record<string, unknown>[] = [];

  for (const m of modes) {
    if (m === 'sell') {
      const result = await fetchSellListings(db, filters, sortBy, sortOrder, currentDate);
      total += result.total;
      allListings.push(...result.listings);
    } else if (m === 'buy') {
      const result = await fetchBuyListings(db, filters, sortBy, sortOrder, currentDate);
      total += result.total;
      allListings.push(...result.listings);
    } else {
      const result = await fetchTransportListings(db, filters, sortBy, sortOrder, currentDate);
      total += result.total;
      allListings.push(...result.listings);
    }
  }

  // Sort merged results
  if (sortBy === 'price') {
    allListings.sort((a, b) => {
      const pa = (a.price_lkr_cents as number | undefined) ?? 0;
      const pb = (b.price_lkr_cents as number | undefined) ?? 0;
      return sortOrder === 'asc' ? pa - pb : pb - pa;
    });
  } else if (sortBy === 'quantity') {
    allListings.sort((a, b) => {
      const qa = (a.quantity as number | undefined) ?? 0;
      const qb = (b.quantity as number | undefined) ?? 0;
      return sortOrder === 'asc' ? qa - qb : qb - qa;
    });
  } else {
    allListings.sort((a, b) => {
      const pa = a.published_at as string;
      const pb = b.published_at as string;
      return sortOrder === 'asc' ? pa.localeCompare(pb) : pb.localeCompare(pa);
    });
  }

  const paginated = allListings.slice(offset, offset + limit);

  return c.json({
    data: paginated,
    meta: {
      page,
      page_size: limit,
      total,
      has_next: offset + paginated.length < total,
    },
  });
});

export type PriceBoardRow = {
  id: string;
  product_id: string;
  product_name_en: string;
  quantity: number;
  unit: string;
  price_lkr_cents: number;
  district_id: string;
  district_name: string;
  ds_id: string;
  ds_name?: string;
  buyer_user_id?: string;
  recurrence?: string;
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
  demand_pools: DemandPoolSummary[];
};

function medianOf(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid];
  return Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

export function buildPriceBoard(
  sellRows: PriceBoardRow[],
  buyRows: PriceBoardRow[],
  scope: { product_id: string | null; product_name: string | null }
): MarketPriceBoard {
  const uniqueSells = new Map<string, PriceBoardRow>();
  for (const row of sellRows) {
    if (!uniqueSells.has(row.id)) uniqueSells.set(row.id, row);
  }
  const uniqueBuys = new Map<string, PriceBoardRow>();
  for (const row of buyRows) {
    if (!uniqueBuys.has(row.id)) uniqueBuys.set(row.id, row);
  }

  const unitSet = new Set<string>();
  const askPrices: number[] = [];
  let totalSupplyQty = 0;
  for (const row of uniqueSells.values()) {
    unitSet.add(row.unit);
    askPrices.push(row.price_lkr_cents);
    totalSupplyQty += row.quantity;
  }

  const bidPrices: number[] = [];
  let totalDemandQty = 0;
  for (const row of uniqueBuys.values()) {
    unitSet.add(row.unit);
    bidPrices.push(row.price_lkr_cents);
    totalDemandQty += row.quantity;
  }

  const scopeUnit = unitSet.size === 1 ? ([...unitSet][0] ?? null) : null;
  const lowestAsk = askPrices.length > 0 ? Math.min(...askPrices) : null;
  const medianAsk = medianOf(askPrices);
  const highestBid = bidPrices.length > 0 ? Math.max(...bidPrices) : null;
  const spread =
    lowestAsk !== null && highestBid !== null && scopeUnit !== null ? lowestAsk - highestBid : null;

  type DistrictAcc = {
    district_id: string;
    district_name: string;
    dsIds: Set<string>;
    sellIds: Set<string>;
    buyIds: Set<string>;
    units: Set<string>;
    supplyQty: number;
    demandQty: number;
    minAsk: number | null;
    maxAsk: number | null;
    maxBid: number | null;
  };
  const districtMap = new Map<string, DistrictAcc>();
  const getDistrict = (row: PriceBoardRow): DistrictAcc => {
    let acc = districtMap.get(row.district_id);
    if (!acc) {
      acc = {
        district_id: row.district_id,
        district_name: row.district_name,
        dsIds: new Set(),
        sellIds: new Set(),
        buyIds: new Set(),
        units: new Set(),
        supplyQty: 0,
        demandQty: 0,
        minAsk: null,
        maxAsk: null,
        maxBid: null,
      };
      districtMap.set(row.district_id, acc);
    }
    return acc;
  };

  for (const row of sellRows) {
    const acc = getDistrict(row);
    acc.dsIds.add(row.ds_id);
    acc.units.add(row.unit);
    if (!acc.sellIds.has(row.id)) {
      acc.sellIds.add(row.id);
      acc.supplyQty += row.quantity;
      acc.minAsk =
        acc.minAsk === null ? row.price_lkr_cents : Math.min(acc.minAsk, row.price_lkr_cents);
      acc.maxAsk =
        acc.maxAsk === null ? row.price_lkr_cents : Math.max(acc.maxAsk, row.price_lkr_cents);
    }
  }
  for (const row of buyRows) {
    const acc = getDistrict(row);
    acc.dsIds.add(row.ds_id);
    acc.units.add(row.unit);
    if (!acc.buyIds.has(row.id)) {
      acc.buyIds.add(row.id);
      acc.demandQty += row.quantity;
      acc.maxBid =
        acc.maxBid === null ? row.price_lkr_cents : Math.max(acc.maxBid, row.price_lkr_cents);
    }
  }

  const byDistrict: DistrictPriceSummary[] = [...districtMap.values()]
    .map((acc) => {
      let marketSignal: DistrictMarketSignal;
      if (acc.minAsk !== null && acc.maxBid !== null) {
        marketSignal = acc.minAsk <= acc.maxBid ? 'clearing' : 'price_gap';
      } else if (acc.minAsk !== null) {
        marketSignal = 'seller_ask_only';
      } else {
        marketSignal = 'buyer_bid_only';
      }
      return {
        district_id: acc.district_id,
        district_name: acc.district_name,
        ds_ids: [...acc.dsIds].sort(),
        sell_offer_count: acc.sellIds.size,
        buy_request_count: acc.buyIds.size,
        supply_qty: acc.supplyQty,
        demand_qty: acc.demandQty,
        unit: acc.units.size === 1 ? ([...acc.units][0] ?? null) : null,
        min_ask_lkr_cents: acc.minAsk,
        max_ask_lkr_cents: acc.maxAsk,
        max_bid_lkr_cents: acc.maxBid,
        market_signal: marketSignal,
      };
    })
    .sort((a, b) => {
      const countDiff =
        b.sell_offer_count + b.buy_request_count - (a.sell_offer_count + a.buy_request_count);
      if (countDiff !== 0) return countDiff;
      return a.district_name.localeCompare(b.district_name);
    });

  type ProductAcc = {
    product_id: string;
    product_name_en: string;
    units: Set<string>;
    sellIds: Set<string>;
    buyIds: Set<string>;
    districtIds: Set<string>;
    minAsk: number | null;
    maxBid: number | null;
  };
  const productMap = new Map<string, ProductAcc>();
  const getProduct = (row: PriceBoardRow): ProductAcc => {
    let acc = productMap.get(row.product_id);
    if (!acc) {
      acc = {
        product_id: row.product_id,
        product_name_en: row.product_name_en,
        units: new Set(),
        sellIds: new Set(),
        buyIds: new Set(),
        districtIds: new Set(),
        minAsk: null,
        maxBid: null,
      };
      productMap.set(row.product_id, acc);
    }
    return acc;
  };

  for (const row of sellRows) {
    const acc = getProduct(row);
    acc.units.add(row.unit);
    acc.districtIds.add(row.district_id);
    if (!acc.sellIds.has(row.id)) {
      acc.sellIds.add(row.id);
      acc.minAsk =
        acc.minAsk === null ? row.price_lkr_cents : Math.min(acc.minAsk, row.price_lkr_cents);
    }
  }
  for (const row of buyRows) {
    const acc = getProduct(row);
    acc.units.add(row.unit);
    acc.districtIds.add(row.district_id);
    if (!acc.buyIds.has(row.id)) {
      acc.buyIds.add(row.id);
      acc.maxBid =
        acc.maxBid === null ? row.price_lkr_cents : Math.max(acc.maxBid, row.price_lkr_cents);
    }
  }

  const byProduct: ProductPriceSummary[] = [...productMap.values()]
    .map((acc) => ({
      product_id: acc.product_id,
      product_name_en: acc.product_name_en,
      unit: acc.units.size === 1 ? ([...acc.units][0] ?? null) : null,
      sell_offer_count: acc.sellIds.size,
      buy_request_count: acc.buyIds.size,
      min_ask_lkr_cents: acc.minAsk,
      max_bid_lkr_cents: acc.maxBid,
      district_count: acc.districtIds.size,
    }))
    .sort((a, b) => {
      const countDiff =
        b.sell_offer_count + b.buy_request_count - (a.sell_offer_count + a.buy_request_count);
      if (countDiff !== 0) return countDiff;
      return a.product_name_en.localeCompare(b.product_name_en);
    })
    .slice(0, 8);

  type PoolAcc = {
    product_id: string;
    product_name_en: string;
    ds_id: string;
    ds_name: string;
    district_id: string;
    district_name: string;
    unit: string;
    requestIds: Set<string>;
    buyerIds: Set<string>;
    standingCount: number;
    totalQty: number;
    weightedPriceSum: number;
    maxBid: number;
  };
  const poolMap = new Map<string, PoolAcc>();
  for (const row of buyRows) {
    const key = `${row.product_id}::${row.ds_id}`;
    let acc = poolMap.get(key);
    if (!acc) {
      acc = {
        product_id: row.product_id,
        product_name_en: row.product_name_en,
        ds_id: row.ds_id,
        ds_name: row.ds_name ?? row.ds_id,
        district_id: row.district_id,
        district_name: row.district_name,
        unit: row.unit,
        requestIds: new Set(),
        buyerIds: new Set(),
        standingCount: 0,
        totalQty: 0,
        weightedPriceSum: 0,
        maxBid: row.price_lkr_cents,
      };
      poolMap.set(key, acc);
    }
    if (!acc.requestIds.has(row.id)) {
      acc.requestIds.add(row.id);
      if (row.buyer_user_id) acc.buyerIds.add(row.buyer_user_id);
      if (row.recurrence && row.recurrence !== 'one_time') acc.standingCount += 1;
      acc.totalQty += row.quantity;
      acc.weightedPriceSum += row.price_lkr_cents * row.quantity;
      acc.maxBid = Math.max(acc.maxBid, row.price_lkr_cents);
    }
  }

  const demandPools: DemandPoolSummary[] = [...poolMap.values()]
    .map((acc) => ({
      product_id: acc.product_id,
      product_name_en: acc.product_name_en,
      ds_id: acc.ds_id,
      ds_name: acc.ds_name,
      district_id: acc.district_id,
      district_name: acc.district_name,
      request_count: acc.requestIds.size,
      buyer_count: acc.buyerIds.size > 0 ? acc.buyerIds.size : acc.requestIds.size,
      standing_count: acc.standingCount,
      total_qty: acc.totalQty,
      unit: acc.unit,
      weighted_avg_bid_lkr_cents:
        acc.totalQty > 0 ? Math.round(acc.weightedPriceSum / acc.totalQty) : acc.maxBid,
      max_bid_lkr_cents: acc.maxBid,
    }))
    .sort((a, b) => {
      const aMulti = a.request_count >= 2 ? 1 : 0;
      const bMulti = b.request_count >= 2 ? 1 : 0;
      if (bMulti !== aMulti) return bMulti - aMulti;
      if (b.total_qty !== a.total_qty) return b.total_qty - a.total_qty;
      if (b.request_count !== a.request_count) return b.request_count - a.request_count;
      return a.ds_name.localeCompare(b.ds_name);
    })
    .slice(0, 6);

  return {
    scope: {
      product_id: scope.product_id,
      product_name: scope.product_name,
      unit: scopeUnit,
    },
    summary: {
      active_sell_offers: uniqueSells.size,
      active_buy_requests: uniqueBuys.size,
      total_supply_qty: totalSupplyQty,
      total_demand_qty: totalDemandQty,
      lowest_ask_lkr_cents: lowestAsk,
      median_ask_lkr_cents: medianAsk,
      highest_bid_lkr_cents: highestBid,
      spread_lkr_cents: spread,
      district_count: byDistrict.length,
    },
    by_district: byDistrict,
    by_product: byProduct,
    demand_pools: demandPools,
  };
}

// GET /api/marketplace/price-board?product_id=&product_ids=
app.get('/price-board', async (c) => {
  const db = c.env.DB;
  const currentDate = c.get('currentDate');
  const productId = c.req.query('product_id') || undefined;
  const productIdsRaw = c.req.query('product_ids');
  const productIds = productIdsRaw
    ? productIdsRaw
        .split(',')
        .map((id) => id.trim())
        .filter(Boolean)
    : undefined;

  let leafIds: string[] | null = null;
  if (productIds && productIds.length > 0) {
    leafIds = productIds;
  } else if (productId) {
    leafIds = await resolveLeafProductIds(db, productId);
  }

  let productName: string | null = null;
  if (productId) {
    const product = await db
      .prepare('SELECT name_en FROM products WHERE id = ?')
      .bind(productId)
      .first<{ name_en: string }>();
    productName = product?.name_en ?? null;
  }

  const sellWhere: string[] = ["so.status = 'published'", 'so.available_to >= ?'];
  const sellParams: (string | number)[] = [currentDate];
  if (leafIds && leafIds.length > 0) {
    const ph = leafIds.map(() => '?').join(',');
    sellWhere.push(`so.product_id IN (${ph})`);
    sellParams.push(...leafIds);
  }

  const buyWhere: string[] = ["br.status = 'published'", 'br.needed_to >= ?'];
  const buyParams: (string | number)[] = [currentDate];
  if (leafIds && leafIds.length > 0) {
    const ph = leafIds.map(() => '?').join(',');
    buyWhere.push(
      `(br.product_id IN (${ph}) OR br.id IN (SELECT request_id FROM buyer_request_products WHERE product_id IN (${ph})))`
    );
    buyParams.push(...leafIds, ...leafIds);
  }

  const [sellRes, buyRes] = await Promise.all([
    db
      .prepare(
        `SELECT
          so.id,
          so.product_id,
          p.name_en AS product_name_en,
          so.quantity_available AS quantity,
          so.quantity_unit AS unit,
          so.min_price_lkr_cents AS price_lkr_cents,
          d.id AS district_id,
          d.name_en AS district_name,
          ds.id AS ds_id
        FROM sell_offers so
        JOIN products p ON p.id = so.product_id
        JOIN ds_divisions ds ON ds.id = so.origin_ds_id
        JOIN districts d ON d.id = ds.district_id
        WHERE ${sellWhere.join(' AND ')}`
      )
      .bind(...sellParams)
      .all<PriceBoardRow>(),
    db
      .prepare(
        `SELECT
          br.id,
          br.product_id,
          p.name_en AS product_name_en,
          br.quantity_required AS quantity,
          br.quantity_unit AS unit,
          br.max_price_lkr_cents AS price_lkr_cents,
          br.buyer_user_id,
          br.recurrence,
          d.id AS district_id,
          d.name_en AS district_name,
          ds.id AS ds_id,
          ds.name_en AS ds_name
        FROM buy_requests br
        JOIN products p ON p.id = br.product_id
        JOIN buy_request_collection_ds col ON col.request_id = br.id
        JOIN ds_divisions ds ON ds.id = col.ds_division_id
        JOIN districts d ON d.id = ds.district_id
        WHERE ${buyWhere.join(' AND ')}`
      )
      .bind(...buyParams)
      .all<PriceBoardRow>(),
  ]);

  const board = buildPriceBoard(sellRes.results, buyRes.results, {
    product_id: productId ?? null,
    product_name: productName,
  });

  return c.json({ data: board });
});

export default app;
