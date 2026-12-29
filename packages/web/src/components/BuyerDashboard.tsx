import { useState, useEffect, useCallback, useRef } from 'react';
import { Calendar, MapPin, Plus, RefreshCw, ShoppingBasket, Trash2 } from 'lucide-react';
import type { BuyRequest, Product, BuyerMatchResult, RequestRecurrence, TradeDeal } from '../types';
import * as api from '../api';
import { useAuth } from '../auth-context';
import DsSelector from './DsSelector';
import MatchCard from './MatchCard';
import ProductPicker from './ProductPicker';
import VarietySelector from './VarietySelector';
import FormModal from './FormModal';
import FormErrorSummary, { type FormErrorTarget } from './FormErrorSummary';
import ConfirmActionDialog from './ConfirmActionDialog';
import ContactReadinessNotice, { type ContactReadinessControls } from './ContactReadinessNotice';
import WorkspaceNotice from './WorkspaceNotice';
import RenewListingDialog from './RenewListingDialog';
import DateRange from './DateRange';
import ProposeDealModal from './ProposeDealModal';
import TradeDealsSection from './TradeDealsSection';
import { pluralize, resolveAreaSummary } from '../display';
import { getColomboDate, getEffectiveListingStatus } from '../listing-status';

const BUYER_ERROR_TARGETS: readonly FormErrorTarget[] = [
  { field: 'general' },
  { field: 'product_id', targetId: 'buyer-product' },
  { field: 'acceptable_variety_ids', targetId: 'buyer-varieties' },
  { field: 'quantity_unit', targetId: 'buyer-product' },
  { field: 'quantity_required', targetId: 'buyer-qty' },
  { field: 'max_price_lkr_cents', targetId: 'buyer-price' },
  { field: 'needed_from', targetId: 'buyer-from' },
  { field: 'needed_to', targetId: 'buyer-to' },
  { field: 'recurrence', targetId: 'buyer-recurrence' },
  { field: 'collection_ds_ids', targetId: 'buyer-location' },
  { field: 'notes', targetId: 'buyer-notes' },
];

type BuyerDashboardProps = {
  openCreateForm?: boolean;
  onCreateFormOpened?: () => void;
  openEditId?: string | null;
  onEditFormOpened?: () => void;
  contactReadiness?: ContactReadinessControls;
  dsNameMap?: Record<string, string>;
};

type PendingBuyerAction = 'edit' | 'matches' | 'pause' | 'resume';

type BuyerCardNotice = {
  id: string;
  message: string;
  title: string;
  tone: 'error' | 'success';
};

function createEmptyBuyerForm(): Record<string, unknown> {
  return {
    product_id: '',
    title: '',
    quantity_required: '',
    quantity_unit: 'piece',
    max_price_lkr_cents: '',
    needed_from: '',
    needed_to: '',
    collection_ds_ids: [],
    acceptable_variety_ids: [],
    notes: '',
    recurrence: 'one_time',
    auto_approve: false,
    status: 'published',
  };
}

