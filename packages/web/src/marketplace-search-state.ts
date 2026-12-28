export type MarketplaceMode = 'all' | 'sell' | 'buy' | 'transport';
export type MarketplaceSort = 'published_at' | 'price' | 'quantity';
export type MarketplaceSortOrder = 'asc' | 'desc';

export type MarketplaceFilters = {
  product: string | null;
  selectedVarieties: string[];
  dsIds: string[];
  minPrice: string;
  maxPrice: string;
  dateFrom: string;
  dateTo: string;
  listingMode: MarketplaceMode;
  sortBy: MarketplaceSort;
  sortOrder: MarketplaceSortOrder;
};

export const DEFAULT_MARKETPLACE_FILTERS: MarketplaceFilters = {
  product: null,
  selectedVarieties: [],
  dsIds: [],
  minPrice: '',
  maxPrice: '',
  dateFrom: '',
  dateTo: '',
  listingMode: 'all',
  sortBy: 'published_at',
  sortOrder: 'desc',
};

const SEARCH_KEYS = [
  'type',
  'product',
  'variety',
  'area',
  'min-price',
  'max-price',
  'from',
  'to',
  'sort',
  'order',
  'page',
] as const;

const QUERY_TYPE_TO_MODE: Record<string, MarketplaceMode> = {
  sales: 'sell',
  wanted: 'buy',
  transport: 'transport',
};

const MODE_TO_QUERY_TYPE: Partial<Record<MarketplaceMode, string>> = {
  sell: 'sales',
  buy: 'wanted',
  transport: 'transport',
};

const ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;
const PRICE_PATTERN = /^\d{1,9}(?:\.\d{1,2})?$/;
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const PAGE_PATTERN = /^[1-9]\d{0,3}$/;

export function freshDefaultMarketplaceFilters(): MarketplaceFilters {
  return { ...DEFAULT_MARKETPLACE_FILTERS, selectedVarieties: [], dsIds: [] };
}

export function cloneMarketplaceFilters(filters: MarketplaceFilters): MarketplaceFilters {
  return {
    ...filters,
    selectedVarieties: [...filters.selectedVarieties],
    dsIds: [...filters.dsIds],
  };
}

export function supportsComparableMarketplaceSorting(mode: MarketplaceMode): boolean {
  return mode === 'sell' || mode === 'buy';
}

export function normalizeMarketplaceFiltersForMode(
  filters: MarketplaceFilters
): MarketplaceFilters {
  const normalized = cloneMarketplaceFilters(filters);

  if (!['published_at', 'price', 'quantity'].includes(normalized.sortBy)) {
    normalized.sortBy = 'published_at';
  }
  if (normalized.sortOrder !== 'asc' && normalized.sortOrder !== 'desc') {
    normalized.sortOrder = 'desc';
  }

  if (!normalized.product) normalized.selectedVarieties = [];

  if (normalized.listingMode === 'transport') {
    normalized.product = null;
    normalized.selectedVarieties = [];
    normalized.minPrice = '';
    normalized.maxPrice = '';
  }

  if (
    !supportsComparableMarketplaceSorting(normalized.listingMode) &&
    normalized.sortBy !== 'published_at'
  ) {
    normalized.sortBy = 'published_at';
    normalized.sortOrder = 'desc';
  }

  return normalized;
}

export function mergeMarketplaceFilterPatch(
  filters: MarketplaceFilters,
  patch: Partial<MarketplaceFilters>
): MarketplaceFilters {
  return normalizeMarketplaceFiltersForMode(cloneMarketplaceFilters({ ...filters, ...patch }));
}

function readScalar<T>(
  params: URLSearchParams,
  key: string,
  parse: (value: string) => T | null
): T | null {
  const values = params.getAll(key);
  return values.length === 1 ? parse(values[0]) : null;
}

function readIds(params: URLSearchParams, key: string): string[] {
  const ids: string[] = [];
  const seen = new Set<string>();

  for (const value of params.getAll(key).slice(0, 400)) {
    if (!ID_PATTERN.test(value) || seen.has(value)) continue;
    seen.add(value);
    ids.push(value);
  }

  return ids;
}

