import { useState, useEffect, useCallback, useRef } from 'react';
import { Calendar, MapPin, Plus, RefreshCw, Trash2, Truck, Wheat } from 'lucide-react';
import type { SellOffer, Product, SellerMatchResult, TradeDeal } from '../types';
import * as api from '../api';
import { useAuth } from '../auth-context';
import DsSelector from './DsSelector';
import MatchCard from './MatchCard';
import ProductPicker from './ProductPicker';
import FormModal from './FormModal';
import FormErrorSummary, { type FormErrorTarget } from './FormErrorSummary';
import ConfirmActionDialog from './ConfirmActionDialog';
import ContactReadinessNotice, { type ContactReadinessControls } from './ContactReadinessNotice';
import WorkspaceNotice from './WorkspaceNotice';
import RenewListingDialog from './RenewListingDialog';
import DateRange from './DateRange';
import ProposeDealModal from './ProposeDealModal';
import TradeDealsSection from './TradeDealsSection';
import { pluralize, resolveAreaSummary, resolveDsName } from '../display';
import { getColomboDate, getEffectiveListingStatus } from '../listing-status';

const SELLER_ERROR_TARGETS: readonly FormErrorTarget[] = [
  { field: 'general' },
  { field: 'product_id', targetId: 'seller-product' },
  { field: 'quantity_unit', targetId: 'seller-product' },
  { field: 'quantity_available', targetId: 'seller-qty' },
  { field: 'min_price_lkr_cents', targetId: 'seller-price' },
  { field: 'available_from', targetId: 'seller-from' },
  { field: 'available_to', targetId: 'seller-to' },
  { field: 'origin_ds_id', targetId: 'seller-location' },
  { field: 'delivery_ds_ids', targetId: 'seller-location' },
  { field: 'notes', targetId: 'seller-notes' },
];

type SellerDashboardProps = {
  openCreateForm?: boolean;
  onCreateFormOpened?: () => void;
  openEditId?: string | null;
  onEditFormOpened?: () => void;
  contactReadiness?: ContactReadinessControls;
  dsNameMap?: Record<string, string>;
};

type PendingSellerAction = 'edit' | 'matches' | 'pause' | 'resume';

type SellerCardNotice = {
  id: string;
  message: string;
  title: string;
  tone: 'error' | 'success';
};

function createEmptySellerForm(): Record<string, unknown> {
  return {
    product_id: '',
    title: '',
    quantity_available: '',
    quantity_unit: 'piece',
    min_price_lkr_cents: '',
    available_from: '',
    available_to: '',
    origin_ds_id: null,
    delivery_ds_ids: [],
    notes: '',
    status: 'published',
  };
}

