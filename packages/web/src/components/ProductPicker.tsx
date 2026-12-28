import {
  forwardRef,
  useState,
  useEffect,
  useCallback,
  useMemo,
  useImperativeHandle,
  useId,
  useRef,
} from 'react';
import { createPortal } from 'react-dom';
import {
  Apple,
  ArrowLeft,
  Carrot,
  Check,
  ChevronDown,
  ChevronRight,
  Flame,
  Package,
  Search,
  Sprout,
  Wheat,
  X,
  type LucideIcon,
} from 'lucide-react';
import type { Product } from '../types';
import * as api from '../api';

const CATEGORY_LABELS: Record<string, { label: string; icon: LucideIcon }> = {
  fruits: { label: 'Fruits', icon: Apple },
  vegetables: { label: 'Vegetables', icon: Carrot },
  spices: { label: 'Spices', icon: Flame },
  grains: { label: 'Grains', icon: Wheat },
};

const CATEGORY_ORDER = ['fruits', 'vegetables', 'spices', 'grains'];

type Props = {
  ariaDescribedBy?: string;
  ariaInvalid?: boolean;
  value: string | null;
  onChange: (productId: string | null) => void;
  disabled?: boolean;
  mode?: 'leaf' | 'any';
  products?: Product[];
  productsLoading?: boolean;
  triggerAriaLabel?: string;
  triggerId?: string;
  variant?: 'default' | 'search';
};

export type ProductPickerHandle = {
  openSearch: () => void;
};

function productDisplayName(product: Product): string {
  const si = product.name_si;
  const ta = product.name_ta;
  const localNames = [si, ta].filter(Boolean).join(' / ');
  return `${product.name_en}${localNames ? ` (${localNames})` : ''}`;
}

function matchesSearch(product: Product, query: string): boolean {
  const q = query.trim().toLocaleLowerCase();
  if (!q) return true;
  return [product.name_en, product.name_si, product.name_ta, ...(product.aliases ?? [])].some(
    (name) => name?.toLocaleLowerCase().includes(q)
  );
}

function searchRank(product: Product, query: string): number {
  const q = query.trim().toLocaleLowerCase();
  const englishName = product.name_en.toLocaleLowerCase();
  if (englishName === q) return 0;
  if (englishName.startsWith(q)) return 1;
  if (englishName.includes(q)) return 2;
  return 3;
}