function parseDate(value: string): string | null {
  const match = DATE_PATTERN.exec(value);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
    ? value
    : null;
}

function parsePrice(value: string): string | null {
  return PRICE_PATTERN.test(value) ? value : null;
}

export function marketplacePriceToCents(value: string): string | null {
  if (!parsePrice(value)) return null;
  const [rupees, fraction = ''] = value.split('.');
  return String(Number(rupees) * 100 + Number(fraction.padEnd(2, '0')));
}

function parseId(value: string): string | null {
  return ID_PATTERN.test(value) ? value : null;
}

function parseMode(value: string): MarketplaceMode | null {
  return QUERY_TYPE_TO_MODE[value] ?? null;
}

function parseSort(value: string): MarketplaceSort | null {
  return value === 'price' || value === 'quantity' ? value : null;
}

function parseOrder(value: string): MarketplaceSortOrder | null {
  return value === 'asc' || value === 'desc' ? value : null;
}

function parsePage(value: string): number | null {
  if (!PAGE_PATTERN.test(value)) return null;
  const page = Number(value);
  return page <= 9999 ? page : null;
}

export function readMarketplaceSearchState(search: string): {
  filters: MarketplaceFilters;
  page: number;
  present: boolean;
} {
  const params = new URLSearchParams(search);
  const filters = freshDefaultMarketplaceFilters();

  filters.listingMode = readScalar(params, 'type', parseMode) ?? 'all';
  filters.product = readScalar(params, 'product', parseId);
  filters.selectedVarieties = readIds(params, 'variety');
  filters.dsIds = readIds(params, 'area');
  filters.minPrice = readScalar(params, 'min-price', parsePrice) ?? '';
  filters.maxPrice = readScalar(params, 'max-price', parsePrice) ?? '';
  filters.dateFrom = readScalar(params, 'from', parseDate) ?? '';
  filters.dateTo = readScalar(params, 'to', parseDate) ?? '';
  filters.sortBy = readScalar(params, 'sort', parseSort) ?? 'published_at';
  filters.sortOrder = readScalar(params, 'order', parseOrder) ?? 'desc';

  return {
    filters: normalizeMarketplaceFiltersForMode(filters),
    page: readScalar(params, 'page', parsePage) ?? 1,
    present: SEARCH_KEYS.some((key) => params.has(key)),
  };
}

export function buildMarketplaceSearchPath(
  filters: MarketplaceFilters,
  page: number,
  input: string
): string {
  const url = new URL(input, 'https://freesandhai.invalid');
  const normalized = normalizeMarketplaceFiltersForMode(filters);

  for (const key of SEARCH_KEYS) url.searchParams.delete(key);

  const queryType = MODE_TO_QUERY_TYPE[normalized.listingMode];
  if (queryType) url.searchParams.set('type', queryType);
  if (normalized.product) url.searchParams.set('product', normalized.product);
  for (const variety of normalized.selectedVarieties) {
    if (ID_PATTERN.test(variety)) url.searchParams.append('variety', variety);
  }
  for (const area of normalized.dsIds) {
    if (ID_PATTERN.test(area)) url.searchParams.append('area', area);
  }
  if (parsePrice(normalized.minPrice)) url.searchParams.set('min-price', normalized.minPrice);
  if (parsePrice(normalized.maxPrice)) url.searchParams.set('max-price', normalized.maxPrice);
  if (parseDate(normalized.dateFrom)) url.searchParams.set('from', normalized.dateFrom);
  if (parseDate(normalized.dateTo)) url.searchParams.set('to', normalized.dateTo);
  if (normalized.sortBy !== 'published_at') url.searchParams.set('sort', normalized.sortBy);
  if (normalized.sortOrder !== 'desc') url.searchParams.set('order', normalized.sortOrder);
  if (Number.isInteger(page) && page > 1 && page <= 9999) {
    url.searchParams.set('page', String(page));
  }

  return `${url.pathname}${url.search}${url.hash}`;
}