export default function SellerDashboard({
  openCreateForm = false,
  onCreateFormOpened,
  openEditId = null,
  onEditFormOpened,
  contactReadiness,
  dsNameMap = {},
}: SellerDashboardProps) {
  const { user } = useAuth();
  const [offers, setOffers] = useState<SellOffer[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [products, setProducts] = useState<Product[]>([]);
  const [matchesMap, setMatchesMap] = useState<Record<string, SellerMatchResult[]>>({});
  const [expandedMatches, setExpandedMatches] = useState<Set<string>>(new Set());
  const [deleteTarget, setDeleteTarget] = useState<SellOffer | null>(null);
  const [renewTarget, setRenewTarget] = useState<SellOffer | null>(null);
  const [actionMessage, setActionMessage] = useState('');
  const [loadError, setLoadError] = useState(false);
  const [pendingAction, setPendingAction] = useState<{
    action: PendingSellerAction;
    id: string;
  } | null>(null);
  const [cardNotice, setCardNotice] = useState<SellerCardNotice | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'paused' | 'expired'>(
    'all'
  );
  const pageTitleRef = useRef<HTMLHeadingElement>(null);
  const formReturnFocusRef = useRef<HTMLElement | null>(null);
  const deleteTriggerRef = useRef<HTMLButtonElement | null>(null);
  const renewTriggerRef = useRef<HTMLButtonElement | null>(null);
  const matchesGenerationRef = useRef(0);

  const [form, setForm] = useState<Record<string, unknown>>(createEmptySellerForm);
  const initialFormRef = useRef<Record<string, unknown>>(form);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [validationAttempt, setValidationAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const lastOpenEditIdRef = useRef<string | null>(null);
  const [deals, setDeals] = useState<TradeDeal[]>([]);
  const [dealTarget, setDealTarget] = useState<{
    offer: SellOffer;
    match: SellerMatchResult;
  } | null>(null);

  const loadDeals = useCallback(async () => {
    try {
      const res = await api.listDeals('seller');
      setDeals(res.data);
    } catch {
      // Deal inbox stays quiet if unavailable or unmocked in isolated tests.
    }
  }, []);

  useEffect(() => {
    if (!user) {
      setDeals([]);
      return;
    }
    void loadDeals();
  }, [user, loadDeals]);

  const loadOffers = useCallback(async () => {
    const generation = ++matchesGenerationRef.current;
    setLoading(true);
    try {
      const res = await api.listSellerOffers();
      setOffers(res.data);
      setMatchesMap((current) => {
        const activeIds = new Set(res.data.map((offer) => offer.id));
        return Object.fromEntries(Object.entries(current).filter(([id]) => activeIds.has(id)));
      });
      setLoadError(false);
      setLoading(false);

      void Promise.allSettled(
        res.data
          .filter(
            (offer) => getEffectiveListingStatus(offer.status, offer.available_to) === 'published'
          )
          .map(async (offer) => {
            try {
              const matchResponse = await api.getSellerOfferMatches(offer.id);
              if (matchesGenerationRef.current === generation) {
                setMatchesMap((current) => ({ ...current, [offer.id]: matchResponse.data }));
              }
            } catch {
              // A failed count stays unknown and is retried when the user opens matches.
            }
          })
      );
      return true;
    } catch {
      setLoadError(true);
      setLoading(false);
      return false;
    }
  }, []);

  async function retryOffers() {
    if (await loadOffers()) {
      window.setTimeout(() => pageTitleRef.current?.focus(), 0);
    }
  }

  const loadProducts = useCallback(async () => {
    try {
      const res = await api.listProducts();
      setProducts(res.data);
    } catch {
      setProducts([]);
    }
  }, []);

  useEffect(() => {
    if (!user) {
      matchesGenerationRef.current += 1;
      setOffers([]);
      setMatchesMap({});
      setExpandedMatches(new Set());
      setLoadError(false);
      setPendingAction(null);
      setCardNotice(null);
      setRenewTarget(null);
      return;
    }
    void loadOffers();
    void loadProducts();
  }, [loadOffers, loadProducts, user]);

  const resetForm = useCallback(() => {
    const emptyForm = createEmptySellerForm();
    initialFormRef.current = emptyForm;
    setEditingId(null);
    setErrors({});
    setValidationAttempt(0);
    setForm(emptyForm);
  }, []);

  useEffect(() => {
    if (!openCreateForm) return;
    formReturnFocusRef.current = pageTitleRef.current;
    resetForm();
    setShowForm(true);
    onCreateFormOpened?.();
  }, [onCreateFormOpened, openCreateForm, resetForm]);

  useEffect(() => {
    if (!openEditId) {
      lastOpenEditIdRef.current = null;
      return;
    }
    if (lastOpenEditIdRef.current === openEditId) return;
    lastOpenEditIdRef.current = openEditId;
    formReturnFocusRef.current = pageTitleRef.current;
    void handleEdit(openEditId);
    onEditFormOpened?.();
  }, [openEditId, onEditFormOpened]);

  function closeForm() {
    setShowForm(false);
    resetForm();
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrors({});
    setSaving(true);
    try {
      const body = {
        ...form,
        quantity_available: Number(form.quantity_available) || 0,
        min_price_lkr_cents: Math.round((Number(form.min_price_lkr_cents) || 0) * 100),
      };
      const savedId = editingId;
      const response = savedId
        ? await api.updateSellerOffer(savedId, body)
        : await api.createSellerOffer(body);
      const savedOffer = { ...body, ...response.data } as SellOffer;
      setOffers((current) =>
        savedId
          ? current.map((offer) => (offer.id === savedId ? { ...offer, ...savedOffer } : offer))
          : [savedOffer, ...current]
      );
      if (savedId) {
        matchesGenerationRef.current += 1;
        setMatchesMap((current) => {
          const next = { ...current };
          delete next[savedId];
          return next;
        });
        setExpandedMatches((current) => {
          const next = new Set(current);
          next.delete(savedId);
          return next;
        });
      }
      setActionMessage(savedId ? 'Seller offer updated.' : 'Seller offer published.');
      setCardNotice(null);
      setShowForm(false);
      resetForm();
    } catch (err) {
      if (err instanceof api.ApiClientError && err.body.error?.fields) {
        setErrors(err.body.error.fields);
      } else {
        setErrors({ general: err instanceof Error ? err.message : 'Save failed' });
      }
      setValidationAttempt((attempt) => attempt + 1);
    } finally {
      setSaving(false);
    }
  }

  async function viewMatches(offerId: string) {
    if (expandedMatches.has(offerId)) {
      setExpandedMatches((prev) => {
        const next = new Set(prev);
        next.delete(offerId);
        return next;
      });
      return;
    }

    if (!matchesMap[offerId]) {
      if (pendingAction) return;
      setPendingAction({ action: 'matches', id: offerId });
      setCardNotice(null);
      setActionMessage('');
      try {
        const res = await api.getSellerOfferMatches(offerId);
        setMatchesMap((prev) => ({ ...prev, [offerId]: res.data }));
        setExpandedMatches((prev) => new Set(prev).add(offerId));
      } catch {
        setCardNotice({
          id: offerId,
          title: "Matches couldn't be loaded",
          message: 'No result count was changed. Try opening matches again.',
          tone: 'error',
        });
      } finally {
        setPendingAction(null);
      }
      return;
    }

    setExpandedMatches((prev) => new Set(prev).add(offerId));
  }

  async function handlePause(offerId: string) {
    if (pendingAction) return;
    setPendingAction({ action: 'pause', id: offerId });
    setCardNotice(null);
    setActionMessage('');
    try {
      const response = await api.pauseSellerOffer(offerId);
      setOffers((current) =>
        current.map((offer) => (offer.id === offerId ? response.data : offer))
      );
      matchesGenerationRef.current += 1;
      setMatchesMap((current) => {
        const next = { ...current };
        delete next[offerId];
        return next;
      });
      setExpandedMatches((current) => {
        const next = new Set(current);
        next.delete(offerId);
        return next;
      });
      setCardNotice({
        id: offerId,
        title: 'Offer paused',
        message: 'This offer is no longer shown as active in the marketplace.',
        tone: 'success',
      });
    } catch {
      setCardNotice({
        id: offerId,
        title: "Offer couldn't be paused",
        message: 'The offer is still active. Try again.',
        tone: 'error',
      });
    } finally {
      setPendingAction(null);
    }
  }

  async function handleUnpause(offerId: string) {
    if (pendingAction) return;
    setPendingAction({ action: 'resume', id: offerId });
    setCardNotice(null);
    setActionMessage('');
    try {
      const response = await api.unpauseSellerOffer(offerId);
      setOffers((current) =>
        current.map((offer) => (offer.id === offerId ? response.data : offer))
      );
      matchesGenerationRef.current += 1;
      setMatchesMap((current) => {
        const next = { ...current };
        delete next[offerId];
        return next;
      });
      setExpandedMatches((current) => {
        const next = new Set(current);
        next.delete(offerId);
        return next;
      });
      setCardNotice({
        id: offerId,
        title: 'Offer resumed',
        message: 'This offer is active in the marketplace again.',
        tone: 'success',
      });
    } catch {
      setCardNotice({
        id: offerId,
        title: "Offer couldn't be resumed",
        message: 'The offer is still paused. Try again.',
        tone: 'error',
      });
    } finally {
      setPendingAction(null);
    }
  }

  async function handleEdit(offerId: string) {
    if (pendingAction) return;
    setPendingAction({ action: 'edit', id: offerId });
    setCardNotice(null);
    setActionMessage('');
    try {
      const res = await api.getSellerOffer(offerId);
      const offer = res.data;
      const editForm = {
        product_id: offer.product_id,
        title: offer.title ?? '',
        quantity_available: String(offer.quantity_available ?? ''),
        quantity_unit: offer.quantity_unit ?? 'piece',
        min_price_lkr_cents: String((offer.min_price_lkr_cents ?? 0) / 100),
        available_from: offer.available_from ?? '',
        available_to: offer.available_to ?? '',
        origin_ds_id: offer.origin_ds_id ?? null,
        delivery_ds_ids: offer.delivery_ds_ids ?? [],
        notes: offer.notes ?? '',
        status: offer.status ?? 'published',
      };
      initialFormRef.current = editForm;
      setForm(editForm);
      setEditingId(offerId);
      setShowForm(true);
    } catch {
      setCardNotice({
        id: offerId,
        title: "Offer couldn't be opened",
        message: 'Your offer was not changed. Try again.',
        tone: 'error',
      });
      window.setTimeout(() => formReturnFocusRef.current?.focus(), 0);
    } finally {
      setPendingAction(null);
    }
  }

  async function handleDelete(offerId: string) {
    await api.deleteSellerOffer(offerId);
    setOffers((current) => current.filter((offer) => offer.id !== offerId));
    setMatchesMap((current) => {
      const next = { ...current };
      delete next[offerId];
      return next;
    });
    setExpandedMatches((current) => {
      const next = new Set(current);
      next.delete(offerId);
      return next;
    });
    setActionMessage('Seller offer deleted.');
  }

  async function handleRenewOffer(
    offer: SellOffer,
    dates: { from: string; to: string }
  ): Promise<void> {
    const response = await api.renewSellerOffer(offer.id, {
      available_from: dates.from,
      available_to: dates.to,
    });
    setOffers((current) => current.map((item) => (item.id === offer.id ? response.data : item)));
    matchesGenerationRef.current += 1;
    setMatchesMap((current) => {
      const next = { ...current };
      delete next[offer.id];
      return next;
    });
    setExpandedMatches((current) => {
      const next = new Set(current);
      next.delete(offer.id);
      return next;
    });
    setCardNotice(null);
    setActionMessage('Seller offer renewed.');
  }

  // Dynamic summary metrics calculations
  const today = getColomboDate();
  const statusCounts = offers.reduce(
    (acc, offer) => {
      const effective = getEffectiveListingStatus(offer.status, offer.available_to, today);
      if (effective === 'published' || effective === 'paused' || effective === 'expired') {
        acc[effective] += 1;
      }
      return acc;
    },
    { published: 0, paused: 0, expired: 0 }
  );
  const activeOffersCount = statusCounts.published;
  const presentStatusesCount = [
    statusCounts.published,
    statusCounts.paused,
    statusCounts.expired,
  ].filter((count) => count > 0).length;
  const filteredOffers =
    statusFilter === 'all' || presentStatusesCount <= 1
      ? offers
      : offers.filter(
          (offer) =>
            getEffectiveListingStatus(offer.status, offer.available_to, today) === statusFilter
        );
  const showEmptyState = !loading && !loadError && offers.length === 0;
  const totalMatchesCount = Object.values(matchesMap).reduce((sum, arr) => sum + arr.length, 0);
  const directMatchesCount = Object.values(matchesMap).reduce(
    (sum, arr) => sum + arr.filter((m) => m.report.location.status === 'direct').length,
    0
  );

  const deliveryReachSet = new Set<string>();
  offers.forEach((o) => {
    if (
      getEffectiveListingStatus(o.status, o.available_to, today) === 'published' &&
      o.delivery_ds_ids
    ) {
      o.delivery_ds_ids.forEach((id) => deliveryReachSet.add(id));
    }
  });
  const deliveryReachCount = deliveryReachSet.size;
  const formIsDirty = JSON.stringify(form) !== JSON.stringify(initialFormRef.current);
  const actionsLocked = pendingAction !== null;
  const previewQty = Number(form.quantity_available);
  const previewUnitPrice = Number(form.min_price_lkr_cents);
  const estimatedTotal =
    Number.isFinite(previewQty) &&
    Number.isFinite(previewUnitPrice) &&
    previewQty > 0 &&
    previewUnitPrice > 0
      ? previewQty * previewUnitPrice
      : null;
  const sellerFrom = String(form.available_from ?? '');
  const sellerTo = String(form.available_to ?? '');
  const initialSellerFrom = String(initialFormRef.current.available_from ?? '');
  const initialSellerTo = String(initialFormRef.current.available_to ?? '');
  const sellerFromMin =
    editingId && sellerFrom === initialSellerFrom && initialSellerFrom < today
      ? initialSellerFrom
      : today;
  const sellerToFloor = sellerFrom > today ? sellerFrom : today;
  const sellerToMin =
    editingId && sellerTo === initialSellerTo && initialSellerTo < sellerToFloor
      ? initialSellerTo
      : sellerToFloor;

  function offerDisplayName(offer: SellOffer) {
    const product = products.find((item) => item.id === offer.product_id);
    if (offer.title) return offer.title;
    if (!product) return offer.product_id;
    const localNames = [product.name_si, product.name_ta].filter(Boolean).join(' / ');
    return localNames ? `${product.name_en} (${localNames})` : product.name_en;
  }

  return (
    <div className="dashboard-container">
      {/* Page Title & Actions */}
      <div className="page-header">
        <div>
          <h1 ref={pageTitleRef} className="page-title" tabIndex={-1}>
            Seller Dashboard
          </h1>
          <p className="page-description">Manage offers, delivery areas, and buyer matches.</p>
        </div>
        {!showEmptyState && (
          <button
            type="button"
            className="btn btn-primary"
            onClick={(event) => {
              if (showForm) {
                setShowForm(false);
                resetForm();
              } else {
                formReturnFocusRef.current = event.currentTarget;
                resetForm();
                setShowForm(true);
              }
            }}
          >
            <Plus size={16} strokeWidth={2.5} aria-hidden="true" />
            {showForm ? 'Close form' : 'Create seller offer'}
          </button>
        )}
      </div>

      {contactReadiness && (
        <ContactReadinessNotice
          role="seller"
          publishedCount={activeOffersCount}
          controls={contactReadiness}
          dismissFocusRef={pageTitleRef}
        />
      )}

      {/* Summary Metrics Grid */}
      {offers.length > 0 && (
        <dl className="metrics-grid" data-testid="metric-band" aria-label="Seller activity summary">
          <div className="metric-card">
            <dt className="metric-label">
              <span className="metric-label-full">Active Offers</span>
              <span className="metric-label-short" aria-hidden="true">
                Active
              </span>
            </dt>
            <dd className="metric-value-row">
              <span className="metric-value" id="count-active">
                {activeOffersCount}
              </span>
              <span className="metric-trend metric-trend-success" aria-hidden="true">
                Live
              </span>
            </dd>
          </div>
          <div className="metric-card">
            <dt className="metric-label">
              <span className="metric-label-full">Total Matches</span>
              <span className="metric-label-short" aria-hidden="true">
                Matches
              </span>
            </dt>
            <dd className="metric-value-row">
              <span className="metric-value">{totalMatchesCount}</span>
              <span className="metric-trend metric-trend-accent" aria-hidden="true">
                Potential buyers
              </span>
            </dd>
          </div>
          <div className="metric-card">
            <dt className="metric-label">
              <span className="metric-label-full">Direct Matches</span>
              <span className="metric-label-short" aria-hidden="true">
                Direct
              </span>
            </dt>
            <dd className="metric-value-row">
              <span className="metric-value">{directMatchesCount}</span>
              <span className="metric-trend metric-trend-info" aria-hidden="true">
                No transport needed
              </span>
            </dd>
          </div>
          <div className="metric-card">
            <dt className="metric-label">
              <span className="metric-label-full">Delivery Reach</span>
              <span className="metric-label-short" aria-hidden="true">
                Reach
              </span>
            </dt>
            <dd className="metric-value-row">
              <span className="metric-value">{deliveryReachCount} DS</span>
              <span className="metric-trend metric-trend-primary" aria-hidden="true">
                Divisions
              </span>
            </dd>
          </div>
        </dl>
      )}

      {/* Create Modal Form overlay */}
      {showForm && (
        <FormModal
          title={editingId ? 'Edit Seller Offer' : 'Create Seller Offer'}
          discardDescription={
            editingId
              ? "Your edits to this offer won't be saved. Leave without saving?"
              : 'You entered data for this offer. Leave without saving?'
          }
          isDirty={formIsDirty}
          onClose={closeForm}
          onSubmit={handleSubmit}
          returnFocusRef={formReturnFocusRef}
          fallbackFocusRef={pageTitleRef}
          submitLabel={editingId ? 'Save changes' : 'Publish offer'}
          submitting={saving}
          submittingLabel={editingId ? 'Saving changes...' : 'Publishing offer...'}
        >
          <FormErrorSummary
            errors={errors}
            focusKey={validationAttempt}
            targets={SELLER_ERROR_TARGETS}
          />

          <p className="form-section-heading">Product &amp; pricing</p>

          <div className="form-group">
            <label htmlFor="seller-product">Product</label>
            <ProductPicker
              triggerId="seller-product"
              ariaInvalid={!!errors.product_id}
              ariaDescribedBy={errors.product_id ? 'seller-product-error' : undefined}
              value={String(form.product_id ?? '') || null}
              products={products}
              onChange={(productId) =>
                setForm((f) => ({
                  ...f,
                  product_id: productId ?? '',
                  quantity_unit: products.find((p) => p.id === productId)?.default_unit ?? 'piece',
                }))
              }
              mode="leaf"
            />
            {errors.product_id && (
              <span id="seller-product-error" className="field-error">
                {errors.product_id}
              </span>
            )}
          </div>

          <div className="form-group">
            <label htmlFor="seller-qty">Quantity available</label>
            <div className="quantity-input-wrapper">
              <input
                id="seller-qty"
                type="number"
                min="0"
                inputMode="decimal"
                placeholder="e.g. 100"
                value={String(form.quantity_available ?? '')}
                onChange={(e) => setForm((f) => ({ ...f, quantity_available: e.target.value }))}
                aria-invalid={!!errors.quantity_available}
                aria-describedby={`seller-qty-unit${errors.quantity_available ? ' seller-qty-error' : ''}`}
              />
              <span id="seller-qty-unit" className="quantity-unit-suffix">
                {String(form.quantity_unit ?? 'piece')}
              </span>
            </div>
            {errors.quantity_available && (
              <span id="seller-qty-error" className="field-error">
                {errors.quantity_available}
              </span>
            )}
          </div>

          <div className="form-group">
            <label htmlFor="seller-price">Minimum unit price (Rs.)</label>
            <input
              id="seller-price"
              type="number"
              min="0"
              step="0.01"
              inputMode="decimal"
              placeholder="e.g. 150.00"
              value={String(form.min_price_lkr_cents ?? '')}
              onChange={(e) => setForm((f) => ({ ...f, min_price_lkr_cents: e.target.value }))}
              aria-invalid={!!errors.min_price_lkr_cents}
              aria-describedby={errors.min_price_lkr_cents ? 'seller-price-error' : undefined}
            />
            {estimatedTotal !== null && (
              <span className="form-total-preview" aria-live="polite">
                Estimated total value:{' '}
                <strong>
                  Rs.{' '}
                  {estimatedTotal.toLocaleString('en-LK', {
                    minimumFractionDigits: Number.isInteger(estimatedTotal) ? 0 : 2,
                    maximumFractionDigits: 2,
                  })}
                </strong>
              </span>
            )}
            {errors.min_price_lkr_cents && (
              <span id="seller-price-error" className="field-error">
                {errors.min_price_lkr_cents}
              </span>
            )}
          </div>

          <p className="form-section-heading">Availability &amp; locations</p>

          <div className="form-row-2">
            <div className="form-group">
              <label htmlFor="seller-from">Available from</label>
              <input
                id="seller-from"
                type="date"
                min={sellerFromMin}
                value={String(form.available_from ?? '')}
                onChange={(e) => setForm((f) => ({ ...f, available_from: e.target.value }))}
                aria-invalid={!!errors.available_from}
                aria-describedby={errors.available_from ? 'seller-from-error' : undefined}
              />
              {errors.available_from && (
                <span id="seller-from-error" className="field-error">
                  {errors.available_from}
                </span>
              )}
            </div>

            <div className="form-group">
              <label htmlFor="seller-to">Available to</label>
              <input
                id="seller-to"
                type="date"
                min={sellerToMin}
                value={String(form.available_to ?? '')}
                onChange={(e) => setForm((f) => ({ ...f, available_to: e.target.value }))}
                aria-invalid={!!errors.available_to}
                aria-describedby={errors.available_to ? 'seller-to-error' : undefined}
              />
              {errors.available_to && (
                <span id="seller-to-error" className="field-error">
                  {errors.available_to}
                </span>
              )}
            </div>
          </div>

          <div className="form-group">
            <label>Location Selection</label>
            <DsSelector
              triggerId="seller-location"
              mode="seller_offer"
              ariaInvalid={!!(errors.origin_ds_id || errors.delivery_ds_ids)}
              ariaDescribedBy={
                [
                  errors.origin_ds_id ? 'seller-origin-error' : '',
                  errors.delivery_ds_ids ? 'seller-delivery-error' : '',
                ]
                  .filter(Boolean)
                  .join(' ') || undefined
              }
              value={{
                origin_ds_id: form.origin_ds_id as string | null | undefined,
                delivery_ds_ids: (form.delivery_ds_ids as string[]) ?? [],
              }}
              onChange={(v) =>
                setForm((f) => ({
                  ...f,
                  origin_ds_id: v.origin_ds_id,
                  delivery_ds_ids: v.delivery_ds_ids,
                }))
              }
            />
            {errors.origin_ds_id && (
              <span id="seller-origin-error" className="field-error">
                {errors.origin_ds_id}
              </span>
            )}
            {errors.delivery_ds_ids && (
              <span id="seller-delivery-error" className="field-error">
                {errors.delivery_ds_ids}
              </span>
            )}
          </div>

          <p className="form-section-heading">Additional details</p>

          <div className="form-group">
            <label htmlFor="seller-notes">Notes / Pick-up Instructions</label>
            <textarea
              id="seller-notes"
              rows={3}
              placeholder="Add grade, packaging, or loading details (optional)"
              value={String(form.notes ?? '')}
              onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
              aria-invalid={!!errors.notes}
              aria-describedby={errors.notes ? 'seller-notes-error' : undefined}
            />
            {errors.notes && (
              <span id="seller-notes-error" className="field-error">
                {errors.notes}
              </span>
            )}
          </div>
        </FormModal>
      )}

      {renewTarget && (
        <RenewListingDialog
          kind="offer"
          returnFocusRef={renewTriggerRef}
          fallbackFocusRef={pageTitleRef}
          onClose={() => setRenewTarget(null)}
          onRenew={(dates) => handleRenewOffer(renewTarget, dates)}
        />
      )}

      {deleteTarget && (
        <ConfirmActionDialog
          title="Delete seller offer?"
          description={`${offerDisplayName(deleteTarget)} will be removed from your workspace and the marketplace. You cannot restore it.`}
          confirmLabel="Delete offer"
          confirmingLabel="Deleting offer..."
          fallbackFocusRef={pageTitleRef}
          returnFocusRef={deleteTriggerRef}
          onClose={() => setDeleteTarget(null)}
          onConfirm={() => handleDelete(deleteTarget.id)}
        />
      )}

      {/* Offers Listings Panel */}
      <div className="listings-section">
        <TradeDealsSection
          deals={deals}
          role="seller"
          mode="active"
          onDealUpdated={(updated) => {
            setDeals((current) => current.map((d) => (d.id === updated.id ? updated : d)));
            if (updated.status === 'confirmed') {
              setActionMessage('Trade deal confirmed! Ready for pickup handover.');
            } else if (updated.status === 'picked_up') {
              setActionMessage('Pickup confirmed. Goods are now in transit.');
            } else if (updated.status === 'cancelled') {
              setActionMessage('Trade deal cancelled.');
            }
          }}
        />
        {offers.length > 0 && (
          <div className="card-list-header">
            <div className="card-list-title-group">
              <h2 className="section-title">Your Offers</h2>
              <span className="page-description" id="offers-count-label">
                {offers.length} offer{offers.length === 1 ? '' : 's'} · {activeOffersCount} active
              </span>
            </div>
            {presentStatusesCount > 1 && (
              <div
                className="dashboard-status-filters"
                role="group"
                aria-label="Filter offers by status"
              >
                {(
                  [
                    { key: 'all', label: 'All', count: offers.length },
                    { key: 'published', label: 'Active', count: statusCounts.published },
                    { key: 'paused', label: 'Paused', count: statusCounts.paused },
                    { key: 'expired', label: 'Expired', count: statusCounts.expired },
                  ] as const
                )
                  .filter((item) => item.key === 'all' || item.count > 0)
                  .map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      className={`status-filter-pill ${statusFilter === item.key ? 'active' : ''}`}
                      aria-pressed={statusFilter === item.key}
                      onClick={() => setStatusFilter(item.key)}
                    >
                      {item.label} <span className="status-filter-count">{item.count}</span>
                    </button>
                  ))}
              </div>
            )}
          </div>
        )}

        {actionMessage && (
          <p className="dashboard-action-status" role="status" aria-atomic="true">
            {actionMessage}
          </p>
        )}

        {loadError && (
          <WorkspaceNotice
            title="Offers couldn't be loaded"
            message="Your saved offers were not changed. Check your connection and try again."
            actionAriaLabel="Retry loading offers"
            busy={loading}
            onAction={() => void retryOffers()}
          />
        )}

        {loadError && offers.length === 0 ? null : loading && offers.length === 0 ? (
          <div className="dashboard-loading-state">
            <p className="loading-status-bar" role="status" aria-live="polite">
              Loading offers...
            </p>
            <div className="offers-grid-list" aria-hidden="true">
              {[0, 1].map((slot) => (
                <div className="skeleton-card" key={slot}>
                  <div className="skeleton-row">
                    <div className="skeleton-line skeleton-shimmer w-55 h-lg" />
                    <div className="skeleton-pill skeleton-shimmer" />
                  </div>
                  <div className="skeleton-line skeleton-shimmer w-80" />
                  <div className="skeleton-footer">
                    <div className="skeleton-btn skeleton-shimmer" />
                    <div className="skeleton-btn skeleton-shimmer" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : offers.length === 0 ? (
          <div className="empty-state-card">
            <div className="empty-state-icon tone-sell">
              <Wheat size={28} strokeWidth={1.75} aria-hidden="true" />
            </div>
            <h3>No seller offers yet</h3>
            <p>
              Create a seller offer with your product, price, and delivery areas to start finding
              buyers.
            </p>
            <button
              type="button"
              className="btn btn-primary"
              onClick={(event) => {
                formReturnFocusRef.current = event.currentTarget;
                resetForm();
                setShowForm(true);
              }}
            >
              Create your first offer
            </button>
            <ol className="empty-state-steps" aria-label="How it works">
              <li>
                <span className="empty-state-step-num" aria-hidden="true">
                  1
                </span>
                <span>Pick product, quantity &amp; price</span>
              </li>
              <li>
                <span className="empty-state-step-num" aria-hidden="true">
                  2
                </span>
                <span>Select origin &amp; delivery DS areas</span>
              </li>
              <li>
                <span className="empty-state-step-num" aria-hidden="true">
                  3
                </span>
                <span>Match buyers &amp; share contact directly</span>
              </li>
            </ol>
          </div>
        ) : (
          <div className="offers-grid-list">
            {filteredOffers.map((offer) => {
              const displayProdName = offerDisplayName(offer);
              const cardBusy = pendingAction?.id === offer.id;
              const effectiveStatus = getEffectiveListingStatus(
                offer.status,
                offer.available_to,
                today
              );
              const deliveryIds = offer.delivery_ds_ids ?? [];
              const deliverySummary = resolveAreaSummary(deliveryIds, dsNameMap);

              return (
                <div
                  key={offer.id}
                  className={`card offer-card-item ${effectiveStatus === 'paused' ? 'paused' : ''} ${effectiveStatus === 'expired' ? 'expired' : ''}`.trim()}
                  aria-busy={cardBusy || undefined}
                >
                  <div className="offer-card-main-info">
                    <div className="product-row">
                      <span className="product-name">{displayProdName}</span>
                      <span className={`badge status-badge status-${effectiveStatus}`}>
                        {effectiveStatus === 'published'
                          ? 'Active'
                          : effectiveStatus === 'expired'
                            ? 'Expired'
                            : effectiveStatus}
                      </span>
                    </div>

                    <div className="offer-meta">
                      <span className="meta-item">
                        <MapPin size={14} aria-hidden="true" /> From{' '}
                        <strong>{resolveDsName(offer.origin_ds_id, dsNameMap)}</strong>
                      </span>
                      <span className="meta-item">
                        <Truck size={14} aria-hidden="true" />
                        {deliveryIds.length === 0 ? (
                          'Pickup only'
                        ) : (
                          <>
                            {' '}
                            Delivers to <strong>{deliverySummary.firstName}</strong>
                            {deliverySummary.extraCount > 0
                              ? ` +${pluralize(deliverySummary.extraCount, 'area')}`
                              : ''}
                          </>
                        )}
                      </span>
                      <span className="meta-item">
                        <Calendar size={14} aria-hidden="true" />{' '}
                        <DateRange from={offer.available_from} to={offer.available_to} />
                      </span>
                    </div>
                  </div>

                  <div className="offer-commercials">
                    <span className="comm-price">
                      Rs. {(offer.min_price_lkr_cents / 100).toFixed(2)}
                      <span className="comm-unit">/{offer.quantity_unit}</span>
                    </span>
                    <span className="comm-qty">
                      {offer.quantity_available.toLocaleString()} {offer.quantity_unit}s available
                    </span>
                  </div>

                  <div className="offer-actions">
                    {effectiveStatus === 'expired' && (
                      <button
                        ref={renewTarget?.id === offer.id ? renewTriggerRef : undefined}
                        type="button"
                        className="btn btn-primary btn-sm offer-primary-action"
                        onClick={(event) => {
                          renewTriggerRef.current = event.currentTarget;
                          setActionMessage('');
                          setCardNotice(null);
                          setRenewTarget(offer);
                        }}
                        disabled={actionsLocked}
                      >
                        <RefreshCw size={16} aria-hidden="true" />
                        Renew offer
                      </button>
                    )}
                    {effectiveStatus === 'published' && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => void handlePause(offer.id)}
                        disabled={actionsLocked}
                      >
                        {pendingAction?.id === offer.id && pendingAction.action === 'pause'
                          ? 'Pausing...'
                          : 'Pause'}
                      </button>
                    )}
                    {effectiveStatus === 'paused' && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => void handleUnpause(offer.id)}
                        disabled={actionsLocked}
                      >
                        {pendingAction?.id === offer.id && pendingAction.action === 'resume'
                          ? 'Resuming...'
                          : 'Resume'}
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={(event) => {
                        formReturnFocusRef.current = event.currentTarget;
                        void handleEdit(offer.id);
                      }}
                      disabled={actionsLocked}
                    >
                      {pendingAction?.id === offer.id && pendingAction.action === 'edit'
                        ? 'Opening...'
                        : 'Edit'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger-ghost btn-sm offer-delete-button"
                      aria-label={`Delete ${displayProdName}`}
                      title={`Delete ${displayProdName}`}
                      disabled={actionsLocked}
                      onClick={(event) => {
                        deleteTriggerRef.current = event.currentTarget;
                        event.currentTarget.focus();
                        setActionMessage('');
                        setCardNotice(null);
                        setDeleteTarget(offer);
                      }}
                    >
                      <Trash2 size={16} aria-hidden="true" />
                      Delete
                    </button>
                    {effectiveStatus === 'published' && (
                      <button
                        type="button"
                        className="btn btn-primary btn-sm offer-primary-action"
                        onClick={() => void viewMatches(offer.id)}
                        disabled={actionsLocked}
                      >
                        {pendingAction?.id === offer.id && pendingAction.action === 'matches'
                          ? 'Loading matches...'
                          : expandedMatches.has(offer.id)
                            ? 'Hide matches'
                            : `View matches${matchesMap[offer.id] ? ` (${matchesMap[offer.id].length})` : ''}`}
                      </button>
                    )}
                  </div>

                  {cardNotice?.id === offer.id && (
                    <WorkspaceNotice
                      title={cardNotice.title}
                      message={cardNotice.message}
                      tone={cardNotice.tone}
                      onDismiss={() => setCardNotice(null)}
                    />
                  )}

                  {/* Matches Expandable List Box */}
                  {effectiveStatus === 'published' && expandedMatches.has(offer.id) && (
                    <div className="matches-panel animate-fade-in">
                      <div className="panel-divider"></div>
                      <h4 className="matches-panel-title">Potential Buyers</h4>
                      {!matchesMap[offer.id] ? (
                        <p className="no-matches-text">Loading matches...</p>
                      ) : matchesMap[offer.id].length === 0 ? (
                        <p className="no-matches-text">
                          No active buyer requests for this product right now.
                        </p>
                      ) : (
                        <div className="matches-list-grid">
                          {matchesMap[offer.id].map((m) => (
                            <MatchCard
                              key={m.buy_request.id}
                              result={m}
                              view="seller"
                              dsNameMap={dsNameMap}
                              onProposeDeal={() => setDealTarget({ offer, match: m })}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        <TradeDealsSection
          deals={deals}
          role="seller"
          mode="past"
          onDealUpdated={(updated) =>
            setDeals((current) => current.map((d) => (d.id === updated.id ? updated : d)))
          }
        />
      </div>

      {dealTarget && (
        <ProposeDealModal
          open={true}
          view="seller"
          sellOfferId={dealTarget.offer.id}
          buyRequestId={dealTarget.match.buy_request.id}
          productName={offerDisplayName(dealTarget.offer)}
          unit={dealTarget.offer.quantity_unit}
          defaultQuantity={Math.min(
            dealTarget.offer.quantity_available,
            dealTarget.match.buy_request.quantity_required
          )}
          defaultUnitPriceCents={dealTarget.offer.min_price_lkr_cents}
          transportSuggestions={dealTarget.match.report.transport.suggestions}
          onClose={() => setDealTarget(null)}
          onCreated={(created) => {
            setDeals((current) => [created, ...current.filter((d) => d.id !== created.id)]);
            setDealTarget(null);
            setActionMessage(
              'Trade deal proposed. Waiting for confirmation from the other parties.'
            );
          }}
        />
      )}
    </div>
  );
}