const ProductPicker = forwardRef<ProductPickerHandle, Props>(function ProductPicker(
  {
    ariaDescribedBy,
    ariaInvalid,
    value,
    onChange,
    disabled,
    mode = 'leaf',
    products: providedProducts,
    productsLoading = false,
    triggerAriaLabel,
    triggerId,
    variant = 'default',
  },
  ref
) {
  const [open, setOpen] = useState(false);
  const [internalProducts, setInternalProducts] = useState<Product[]>([]);
  const [internalLoading, setInternalLoading] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [navStack, setNavStack] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const overlayRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const titleId = `${useId()}-title`;
  const products = providedProducts ?? internalProducts;
  const loading = providedProducts === undefined ? internalLoading : productsLoading;

  const loadProducts = useCallback(async () => {
    if (providedProducts !== undefined) return;
    setInternalLoading(true);
    try {
      const res = await api.listProducts();
      setInternalProducts(res.data);
    } catch {
      setInternalProducts([]);
    } finally {
      setInternalLoading(false);
    }
  }, [providedProducts]);

  useEffect(() => {
    if (open) loadProducts();
  }, [open, loadProducts]);

  const closePicker = useCallback(() => {
    setOpen(false);
    window.setTimeout(() => returnFocusRef.current?.focus(), 0);
  }, []);

  const openPicker = useCallback(() => {
    if (disabled) return;
    returnFocusRef.current = document.activeElement as HTMLElement | null;
    setSelectedCategory(null);
    setNavStack([]);
    setSearch('');
    setOpen(true);
  }, [disabled]);

  useImperativeHandle(ref, () => ({ openSearch: openPicker }), [openPicker]);

  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    const isolatedSiblings = Array.from(document.body.children)
      .filter((element) => element !== overlayRef.current)
      .map((element) => ({
        element,
        hadInert: element.hasAttribute('inert'),
        previousAriaHidden: element.getAttribute('aria-hidden'),
      }));

    document.body.style.overflow = 'hidden';
    isolatedSiblings.forEach(({ element }) => {
      element.setAttribute('inert', '');
      element.setAttribute('aria-hidden', 'true');
    });

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        closePicker();
        return;
      }
      if (event.key !== 'Tab') return;

      const focusable = Array.from(
        panelRef.current?.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), [href], [tabindex]:not([tabindex="-1"])'
        ) ?? []
      ).filter((element) => element.offsetParent !== null || element === document.activeElement);
      if (focusable.length === 0) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleKeyDown);
      isolatedSiblings.forEach(({ element, hadInert, previousAriaHidden }) => {
        if (!hadInert) element.removeAttribute('inert');
        if (previousAriaHidden === null) element.removeAttribute('aria-hidden');
        else element.setAttribute('aria-hidden', previousAriaHidden);
      });
    };
  }, [closePicker, open]);

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === value) ?? null,
    [products, value]
  );

  // Build maps for efficient lookups
  const childrenMap = useMemo(() => {
    const map = new Map<string, Product[]>();
    for (const product of products) {
      if (product.parent_id) {
        if (!map.has(product.parent_id)) map.set(product.parent_id, []);
        map.get(product.parent_id)!.push(product);
      }
    }
    for (const [, list] of map) {
      list.sort((a, b) => a.name_en.localeCompare(b.name_en));
    }
    return map;
  }, [products]);

  const hasChildren = useCallback((productId: string) => childrenMap.has(productId), [childrenMap]);

  const categories = useMemo(() => {
    const map = new Map<string, Product[]>();
    for (const product of products) {
      // Top-level items (no parent) are either categories themselves or direct category members
      if (product.parent_id !== null) continue;
      const cat = product.category ?? 'other';
      if (!map.has(cat)) map.set(cat, []);
      map.get(cat)!.push(product);
    }
    for (const [, list] of map) {
      list.sort((a, b) => a.name_en.localeCompare(b.name_en));
    }
    return map;
  }, [products]);

  // Current items to display: either category root items or children of the current nav item
  const currentItems = useMemo(() => {
    if (!selectedCategory) return [];

    let items: Product[];
    if (navStack.length === 0) {
      // Show top-level products in this category
      items = categories.get(selectedCategory) ?? [];
    } else {
      const currentParentId = navStack[navStack.length - 1];
      items = childrenMap.get(currentParentId) ?? [];
    }

    return search.trim() ? items.filter((product) => matchesSearch(product, search)) : items;
  }, [categories, childrenMap, selectedCategory, navStack, search]);

  const globalSearchItems = useMemo(() => {
    if (!search.trim()) return [];
    return products
      .filter((product) => matchesSearch(product, search))
      .sort(
        (a, b) =>
          searchRank(a, search) - searchRank(b, search) || a.name_en.localeCompare(b.name_en)
      );
  }, [products, search]);

  const categoryKeys = useMemo(
    () => [
      ...CATEGORY_ORDER.filter((category) => categories.has(category)),
      ...Array.from(categories.keys())
        .filter((category) => !CATEGORY_ORDER.includes(category))
        .sort(),
    ],
    [categories]
  );

  function handleSelect(productId: string) {
    if (disabled) return;
    onChange(productId);
    closePicker();
  }

  function handleClear() {
    if (disabled) return;
    onChange(null);
  }

  function handleCategoryClick(cat: string) {
    setSelectedCategory(cat);
    setNavStack([]);
    setSearch('');
  }

  function handleProductClick(product: Product) {
    if (hasChildren(product.id)) {
      // Navigate deeper
      if (!selectedCategory) setSelectedCategory(product.category ?? 'other');
      setNavStack((prev) => [...prev, product.id]);
      setSearch('');
    } else {
      // Select this product
      handleSelect(product.id);
    }
  }

  function getTitle() {
    if (navStack.length > 0) {
      const currentParent = products.find((p) => p.id === navStack[navStack.length - 1]);
      return currentParent ? `${currentParent.name_en} — Select` : 'Select';
    }
    if (selectedCategory) {
      return CATEGORY_LABELS[selectedCategory]?.label ?? selectedCategory;
    }
    return 'Find a product';
  }

  function getSubtitle() {
    if (navStack.length > 0) {
      const catLabel = selectedCategory
        ? (CATEGORY_LABELS[selectedCategory]?.label ?? selectedCategory)
        : 'Categories';
      const parentName = products.find((p) => p.id === navStack[navStack.length - 1])?.name_en;
      return parentName
        ? `${catLabel} › ${parentName} · Choose variety`
        : 'Choose a specific variety';
    }
    if (selectedCategory) {
      const catLabel = CATEGORY_LABELS[selectedCategory]?.label ?? selectedCategory;
      return `Categories › ${catLabel}`;
    }
    return 'Search in English, Sinhala, or Tamil';
  }

  function handleBack() {
    if (navStack.length > 0) {
      setNavStack((prev) => prev.slice(0, -1));
      setSearch('');
    } else if (selectedCategory) {
      setSelectedCategory(null);
      setSearch('');
    } else {
      closePicker();
    }
  }

  function renderProductTile(product: Product) {
    const isNavigable = hasChildren(product.id);
    const isSelected = value === product.id;
    const childCount = childrenMap.get(product.id)?.length ?? 0;
    const selectsAllVarieties = isNavigable && mode === 'any';

    return (
      <button
        key={product.id}
        type="button"
        className={`product-tile ${isSelected ? 'selected' : ''} ${
          isNavigable ? 'has-children' : ''
        }`}
        onClick={() =>
          isNavigable && mode === 'leaf' ? handleProductClick(product) : handleSelect(product.id)
        }
        aria-pressed={isNavigable && mode === 'leaf' ? undefined : isSelected}
      >
        <span className="product-tile-copy">
          <span className="product-tile-name">{product.name_en}</span>
          {(product.name_si || product.name_ta) && (
            <span className="product-tile-local">
              {[product.name_si, product.name_ta].filter(Boolean).join(' / ')}
            </span>
          )}
          <span className="product-tile-unit">
            {selectsAllVarieties
              ? `All varieties · ${childCount} options`
              : isNavigable
                ? `${childCount} varieties`
                : product.default_unit}
          </span>
        </span>
        {isSelected ? (
          <Check className="product-tile-check" size={18} strokeWidth={2.5} aria-hidden="true" />
        ) : isNavigable && mode === 'leaf' ? (
          <ChevronRight className="product-tile-chevron" size={18} aria-hidden="true" />
        ) : null}
      </button>
    );
  }

  return (
    <div
      className={`product-picker-component ${variant === 'search' ? 'hero-product-picker' : ''}`}
    >
      <div className={`product-picker-trigger-wrap ${selectedProduct ? 'has-value' : ''}`}>
        <button
          id={triggerId}
          type="button"
          className={
            variant === 'search'
              ? `hero-search-bar ${selectedProduct ? 'has-selection' : ''}`
              : 'product-picker-trigger'
          }
          onClick={openPicker}
          disabled={disabled}
          aria-label={triggerAriaLabel ?? (triggerId ? undefined : 'Select product')}
          aria-invalid={ariaInvalid}
          aria-describedby={ariaDescribedBy}
          data-testid="product-picker-trigger"
        >
          {variant === 'search' ? (
            <>
              <Search className="hero-search-icon" size={21} aria-hidden="true" />
              <span className="hero-search-placeholder">
                {selectedProduct ? selectedProduct.name_en : 'Search products, varieties…'}
              </span>
              {selectedProduct && <span className="hero-search-change">Change</span>}
            </>
          ) : (
            <>
              <Sprout className="trigger-icon" size={20} aria-hidden="true" />
              <span className="trigger-text">
                {selectedProduct ? productDisplayName(selectedProduct) : 'Select Product...'}
              </span>
              <ChevronDown className="trigger-chevron" size={16} aria-hidden="true" />
            </>
          )}
        </button>
        {variant === 'default' && selectedProduct && !disabled && (
          <button
            type="button"
            className="product-picker-clear"
            onClick={(e) => {
              e.stopPropagation();
              handleClear();
            }}
            aria-label="Clear product selection"
          >
            <X size={16} aria-hidden="true" />
          </button>
        )}
      </div>

      {open &&
        createPortal(
          <div
            ref={overlayRef}
            className="product-picker-overlay"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) closePicker();
            }}
          >
            <div
              ref={panelRef}
              className="product-picker-panel animate-fade-in"
              role="dialog"
              aria-modal="true"
              aria-labelledby={titleId}
            >
              <div className="sheet-grab-handle" aria-hidden="true" />
              <div className="product-picker-header">
                <div className="product-picker-header-main">
                  {(selectedCategory || navStack.length > 0) && (
                    <button
                      type="button"
                      className="product-picker-back"
                      onClick={handleBack}
                      aria-label="Back"
                    >
                      <ArrowLeft size={20} aria-hidden="true" />
                    </button>
                  )}
                  <div>
                    <h3 id={titleId} className="panel-title">
                      {getTitle()}
                    </h3>
                    <p className="panel-subtitle">{getSubtitle()}</p>
                  </div>
                </div>
                <button
                  type="button"
                  className="product-picker-close"
                  onClick={closePicker}
                  aria-label="Close product search"
                >
                  <X size={22} aria-hidden="true" />
                </button>
              </div>

              <div className="product-picker-search-wrap">
                <Search className="product-picker-search-icon" size={19} aria-hidden="true" />
                <input
                  type="search"
                  placeholder={
                    selectedCategory
                      ? navStack.length > 0
                        ? 'Search varieties...'
                        : `Search ${CATEGORY_LABELS[selectedCategory]?.label ?? selectedCategory}...`
                      : 'Search products and varieties...'
                  }
                  aria-label="Search products"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  className="product-picker-search"
                  autoFocus
                />
                {search && (
                  <button
                    type="button"
                    className="product-picker-search-clear"
                    onClick={() => setSearch('')}
                    aria-label="Clear product search"
                  >
                    <X size={17} aria-hidden="true" />
                  </button>
                )}
              </div>

              {/* Category Grid (step 1) */}
              {!selectedCategory && !search.trim() && (
                <div className="category-grid">
                  {loading ? (
                    <p className="status-text">Loading products...</p>
                  ) : (
                    categoryKeys.map((cat) => {
                      const info = CATEGORY_LABELS[cat];
                      const count = categories.get(cat)?.length ?? 0;
                      const CategoryIcon = info?.icon ?? Package;
                      return (
                        <button
                          key={cat}
                          type="button"
                          className={`category-tile category-tile-${cat}`}
                          onClick={() => handleCategoryClick(cat)}
                        >
                          <span className="category-icon">
                            <CategoryIcon size={26} aria-hidden="true" />
                          </span>
                          <span className="category-label">{info?.label ?? cat}</span>
                          <span className="category-count">
                            {count} {count === 1 ? 'item' : 'items'}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              )}

              {!selectedCategory && search.trim() && (
                <>
                  <div className="product-picker-results-summary" aria-live="polite">
                    {globalSearchItems.length}{' '}
                    {globalSearchItems.length === 1 ? 'match' : 'matches'}
                  </div>
                  <div className="product-grid product-grid-search-results">
                    {loading ? (
                      <p className="status-text">Loading products...</p>
                    ) : globalSearchItems.length === 0 ? (
                      <div className="product-picker-empty">
                        <Search size={24} aria-hidden="true" />
                        <p>No products match “{search.trim()}”</p>
                        <span>Try another English, Sinhala, or Tamil name.</span>
                      </div>
                    ) : (
                      globalSearchItems.map(renderProductTile)
                    )}
                  </div>
                </>
              )}

              {/* Product / Variety List (step 2+) */}
              {selectedCategory && (
                <div className="product-grid">
                  {currentItems.length === 0 ? (
                    <p className="status-text">
                      {navStack.length > 0 ? 'No varieties found' : 'No products found'}
                    </p>
                  ) : (
                    currentItems.map(renderProductTile)
                  )}
                </div>
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
});

export default ProductPicker;