export default function BuyerDashboard({
  openCreateForm = false,
  onCreateFormOpened,
  openEditId = null,
  onEditFormOpened,
  contactReadiness,
  dsNameMap = {},
}: BuyerDashboardProps) {
  const { user } = useAuth();
  const [requests, setRequests] = useState<BuyRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [products, setProducts] = useState<Product[]>([]);
  const [matchesMap, setMatchesMap] = useState<Record<string, BuyerMatchResult[]>>({});
  const [expandedMatches, setExpandedMatches] = useState<Set<string>>(new Set());
  const [deleteTarget, setDeleteTarget] = useState<BuyRequest | null>(null);
  const [renewTarget, setRenewTarget] = useState<BuyRequest | null>(null);
  const [actionMessage, setActionMessage] = useState('');
  const [loadError, setLoadError] = useState(false);
  const [pendingAction, setPendingAction] = useState<{
    action: PendingBuyerAction;
    id: string;
  } | null>(null);
  const [cardNotice, setCardNotice] = useState<BuyerCardNotice | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'paused' | 'expired'>(
    'all'
  );
  const pageTitleRef = useRef<HTMLHeadingElement>(null);
  const formReturnFocusRef = useRef<HTMLElement | null>(null);
  const deleteTriggerRef = useRef<HTMLButtonElement | null>(null);
  const renewTriggerRef = useRef<HTMLButtonElement | null>(null);
  const matchesGenerationRef = useRef(0);
  const [editingId, setEditingId] = useState<string | null>(null);
  const lastOpenEditIdRef = useRef<string | null>(null);
  const [deals, setDeals] = useState<TradeDeal[]>([]);
  const [dealTarget, setDealTarget] = useState<{
    request: BuyRequest;
    match: BuyerMatchResult;
  } | null>(null);

  const loadDeals = useCallback(async () => {
    try {
      const res = await api.listDeals('buyer');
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

  const [form, setForm] = useState<Record<string, unknown>>(createEmptyBuyerForm);
  const initialFormRef = useRef<Record<string, unknown>>(form);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [validationAttempt, setValidationAttempt] = useState(0);
  const [saving, setSaving] = useState(false);

  const loadRequests = useCallback(async () => {
    const generation = ++matchesGenerationRef.current;
    setLoading(true);
    try {
      const res = await api.listBuyerRequests();
      setRequests(res.data);
      setMatchesMap((current) => {
        const activeIds = new Set(res.data.map((request) => request.id));
        return Object.fromEntries(Object.entries(current).filter(([id]) => activeIds.has(id)));
      });
      setLoadError(false);
      setLoading(false);

      void Promise.allSettled(
        res.data
          .filter(
            (request) =>
              getEffectiveListingStatus(request.status, request.needed_to) === 'published'
          )
          .map(async (request) => {
            try {
              const matchResponse = await api.getBuyerRequestMatches(request.id);
              if (matchesGenerationRef.current === generation) {
                setMatchesMap((current) => ({ ...current, [request.id]: matchResponse.data }));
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

  async function retryRequests() {
    if (await loadRequests()) {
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
      setRequests([]);
      setMatchesMap({});
      setExpandedMatches(new Set());
      setLoadError(false);
      setPendingAction(null);
      setCardNotice(null);
      setRenewTarget(null);
      return;
    }
    void loadRequests();
    void loadProducts();
  }, [loadRequests, loadProducts, user]);

  const resetForm = useCallback(() => {
    const emptyForm = createEmptyBuyerForm();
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
        quantity_required: Number(form.quantity_required) || 0,
        max_price_lkr_cents: Math.round((Number(form.max_price_lkr_cents) || 0) * 100),
        recurrence: (form.recurrence as RequestRecurrence) || 'one_time',
        auto_approve: Boolean(form.auto_approve),
      };
      const savedId = editingId;
      const response = savedId
        ? await api.updateBuyerRequest(savedId, body)
        : await api.createBuyerRequest(body);
      const savedRequest = { ...body, ...response.data } as BuyRequest;
      setRequests((current) =>
        savedId
          ? current.map((request) =>
              request.id === savedId ? { ...request, ...savedRequest } : request
            )
          : [savedRequest, ...current]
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
      setActionMessage(savedId ? 'Buyer request updated.' : 'Buyer request published.');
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

  async function viewMatches(requestId: string) {
    if (expandedMatches.has(requestId)) {
      setExpandedMatches((prev) => {
        const next = new Set(prev);
        next.delete(requestId);
        return next;
      });
      return;
    }

    if (!matchesMap[requestId]) {
      if (pendingAction) return;
      setPendingAction({ action: 'matches', id: requestId });
      setCardNotice(null);
      setActionMessage('');
      try {
        const res = await api.getBuyerRequestMatches(requestId);
        setMatchesMap((prev) => ({ ...prev, [requestId]: res.data }));
        setExpandedMatches((prev) => new Set(prev).add(requestId));
      } catch {
        setCardNotice({
          id: requestId,
          title: "Matches couldn't be loaded",
          message: 'No result count was changed. Try opening matches again.',
          tone: 'error',
        });
      } finally {
        setPendingAction(null);
      }
      return;
    }

    setExpandedMatches((prev) => new Set(prev).add(requestId));
  }

  async function handlePause(requestId: string) {
    if (pendingAction) return;
    setPendingAction({ action: 'pause', id: requestId });
    setCardNotice(null);
    setActionMessage('');
    try {
      const response = await api.pauseBuyerRequest(requestId);
      setRequests((current) =>
        current.map((request) => (request.id === requestId ? response.data : request))
      );
      matchesGenerationRef.current += 1;
      setMatchesMap((current) => {
        const next = { ...current };
        delete next[requestId];
        return next;
      });
      setExpandedMatches((current) => {
        const next = new Set(current);
        next.delete(requestId);
        return next;
      });
      setCardNotice({
        id: requestId,
        title: 'Request paused',
        message: 'This request is no longer shown as active in the marketplace.',
        tone: 'success',
      });
    } catch {
      setCardNotice({
        id: requestId,
        title: "Request couldn't be paused",
        message: 'The request is still active. Try again.',
        tone: 'error',
      });
    } finally {
      setPendingAction(null);
    }
  }

  async function handleUnpause(requestId: string) {
    if (pendingAction) return;
    setPendingAction({ action: 'resume', id: requestId });
    setCardNotice(null);
    setActionMessage('');
    try {
      const response = await api.unpauseBuyerRequest(requestId);
      setRequests((current) =>
        current.map((request) => (request.id === requestId ? response.data : request))
      );
      matchesGenerationRef.current += 1;
      setMatchesMap((current) => {
        const next = { ...current };
        delete next[requestId];
        return next;
      });
      setExpandedMatches((current) => {
        const next = new Set(current);
        next.delete(requestId);
        return next;
      });
      setCardNotice({
        id: requestId,
        title: 'Request resumed',
        message: 'This request is active in the marketplace again.',
        tone: 'success',
      });
    } catch {
      setCardNotice({
        id: requestId,
        title: "Request couldn't be resumed",
        message: 'The request is still paused. Try again.',
        tone: 'error',
      });
    } finally {
      setPendingAction(null);
    }
  }

  async function handleEdit(requestId: string) {
    if (pendingAction) return;
    setPendingAction({ action: 'edit', id: requestId });
    setCardNotice(null);
    setActionMessage('');
    try {
      const res = await api.getBuyerRequest(requestId);
      const req = res.data;
      const editForm = {
        product_id: req.product_id,
        title: req.title || '',
        quantity_required: String(req.quantity_required),
        quantity_unit: req.quantity_unit,
        max_price_lkr_cents: String((req.max_price_lkr_cents / 100).toFixed(2)),
        needed_from: req.needed_from || '',
        needed_to: req.needed_to || '',
        collection_ds_ids: req.collection_ds_ids || [],
        acceptable_variety_ids:
          ((req as Record<string, unknown>).acceptable_varieties as string[]) || [],
        notes: req.notes || '',
        recurrence: req.recurrence ?? 'one_time',
        auto_approve: Boolean(req.auto_approve),
        status: req.status,
      };
      initialFormRef.current = editForm;
      setForm(editForm);
      setEditingId(requestId);
      setShowForm(true);
    } catch {
      setCardNotice({
        id: requestId,
        title: "Request couldn't be opened",
        message: 'Your request was not changed. Try again.',
        tone: 'error',
      });
      window.setTimeout(() => formReturnFocusRef.current?.focus(), 0);
    } finally {
      setPendingAction(null);
    }
  }

  async function handleDelete(requestId: string) {
    await api.deleteBuyerRequest(requestId);
    setRequests((current) => current.filter((request) => request.id !== requestId));
    setMatchesMap((current) => {
      const next = { ...current };
      delete next[requestId];
      return next;
    });
    setExpandedMatches((current) => {
      const next = new Set(current);
      next.delete(requestId);
      return next;
    });
    setActionMessage('Buyer request deleted.');
  }

  async function handleRenewRequest(
    request: BuyRequest,
    dates: { from: string; to: string }
  ): Promise<void> {
    const response = await api.renewBuyerRequest(request.id, {
      needed_from: dates.from,
      needed_to: dates.to,
    });
    setRequests((current) =>
      current.map((item) => (item.id === request.id ? response.data : item))
    );
    matchesGenerationRef.current += 1;
    setMatchesMap((current) => {
      const next = { ...current };
      delete next[request.id];
      return next;
    });
    setExpandedMatches((current) => {
      const next = new Set(current);
      next.delete(request.id);
      return next;
    });
    setCardNotice(null);
    setActionMessage('Buyer request renewed.');
  }

  // Summary Metrics calculations
  const today = getColomboDate();
  const statusCounts = requests.reduce(
    (acc, request) => {
      const effective = getEffectiveListingStatus(request.status, request.needed_to, today);
      if (effective === 'published' || effective === 'paused' || effective === 'expired') {
        acc[effective] += 1;
      }
      return acc;
    },
    { published: 0, paused: 0, expired: 0 }
  );
  const activeRequestsCount = statusCounts.published;
  const presentStatusesCount = [
    statusCounts.published,
    statusCounts.paused,
    statusCounts.expired,
  ].filter((count) => count > 0).length;
  const filteredRequests =
    statusFilter === 'all' || presentStatusesCount <= 1
      ? requests
      : requests.filter(
          (request) =>
            getEffectiveListingStatus(request.status, request.needed_to, today) === statusFilter
        );
  const showEmptyState = !loading && !loadError && requests.length === 0;
  const totalMatchesCount = Object.values(matchesMap).reduce((sum, arr) => sum + arr.length, 0);
  const directMatchesCount = Object.values(matchesMap).reduce(
    (sum, arr) => sum + arr.filter((m) => m.report.location.status === 'direct').length,
    0
  );

  const collectionReachSet = new Set<string>();
  requests.forEach((r) => {
    if (
      getEffectiveListingStatus(r.status, r.needed_to, today) === 'published' &&
      r.collection_ds_ids
    ) {
      r.collection_ds_ids.forEach((id) => collectionReachSet.add(id));
    }
  });
  const collectionReachCount = collectionReachSet.size;
  const formIsDirty = JSON.stringify(form) !== JSON.stringify(initialFormRef.current);
  const actionsLocked = pendingAction !== null;
  const previewQty = Number(form.quantity_required);
  const previewUnitPrice = Number(form.max_price_lkr_cents);
  const estimatedTotal =
    Number.isFinite(previewQty) &&
    Number.isFinite(previewUnitPrice) &&
    previewQty > 0 &&
    previewUnitPrice > 0
      ? previewQty * previewUnitPrice
      : null;
  const buyerFrom = String(form.needed_from ?? '');
  const buyerTo = String(form.needed_to ?? '');
  const initialBuyerFrom = String(initialFormRef.current.needed_from ?? '');
  const initialBuyerTo = String(initialFormRef.current.needed_to ?? '');
  const buyerFromMin =
    editingId && buyerFrom === initialBuyerFrom && initialBuyerFrom < today
      ? initialBuyerFrom
      : today;
  const buyerToFloor = buyerFrom > today ? buyerFrom : today;
  const buyerToMin =
    editingId && buyerTo === initialBuyerTo && initialBuyerTo < buyerToFloor
      ? initialBuyerTo
      : buyerToFloor;

  function requestDisplayName(request: BuyRequest) {
    const product = products.find((item) => item.id === request.product_id);
    if (request.title) return request.title;
    if (!product) return request.product_id;
    const localNames = [product.name_si, product.name_ta].filter(Boolean).join(' / ');
    return localNames ? `${product.name_en} (${localNames})` : product.name_en;
  }

  return (
    <div className="dashboard-container">
      {/* Dashboard Page Header */}
      <div className="page-header">
        <div>
          <h1 ref={pageTitleRef} className="page-title" tabIndex={-1}>
            Buyer Dashboard
          </h1>
          <p className="page-description">
            Manage buying requests, collection areas, and seller matches.
          </p>
        </div>
        {!showEmptyState && (
          <button
            type="button"
            className="btn btn-primary"
            onClick={(event) => {
              if (showForm) closeForm();
              else {
                formReturnFocusRef.current = event.currentTarget;
                resetForm();
                setShowForm(true);
              }
            }}
          >
            <Plus size={16} strokeWidth={2.5} aria-hidden="true" />
            {showForm ? 'Close form' : 'Create buyer request'}
          </button>
        )}
      </div>

      {contactReadiness && (
        <ContactReadinessNotice
          role="buyer"
          publishedCount={activeRequestsCount}
          controls={contactReadiness}
          dismissFocusRef={pageTitleRef}
        />
      )}

      {/* Summary Metrics Strip */}
      {requests.length > 0 && (
        <dl className="metrics-grid" data-testid="metric-band" aria-label="Buyer activity summary">
          <div className="metric-card">
            <dt className="metric-label">
              <span className="metric-label-full">Active Requests</span>
              <span className="metric-label-short" aria-hidden="true">
                Active
              </span>
            </dt>
            <dd className="metric-value-row">
              <span className="metric-value">{activeRequestsCount}</span>
              <span className="metric-trend metric-trend-success" aria-hidden="true">
                Live
              </span>
            </dd>
          </div>
          <div className="metric-card">
            <dt className="metric-label">
              <span className="metric-label-full">Matching Sellers</span>
              <span className="metric-label-short" aria-hidden="true">
                Sellers
              </span>
            </dt>
            <dd className="metric-value-row">
              <span className="metric-value">{totalMatchesCount}</span>
              <span className="metric-trend metric-trend-accent" aria-hidden="true">
                Potential sellers
              </span>
            </dd>
          </div>
          <div className="metric-card">
            <dt className="metric-label">
              <span className="metric-label-full">Direct Delivery Matches</span>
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
              <span className="metric-label-full">Collection Points</span>
              <span className="metric-label-short" aria-hidden="true">
                Points
              </span>
            </dt>
            <dd className="metric-value-row">
              <span className="metric-value">{collectionReachCount} DS</span>
              <span className="metric-trend metric-trend-primary" aria-hidden="true">
                Coverage
              </span>
            </dd>
          </div>
        </dl>
      )}

      {/* Create Modal Dialog Backdrop */}
      {showForm && (
        <FormModal
          title={editingId ? 'Edit Buyer Request' : 'Create Buyer Request'}
          discardDescription={
            editingId
              ? "Your edits to this request won't be saved. Leave without saving?"
              : 'You entered data for this request. Leave without saving?'
          }
          isDirty={formIsDirty}
          onClose={closeForm}
          onSubmit={handleSubmit}
          returnFocusRef={formReturnFocusRef}
          fallbackFocusRef={pageTitleRef}
          submitLabel={editingId ? 'Save changes' : 'Publish request'}
          submitting={saving}
          submittingLabel={editingId ? 'Saving changes...' : 'Publishing request...'}
        >
          <FormErrorSummary
            errors={errors}
            focusKey={validationAttempt}
            targets={BUYER_ERROR_TARGETS}
          />

          <p className="form-section-heading">Product &amp; budget</p>

          <div className="form-group">
            <label htmlFor="buyer-product">Product</label>
            <ProductPicker
              triggerId="buyer-product"
              ariaInvalid={!!errors.product_id}
              ariaDescribedBy={errors.product_id ? 'buyer-product-error' : undefined}
              value={String(form.product_id ?? '') || null}
              products={products}
              onChange={(productId) =>
                setForm((f) => ({
                  ...f,
                  product_id: productId ?? '',
                  quantity_unit: products.find((p) => p.id === productId)?.default_unit ?? 'piece',
                  acceptable_variety_ids: [],
                }))
              }
              mode="any"
            />
            {errors.product_id && (
              <span id="buyer-product-error" className="field-error">
                {errors.product_id}
              </span>
            )}
          </div>

          {/* Acceptable varieties — only shown when selected product has children */}
          <VarietySelector
            controlId="buyer-varieties"
            ariaInvalid={!!errors.acceptable_variety_ids}
            ariaDescribedBy={errors.acceptable_variety_ids ? 'buyer-varieties-error' : undefined}
            products={products}
            parentId={String(form.product_id ?? '')}
            selected={
              Array.isArray(form.acceptable_variety_ids)
                ? (form.acceptable_variety_ids as string[])
                : []
            }
            onChange={(ids) => setForm((f) => ({ ...f, acceptable_variety_ids: ids }))}
          />
          {errors.acceptable_variety_ids && (
            <span id="buyer-varieties-error" className="field-error">
              {errors.acceptable_variety_ids}
            </span>
          )}

          <div className="form-group">
            <label htmlFor="buyer-qty">Quantity required</label>
            <div className="quantity-input-wrapper">
              <input
                id="buyer-qty"
                type="number"
                min="0"
                inputMode="decimal"
                placeholder="e.g. 20"
                value={String(form.quantity_required ?? '')}
                onChange={(e) => setForm((f) => ({ ...f, quantity_required: e.target.value }))}
                aria-invalid={!!errors.quantity_required}
                aria-describedby={`buyer-qty-unit${errors.quantity_required ? ' buyer-qty-error' : ''}`}
              />
              <span id="buyer-qty-unit" className="quantity-unit-suffix">
                {String(form.quantity_unit ?? 'piece')}
              </span>
            </div>
            {errors.quantity_required && (
              <span id="buyer-qty-error" className="field-error">
                {errors.quantity_required}
              </span>
            )}
          </div>

          <div className="form-group">
            <label htmlFor="buyer-price">Maximum unit price (Rs.)</label>
            <input
              id="buyer-price"
              type="number"
              min="0"
              step="0.01"
              inputMode="decimal"
              placeholder="e.g. 150.00"
              value={String(form.max_price_lkr_cents ?? '')}
              onChange={(e) => setForm((f) => ({ ...f, max_price_lkr_cents: e.target.value }))}
              aria-invalid={!!errors.max_price_lkr_cents}
              aria-describedby={errors.max_price_lkr_cents ? 'buyer-price-error' : undefined}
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
            {errors.max_price_lkr_cents && (
              <span id="buyer-price-error" className="field-error">
                {errors.max_price_lkr_cents}
              </span>
            )}
          </div>

          <p className="form-section-heading">Schedule &amp; collection areas</p>

          <div className="form-row-2">
            <div className="form-group">
              <label htmlFor="buyer-from">Needed from</label>
              <input
                id="buyer-from"
                type="date"
                min={buyerFromMin}
                value={String(form.needed_from ?? '')}
                onChange={(e) => setForm((f) => ({ ...f, needed_from: e.target.value }))}
                aria-invalid={!!errors.needed_from}
                aria-describedby={errors.needed_from ? 'buyer-from-error' : undefined}
              />
              {errors.needed_from && (
                <span id="buyer-from-error" className="field-error">
                  {errors.needed_from}
                </span>
              )}
            </div>

            <div className="form-group">
              <label htmlFor="buyer-to">Needed to</label>
              <input
                id="buyer-to"
                type="date"
                min={buyerToMin}
                value={String(form.needed_to ?? '')}
                onChange={(e) => setForm((f) => ({ ...f, needed_to: e.target.value }))}
                aria-invalid={!!errors.needed_to}
                aria-describedby={errors.needed_to ? 'buyer-to-error' : undefined}
              />
              {errors.needed_to && (
                <span id="buyer-to-error" className="field-error">
                  {errors.needed_to}
                </span>
              )}
            </div>
          </div>

          <div className="form-group">
            <label htmlFor="buyer-recurrence">Order frequency</label>
            <select
              id="buyer-recurrence"
              value={String(form.recurrence ?? 'one_time')}
              onChange={(e) =>
                setForm((f) => ({ ...f, recurrence: e.target.value as RequestRecurrence }))
              }
              aria-invalid={!!errors.recurrence}
              aria-describedby={errors.recurrence ? 'buyer-recurrence-error' : undefined}
            >
              <option value="one_time">One-time order</option>
              <option value="daily">Daily standing order</option>
              <option value="weekly">Weekly standing order</option>
              <option value="monthly">Monthly standing order</option>
            </select>
            {errors.recurrence && (
              <span id="buyer-recurrence-error" className="field-error">
                {errors.recurrence}
              </span>
            )}
          </div>

          <div className="form-group form-checkbox-group">
            <label className="standing-auto-approve-label">
              <input
                id="buyer-auto-approve"
                type="checkbox"
                checked={Boolean(form.auto_approve)}
                onChange={(e) => setForm((f) => ({ ...f, auto_approve: e.target.checked }))}
              />
              <span>Auto-approve matching deals at or below my max price</span>
            </label>
            <span className="field-hint">
              Sellers offering up to your max price confirm automatically without waiting for your
              tap.
            </span>
          </div>

          <div className="form-group">
            <label>Collection/receiving locations</label>
            <DsSelector
              triggerId="buyer-location"
              mode="buyer_request"
              ariaInvalid={!!errors.collection_ds_ids}
              ariaDescribedBy={errors.collection_ds_ids ? 'buyer-collection-error' : undefined}
              value={{ collection_ds_ids: (form.collection_ds_ids as string[]) ?? [] }}
              onChange={(v) => setForm((f) => ({ ...f, collection_ds_ids: v.collection_ds_ids }))}
            />
            {errors.collection_ds_ids && (
              <span id="buyer-collection-error" className="field-error">
                {errors.collection_ds_ids}
              </span>
            )}
          </div>

          <p className="form-section-heading">Additional details</p>

          <div className="form-group">
            <label htmlFor="buyer-notes">Notes / Special Instructions</label>
            <textarea
              id="buyer-notes"
              rows={3}
              placeholder="Add grade, packaging, or receiving details (optional)"
              value={String(form.notes ?? '')}
              onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
              aria-invalid={!!errors.notes}
              aria-describedby={errors.notes ? 'buyer-notes-error' : undefined}
            />
            {errors.notes && (
              <span id="buyer-notes-error" className="field-error">
                {errors.notes}
              </span>
            )}
          </div>
        </FormModal>
      )}

      {renewTarget && (
        <RenewListingDialog
          kind="request"
          returnFocusRef={renewTriggerRef}
          fallbackFocusRef={pageTitleRef}
          onClose={() => setRenewTarget(null)}
          onRenew={(dates) => handleRenewRequest(renewTarget, dates)}
        />
      )}

      {deleteTarget && (
        <ConfirmActionDialog
          title="Delete buyer request?"
          description={`${requestDisplayName(deleteTarget)} will be removed from your workspace and the marketplace. You cannot restore it.`}
          confirmLabel="Delete request"
          confirmingLabel="Deleting request..."
          fallbackFocusRef={pageTitleRef}
          returnFocusRef={deleteTriggerRef}
          onClose={() => setDeleteTarget(null)}
          onConfirm={() => handleDelete(deleteTarget.id)}
        />
      )}

      {/* Requests Listings Panel */}
      <div className="listings-section">
        <TradeDealsSection
          deals={deals}
          role="buyer"
          mode="active"
          onDealUpdated={(updated) => {
            setDeals((current) => current.map((d) => (d.id === updated.id ? updated : d)));
            if (updated.status === 'confirmed') {
              setActionMessage('Trade deal confirmed! Ready for pickup.');
            } else if (updated.status === 'delivered') {
              setActionMessage('Delivery confirmed and trade settled.');
            } else if (updated.status === 'cancelled') {
              setActionMessage('Trade deal cancelled.');
            }
          }}
        />
        {requests.length > 0 && (
          <div className="card-list-header">
            <div className="card-list-title-group">
              <h2 className="section-title">Your Requests</h2>
              <span className="page-description">
                {requests.length} request{requests.length === 1 ? '' : 's'} · {activeRequestsCount}{' '}
                active
              </span>
            </div>
            {presentStatusesCount > 1 && (
              <div
                className="dashboard-status-filters"
                role="group"
                aria-label="Filter requests by status"
              >
                {(
                  [
                    { key: 'all', label: 'All', count: requests.length },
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
            title="Requests couldn't be loaded"
            message="Your saved requests were not changed. Check your connection and try again."
            actionAriaLabel="Retry loading requests"
            busy={loading}
            onAction={() => void retryRequests()}
          />
        )}

        {loadError && requests.length === 0 ? null : loading && requests.length === 0 ? (
          <div className="dashboard-loading-state">
            <p className="loading-status-bar" role="status" aria-live="polite">
              Loading requests...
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
        ) : requests.length === 0 ? (
          <div className="empty-state-card">
            <div className="empty-state-icon tone-buy">
              <ShoppingBasket size={28} strokeWidth={1.75} aria-hidden="true" />
            </div>
            <h3>No buyer requests yet</h3>
            <p>
              Create a buyer request with your product, maximum price, and collection areas to start
              finding sellers.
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
              Create your first request
            </button>
            <ol className="empty-state-steps" aria-label="How it works">
              <li>
                <span className="empty-state-step-num" aria-hidden="true">
                  1
                </span>
                <span>Specify product, quantity &amp; budget</span>
              </li>
              <li>
                <span className="empty-state-step-num" aria-hidden="true">
                  2
                </span>
                <span>Choose collection DS areas</span>
              </li>
              <li>
                <span className="empty-state-step-num" aria-hidden="true">
                  3
                </span>
                <span>Review seller matches &amp; transport</span>
              </li>
            </ol>
          </div>
        ) : (
          <div className="offers-grid-list">
            {filteredRequests.map((req) => {
              const displayProdName = requestDisplayName(req);
              const cardBusy = pendingAction?.id === req.id;
              const effectiveStatus = getEffectiveListingStatus(req.status, req.needed_to, today);
              const collectionIds = req.collection_ds_ids ?? [];
              const collectionSummary = resolveAreaSummary(collectionIds, dsNameMap);

              return (
                <div
                  key={req.id}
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

                    {((req.recurrence && req.recurrence !== 'one_time') || req.auto_approve) && (
                      <div className="request-standing-badges">
                        {req.recurrence && req.recurrence !== 'one_time' && (
                          <span className="badge standing-badge">
                            {req.recurrence === 'daily'
                              ? 'Daily'
                              : req.recurrence === 'weekly'
                                ? 'Weekly'
                                : 'Monthly'}
                          </span>
                        )}
                        {req.auto_approve && (
                          <span className="badge auto-approve-badge">Auto-approve</span>
                        )}
                      </div>
                    )}

                    <div className="offer-meta">
                      <span className="meta-item">
                        <MapPin size={14} aria-hidden="true" />
                        {collectionIds.length === 0 ? (
                          'Collection areas not specified'
                        ) : (
                          <>
                            {' '}
                            Collects in <strong>{collectionSummary.firstName}</strong>
                            {collectionSummary.extraCount > 0
                              ? ` +${pluralize(collectionSummary.extraCount, 'area')}`
                              : ''}
                          </>
                        )}
                      </span>
                      <span className="meta-item">
                        <Calendar size={14} aria-hidden="true" />{' '}
                        <DateRange from={req.needed_from} to={req.needed_to} />
                      </span>
                    </div>
                  </div>

                  <div className="offer-commercials">
                    <span className="comm-price">
                      Rs. {(req.max_price_lkr_cents / 100).toFixed(2)}
                      <span className="comm-unit">/{req.quantity_unit}</span>
                    </span>
                    <span className="comm-qty">
                      {req.quantity_required.toLocaleString()} {req.quantity_unit}s required
                    </span>
                  </div>

                  <div className="offer-actions">
                    {effectiveStatus === 'expired' && (
                      <button
                        ref={renewTarget?.id === req.id ? renewTriggerRef : undefined}
                        type="button"
                        className="btn btn-primary btn-sm offer-primary-action"
                        onClick={(event) => {
                          renewTriggerRef.current = event.currentTarget;
                          setActionMessage('');
                          setCardNotice(null);
                          setRenewTarget(req);
                        }}
                        disabled={actionsLocked}
                      >
                        <RefreshCw size={16} aria-hidden="true" />
                        Renew request
                      </button>
                    )}
                    {effectiveStatus === 'published' && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => void handlePause(req.id)}
                        disabled={actionsLocked}
                      >
                        {pendingAction?.id === req.id && pendingAction.action === 'pause'
                          ? 'Pausing...'
                          : 'Pause'}
                      </button>
                    )}
                    {effectiveStatus === 'paused' && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => void handleUnpause(req.id)}
                        disabled={actionsLocked}
                      >
                        {pendingAction?.id === req.id && pendingAction.action === 'resume'
                          ? 'Resuming...'
                          : 'Resume'}
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={(event) => {
                        formReturnFocusRef.current = event.currentTarget;
                        void handleEdit(req.id);
                      }}
                      disabled={actionsLocked}
                    >
                      {pendingAction?.id === req.id && pendingAction.action === 'edit'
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
                        setDeleteTarget(req);
                      }}
                    >
                      <Trash2 size={16} aria-hidden="true" />
                      Delete
                    </button>
                    {effectiveStatus === 'published' && (
                      <button
                        type="button"
                        className="btn btn-primary btn-sm offer-primary-action"
                        onClick={() => void viewMatches(req.id)}
                        disabled={actionsLocked}
                      >
                        {pendingAction?.id === req.id && pendingAction.action === 'matches'
                          ? 'Loading matches...'
                          : expandedMatches.has(req.id)
                            ? 'Hide matches'
                            : `View matches${matchesMap[req.id] ? ` (${matchesMap[req.id].length})` : ''}`}
                      </button>
                    )}
                  </div>

                  {cardNotice?.id === req.id && (
                    <WorkspaceNotice
                      title={cardNotice.title}
                      message={cardNotice.message}
                      tone={cardNotice.tone}
                      onDismiss={() => setCardNotice(null)}
                    />
                  )}

                  {/* Matches Expandable List Box */}
                  {effectiveStatus === 'published' && expandedMatches.has(req.id) && (
                    <div className="matches-panel animate-fade-in">
                      <div className="panel-divider"></div>
                      <h4 className="matches-panel-title">Potential Sellers</h4>
                      {!matchesMap[req.id] ? (
                        <p className="no-matches-text">Loading matches...</p>
                      ) : matchesMap[req.id].length === 0 ? (
                        <p className="no-matches-text">
                          No active seller offers for this product right now.
                        </p>
                      ) : (
                        <div className="matches-list-grid">
                          {matchesMap[req.id].map((m) => (
                            <MatchCard
                              key={m.sell_offer.id}
                              result={m}
                              view="buyer"
                              dsNameMap={dsNameMap}
                              onProposeDeal={() => setDealTarget({ request: req, match: m })}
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
          role="buyer"
          mode="past"
          onDealUpdated={(updated) =>
            setDeals((current) => current.map((d) => (d.id === updated.id ? updated : d)))
          }
        />
      </div>

      {dealTarget && (
        <ProposeDealModal
          open={true}
          view="buyer"
          sellOfferId={dealTarget.match.sell_offer.id}
          buyRequestId={dealTarget.request.id}
          productName={requestDisplayName(dealTarget.request)}
          unit={dealTarget.request.quantity_unit}
          defaultQuantity={Math.min(
            dealTarget.match.sell_offer.quantity_available,
            dealTarget.request.quantity_required
          )}
          defaultUnitPriceCents={dealTarget.match.sell_offer.min_price_lkr_cents}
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
