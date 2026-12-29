import { useState, useCallback, useEffect, useId, useRef } from 'react';
import {
  Apple,
  ArrowRight,
  BarChart3,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Flame,
  LoaderCircle,
  ShieldCheck,
  ShoppingBasket,
  SlidersHorizontal,
  Sprout,
  Store,
  Truck,
  Wheat,
  X,
} from 'lucide-react';
import type {
  MarketplaceListing,
  ContactRevealResponse,
  Product,
  MarketPriceBoard as MarketPriceBoardData,
} from '../types';
import type { CreateIntentId } from '../intent';
import {
  buildContactReturnPath,
  readContactIntentFromSearch,
  removeContactIntentFromUrl,
} from '../intent';
import { searchMarketplace, revealContact, listProducts, getMarketplacePriceBoard } from '../api';
import { useAuth } from '../auth-context';
import ProductPicker from './ProductPicker';
import DsSelector from './DsSelector';
import VarietySelector from './VarietySelector';
import { getProductFilterIds } from '../product-tree';
import FormModal from './FormModal';
import MarketplaceListingCard from './MarketplaceListingCard';
import MarketPriceBoard from './MarketPriceBoard';
import ContactDialog, { type ContactTarget } from './ContactDialog';
import WorkspaceNotice from './WorkspaceNotice';
import {
  buildMarketplaceSearchPath,
  cloneMarketplaceFilters,
  freshDefaultMarketplaceFilters,
  marketplacePriceToCents,
  mergeMarketplaceFilterPatch,
  normalizeMarketplaceFiltersForMode,
  readMarketplaceSearchState,
  supportsComparableMarketplaceSorting,
  type MarketplaceFilters,
  type MarketplaceMode,
} from '../marketplace-search-state';

const MARKETPLACE_MODES = [
  { value: 'all', label: 'All', summary: 'All listings' },
  { value: 'sell', label: 'Sales', summary: 'Sales only' },
  { value: 'buy', label: 'Wanted', summary: 'Wanted only' },
  { value: 'transport', label: 'Transport', summary: 'Transport only' },
] as const;

const MODE_EMPTY_STATES = {
  sell: {
    title: 'No offers found',
    description: 'Try broader filters, or post what you need so sellers can find you.',
    actionLabel: 'Post a request',
    intent: 'create_request',
    icon: ShoppingBasket,
  },
  buy: {
    title: 'No buyer requests found',
    description: 'Try broader filters, or publish what you have so buyers can find you.',
    actionLabel: 'Create an offer',
    intent: 'create_offer',
    icon: Store,
  },
  transport: {
    title: 'No transport services found',
    description: 'Try broader filters, or publish your route so people can find your service.',
    actionLabel: 'Offer transport',
    intent: 'create_service',
    icon: Truck,
  },
} as const;

const CATALOG_CATEGORIES = [
  { key: 'fruits', label: 'Fruits', icon: Apple },
  { key: 'vegetables', label: 'Vegetables', icon: Sprout },
  { key: 'spices', label: 'Spices', icon: Flame },
  { key: 'grains', label: 'Grains & Rice', icon: Wheat },
] as const;

type CatalogCategorySummary = {
  key: (typeof CATALOG_CATEGORIES)[number]['key'];
  label: string;
  icon: (typeof CATALOG_CATEGORIES)[number]['icon'];
  totalCount: number;
  sampleProducts: Product[];
};

function buildCatalogCategories(products: Product[]): CatalogCategorySummary[] {
  const summaries: CatalogCategorySummary[] = [];
  for (const category of CATALOG_CATEGORIES) {
    const matching = products.filter((product) => product.category === category.key);
    if (matching.length === 0) continue;
    const topLevel = matching.filter((product) => product.parent_id === null);
    const varieties = matching.filter((product) => product.parent_id !== null);
    summaries.push({
      ...category,
      totalCount: matching.length,
      sampleProducts: [...topLevel, ...varieties].slice(0, 4),
    });
  }
  return summaries;
}

const DATE_INPUT_LABELS: Record<MarketplaceMode, { from: string; to: string }> = {
  all: { from: 'From date', to: 'To date' },
  sell: { from: 'Available from', to: 'Available to' },
  buy: { from: 'Needed from', to: 'Needed to' },
  transport: { from: 'Active from', to: 'Active to' },
};

function priceLabelForMode(mode: MarketplaceMode): string {
  if (mode === 'buy') return 'Budget';
  if (mode === 'all') return 'Product price';
  return 'Price';
}

function dateSummaryLabel(mode: MarketplaceMode): string {
  if (mode === 'sell') return 'Available';
  if (mode === 'buy') return 'Needed';
  if (mode === 'transport') return 'Active';
  return 'Dates';
}

function sortOrderLabels(sortBy: string): { desc: string; asc: string } {
  if (sortBy === 'price') return { desc: 'Highest price first', asc: 'Lowest price first' };
  if (sortBy === 'quantity') {
    return { desc: 'Highest quantity first', asc: 'Lowest quantity first' };
  }
  return { desc: 'Newest first', asc: 'Oldest first' };
}

function resultsTitleFor(filters: MarketplaceFilters): string {
  return filters.listingMode === 'sell'
    ? 'Sales Listings'
    : filters.listingMode === 'buy'
      ? 'Wanted Listings'
      : filters.listingMode === 'transport'
        ? 'Transport Listings'
        : 'All Listings';
}

type SearchSurface = 'results' | 'mobile_filters';

type MarketplaceSearchAttempt = {
  filters: MarketplaceFilters;
  page: number;
  surface: SearchSurface;
};

type FetchListingsOptions = {
  focusOnSuccess?: boolean;
  keepErrorWhileLoading?: boolean;
  restoreControlsOnFailure?: boolean;
  scrollOnSuccess?: boolean;
  surface?: SearchSurface;
  syncControlsOnSuccess?: boolean;
  syncUrlOnSuccess?: boolean;
};

function useMobileFilterLayout() {
  const [isMobile, setIsMobile] = useState(() => window.innerWidth <= 640);

  useEffect(() => {
    const update = () => setIsMobile(window.innerWidth <= 640);
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  return isMobile;
}

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString();
  } catch {
    return iso;
  }
}

type Props = {
  active: boolean;
  onCreateIntent: (intent: CreateIntentId) => void;
  onManageListing: (listing: MarketplaceListing) => void;
};

type FilterPanelProps = {
  error?: string | null;
  filters: MarketplaceFilters;
  loading: boolean;
  onApply: () => void;
  onChange: (patch: Partial<MarketplaceFilters>) => void;
  onClear: () => void;
  products: Product[];
  productsLoading: boolean;
  showActions?: boolean;
  showListingModes?: boolean;
};

