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

export type ScheduleType = 'date_range' | 'weekly_recurring';
export type Directionality = 'one_way' | 'bidirectional';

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

export type MatchingReport = {
  product: {
    status: 'matched';
    product_id: ID;
    name: string;
  };
  price: {
    status: 'matched' | 'gap' | 'unknown';
    seller_min_price_lkr_cents: MoneyLkrCents;
    buyer_max_price_lkr_cents: MoneyLkrCents;
    gap_lkr_cents: MoneyLkrCents;
    buyer_headroom_lkr_cents: MoneyLkrCents;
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
    seller_available_from: ISODate;
    seller_available_to: ISODate;
    buyer_needed_from: ISODate;
    buyer_needed_to: ISODate;
    overlap_from: ISODate | null;
    overlap_to: ISODate | null;
    gap_days: number;
  };
  location: {
    status: 'direct' | 'transport_needed' | 'unknown';
    seller_side_ds_ids: ID[];
    buyer_side_ds_ids: ID[];
    direct_overlap_ds_ids: ID[];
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
  service_id: ID;
  title: string;
  directionality: Directionality;
  schedule_summary: string;
  matched_pickup_ds_ids: ID[];
  matched_dropoff_ds_ids: ID[];
  via_ds_ids: ID[];
};

export type BuyerMatchResult = {
  sell_offer: SellOffer;
  report: MatchingReport;
};

export type SellerMatchResult = {
  buy_request: BuyRequest;
  report: MatchingReport;
};

function intersection<T>(a: T[], b: T[]): T[] {
  const setB = new Set(b);
  return [...new Set(a)].filter((x) => setB.has(x));
}

function daysBetween(a: ISODate, b: ISODate): number {
  const ms = new Date(b + 'T00:00:00.000Z').getTime() - new Date(a + 'T00:00:00.000Z').getTime();
  return Math.floor(ms / (1000 * 60 * 60 * 24));
}

function computePriceCompatibility(seller: SellOffer, buyer: BuyRequest): MatchingReport['price'] {
  if (seller.min_price_lkr_cents === undefined || buyer.max_price_lkr_cents === undefined) {
    return {
      status: 'unknown',
      seller_min_price_lkr_cents: seller.min_price_lkr_cents ?? 0,
      buyer_max_price_lkr_cents: buyer.max_price_lkr_cents ?? 0,
      gap_lkr_cents: 0,
      buyer_headroom_lkr_cents: 0,
    };
  }

  const matched = buyer.max_price_lkr_cents >= seller.min_price_lkr_cents;
  const gap = matched ? 0 : seller.min_price_lkr_cents - buyer.max_price_lkr_cents;
  const headroom = matched ? buyer.max_price_lkr_cents - seller.min_price_lkr_cents : 0;

  return {
    status: matched ? 'matched' : 'gap',
    seller_min_price_lkr_cents: seller.min_price_lkr_cents,
    buyer_max_price_lkr_cents: buyer.max_price_lkr_cents,
    gap_lkr_cents: gap,
    buyer_headroom_lkr_cents: headroom,
  };
}

function computeQuantityCompatibility(
  seller: SellOffer,
  buyer: BuyRequest
): MatchingReport['quantity'] {
  const available = seller.quantity_available;
  const required = buyer.quantity_required;
  let status: 'full' | 'partial' | 'none';
  if (available >= required) status = 'full';
  else if (available > 0) status = 'partial';
  else status = 'none';

  return {
    status,
    seller_available_quantity: available,
    buyer_required_quantity: required,
    matched_quantity: Math.min(available, required),
    unit: seller.quantity_unit,
  };
}

function computeDateCompatibility(seller: SellOffer, buyer: BuyRequest): MatchingReport['date'] {
  const overlaps =
    seller.available_from <= buyer.needed_to && buyer.needed_from <= seller.available_to;

  if (overlaps) {
    return {
      status: 'overlap',
      seller_available_from: seller.available_from,
      seller_available_to: seller.available_to,
      buyer_needed_from: buyer.needed_from,
      buyer_needed_to: buyer.needed_to,
      overlap_from:
        seller.available_from > buyer.needed_from ? seller.available_from : buyer.needed_from,
      overlap_to: seller.available_to < buyer.needed_to ? seller.available_to : buyer.needed_to,
      gap_days: 0,
    };
  }

  if (seller.available_to < buyer.needed_from) {
    return {
      status: 'gap_before',
      seller_available_from: seller.available_from,
      seller_available_to: seller.available_to,
      buyer_needed_from: buyer.needed_from,
      buyer_needed_to: buyer.needed_to,
      overlap_from: null,
      overlap_to: null,
      gap_days: daysBetween(seller.available_to, buyer.needed_from),
    };
  }

  if (seller.available_from > buyer.needed_to) {
    return {
      status: 'gap_after',
      seller_available_from: seller.available_from,
      seller_available_to: seller.available_to,
      buyer_needed_from: buyer.needed_from,
      buyer_needed_to: buyer.needed_to,
      overlap_from: null,
      overlap_to: null,
      gap_days: daysBetween(buyer.needed_to, seller.available_from),
    };
  }

  return {
    status: 'unknown',
    seller_available_from: seller.available_from,
    seller_available_to: seller.available_to,
    buyer_needed_from: buyer.needed_from,
    buyer_needed_to: buyer.needed_to,
    overlap_from: null,
    overlap_to: null,
    gap_days: 0,
  };
}

function computeLocationCompatibility(
  seller: SellOffer,
  buyer: BuyRequest
): { location: MatchingReport['location']; sellerSide: ID[]; buyerSide: ID[] } {
  const sellerSide = [seller.origin_ds_id, ...seller.delivery_ds_ids];
  const buyerSide = [...buyer.collection_ds_ids];
  const directOverlap = intersection(sellerSide, buyerSide);

  const location: MatchingReport['location'] = {
    status: directOverlap.length > 0 ? 'direct' : 'transport_needed',
    seller_side_ds_ids: sellerSide,
    buyer_side_ds_ids: buyerSide,
    direct_overlap_ds_ids: directOverlap,
  };

  return { location, sellerSide, buyerSide };
}

function transportDateCompatible(
  service: TransportService,
  seller: SellOffer,
  buyer: BuyRequest
): boolean {
  const tradeFrom =
    seller.available_from <= buyer.needed_from ? seller.available_from : buyer.needed_from;
  const tradeTo = seller.available_to >= buyer.needed_to ? seller.available_to : buyer.needed_to;
  const overlap = service.active_from <= tradeTo && tradeFrom <= service.active_to;
  return overlap;
}

function computeTransportCompatibility(
  seller: SellOffer,
  buyer: BuyRequest,
  transportServices: TransportService[],
  sellerSide: ID[],
  buyerSide: ID[],
  isDirect: boolean
): MatchingReport['transport'] {
  if (isDirect) {
    return { status: 'not_required', suggestions: [] };
  }

  const suggestions: TransportSuggestion[] = [];

  for (const service of transportServices) {
    if (service.status !== 'published') continue;
    if (!transportDateCompatible(service, seller, buyer)) continue;

    const forwardPickup = intersection(sellerSide, service.pickup_ds_ids);
    const forwardDropoff = intersection(buyerSide, service.dropoff_ds_ids);
    const hasForward = forwardPickup.length > 0 && forwardDropoff.length > 0;

    if (hasForward) {
      suggestions.push({
        service_id: service.id,
        title: service.title,
        directionality: service.directionality,
        schedule_summary:
          service.schedule_type === 'date_range'
            ? `${service.active_from} to ${service.active_to}`
            : 'Weekly recurring',
        matched_pickup_ds_ids: forwardPickup,
        matched_dropoff_ds_ids: forwardDropoff,
        via_ds_ids: service.via_ds_ids,
      });
      continue;
    }

    if (service.directionality === 'bidirectional') {
      const reversePickup = intersection(buyerSide, service.pickup_ds_ids);
      const reverseDropoff = intersection(sellerSide, service.dropoff_ds_ids);
      const hasReverse = reversePickup.length > 0 && reverseDropoff.length > 0;
      if (hasReverse) {
        suggestions.push({
          service_id: service.id,
          title: service.title,
          directionality: service.directionality,
          schedule_summary:
            service.schedule_type === 'date_range'
              ? `${service.active_from} to ${service.active_to}`
              : 'Weekly recurring',
          matched_pickup_ds_ids: reversePickup,
          matched_dropoff_ds_ids: reverseDropoff,
          via_ds_ids: service.via_ds_ids,
        });
      }
    }
  }

  return {
    status: suggestions.length > 0 ? 'available' : 'not_found',
    suggestions,
  };
}

function computeScore(
  seller: SellOffer,
  price: MatchingReport['price'],
  quantity: MatchingReport['quantity'],
  date: MatchingReport['date'],
  location: MatchingReport['location'],
  transport: MatchingReport['transport']
): MatchingReport['score'] {
  let score = 20;

  if (price.status === 'matched') {
    score += 25;
  } else if (price.status === 'gap') {
    const pct =
      seller.min_price_lkr_cents > 0 ? price.gap_lkr_cents / seller.min_price_lkr_cents : 0;
    if (pct <= 0.1) score += 15;
    else score += 5;
  }

  if (date.status === 'overlap') {
    score += 20;
  } else if (date.status !== 'unknown' && date.gap_days <= 7) {
    score += 8;
  }

  if (quantity.status === 'full') score += 15;
  else if (quantity.status === 'partial') score += 8;

  if (location.status === 'direct') score += 20;
  else if (transport.status === 'available') score += 10;

  const clamped = Math.max(0, Math.min(100, score));

  let label: MatchingReport['score']['label'];
  if (clamped >= 80) label = 'Strong';
  else if (clamped >= 55) label = 'Good';
  else if (clamped >= 30) label = 'Negotiation needed';
  else label = 'Weak but relevant';

  return { value: clamped, label };
}

function formatMoneyLabel(cents: number): string {
  const rupees = cents / 100;
  if (cents % 100 === 0) return `Rs. ${rupees.toFixed(0)}`;
  return `Rs. ${rupees.toFixed(2)}`;
}

function generateSummaryLabels(
  price: MatchingReport['price'],
  quantity: MatchingReport['quantity'],
  date: MatchingReport['date'],
  location: MatchingReport['location'],
  transport: MatchingReport['transport']
): string[] {
  const labels: string[] = [];
  labels.push('Product match');

  if (price.status === 'matched') labels.push('Price match');
  else if (price.status === 'gap')
    labels.push(`Price gap ${formatMoneyLabel(price.gap_lkr_cents)}`);
  else labels.push('Price unknown');

  if (quantity.status === 'full') labels.push('Quantity full');
  else if (quantity.status === 'partial') labels.push('Quantity partial');
  else labels.push('Quantity none');

  if (date.status === 'overlap') labels.push('Dates overlap');
  else if (date.status !== 'unknown') labels.push(`Date gap ${date.gap_days} days`);
  else labels.push('Date unknown');

  if (location.status === 'direct') labels.push('Direct location match');
  else if (transport.status === 'available') labels.push('Transport available');
  else if (transport.status === 'not_found') labels.push('No transport found');
  else labels.push('Location unknown');

  return labels;
}

export function computeMatchingReport(
  sellOffer: SellOffer,
  buyRequest: BuyRequest,
  transportServices: TransportService[]
): MatchingReport {
  if (sellOffer.product_id !== buyRequest.product_id) {
    throw new Error('Product mismatch');
  }

  const price = computePriceCompatibility(sellOffer, buyRequest);
  const quantity = computeQuantityCompatibility(sellOffer, buyRequest);
  const date = computeDateCompatibility(sellOffer, buyRequest);
  const { location, sellerSide, buyerSide } = computeLocationCompatibility(sellOffer, buyRequest);
  const transport = computeTransportCompatibility(
    sellOffer,
    buyRequest,
    transportServices,
    sellerSide,
    buyerSide,
    location.status === 'direct'
  );
  const score = computeScore(sellOffer, price, quantity, date, location, transport);
  const summary_labels = generateSummaryLabels(price, quantity, date, location, transport);

  return {
    product: {
      status: 'matched',
      product_id: sellOffer.product_id,
      name: sellOffer.title ?? sellOffer.product_id,
    },
    price,
    quantity,
    date,
    location,
    transport,
    score,
    summary_labels,
  };
}

function priceTiebreaker(a: MatchingReport['price'], b: MatchingReport['price']): number {
  const aMatched = a.status === 'matched' ? 2 : a.status === 'gap' ? 1 : 0;
  const bMatched = b.status === 'matched' ? 2 : b.status === 'gap' ? 1 : 0;
  if (bMatched !== aMatched) return bMatched - aMatched;
  // Both gap: smaller gap is better
  if (a.status === 'gap' && b.status === 'gap') {
    return a.gap_lkr_cents - b.gap_lkr_cents;
  }
  // Both matched: more buyer headroom is better (buyer can pay more above ask)
  if (a.status === 'matched' && b.status === 'matched') {
    return b.buyer_headroom_lkr_cents - a.buyer_headroom_lkr_cents;
  }
  return 0;
}

function dateTiebreaker(a: MatchingReport['date'], b: MatchingReport['date']): number {
  const aOverlap = a.status === 'overlap' ? 1 : 0;
  const bOverlap = b.status === 'overlap' ? 1 : 0;
  if (bOverlap !== aOverlap) return bOverlap - aOverlap;
  // Both non-overlap: smaller gap_days is better
  if (a.status !== 'overlap' && b.status !== 'overlap') {
    return a.gap_days - b.gap_days;
  }
  return 0;
}

function locationTiebreaker(a: MatchingReport['location'], b: MatchingReport['location']): number {
  const aDirect = a.status === 'direct' ? 2 : a.status === 'transport_needed' ? 1 : 0;
  const bDirect = b.status === 'direct' ? 2 : b.status === 'transport_needed' ? 1 : 0;
  if (bDirect !== aDirect) return bDirect - aDirect;
  // Both direct: more overlapping DS areas is better
  if (a.status === 'direct' && b.status === 'direct') {
    return b.direct_overlap_ds_ids.length - a.direct_overlap_ds_ids.length;
  }
  return 0;
}

function sortBuyerResults(results: BuyerMatchResult[]): BuyerMatchResult[] {
  return results.sort((a, b) => {
    if (b.report.score.value !== a.report.score.value) {
      return b.report.score.value - a.report.score.value;
    }
    const priceCmp = priceTiebreaker(a.report.price, b.report.price);
    if (priceCmp !== 0) return priceCmp;
    const dateCmp = dateTiebreaker(a.report.date, b.report.date);
    if (dateCmp !== 0) return dateCmp;
    const locCmp = locationTiebreaker(a.report.location, b.report.location);
    if (locCmp !== 0) return locCmp;
    const aTime = new Date(a.sell_offer.published_at ?? a.sell_offer.created_at).getTime();
    const bTime = new Date(b.sell_offer.published_at ?? b.sell_offer.created_at).getTime();
    return bTime - aTime;
  });
}

function sortSellerResults(results: SellerMatchResult[]): SellerMatchResult[] {
  return results.sort((a, b) => {
    if (b.report.score.value !== a.report.score.value) {
      return b.report.score.value - a.report.score.value;
    }
    const priceCmp = priceTiebreaker(a.report.price, b.report.price);
    if (priceCmp !== 0) return priceCmp;
    const dateCmp = dateTiebreaker(a.report.date, b.report.date);
    if (dateCmp !== 0) return dateCmp;
    const locCmp = locationTiebreaker(a.report.location, b.report.location);
    if (locCmp !== 0) return locCmp;
    const aTime = new Date(a.buy_request.published_at ?? a.buy_request.created_at).getTime();
    const bTime = new Date(b.buy_request.published_at ?? b.buy_request.created_at).getTime();
    return bTime - aTime;
  });
}

export function matchForBuyer(
  buyRequest: BuyRequest,
  sellOffers: SellOffer[],
  transportServices: TransportService[]
): BuyerMatchResult[] {
  const results: BuyerMatchResult[] = [];
  for (const sellOffer of sellOffers) {
    if (sellOffer.status !== 'published') continue;
    if (sellOffer.product_id !== buyRequest.product_id) continue;
    try {
      const report = computeMatchingReport(sellOffer, buyRequest, transportServices);
      results.push({ sell_offer: sellOffer, report });
    } catch {
      // skip on unexpected mismatch
    }
  }
  return sortBuyerResults(results);
}

export function matchForSeller(
  sellOffer: SellOffer,
  buyRequests: BuyRequest[],
  transportServices: TransportService[]
): SellerMatchResult[] {
  const results: SellerMatchResult[] = [];
  for (const buyRequest of buyRequests) {
    if (buyRequest.status !== 'published') continue;
    if (buyRequest.product_id !== sellOffer.product_id) continue;
    try {
      const report = computeMatchingReport(sellOffer, buyRequest, transportServices);
      results.push({ buy_request: buyRequest, report });
    } catch {
      // skip on unexpected mismatch
    }
  }
  return sortSellerResults(results);
}