function MarketplaceFilterPanel({
  error,
  filters,
  loading,
  onApply,
  onChange,
  onClear,
  products,
  productsLoading,
  showActions = true,
  showListingModes = false,
}: FilterPanelProps) {
  const idPrefix = useId();
  const showProduct = filters.listingMode !== 'transport';
  const showPrice = filters.listingMode !== 'transport';
  const showComparableSort = supportsComparableMarketplaceSorting(filters.listingMode);
  const dateInputLabels = DATE_INPUT_LABELS[filters.listingMode];
  const priceLabel = priceLabelForMode(filters.listingMode);
  const orderLabels = sortOrderLabels(filters.sortBy);

  return (
    <section className="marketplace-filters">
      {error && (
        <div className="form-error mobile-filter-error" role="alert">
          {error}
        </div>
      )}

      {showListingModes && (
        <div className="filter-field mobile-filter-listing-type">
          <span id={`${idPrefix}-listing-type`} className="filter-field-label">
            Listing type
          </span>
          <div className="marketplace-mode-tabs" aria-labelledby={`${idPrefix}-listing-type`}>
            {MARKETPLACE_MODES.map((mode) => (
              <button
                key={mode.value}
                type="button"
                className={`marketplace-mode-tab ${filters.listingMode === mode.value ? 'active' : ''}`}
                aria-pressed={filters.listingMode === mode.value}
                onClick={() => onChange({ listingMode: mode.value })}
                disabled={loading}
              >
                {mode.label}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className={`filter-group-primary ${showProduct ? '' : 'single-field'}`}>
        {showProduct && (
          <div className="filter-field field-product">
            <label htmlFor={`${idPrefix}-product`}>Product</label>
            <div className="product-picker-container">
              <ProductPicker
                triggerId={`${idPrefix}-product`}
                value={filters.product}
                onChange={(product) => onChange({ product, selectedVarieties: [] })}
                mode="any"
                products={products}
                productsLoading={productsLoading}
                disabled={loading}
              />
              <VarietySelector
                products={products}
                parentId={filters.product ?? ''}
                selected={filters.selectedVarieties}
                onChange={(selectedVarieties) => onChange({ selectedVarieties })}
              />
            </div>
          </div>
        )}

        <div className="filter-field field-location">
          <span className="filter-field-label">Location</span>
          <DsSelector
            mode="marketplace"
            value={{ ds_ids: filters.dsIds }}
            onChange={(value) => onChange({ dsIds: value.ds_ids ?? [] })}
            disabled={loading}
          />
        </div>
      </div>

      <hr className="filter-divider" />

      <div className={`filter-group-secondary ${showPrice ? '' : 'without-price'}`}>
        {showPrice && (
          <div className="filter-field field-price">
            <span className="filter-field-label">{priceLabel} (LKR)</span>
            <div className="filter-input-pair">
              <input
                type="number"
                min={0}
                inputMode="decimal"
                value={filters.minPrice}
                disabled={loading}
                onChange={(event) => onChange({ minPrice: event.target.value })}
                placeholder="Min"
                aria-label="Minimum price"
              />
              <span className="filter-input-separator" aria-hidden="true">
                –
              </span>
              <input
                type="number"
                min={0}
                inputMode="decimal"
                value={filters.maxPrice}
                disabled={loading}
                onChange={(event) => onChange({ maxPrice: event.target.value })}
                placeholder="Max"
                aria-label="Maximum price"
              />
            </div>
          </div>
        )}

        <div className="filter-field field-date">
          <span className="filter-field-label">Date range</span>
          <div className="filter-input-pair">
            <input
              type="date"
              value={filters.dateFrom}
              disabled={loading}
              onChange={(event) => onChange({ dateFrom: event.target.value })}
              aria-label={dateInputLabels.from}
            />
            <span className="filter-input-separator" aria-hidden="true">
              –
            </span>
            <input
              type="date"
              value={filters.dateTo}
              disabled={loading}
              onChange={(event) => onChange({ dateTo: event.target.value })}
              aria-label={dateInputLabels.to}
            />
          </div>
        </div>

        <div className="filter-field field-sort">
          <span className="filter-field-label">{showComparableSort ? 'Sort by' : 'Order'}</span>
          <div className={`sort-row ${showComparableSort ? '' : 'single-select'}`}>
            {showComparableSort && (
              <select
                value={filters.sortBy}
                disabled={loading}
                onChange={(event) =>
                  onChange({ sortBy: event.target.value as MarketplaceFilters['sortBy'] })
                }
                aria-label="Sort listings by"
              >
                <option value="published_at">Published</option>
                <option value="price">Price</option>
                <option value="quantity">Quantity</option>
              </select>
            )}
            <select
              value={filters.sortOrder}
              disabled={loading}
              onChange={(event) =>
                onChange({ sortOrder: event.target.value as MarketplaceFilters['sortOrder'] })
              }
              aria-label="Sort order"
            >
              <option value="desc">{orderLabels.desc}</option>
              <option value="asc">{orderLabels.asc}</option>
            </select>
          </div>
        </div>
      </div>

      {showActions && (
        <div className="filter-actions-wrapper">
          <button
            type="button"
            className="btn btn-secondary filter-btn-clear"
            onClick={onClear}
            disabled={loading}
          >
            Clear All
          </button>
          <button
            type="button"
            className="btn btn-primary filter-btn-search"
            onClick={onApply}
            disabled={loading}
          >
            {loading ? 'Searching…' : 'Apply Filters'}
          </button>
        </div>
      )}
    </section>
  );
}

type MarketplaceScopeControlsProps = {
  activeFilterCount: number;
  filters: MarketplaceFilters;
  isFiltersOpen: boolean;
  isMobileFilters: boolean;
  loading: boolean;
  pinned?: boolean;
  onChangeMode: (mode: MarketplaceMode) => void;
  onOpenFilters: () => void;
};

function MarketplaceScopeControls({
  activeFilterCount,
  filters,
  isFiltersOpen,
  isMobileFilters,
  loading,
  pinned = false,
  onChangeMode,
  onOpenFilters,
}: MarketplaceScopeControlsProps) {
  return (
    <div className={`filter-summary-left ${pinned ? 'mobile-pinned-filter-bar' : ''}`}>
      <div className="marketplace-mode-tabs" aria-label="Listing type">
        {MARKETPLACE_MODES.map((mode) => (
          <button
            key={mode.value}
            type="button"
            className={`marketplace-mode-tab ${filters.listingMode === mode.value ? 'active' : ''}`}
            aria-pressed={filters.listingMode === mode.value}
            onClick={() => onChangeMode(mode.value)}
            disabled={loading}
          >
            {mode.label}
          </button>
        ))}
      </div>
      <button
        type="button"
        className="filter-toggle-trigger"
        onClick={onOpenFilters}
        aria-expanded={isFiltersOpen}
        disabled={loading}
        title="Filter and sort"
      >
        <SlidersHorizontal className="filter-icon" size={18} aria-hidden="true" />
        {activeFilterCount > 0 && (
          <span className="filter-count-badge" aria-hidden="true">
            {activeFilterCount}
          </span>
        )}
        <span className="filter-toggle-text">
          {isFiltersOpen && !isMobileFilters
            ? 'Hide Filters'
            : activeFilterCount > 0
              ? `Filter & Sort (${activeFilterCount})`
              : 'Filter & Sort'}
        </span>
        {isFiltersOpen && !isMobileFilters ? (
          <ChevronUp className="filter-chevron" size={16} aria-hidden="true" />
        ) : (
          <ChevronDown className="filter-chevron" size={16} aria-hidden="true" />
        )}
      </button>
    </div>
  );
}

export default function MarketplacePage({ active, onCreateIntent, onManageListing }: Props) {
  const [initialMarketplaceSearch] = useState(() =>
    readMarketplaceSearchState(window.location.search)
  );
  const filterSummaryRef = useRef<HTMLDivElement>(null);
  const resultsHeadingRef = useRef<HTMLHeadingElement>(null);
  const resultsErrorRef = useRef<HTMLDivElement>(null);
  const filterSummaryTimerRef = useRef<number | null>(null);
  const filterSummaryPinnedHeightRef = useRef(0);
  const contactReturnFocusRef = useRef<HTMLElement | null>(null);
  const contactRequestIdRef = useRef(0);
  const listingRequestIdRef = useRef(0);
  const listingLoadingRef = useRef(false);
  const initialSearchStartedRef = useRef(false);
  const appliedFiltersRef = useRef<MarketplaceFilters>(
    cloneMarketplaceFilters(initialMarketplaceSearch.filters)
  );
  const refreshListingsOnActivationRef = useRef(false);
  const initialContactHandledRef = useRef(false);
  const [initialContactJourney] = useState(() =>
    readContactIntentFromSearch(window.location.search)
  );
  const { user, authConfig, loading: authLoading, devLogin } = useAuth();
  const isMobileFilters = useMobileFilterLayout();

  const [filters, setFilters] = useState<MarketplaceFilters>(() =>
    cloneMarketplaceFilters(initialMarketplaceSearch.filters)
  );
  const [appliedFilters, setAppliedFilters] = useState<MarketplaceFilters>(() =>
    cloneMarketplaceFilters(initialMarketplaceSearch.filters)
  );
  const [mobileDraft, setMobileDraft] = useState<MarketplaceFilters | null>(null);
  const [page, setPage] = useState(initialMarketplaceSearch.page);
  const [isFiltersOpen, setIsFiltersOpen] = useState(false);
  const [isFilterSummaryPinned, setIsFilterSummaryPinned] = useState(false);
  const showPinnedFilterSummary = isMobileFilters && isFilterSummaryPinned;

  const [products, setProducts] = useState<Product[]>([]);
  const [productsLoading, setProductsLoading] = useState(true);
  const [results, setResults] = useState<MarketplaceListing[]>([]);
  const [meta, setMeta] = useState({ page: 1, page_size: 20, total: 0, has_next: false });
  const [hasSuccessfulSearch, setHasSuccessfulSearch] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingSearch, setLoadingSearch] = useState<MarketplaceSearchAttempt | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [failedSearch, setFailedSearch] = useState<MarketplaceSearchAttempt | null>(null);
  const [priceBoard, setPriceBoard] = useState<MarketPriceBoardData | null>(null);
  const [priceBoardOpen, setPriceBoardOpen] = useState(false);
  const lastAutoOpenedScopeRef = useRef<string | null>(null);

  const [contactTarget, setContactTarget] = useState<ContactTarget | null>(() =>
    initialContactJourney.intent ? { ...initialContactJourney.intent } : null
  );
  const [contact, setContact] = useState<ContactRevealResponse['data'] | null>(null);
  const [contactLoading, setContactLoading] = useState(false);
  const [contactError, setContactError] = useState<string | null>(null);

  useEffect(() => {
    if (!active) {
      setMobileDraft(null);
      setIsFiltersOpen(false);
      if (listingLoadingRef.current) {
        listingRequestIdRef.current += 1;
        listingLoadingRef.current = false;
        refreshListingsOnActivationRef.current = true;
      }
      setFilters(cloneMarketplaceFilters(appliedFiltersRef.current));
      setLoading(false);
      setLoadingSearch(null);
      setError(null);
      setFailedSearch(null);
      contactRequestIdRef.current += 1;
      setContactTarget(null);
      setContact(null);
      setContactError(null);
      setContactLoading(false);
    }

    return () => {
      if (filterSummaryTimerRef.current !== null) {
        window.clearTimeout(filterSummaryTimerRef.current);
        filterSummaryTimerRef.current = null;
      }
    };
  }, [active]);

  useEffect(() => {
    if (!hasSuccessfulSearch) return;
    let cancelled = false;
    const params: { product_id?: string; product_ids?: string } = {};
    if (appliedFilters.selectedVarieties.length > 0) {
      params.product_ids = appliedFilters.selectedVarieties.join(',');
    } else if (appliedFilters.product) {
      params.product_id = appliedFilters.product;
    }
    const scopeKey = params.product_ids || params.product_id || null;

    getMarketplacePriceBoard(params)
      .then((res) => {
        if (cancelled) return;
        setPriceBoard(res.data);
        const hasMarketData =
          res.data.summary.active_sell_offers > 0 || res.data.summary.active_buy_requests > 0;
        if (!hasMarketData) {
          setPriceBoardOpen(false);
          return;
        }
        if (scopeKey && !isMobileFilters && lastAutoOpenedScopeRef.current !== scopeKey) {
          lastAutoOpenedScopeRef.current = scopeKey;
          setPriceBoardOpen(true);
        }
        if (!scopeKey) {
          lastAutoOpenedScopeRef.current = null;
        }
      })
      .catch(() => {
        if (!cancelled) setPriceBoard(null);
      });

    return () => {
      cancelled = true;
    };
  }, [
    appliedFilters.product,
    appliedFilters.selectedVarieties,
    hasSuccessfulSearch,
    isMobileFilters,
  ]);

  useEffect(() => {
    const canonicalPath = buildMarketplaceSearchPath(
      initialMarketplaceSearch.filters,
      initialMarketplaceSearch.page,
      window.location.href
    );
    const currentPath = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (canonicalPath === currentPath) return;

    const currentState =
      window.history.state && typeof window.history.state === 'object' ? window.history.state : {};
    window.history.replaceState(currentState, '', canonicalPath);
  }, [initialMarketplaceSearch]);

  useEffect(() => {
    if (!initialContactJourney.present) return;

    const cleanPath = removeContactIntentFromUrl(window.location.href);
    const currentPath = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (cleanPath !== currentPath) {
      window.history.replaceState(window.history.state, '', cleanPath);
    }
  }, [initialContactJourney.present]);

  useEffect(() => {
    listProducts()
      .then((res) => setProducts(res.data))
      .catch(() => setProducts([]))
      .finally(() => setProductsLoading(false));
  }, []);

  const replaceMarketplaceSearchUrl = useCallback(
    (nextFilters: MarketplaceFilters, nextPage: number) => {
      const nextPath = buildMarketplaceSearchPath(nextFilters, nextPage, window.location.href);
      const currentPath = `${window.location.pathname}${window.location.search}${window.location.hash}`;
      if (nextPath === currentPath) return;

      const currentState =
        window.history.state && typeof window.history.state === 'object'
          ? window.history.state
          : {};
      window.history.replaceState(currentState, '', nextPath);
    },
    []
  );

  const fetchListings = useCallback(
    async (
      nextPage = 1,
      requestedFilters: MarketplaceFilters = appliedFiltersRef.current,
      options: FetchListingsOptions = {}
    ) => {
      const requestId = ++listingRequestIdRef.current;
      const attempt: MarketplaceSearchAttempt = {
        filters: normalizeMarketplaceFiltersForMode(requestedFilters),
        page: nextPage,
        surface: options.surface ?? 'results',
      };

      listingLoadingRef.current = true;
      setLoading(true);
      setLoadingSearch(attempt);
      if (!options.keepErrorWhileLoading) {
        setError(null);
        setFailedSearch(null);
      }

      try {
        const searchFilters = attempt.filters;
        const minPriceCents = marketplacePriceToCents(searchFilters.minPrice);
        const maxPriceCents = marketplacePriceToCents(searchFilters.maxPrice);

        const params: Record<string, string> = {
          ...(searchFilters.dsIds.length > 0 ? { ds_ids: searchFilters.dsIds.join(',') } : {}),
          ...(minPriceCents ? { min_price: minPriceCents } : {}),
          ...(maxPriceCents ? { max_price: maxPriceCents } : {}),
          ...(searchFilters.dateFrom ? { available_from: searchFilters.dateFrom } : {}),
          ...(searchFilters.dateTo ? { available_to: searchFilters.dateTo } : {}),
          ...(searchFilters.listingMode !== 'all' ? { mode: searchFilters.listingMode } : {}),
          ...(searchFilters.sortBy ? { sort_by: searchFilters.sortBy } : {}),
          ...(searchFilters.sortOrder ? { sort_order: searchFilters.sortOrder } : {}),
          page: String(nextPage),
          page_size: '20',
        };

        if (searchFilters.selectedVarieties.length > 0) {
          params.product_ids = searchFilters.selectedVarieties.join(',');
        } else if (searchFilters.product) {
          const productFilterIds = getProductFilterIds(products, searchFilters.product);
          if (productFilterIds.length === 1 && productFilterIds[0] === searchFilters.product) {
            params.product_id = searchFilters.product;
          } else {
            params.product_ids = productFilterIds.join(',');
          }
        }

        const res = await searchMarketplace(params);
        if (requestId !== listingRequestIdRef.current) return false;

        const committedFilters = cloneMarketplaceFilters(attempt.filters);
        setResults(res.data);
        setMeta(res.meta);
        setPage(nextPage);
        setHasSuccessfulSearch(true);
        appliedFiltersRef.current = committedFilters;
        setAppliedFilters(committedFilters);
        if (options.syncControlsOnSuccess) {
          setFilters(cloneMarketplaceFilters(committedFilters));
        }
        if (options.syncUrlOnSuccess !== false) {
          replaceMarketplaceSearchUrl(committedFilters, nextPage);
        }
        setError(null);
        setFailedSearch(null);
        if (options.focusOnSuccess || options.scrollOnSuccess) {
          window.setTimeout(() => {
            const heading = resultsHeadingRef.current;
            if (options.scrollOnSuccess) {
              heading?.scrollIntoView?.({ block: 'start', behavior: 'auto' });
            }
            if (options.focusOnSuccess) heading?.focus({ preventScroll: true });
          }, 0);
        }
        return true;
      } catch (err: unknown) {
        if (requestId !== listingRequestIdRef.current) return false;

        const msg = err instanceof Error ? err.message : 'Failed to load listings';
        setError(msg);
        setFailedSearch(attempt);
        if (options.restoreControlsOnFailure) {
          setFilters(cloneMarketplaceFilters(appliedFiltersRef.current));
        }
        if (attempt.surface === 'results') {
          window.setTimeout(() => {
            resultsErrorRef.current?.querySelector<HTMLButtonElement>('button')?.focus();
          }, 0);
        }
        return false;
      } finally {
        if (requestId === listingRequestIdRef.current) {
          listingLoadingRef.current = false;
          setLoading(false);
          setLoadingSearch(null);
        }
      }
    },
    [products, replaceMarketplaceSearchUrl]
  );

  useEffect(() => {
    if (initialSearchStartedRef.current) return;
    if (initialMarketplaceSearch.filters.product && productsLoading) return;

    initialSearchStartedRef.current = true;
    void fetchListings(initialMarketplaceSearch.page, appliedFiltersRef.current, {
      surface: 'results',
      syncControlsOnSuccess: true,
    });
  }, [fetchListings, initialMarketplaceSearch, productsLoading]);

  useEffect(() => {
    if (!active || !refreshListingsOnActivationRef.current) return;
    refreshListingsOnActivationRef.current = false;
    void fetchListings(page, appliedFiltersRef.current, { surface: 'results' });
  }, [active, fetchListings, page]);

  useEffect(() => {
    if (!isMobileFilters && mobileDraft) {
      setMobileDraft(null);
      setIsFiltersOpen(false);
      if (failedSearch?.surface === 'mobile_filters') {
        setError(null);
        setFailedSearch(null);
      }
    }
  }, [failedSearch?.surface, isMobileFilters, mobileDraft]);

  useEffect(() => {
    if (!active || !isMobileFilters) {
      setIsFilterSummaryPinned(false);
      return;
    }

    let animationFrame = 0;
    const updatePinnedState = () => {
      if (animationFrame) return;
      animationFrame = window.requestAnimationFrame(() => {
        animationFrame = 0;
        const summary = filterSummaryRef.current;
        const header = document.querySelector<HTMLElement>('.app-header-nav');
        if (!summary || !header) {
          setIsFilterSummaryPinned(false);
          return;
        }

        const nextPinned =
          window.scrollY > 0 &&
          summary.getBoundingClientRect().top <= header.getBoundingClientRect().bottom + 1;
        if (nextPinned === isFilterSummaryPinned) return;

        if (nextPinned) {
          filterSummaryPinnedHeightRef.current = summary.getBoundingClientRect().height;
        }
        setIsFilterSummaryPinned(nextPinned);
      });
    };

    updatePinnedState();
    window.addEventListener('scroll', updatePinnedState, { passive: true });
    window.addEventListener('resize', updatePinnedState);
    return () => {
      window.removeEventListener('scroll', updatePinnedState);
      window.removeEventListener('resize', updatePinnedState);
      if (animationFrame) window.cancelAnimationFrame(animationFrame);
    };
  }, [active, isFilterSummaryPinned, isMobileFilters]);

  const applyImmediateFilters = (
    patch: Partial<MarketplaceFilters>,
    options: { scrollOnSuccess?: boolean } = {}
  ) => {
    const nextFilters = mergeMarketplaceFilterPatch(filters, patch);
    setFilters(nextFilters);
    void fetchListings(1, nextFilters, {
      focusOnSuccess: true,
      restoreControlsOnFailure: true,
      scrollOnSuccess: options.scrollOnSuccess,
      surface: 'results',
    });
  };

  const clearProductFilter = () => {
    applyImmediateFilters({ product: null, selectedVarieties: [] });
  };

  const clearVarietiesFilter = () => {
    applyImmediateFilters({ selectedVarieties: [] });
  };

  const clearLocationFilter = () => {
    applyImmediateFilters({ dsIds: [] });
  };

  const clearPriceFilter = () => {
    applyImmediateFilters({ minPrice: '', maxPrice: '' });
  };

  const clearDateFilter = () => {
    applyImmediateFilters({ dateFrom: '', dateTo: '' });
  };

  const changeListingMode = (nextMode: MarketplaceMode) => {
    applyImmediateFilters({ listingMode: nextMode }, { scrollOnSuccess: showPinnedFilterSummary });
  };

  const clearSortFilter = () => {
    applyImmediateFilters({ sortBy: 'published_at', sortOrder: 'desc' });
  };

  const scrollToFilterSummary = () => {
    if (filterSummaryTimerRef.current !== null) {
      window.clearTimeout(filterSummaryTimerRef.current);
    }
    filterSummaryTimerRef.current = window.setTimeout(() => {
      filterSummaryTimerRef.current = null;
      filterSummaryRef.current?.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
    }, 0);
  };

  const openAdvancedFilters = () => {
    if (isMobileFilters) {
      setMobileDraft(cloneMarketplaceFilters(appliedFiltersRef.current));
      setError(null);
      setFailedSearch(null);
      setIsFiltersOpen(true);
      return;
    }
    setIsFiltersOpen((current) => !current);
  };

  const closeMobileFilters = () => {
    setMobileDraft(null);
    setIsFiltersOpen(false);
    if (failedSearch?.surface === 'mobile_filters') {
      setError(null);
      setFailedSearch(null);
    }
  };

  const updateInlineFilters = (patch: Partial<MarketplaceFilters>) => {
    const nextFilters = mergeMarketplaceFilterPatch(filters, patch);
    setFilters(nextFilters);
    if (Object.hasOwn(patch, 'product')) {
      void fetchListings(1, nextFilters, {
        focusOnSuccess: true,
        restoreControlsOnFailure: true,
        surface: 'results',
      });
    }
  };

  const updateMobileDraft = (patch: Partial<MarketplaceFilters>) => {
    setMobileDraft((current) => (current ? mergeMarketplaceFilterPatch(current, patch) : current));
  };

  const applyAdvancedFilters = async () => {
    if (isMobileFilters) {
      if (!mobileDraft) return;
      const succeeded = await fetchListings(1, mobileDraft, {
        surface: 'mobile_filters',
        syncControlsOnSuccess: true,
      });
      if (!succeeded) return;
      closeMobileFilters();
      scrollToFilterSummary();
      window.setTimeout(() => resultsHeadingRef.current?.focus({ preventScroll: true }), 0);
      return;
    }

    const succeeded = await fetchListings(1, filters, {
      focusOnSuccess: true,
      surface: 'results',
    });
    if (!succeeded) return;
    setIsFiltersOpen(false);
    scrollToFilterSummary();
  };

  const clearAllFilters = () => {
    const nextFilters = freshDefaultMarketplaceFilters();
    setFilters(nextFilters);
    void fetchListings(1, nextFilters, {
      focusOnSuccess: true,
      restoreControlsOnFailure: true,
      surface: 'results',
    });
  };

  const retryFailedSearch = () => {
    if (!failedSearch || failedSearch.surface !== 'results' || loading) return;
    void fetchListings(failedSearch.page, failedSearch.filters, {
      focusOnSuccess: true,
      keepErrorWhileLoading: true,
      restoreControlsOnFailure: true,
      surface: 'results',
      syncControlsOnSuccess: true,
    });
  };

  const revealContactTarget = useCallback(async (target: ContactTarget) => {
    const requestId = ++contactRequestIdRef.current;
    setContactLoading(true);
    setContactError(null);
    setContact(null);

    try {
      const res = await revealContact(
        target.mode === 'sell'
          ? 'sell_offer'
          : target.mode === 'buy'
            ? 'buy_request'
            : 'transport_service',
        target.listingId
      );
      if (requestId === contactRequestIdRef.current) setContact(res.data);
    } catch (caught) {
      if (requestId !== contactRequestIdRef.current) return;
      setContactError(caught instanceof Error ? caught.message : 'Failed to reveal contact');
    } finally {
      if (requestId === contactRequestIdRef.current) setContactLoading(false);
    }
  }, []);

  useEffect(() => {
    const target = initialContactJourney.intent;
    if (!target || authLoading || !user || initialContactHandledRef.current) return;

    initialContactHandledRef.current = true;
    void revealContactTarget(target);
  }, [authLoading, initialContactJourney.intent, revealContactTarget, user]);

  function handleReveal(listing: MarketplaceListing) {
    if (user && listing.owner.id === user.id) return;

    const focusedElement = document.activeElement;
    contactReturnFocusRef.current = focusedElement instanceof HTMLElement ? focusedElement : null;
    const target: ContactTarget = {
      listingId: listing.id,
      mode: listing.mode,
      title: listing.title ?? listing.product?.name_en ?? 'Transport service',
      ownerId: listing.owner.id,
      ownerName: listing.owner.display_name,
    };
    setContactTarget(target);
    setContact(null);
    setContactError(null);
    if (user) void revealContactTarget(target);
  }

  async function handleDevLoginForReveal() {
    if (!contactTarget) return;
    const target = contactTarget;
    const requestId = ++contactRequestIdRef.current;
    initialContactHandledRef.current = true;
    setContactLoading(true);
    setContactError(null);

    const preferredLoginUserId = target.mode === 'buy' ? 'user_seller' : 'user_buyer';
    const loginUserId =
      [preferredLoginUserId, 'user_transporter', 'user_seller', 'user_buyer'].find(
        (candidate) => candidate !== target.ownerId
      ) ?? preferredLoginUserId;
    try {
      await devLogin(loginUserId);
      if (requestId !== contactRequestIdRef.current) return;
      await revealContactTarget(target);
    } catch (caught) {
      if (requestId !== contactRequestIdRef.current) return;
      setContactError(caught instanceof Error ? caught.message : 'Failed to sign in');
      setContactLoading(false);
    }
  }

  function closeContactDialog() {
    contactRequestIdRef.current += 1;
    setContactTarget(null);
    setContact(null);
    setContactError(null);
    setContactLoading(false);
  }

  const activeFilterCount = [
    appliedFilters.product !== null,
    appliedFilters.selectedVarieties.length > 0,
    appliedFilters.dsIds.length > 0,
    appliedFilters.minPrice !== '' || appliedFilters.maxPrice !== '',
    appliedFilters.dateFrom !== '' || appliedFilters.dateTo !== '',
    appliedFilters.sortBy !== 'published_at' || appliedFilters.sortOrder !== 'desc',
  ].filter(Boolean).length;

  const activeProduct = products.find((p) => p.id === appliedFilters.product);
  const activeMode =
    MARKETPLACE_MODES.find((mode) => mode.value === appliedFilters.listingMode) ??
    MARKETPLACE_MODES[0];
  const resultsTitle = resultsTitleFor(appliedFilters);
  const loadingResultsTitle = loadingSearch ? resultsTitleFor(loadingSearch.filters) : resultsTitle;
  const failedResultsTitle = failedSearch ? resultsTitleFor(failedSearch.filters) : resultsTitle;
  const resultsError = failedSearch?.surface === 'results' ? error : null;
  const hasAppliedSearchFilters = activeFilterCount > 0 || appliedFilters.listingMode !== 'all';
  const showLaunchHub =
    hasSuccessfulSearch &&
    !loading &&
    results.length === 0 &&
    !resultsError &&
    !hasAppliedSearchFilters;
  const catalogCategories = showLaunchHub ? buildCatalogCategories(products) : [];
  const modeEmptyState =
    appliedFilters.listingMode === 'all' ? null : MODE_EMPTY_STATES[appliedFilters.listingMode];
  const EmptyActionIcon = modeEmptyState?.icon;
  const totalPages = meta.page_size > 0 ? Math.ceil(meta.total / meta.page_size) : 0;

  return (
    <div className="marketplace-page">
      {/* Hero CTA */}
      <section className="marketplace-hero">
        <div className="hero-eyebrow">
          <span className="hero-eyebrow-dot" aria-hidden="true" />
          Sri Lanka Direct Trade · 332 DS Divisions · 0% Commission
        </div>
        <h2 className="marketplace-hero-title">
          Direct farm-to-buyer trade &amp; transport across Sri Lanka
        </h2>
        <p className="marketplace-hero-subtitle">
          Connect directly with farmers, wholesale buyers, and transport operators — no middlemen.
        </p>

        {/* Search Bar */}
        <div className="hero-search-wrapper">
          <ProductPicker
            value={filters.product}
            onChange={(product) =>
              applyImmediateFilters({
                product,
                selectedVarieties: [],
                ...(product && filters.listingMode === 'transport'
                  ? { listingMode: 'all' as const }
                  : {}),
              })
            }
            mode="any"
            products={products}
            productsLoading={productsLoading}
            disabled={loading}
            triggerAriaLabel="Search products and varieties"
            variant="search"
          />
        </div>

        {/* Quick Popular Produce Chips (desktop only via CSS) */}
        {(() => {
          const popularSlugs = [
            'coconut',
            'rice',
            'tomato',
            'banana',
            'mango',
            'chillies',
            'carrot',
          ];
          const popularProducts = popularSlugs
            .map((slug) => products.find((p) => p.parent_id === null && p.slug === slug))
            .filter((p): p is Product => Boolean(p));
          if (popularProducts.length === 0) return null;
          return (
            <div className="hero-quick-chips" role="group" aria-label="Popular produce">
              <span className="hero-quick-chips-label">Popular:</span>
              {popularProducts.map((product) => {
                const isSelected = appliedFilters.product === product.id;
                return (
                  <button
                    key={product.id}
                    type="button"
                    className={`hero-quick-chip ${isSelected ? 'active' : ''}`}
                    aria-pressed={isSelected}
                    disabled={loading}
                    onClick={() => {
                      if (isSelected) {
                        clearProductFilter();
                        return;
                      }
                      applyImmediateFilters({
                        product: product.id,
                        selectedVarieties: [],
                        ...(filters.listingMode === 'transport'
                          ? { listingMode: 'all' as const }
                          : {}),
                      });
                    }}
                  >
                    {product.name_en}
                  </button>
                );
              })}
            </div>
          );
        })()}

        {/* CTA Row */}
        <div className="hero-cta-row">
          <button
            type="button"
            className="hero-cta-btn hero-cta-primary"
            onClick={() => onCreateIntent('create_offer')}
          >
            <Wheat className="cta-icon" size={18} aria-hidden="true" />
            <span className="cta-label">Start Selling</span>
          </button>
          <div className="hero-cta-divider">or</div>
          <button
            type="button"
            className="hero-cta-btn hero-cta-secondary"
            onClick={() => onCreateIntent('create_request')}
          >
            <ShoppingBasket className="cta-icon" size={18} aria-hidden="true" />
            <span className="cta-label">Post a Request</span>
          </button>
          <button
            type="button"
            className="hero-cta-btn hero-cta-secondary"
            onClick={() => onCreateIntent('create_service')}
          >
            <Truck className="cta-icon" size={18} aria-hidden="true" />
            <span className="cta-label">Offer Transport</span>
          </button>
        </div>
      </section>

      {/* Filter Toggle Summary Bar */}
      <div
        ref={filterSummaryRef}
        className={`filter-summary-bar ${isFiltersOpen ? 'is-active' : ''} ${
          activeFilterCount > 0 ? 'has-active-filters' : ''
        } ${showPinnedFilterSummary ? 'is-controls-pinned' : ''}`}
        style={
          showPinnedFilterSummary
            ? { height: `${filterSummaryPinnedHeightRef.current}px` }
            : undefined
        }
      >
        <MarketplaceScopeControls
          activeFilterCount={activeFilterCount}
          filters={filters}
          isFiltersOpen={isFiltersOpen}
          isMobileFilters={isMobileFilters}
          loading={loading}
          pinned={showPinnedFilterSummary}
          onChangeMode={changeListingMode}
          onOpenFilters={openAdvancedFilters}
        />

        {activeFilterCount > 0 && (
          <div className="filter-summary-middle" aria-hidden={showPinnedFilterSummary || undefined}>
            <div className="filter-chips-container">
              {activeProduct && (
                <div className="filter-chip">
                  <span className="chip-label">Product:</span>
                  <span className="chip-value">{activeProduct.name_en}</span>
                  <button
                    type="button"
                    className="chip-remove"
                    onClick={clearProductFilter}
                    disabled={loading}
                    aria-label="Remove product filter"
                  >
                    <X size={16} aria-hidden="true" />
                  </button>
                </div>
              )}
              {appliedFilters.selectedVarieties.length > 0 && (
                <div className="filter-chip">
                  <span className="chip-label">Varieties:</span>
                  <span className="chip-value">
                    {appliedFilters.selectedVarieties.length} selected
                  </span>
                  <button
                    type="button"
                    className="chip-remove"
                    onClick={clearVarietiesFilter}
                    disabled={loading}
                    aria-label="Remove varieties filter"
                  >
                    <X size={16} aria-hidden="true" />
                  </button>
                </div>
              )}
              {appliedFilters.dsIds.length > 0 && (
                <div className="filter-chip">
                  <span className="chip-label">Location:</span>
                  <span className="chip-value">{appliedFilters.dsIds.length} selected</span>
                  <button
                    type="button"
                    className="chip-remove"
                    onClick={clearLocationFilter}
                    disabled={loading}
                    aria-label="Remove location filter"
                  >
                    <X size={16} aria-hidden="true" />
                  </button>
                </div>
              )}
              {(appliedFilters.minPrice || appliedFilters.maxPrice) && (
                <div className="filter-chip">
                  <span className="chip-label">
                    {priceLabelForMode(appliedFilters.listingMode)}:
                  </span>
                  <span className="chip-value">
                    {appliedFilters.minPrice && appliedFilters.maxPrice
                      ? `Rs. ${appliedFilters.minPrice} - Rs. ${appliedFilters.maxPrice}`
                      : appliedFilters.minPrice
                        ? `>= Rs. ${appliedFilters.minPrice}`
                        : `<= Rs. ${appliedFilters.maxPrice}`}
                  </span>
                  <button
                    type="button"
                    className="chip-remove"
                    onClick={clearPriceFilter}
                    disabled={loading}
                    aria-label="Remove price filter"
                  >
                    <X size={16} aria-hidden="true" />
                  </button>
                </div>
              )}
              {(appliedFilters.dateFrom || appliedFilters.dateTo) && (
                <div className="filter-chip">
                  <span className="chip-label">
                    {dateSummaryLabel(appliedFilters.listingMode)}:
                  </span>
                  <span className="chip-value">
                    {appliedFilters.dateFrom && appliedFilters.dateTo
                      ? `${formatDate(appliedFilters.dateFrom)} - ${formatDate(appliedFilters.dateTo)}`
                      : appliedFilters.dateFrom
                        ? `From ${formatDate(appliedFilters.dateFrom)}`
                        : `Until ${formatDate(appliedFilters.dateTo)}`}
                  </span>
                  <button
                    type="button"
                    className="chip-remove"
                    onClick={clearDateFilter}
                    disabled={loading}
                    aria-label="Remove date filter"
                  >
                    <X size={16} aria-hidden="true" />
                  </button>
                </div>
              )}
              {(appliedFilters.sortBy !== 'published_at' ||
                appliedFilters.sortOrder !== 'desc') && (
                <div className="filter-chip">
                  <span className="chip-label">Sort:</span>
                  <span className="chip-value">
                    {
                      sortOrderLabels(appliedFilters.sortBy)[
                        appliedFilters.sortOrder === 'asc' ? 'asc' : 'desc'
                      ]
                    }
                  </span>
                  <button
                    type="button"
                    className="chip-remove"
                    onClick={clearSortFilter}
                    disabled={loading}
                    aria-label="Remove sort filter"
                  >
                    <X size={16} aria-hidden="true" />
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        <div className="filter-summary-right" aria-hidden={showPinnedFilterSummary || undefined}>
          {activeFilterCount > 0 ? (
            <button
              type="button"
              className="filter-quick-clear-btn"
              onClick={clearAllFilters}
              disabled={loading}
            >
              Clear All
            </button>
          ) : (
            <span className="filter-summary-status">{activeMode.summary}</span>
          )}
        </div>
      </div>

      {/* Collapsible Filter Panel */}
      {!isMobileFilters && (
        <div
          className={`filter-collapsible-wrapper desktop-filter-panel ${
            isFiltersOpen ? 'is-expanded' : 'is-collapsed'
          }`}
        >
          <MarketplaceFilterPanel
            filters={filters}
            loading={loading}
            onApply={() => void applyAdvancedFilters()}
            onChange={updateInlineFilters}
            onClear={() => {
              clearAllFilters();
              setIsFiltersOpen(false);
            }}
            products={products}
            productsLoading={productsLoading}
          />
        </div>
      )}

      {isMobileFilters && isFiltersOpen && mobileDraft && (
        <FormModal
          title="Filters & sort"
          onClose={closeMobileFilters}
          onSecondary={() => setMobileDraft(freshDefaultMarketplaceFilters())}
          secondaryLabel="Clear all"
          onSubmit={(event) => {
            event.preventDefault();
            void applyAdvancedFilters();
          }}
          panelClassName="marketplace-filter-modal"
          submitLabel="Show results"
          submitting={loading}
          submittingLabel="Searching…"
        >
          <MarketplaceFilterPanel
            error={failedSearch?.surface === 'mobile_filters' ? error : null}
            filters={mobileDraft}
            loading={loading}
            onApply={() => void applyAdvancedFilters()}
            onChange={updateMobileDraft}
            onClear={() => setMobileDraft(freshDefaultMarketplaceFilters())}
            products={products}
            productsLoading={productsLoading}
            showActions={false}
            showListingModes
          />
        </FormModal>
      )}

      {/* Results */}
      <section className="marketplace-results" aria-busy={loading || undefined}>
        <div className="results-header">
          <h3 ref={resultsHeadingRef} className="results-title" tabIndex={-1}>
            {resultsTitle}
          </h3>
          <div className="results-header-right">
            {priceBoard &&
              (priceBoard.summary.active_sell_offers > 0 ||
                priceBoard.summary.active_buy_requests > 0) && (
                <button
                  type="button"
                  className={`price-board-toggle ${priceBoardOpen ? 'active' : ''}`}
                  aria-expanded={priceBoardOpen}
                  onClick={() => setPriceBoardOpen((open) => !open)}
                >
                  <BarChart3 size={15} aria-hidden="true" />
                  <span className="price-board-toggle-label-full">
                    Area Prices ({priceBoard.summary.district_count})
                  </span>
                  <span className="price-board-toggle-label-short">Prices</span>
                </button>
              )}
            {hasSuccessfulSearch && !(resultsError && results.length === 0) && (
              <span className="results-count">{meta.total} result(s)</span>
            )}
          </div>
        </div>

        {priceBoard &&
          priceBoardOpen &&
          (priceBoard.summary.active_sell_offers > 0 ||
            priceBoard.summary.active_buy_requests > 0) && (
            <MarketPriceBoard
              board={priceBoard}
              onSelectDistrict={(dsIds) => applyImmediateFilters({ dsIds })}
              onSelectProduct={(productId) =>
                applyImmediateFilters({ product: productId, selectedVarieties: [] })
              }
              onSelectPool={(productId, dsId) =>
                applyImmediateFilters({
                  product: productId,
                  selectedVarieties: [],
                  dsIds: [dsId],
                  listingMode: 'buy',
                })
              }
            />
          )}

        {loading && results.length === 0 && !resultsError && (
          <div className="marketplace-loading-state">
            <div className="loading-status-bar" role="status" aria-live="polite">
              <LoaderCircle className="spin" size={16} aria-hidden="true" />
              <span>Loading {loadingResultsTitle}...</span>
            </div>
            <div className="marketplace-skeleton-grid" aria-hidden="true">
              {[0, 1, 2, 3].map((slot) => (
                <div className="skeleton-card" key={slot}>
                  <div className="skeleton-row">
                    <div className="skeleton-line skeleton-shimmer w-60 h-lg" />
                    <div className="skeleton-pill skeleton-shimmer" />
                  </div>
                  <div className="skeleton-line skeleton-shimmer w-40" />
                  <div className="skeleton-facts">
                    <div className="skeleton-line skeleton-shimmer w-80" />
                    <div className="skeleton-line skeleton-shimmer w-70" />
                    <div className="skeleton-line skeleton-shimmer w-55" />
                    <div className="skeleton-line skeleton-shimmer w-85" />
                  </div>
                  <div className="skeleton-footer">
                    <div className="skeleton-line skeleton-shimmer w-35" />
                    <div className="skeleton-btn skeleton-shimmer" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {loading && results.length > 0 && !resultsError && (
          <div className="marketplace-refresh-status" role="status" aria-live="polite">
            <LoaderCircle className="spin" size={18} aria-hidden="true" />
            <span>Loading {loadingResultsTitle}...</span>
          </div>
        )}

        {resultsError && failedSearch && (
          <div ref={resultsErrorRef} className="marketplace-results-error">
            <WorkspaceNotice
              title={`${failedResultsTitle} couldn't be loaded`}
              message={
                results.length > 0
                  ? `${resultsError.replace(/[.!?]+$/, '')}. Your previous results are still available.`
                  : resultsError
              }
              actionAriaLabel={`Retry loading ${failedResultsTitle}`}
              busy={loading}
              onAction={retryFailedSearch}
            />
          </div>
        )}

        {hasSuccessfulSearch && !loading && results.length === 0 && !resultsError && (
          <div className={`empty-state-card${showLaunchHub ? ' is-launch-welcome' : ''}`}>
            <div
              className={`empty-state-icon${
                appliedFilters.listingMode !== 'all' ? ` tone-${appliedFilters.listingMode}` : ''
              }`}
              aria-hidden="true"
            >
              {modeEmptyState && EmptyActionIcon ? (
                <EmptyActionIcon size={26} strokeWidth={1.75} />
              ) : hasAppliedSearchFilters ? (
                <SlidersHorizontal size={24} strokeWidth={1.75} />
              ) : (
                <Store size={26} strokeWidth={1.75} />
              )}
            </div>
            <h3>
              {modeEmptyState?.title ??
                (hasAppliedSearchFilters ? 'No listings found' : 'No listings yet')}
            </h3>
            <p>
              {modeEmptyState?.description ??
                (hasAppliedSearchFilters
                  ? 'No listings match these filters yet. Try a broader search.'
                  : "FreshTrade is ready for Sri Lanka's first direct farm-to-buyer trades. Pick a role below or explore the produce catalog to get started.")}
            </p>
            {modeEmptyState && EmptyActionIcon ? (
              <div className="marketplace-empty-actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => onCreateIntent(modeEmptyState.intent)}
                >
                  <EmptyActionIcon size={18} aria-hidden="true" />
                  {modeEmptyState.actionLabel}
                </button>
                <button type="button" className="btn btn-secondary" onClick={clearAllFilters}>
                  Clear filters
                </button>
              </div>
            ) : (
              hasAppliedSearchFilters && (
                <button type="button" className="btn btn-secondary" onClick={clearAllFilters}>
                  Clear filters
                </button>
              )
            )}
          </div>
        )}

        {showLaunchHub && (
          <div className="marketplace-launch-hub" aria-label="Get started with FreshTrade">
            <div className="launch-role-grid">
              <article className="launch-role-card tone-sell">
                <div className="launch-role-icon" aria-hidden="true">
                  <Wheat size={20} strokeWidth={1.9} />
                </div>
                <span className="launch-role-eyebrow">For Farmers &amp; Producers</span>
                <h4>Sell Harvest Direct</h4>
                <p>List fresh produce, set your price, and pick delivery DS divisions.</p>
                <button
                  type="button"
                  className="launch-role-btn"
                  onClick={() => onCreateIntent('create_offer')}
                >
                  <span>Publish an offer</span>
                  <ArrowRight size={16} aria-hidden="true" />
                </button>
              </article>

              <article className="launch-role-card tone-buy">
                <div className="launch-role-icon" aria-hidden="true">
                  <ShoppingBasket size={20} strokeWidth={1.9} />
                </div>
                <span className="launch-role-eyebrow">For Wholesalers &amp; Buyers</span>
                <h4>Source Fresh Produce</h4>
                <p>Post quantities, budget, and collection areas to match sellers.</p>
                <button
                  type="button"
                  className="launch-role-btn"
                  onClick={() => onCreateIntent('create_request')}
                >
                  <span>Post a buying need</span>
                  <ArrowRight size={16} aria-hidden="true" />
                </button>
              </article>

              <article className="launch-role-card tone-transport">
                <div className="launch-role-icon" aria-hidden="true">
                  <Truck size={20} strokeWidth={1.9} />
                </div>
                <span className="launch-role-eyebrow">For Lorry &amp; Van Operators</span>
                <h4>Move Goods Islandwide</h4>
                <p>Share pickup, drop-off, and via routes on your schedule.</p>
                <button
                  type="button"
                  className="launch-role-btn"
                  onClick={() => onCreateIntent('create_service')}
                >
                  <span>List a delivery route</span>
                  <ArrowRight size={16} aria-hidden="true" />
                </button>
              </article>
            </div>

            {catalogCategories.length > 0 && (
              <div className="launch-catalog-section">
                <div className="launch-catalog-header">
                  <h4>Sri Lanka Produce Catalog</h4>
                  <span className="launch-catalog-total">
                    {products.length} products &amp; varieties
                  </span>
                </div>
                <div className="launch-catalog-grid">
                  {catalogCategories.map((category) => {
                    const CategoryIcon = category.icon;
                    const remaining = category.totalCount - category.sampleProducts.length;
                    return (
                      <div className={`launch-catalog-card cat-${category.key}`} key={category.key}>
                        <div className="launch-catalog-card-head">
                          <span className="launch-catalog-icon" aria-hidden="true">
                            <CategoryIcon size={18} strokeWidth={1.9} />
                          </span>
                          <h5>{category.label}</h5>
                          <span className="launch-catalog-count">{category.totalCount} items</span>
                        </div>
                        <div className="launch-catalog-chips">
                          {category.sampleProducts.map((item) => (
                            <button
                              key={item.id}
                              type="button"
                              className="launch-catalog-chip"
                              disabled={loading}
                              onClick={() =>
                                applyImmediateFilters({ product: item.id, selectedVarieties: [] })
                              }
                            >
                              {item.name_en}
                            </button>
                          ))}
                          {remaining > 0 && (
                            <span className="launch-catalog-more">+{remaining} more</span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="launch-how-section" aria-label="How FreshTrade Exchange works">
              <div className="launch-catalog-header">
                <h4>How FreshTrade Exchange Works</h4>
                <span className="launch-catalog-total">No hoarding · Transparent pricing</span>
              </div>
              <div className="launch-how-grid">
                <article className="launch-how-card">
                  <span className="launch-how-num" aria-hidden="true">
                    1
                  </span>
                  <div className="launch-how-copy">
                    <h5>Live Area Prices</h5>
                    <p>
                      Compare farm-gate asks and buyer bids across Sri Lanka before agreeing on a
                      rate.
                    </p>
                  </div>
                </article>
                <article className="launch-how-card">
                  <span className="launch-how-num" aria-hidden="true">
                    2
                  </span>
                  <div className="launch-how-copy">
                    <h5>3-Way Match &amp; Confirm</h5>
                    <p>
                      Sellers, buyers, and transporters confirm quantity, price, and fee split
                      together.
                    </p>
                  </div>
                </article>
                <article className="launch-how-card">
                  <span className="launch-how-num" aria-hidden="true">
                    <ShieldCheck size={15} aria-hidden="true" />
                  </span>
                  <div className="launch-how-copy">
                    <h5>Verified Pickup &amp; Fair Pay</h5>
                    <p>
                      Role-scoped 4-digit codes verify pickup and delivery handoff for every trade.
                    </p>
                  </div>
                </article>
              </div>
            </div>

            <div className="launch-coverage-strip" aria-label="FreshTrade islandwide coverage">
              <div className="launch-coverage-item">
                <span className="launch-coverage-value">332</span>
                <span className="launch-coverage-label">DS Divisions covered</span>
              </div>
              <div className="launch-coverage-item">
                <span className="launch-coverage-value">25</span>
                <span className="launch-coverage-label">Districts · 9 Provinces</span>
              </div>
              <div className="launch-coverage-item">
                <span className="launch-coverage-value">0%</span>
                <span className="launch-coverage-label">Commission · Direct Deals</span>
              </div>
            </div>
          </div>
        )}

        {results.length > 0 && (
          <div className="marketplace-list">
            {results.map((listing) => (
              <MarketplaceListingCard
                key={listing.id}
                listing={listing}
                isOwned={!!user && listing.owner.id === user.id}
                onReveal={handleReveal}
                onManage={onManageListing}
              />
            ))}
          </div>
        )}

        {totalPages > 1 && (
          <nav className="pagination-bar" aria-label="Marketplace result pages">
            <button
              type="button"
              className="btn btn-secondary pagination-btn"
              disabled={loading || page <= 1}
              aria-label={
                page > 1
                  ? `Go to previous results page, page ${page - 1}`
                  : 'Go to previous results page'
              }
              onClick={() =>
                void fetchListings(page - 1, appliedFiltersRef.current, {
                  focusOnSuccess: true,
                  scrollOnSuccess: true,
                  surface: 'results',
                })
              }
            >
              <ChevronLeft size={17} aria-hidden="true" />
              <span>Previous</span>
            </button>
            <span className="pagination-info" aria-live="polite" aria-atomic="true">
              Page {meta.page} of {totalPages}
            </span>
            <button
              type="button"
              className="btn btn-secondary pagination-btn"
              disabled={loading || !meta.has_next}
              aria-label={
                meta.has_next
                  ? `Go to next results page, page ${page + 1}`
                  : 'Go to next results page'
              }
              onClick={() =>
                void fetchListings(page + 1, appliedFiltersRef.current, {
                  focusOnSuccess: true,
                  scrollOnSuccess: true,
                  surface: 'results',
                })
              }
            >
              <span>Next</span>
              <ChevronRight size={17} aria-hidden="true" />
            </button>
          </nav>
        )}
      </section>

      {contactTarget && (
        <ContactDialog
          authConfig={authConfig}
          contact={contact}
          error={contactError}
          fallbackFocusRef={resultsHeadingRef}
          googleHref={`/api/auth/google/start?redirect_to=${encodeURIComponent(
            buildContactReturnPath(
              contactTarget.mode,
              contactTarget.listingId,
              window.location.href
            )
          )}`}
          loading={authLoading || contactLoading}
          onClose={closeContactDialog}
          onDevLogin={() => void handleDevLoginForReveal()}
          onRetry={() =>
            user ? void revealContactTarget(contactTarget) : void handleDevLoginForReveal()
          }
          returnFocusRef={contactReturnFocusRef}
          signedIn={!!user}
          target={contactTarget}
        />
      )}
    </div>
  );
}
