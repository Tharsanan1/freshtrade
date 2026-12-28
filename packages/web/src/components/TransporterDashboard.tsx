import { useState, useEffect, useCallback, useRef } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  Calendar,
  Plus,
  RefreshCw,
  Route,
  Trash2,
  Truck,
} from 'lucide-react';
import type { TransportService, TradeDeal } from '../types';
import * as api from '../api';
import { useAuth } from '../auth-context';
import DsSelector from './DsSelector';
import FormModal from './FormModal';
import FormErrorSummary, { type FormErrorTarget } from './FormErrorSummary';
import ConfirmActionDialog from './ConfirmActionDialog';
import ContactReadinessNotice, { type ContactReadinessControls } from './ContactReadinessNotice';
import WorkspaceNotice from './WorkspaceNotice';
import RenewListingDialog from './RenewListingDialog';
import DateRange from './DateRange';
import TradeDealsSection from './TradeDealsSection';
import { pluralize, resolveAreaSummary } from '../display';
import { getColomboDate, getEffectiveListingStatus } from '../listing-status';

const TRANSPORT_ERROR_TARGETS: readonly FormErrorTarget[] = [
  { field: 'general' },
  { field: 'title', targetId: 'trans-title' },
  { field: 'directionality', targetId: 'trans-direction-one-way' },
  { field: 'schedule_type', targetId: 'trans-schedule-date-range' },
  { field: 'active_from', targetId: 'trans-from' },
  { field: 'active_to', targetId: 'trans-to' },
  { field: 'weekday_mask', targetId: 'trans-weekday-sun' },
  { field: 'pickup_ds_ids', targetId: 'trans-pickup' },
  { field: 'dropoff_ds_ids', targetId: 'trans-dropoff' },
  { field: 'via_ds_ids', targetId: 'trans-via' },
  { field: 'notes', targetId: 'trans-notes' },
];

type TransporterDashboardProps = {
  openCreateForm?: boolean;
  onCreateFormOpened?: () => void;
  openEditId?: string | null;
  onEditFormOpened?: () => void;
  contactReadiness?: ContactReadinessControls;
  dsNameMap?: Record<string, string>;
};

type PendingTransportAction = 'edit' | 'pause' | 'resume';

type TransportCardNotice = {
  id: string;
  message: string;
  title: string;
  tone: 'error' | 'success';
};

function createEmptyTransportForm(): Record<string, unknown> {
  return {
    title: '',
    schedule_type: 'date_range',
    active_from: '',
    active_to: '',
    weekday_mask: null,
    directionality: 'one_way',
    pickup_ds_ids: [],
    dropoff_ds_ids: [],
    via_ds_ids: [],
    notes: '',
    status: 'published',
  };
}

export default function TransporterDashboard({
  openCreateForm = false,
  onCreateFormOpened,
  openEditId = null,
  onEditFormOpened,
  contactReadiness,
  dsNameMap = {},
}: TransporterDashboardProps) {
  const { user } = useAuth();
  const [services, setServices] = useState<TransportService[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);

  const [form, setForm] = useState<Record<string, unknown>>(createEmptyTransportForm);
  const initialFormRef = useRef<Record<string, unknown>>(form);
  const [editingId, setEditingId] = useState<string | null>(null);
  const lastOpenEditIdRef = useRef<string | null>(null);
  const [deals, setDeals] = useState<TradeDeal[]>([]);

  const loadDeals = useCallback(async () => {
    try {
      const res = await api.listDeals('transporter');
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
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [validationAttempt, setValidationAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<TransportService | null>(null);
  const [renewTarget, setRenewTarget] = useState<TransportService | null>(null);
  const [actionMessage, setActionMessage] = useState('');
  const [loadError, setLoadError] = useState(false);
  const [pendingAction, setPendingAction] = useState<{
    action: PendingTransportAction;
    id: string;
  } | null>(null);
  const [cardNotice, setCardNotice] = useState<TransportCardNotice | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'paused' | 'expired'>(
    'all'
  );
  const pageTitleRef = useRef<HTMLHeadingElement>(null);
  const formReturnFocusRef = useRef<HTMLElement | null>(null);
  const deleteTriggerRef = useRef<HTMLButtonElement | null>(null);
  const renewTriggerRef = useRef<HTMLButtonElement | null>(null);

  const loadServices = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.listTransportServices();
      setServices(res.data);
      setLoadError(false);
      setLoading(false);
      return true;
    } catch {
      setLoadError(true);
      setLoading(false);
      return false;
    }
  }, []);

  async function retryServices() {
    if (await loadServices()) {
      window.setTimeout(() => pageTitleRef.current?.focus(), 0);
    }
  }

  useEffect(() => {
    if (!user) {
      setServices([]);
      setLoadError(false);
      setPendingAction(null);
      setCardNotice(null);
      setRenewTarget(null);
      return;
    }
    void loadServices();
  }, [loadServices, user]);

  const resetForm = useCallback(() => {
    const emptyForm = createEmptyTransportForm();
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
        weekday_mask:
          form.schedule_type === 'weekly_recurring' ? Number(form.weekday_mask || 0) : null,
      };
      const savedId = editingId;
      const response = savedId
        ? await api.updateTransportService(savedId, body)
        : await api.createTransportService(body);
      const savedService = { ...body, ...response.data } as TransportService;
      setServices((current) =>
        savedId
          ? current.map((service) =>
              service.id === savedId ? { ...service, ...savedService } : service
            )
          : [savedService, ...current]
      );
      setActionMessage(savedId ? 'Transport service updated.' : 'Transport service published.');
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

  async function handlePause(serviceId: string) {
    if (pendingAction) return;
    setPendingAction({ action: 'pause', id: serviceId });
    setCardNotice(null);
    setActionMessage('');
    try {
      const response = await api.pauseTransportService(serviceId);
      setServices((current) =>
        current.map((service) => (service.id === serviceId ? response.data : service))
      );
      setCardNotice({
        id: serviceId,
        title: 'Service paused',
        message: 'This service is no longer shown as active in the marketplace.',
        tone: 'success',
      });
    } catch {
      setCardNotice({
        id: serviceId,
        title: "Service couldn't be paused",
        message: 'The service is still active. Try again.',
        tone: 'error',
      });
    } finally {
      setPendingAction(null);
    }
  }

  async function handleEdit(serviceId: string) {
    if (pendingAction) return;
    setPendingAction({ action: 'edit', id: serviceId });
    setCardNotice(null);
    setActionMessage('');
    try {
      const res = await api.getTransportService(serviceId);
      const svc = res.data;
      const editForm = {
        title: svc.title ?? '',
        schedule_type: svc.schedule_type ?? 'date_range',
        active_from: svc.active_from ?? '',
        active_to: svc.active_to ?? '',
        weekday_mask: svc.weekday_mask ?? null,
        directionality: svc.directionality ?? 'one_way',
        pickup_ds_ids: svc.pickup_ds_ids ?? [],
        dropoff_ds_ids: svc.dropoff_ds_ids ?? [],
        via_ds_ids: svc.via_ds_ids ?? [],
        notes: svc.notes ?? '',
        status: svc.status ?? 'published',
      };
      initialFormRef.current = editForm;
      setForm(editForm);
      setEditingId(serviceId);
      setShowForm(true);
    } catch {
      setCardNotice({
        id: serviceId,
        title: "Service couldn't be opened",
        message: 'Your service was not changed. Try again.',
        tone: 'error',
      });
      window.setTimeout(() => formReturnFocusRef.current?.focus(), 0);
    } finally {
      setPendingAction(null);
    }
  }

  async function handleUnpause(serviceId: string) {
    if (pendingAction) return;
    setPendingAction({ action: 'resume', id: serviceId });
    setCardNotice(null);
    setActionMessage('');
    try {
      const response = await api.unpauseTransportService(serviceId);
      setServices((current) =>
        current.map((service) => (service.id === serviceId ? response.data : service))
      );
      setCardNotice({
        id: serviceId,
        title: 'Service resumed',
        message: 'This service is active in the marketplace again.',
        tone: 'success',
      });
    } catch {
      setCardNotice({
        id: serviceId,
        title: "Service couldn't be resumed",
        message: 'The service is still paused. Try again.',
        tone: 'error',
      });
    } finally {
      setPendingAction(null);
    }
  }

  async function handleDelete(serviceId: string) {
    await api.deleteTransportService(serviceId);
    setServices((current) => current.filter((service) => service.id !== serviceId));
    setActionMessage('Transport service deleted.');
  }

  async function handleRenewService(
    service: TransportService,
    dates: { from: string; to: string }
  ): Promise<void> {
    const response = await api.renewTransportService(service.id, {
      active_from: dates.from,
      active_to: dates.to,
    });
    setServices((current) =>
      current.map((item) => (item.id === service.id ? response.data : item))
    );
    setCardNotice(null);
    setActionMessage('Transport service renewed.');
  }

  const weekdayMask = Number(form.weekday_mask || 0);

  // Summary Metrics calculations
  const today = getColomboDate();
  const statusCounts = services.reduce(
    (acc, service) => {
      const effective = getEffectiveListingStatus(service.status, service.active_to, today);
      if (effective === 'published' || effective === 'paused' || effective === 'expired') {
        acc[effective] += 1;
      }
      return acc;
    },
    { published: 0, paused: 0, expired: 0 }
  );
  const activeServicesCount = statusCounts.published;
  const presentStatusesCount = [
    statusCounts.published,
    statusCounts.paused,
    statusCounts.expired,
  ].filter((count) => count > 0).length;
  const filteredServices =
    statusFilter === 'all' || presentStatusesCount <= 1
      ? services
      : services.filter(
          (service) =>
            getEffectiveListingStatus(service.status, service.active_to, today) === statusFilter
        );
  const showEmptyState = !loading && !loadError && services.length === 0;

  const pickupReachSet = new Set<string>();
  const dropoffReachSet = new Set<string>();
  const viaReachSet = new Set<string>();

  services.forEach((s) => {
    if (getEffectiveListingStatus(s.status, s.active_to, today) === 'published') {
      if (s.pickup_ds_ids) s.pickup_ds_ids.forEach((id) => pickupReachSet.add(id));
      if (s.dropoff_ds_ids) s.dropoff_ds_ids.forEach((id) => dropoffReachSet.add(id));
      if (s.via_ds_ids) s.via_ds_ids.forEach((id) => viaReachSet.add(id));
    }
  });

  const pickupCount = pickupReachSet.size;
  const dropoffCount = dropoffReachSet.size;
  const viaCount = viaReachSet.size;
  const formIsDirty = JSON.stringify(form) !== JSON.stringify(initialFormRef.current);
  const actionsLocked = pendingAction !== null;
  const transportFrom = String(form.active_from ?? '');
  const transportTo = String(form.active_to ?? '');
  const initialTransportFrom = String(initialFormRef.current.active_from ?? '');
  const initialTransportTo = String(initialFormRef.current.active_to ?? '');
  const transportFromMin =
    editingId && transportFrom === initialTransportFrom && initialTransportFrom < today
      ? initialTransportFrom
      : today;
  const transportToFloor = transportFrom > today ? transportFrom : today;
  const transportToMin =
    editingId && transportTo === initialTransportTo && initialTransportTo < transportToFloor
      ? initialTransportTo
      : transportToFloor;

  return (
    <div className="dashboard-container">
      {/* Page Header */}
      <div className="page-header">
        <div>
          <h1 ref={pageTitleRef} className="page-title" tabIndex={-1}>
            Transporter Dashboard
          </h1>
          <p className="page-description">
            Manage services, schedules, pickup areas, and drop-off areas.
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
            {showForm ? 'Close form' : 'Create transport service'}
          </button>
        )}
      </div>

      {contactReadiness && (
        <ContactReadinessNotice
          role="transporter"
          publishedCount={activeServicesCount}
          controls={contactReadiness}
          dismissFocusRef={pageTitleRef}
        />
      )}

      {/* Metrics Strips */}
      {services.length > 0 && (
        <dl
          className="metrics-grid"
          data-testid="metric-band"
          aria-label="Transport activity summary"
        >
          <div className="metric-card">
            <dt className="metric-label">
              <span className="metric-label-full">Active Services</span>
              <span className="metric-label-short" aria-hidden="true">
                Active
              </span>
            </dt>
            <dd className="metric-value-row">
              <span className="metric-value">{activeServicesCount}</span>
              <span className="metric-trend metric-trend-success" aria-hidden="true">
                Live
              </span>
            </dd>
          </div>
          <div className="metric-card">
            <dt className="metric-label">
              <span className="metric-label-full">Pickup Divisions</span>
              <span className="metric-label-short" aria-hidden="true">
                Pickup
              </span>
            </dt>
            <dd className="metric-value-row">
              <span className="metric-value">{pickupCount} DS</span>
              <span className="metric-trend metric-trend-primary" aria-hidden="true">
                Origins
              </span>
            </dd>
          </div>
          <div className="metric-card">
            <dt className="metric-label">
              <span className="metric-label-full">Drop-off Divisions</span>
              <span className="metric-label-short" aria-hidden="true">
                Drop
              </span>
            </dt>
            <dd className="metric-value-row">
              <span className="metric-value">{dropoffCount} DS</span>
              <span className="metric-trend metric-trend-success" aria-hidden="true">
                Destinations
              </span>
            </dd>
          </div>
          <div className="metric-card">
            <dt className="metric-label">
              <span className="metric-label-full">Waypoints (Via)</span>
              <span className="metric-label-short" aria-hidden="true">
                Via
              </span>
            </dt>
            <dd className="metric-value-row">
              <span className="metric-value">{viaCount} DS</span>
              <span className="metric-trend metric-trend-accent" aria-hidden="true">
                Midpoints
              </span>
            </dd>
          </div>
        </dl>
      )}

      {/* Create Modal Dialog Overlay */}
      {showForm && (
        <FormModal
          title={editingId ? 'Edit Transport Service' : 'Create Transport Service'}
          discardDescription={
            editingId
              ? "Your edits to this service won't be saved. Leave without saving?"
              : 'You entered data for this service. Leave without saving?'
          }
          isDirty={formIsDirty}
          onClose={closeForm}
          onSubmit={handleSubmit}
          returnFocusRef={formReturnFocusRef}
          fallbackFocusRef={pageTitleRef}
          submitLabel={editingId ? 'Save changes' : 'Publish service'}
          submitting={saving}
          submittingLabel={editingId ? 'Saving changes...' : 'Publishing service...'}
        >
          <FormErrorSummary
            errors={errors}
            focusKey={validationAttempt}
            targets={TRANSPORT_ERROR_TARGETS}
          />

          <p className="form-section-heading">Service &amp; schedule</p>

          <div className="form-group">
            <label htmlFor="trans-title">Service Title</label>
            <input
              id="trans-title"
              type="text"
              placeholder="e.g. Jaffna-Colombo Daily Express"
              value={String(form.title ?? '')}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              aria-invalid={!!errors.title}
              aria-describedby={errors.title ? 'trans-title-error' : undefined}
            />
            {errors.title && (
              <span id="trans-title-error" className="field-error">
                {errors.title}
              </span>
            )}
          </div>

          <div className="form-row-2">
            <div className="form-group">
              <span id="trans-directionality-label" className="segmented-control-label">
                Trip direction
              </span>
              <div
                role="radiogroup"
                aria-labelledby="trans-directionality-label"
                aria-invalid={!!errors.directionality}
                aria-describedby={errors.directionality ? 'trans-directionality-error' : undefined}
                className="segmented-control"
                data-testid="trans-directionality-radiogroup"
              >
                <label className="segmented-option">
                  <input
                    id="trans-direction-one-way"
                    type="radio"
                    name="trans-directionality"
                    value="one_way"
                    checked={String(form.directionality ?? 'one_way') === 'one_way'}
                    onChange={() => setForm((f) => ({ ...f, directionality: 'one_way' }))}
                  />
                  <span className="segmented-option-label">One way</span>
                </label>
                <label className="segmented-option">
                  <input
                    type="radio"
                    name="trans-directionality"
                    value="bidirectional"
                    checked={String(form.directionality ?? 'one_way') === 'bidirectional'}
                    onChange={() => setForm((f) => ({ ...f, directionality: 'bidirectional' }))}
                  />
                  <span className="segmented-option-label">Round trip</span>
                </label>
              </div>
              {errors.directionality && (
                <span id="trans-directionality-error" className="field-error">
                  {errors.directionality}
                </span>
              )}
            </div>

            <div className="form-group">
              <span id="trans-schedule-label" className="segmented-control-label">
                Schedule
              </span>
              <div
                role="radiogroup"
                aria-labelledby="trans-schedule-label"
                aria-invalid={!!errors.schedule_type}
                aria-describedby={errors.schedule_type ? 'trans-schedule-error' : undefined}
                className="segmented-control"
                data-testid="trans-schedule-radiogroup"
              >
                <label className="segmented-option">
                  <input
                    id="trans-schedule-date-range"
                    type="radio"
                    name="trans-schedule"
                    value="date_range"
                    checked={String(form.schedule_type ?? 'date_range') === 'date_range'}
                    onChange={() => setForm((f) => ({ ...f, schedule_type: 'date_range' }))}
                  />
                  <span className="segmented-option-label">One-off</span>
                </label>
                <label className="segmented-option">
                  <input
                    type="radio"
                    name="trans-schedule"
                    value="weekly_recurring"
                    checked={String(form.schedule_type ?? 'date_range') === 'weekly_recurring'}
                    onChange={() => setForm((f) => ({ ...f, schedule_type: 'weekly_recurring' }))}
                  />
                  <span className="segmented-option-label">Weekly</span>
                </label>
              </div>
              {errors.schedule_type && (
                <span id="trans-schedule-error" className="field-error">
                  {errors.schedule_type}
                </span>
              )}
            </div>
          </div>

          <div className="form-row-2">
            <div className="form-group">
              <label htmlFor="trans-from">Active from</label>
              <input
                id="trans-from"
                type="date"
                min={transportFromMin}
                value={String(form.active_from ?? '')}
                onChange={(e) => setForm((f) => ({ ...f, active_from: e.target.value }))}
                aria-invalid={!!errors.active_from}
                aria-describedby={errors.active_from ? 'trans-from-error' : undefined}
              />
              {errors.active_from && (
                <span id="trans-from-error" className="field-error">
                  {errors.active_from}
                </span>
              )}
            </div>

            <div className="form-group">
              <label htmlFor="trans-to">Active to</label>
              <input
                id="trans-to"
                type="date"
                min={transportToMin}
                value={String(form.active_to ?? '')}
                onChange={(e) => setForm((f) => ({ ...f, active_to: e.target.value }))}
                aria-invalid={!!errors.active_to}
                aria-describedby={errors.active_to ? 'trans-to-error' : undefined}
              />
              {errors.active_to && (
                <span id="trans-to-error" className="field-error">
                  {errors.active_to}
                </span>
              )}
            </div>
          </div>

          {form.schedule_type === 'weekly_recurring' && (
            <div className="form-group weekday-selector">
              <span id="trans-weekday-label" className="segmented-control-label">
                Weekdays Active
              </span>
              <div
                className="weekday-chips"
                role="group"
                aria-labelledby="trans-weekday-label"
                aria-invalid={!!errors.weekday_mask}
                aria-describedby={errors.weekday_mask ? 'trans-weekday-error' : undefined}
              >
                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day, i) => {
                  const mask = 1 << i;
                  const selected = (weekdayMask & mask) !== 0;
                  return (
                    <button
                      id={`trans-weekday-${day.toLowerCase()}`}
                      key={day}
                      type="button"
                      className={selected ? 'active' : ''}
                      onClick={() => {
                        const next = selected ? weekdayMask & ~mask : weekdayMask | mask;
                        setForm((f) => ({ ...f, weekday_mask: next }));
                      }}
                      aria-pressed={selected}
                    >
                      {day}
                    </button>
                  );
                })}
              </div>
              {errors.weekday_mask && (
                <span id="trans-weekday-error" className="field-error">
                  {errors.weekday_mask}
                </span>
              )}
            </div>
          )}

          <p className="form-section-heading">Coverage areas</p>

          <div className="form-group">
            <label>Pickup locations</label>
            <DsSelector
              triggerId="trans-pickup"
              mode="transport_service"
              transportPickerMode="pickup"
              ariaInvalid={!!errors.pickup_ds_ids}
              ariaDescribedBy={errors.pickup_ds_ids ? 'trans-pickup-error' : undefined}
              value={{
                pickup_ds_ids: (form.pickup_ds_ids as string[]) ?? [],
                dropoff_ds_ids: (form.dropoff_ds_ids as string[]) ?? [],
                via_ds_ids: (form.via_ds_ids as string[]) ?? [],
              }}
              onChange={(v) =>
                setForm((f) => ({
                  ...f,
                  pickup_ds_ids: v.pickup_ds_ids,
                  dropoff_ds_ids: v.dropoff_ds_ids,
                  via_ds_ids: v.via_ds_ids,
                }))
              }
            />
            {errors.pickup_ds_ids && (
              <span id="trans-pickup-error" className="field-error">
                {errors.pickup_ds_ids}
              </span>
            )}
          </div>

          <div className="form-group">
            <label>Drop-off locations</label>
            <DsSelector
              triggerId="trans-dropoff"
              mode="transport_service"
              transportPickerMode="dropoff"
              ariaInvalid={!!errors.dropoff_ds_ids}
              ariaDescribedBy={errors.dropoff_ds_ids ? 'trans-dropoff-error' : undefined}
              value={{
                pickup_ds_ids: (form.pickup_ds_ids as string[]) ?? [],
                dropoff_ds_ids: (form.dropoff_ds_ids as string[]) ?? [],
                via_ds_ids: (form.via_ds_ids as string[]) ?? [],
              }}
              onChange={(v) =>
                setForm((f) => ({
                  ...f,
                  pickup_ds_ids: v.pickup_ds_ids,
                  dropoff_ds_ids: v.dropoff_ds_ids,
                  via_ds_ids: v.via_ds_ids,
                }))
              }
            />
            {errors.dropoff_ds_ids && (
              <span id="trans-dropoff-error" className="field-error">
                {errors.dropoff_ds_ids}
              </span>
            )}
          </div>

          <div className="form-group">
            <span id="trans-via-label" className="segmented-control-label">
              Route via (optional)
            </span>
            <span className="field-hint" id="trans-via-helper">
              Areas this service can pass through between pickup and drop-off.
            </span>
            <DsSelector
              triggerId="trans-via"
              mode="transport_service"
              transportPickerMode="via"
              ariaInvalid={!!errors.via_ds_ids}
              ariaDescribedBy={
                errors.via_ds_ids ? 'trans-via-helper trans-via-error' : 'trans-via-helper'
              }
              value={{
                pickup_ds_ids: (form.pickup_ds_ids as string[]) ?? [],
                dropoff_ds_ids: (form.dropoff_ds_ids as string[]) ?? [],
                via_ds_ids: (form.via_ds_ids as string[]) ?? [],
              }}
              onChange={(v) =>
                setForm((f) => ({
                  ...f,
                  pickup_ds_ids: v.pickup_ds_ids,
                  dropoff_ds_ids: v.dropoff_ds_ids,
                  via_ds_ids: v.via_ds_ids,
                }))
              }
            />
            {errors.via_ds_ids && (
              <span id="trans-via-error" className="field-error">
                {errors.via_ds_ids}
              </span>
            )}
          </div>

          <p className="form-section-heading">Additional details</p>

          <div className="form-group">
            <label htmlFor="trans-notes">Notes / Route Details</label>
            <textarea
              id="trans-notes"
              rows={3}
              placeholder="Add vehicle, cargo, or route details (optional)"
              value={String(form.notes ?? '')}
              onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
              aria-invalid={!!errors.notes}
              aria-describedby={errors.notes ? 'trans-notes-error' : undefined}
            />
            {errors.notes && (
              <span id="trans-notes-error" className="field-error">
                {errors.notes}
              </span>
            )}
          </div>
        </FormModal>
      )}

      {renewTarget && (
        <RenewListingDialog
          kind="service"
          returnFocusRef={renewTriggerRef}
          fallbackFocusRef={pageTitleRef}
          onClose={() => setRenewTarget(null)}
          onRenew={(dates) => handleRenewService(renewTarget, dates)}
        />
      )}

      {deleteTarget && (
        <ConfirmActionDialog
          title="Delete transport service?"
          description={`${deleteTarget.title} will be removed from your workspace and the marketplace. You cannot restore it.`}
          confirmLabel="Delete service"
          confirmingLabel="Deleting service..."
          fallbackFocusRef={pageTitleRef}
          returnFocusRef={deleteTriggerRef}
          onClose={() => setDeleteTarget(null)}
          onConfirm={() => handleDelete(deleteTarget.id)}
        />
      )}

      {/* Services Listings Section */}
      <div className="listings-section">
        {services.length > 0 && (
          <div className="card-list-header">
            <div className="card-list-title-group">
              <h2 className="section-title">Your Services</h2>
              <span className="page-description">
                {services.length} service{services.length === 1 ? '' : 's'} · {activeServicesCount}{' '}
                active
              </span>
            </div>
            {presentStatusesCount > 1 && (
              <div
                className="dashboard-status-filters"
                role="group"
                aria-label="Filter services by status"
              >
                {(
                  [
                    { key: 'all', label: 'All', count: services.length },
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
            title="Services couldn't be loaded"
            message="Your saved services were not changed. Check your connection and try again."
            actionAriaLabel="Retry loading services"
            busy={loading}
            onAction={() => void retryServices()}
          />
        )}

        <TradeDealsSection
          deals={deals}
          role="transporter"
          mode="active"
          onDealUpdated={(updated) => {
            setDeals((current) => current.map((d) => (d.id === updated.id ? updated : d)));
            if (updated.status === 'confirmed') {
              setActionMessage('Trip confirmed! Ready for pickup code verification.');
            } else if (updated.status === 'picked_up') {
              setActionMessage('Pickup verified. Goods are in transit.');
            } else if (updated.status === 'delivered') {
              setActionMessage('Delivery verified and trip completed.');
            } else if (updated.status === 'cancelled') {
              setActionMessage('Trade deal cancelled.');
            }
          }}
        />

        {loadError && services.length === 0 ? null : loading && services.length === 0 ? (
          <div className="dashboard-loading-state">
            <p className="loading-status-bar" role="status" aria-live="polite">
              Loading services...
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
        ) : services.length === 0 ? (
          <div className="empty-state-card">
            <div className="empty-state-icon tone-transport">
              <Truck size={28} strokeWidth={1.75} aria-hidden="true" />
            </div>
            <h3>No transport services yet</h3>
            <p>
              Create a transport service with pickup and drop-off areas to help buyers and sellers
              move goods.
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
              Create your first service
            </button>
            <ol className="empty-state-steps" aria-label="How it works">
              <li>
                <span className="empty-state-step-num" aria-hidden="true">
                  1
                </span>
                <span>Set recurring or one-off schedule</span>
              </li>
              <li>
                <span className="empty-state-step-num" aria-hidden="true">
                  2
                </span>
                <span>Map pickup, drop-off &amp; via routes</span>
              </li>
              <li>
                <span className="empty-state-step-num" aria-hidden="true">
                  3
                </span>
                <span>Connect with buyers &amp; sellers directly</span>
              </li>
            </ol>
          </div>
        ) : (
          <div className="offers-grid-list">
            {filteredServices.map((svc) => {
              const cardBusy = pendingAction?.id === svc.id;
              const effectiveStatus = getEffectiveListingStatus(svc.status, svc.active_to, today);
              // Parse weekday recurring text
              const activeDaysList: string[] = [];
              if (svc.schedule_type === 'weekly_recurring' && svc.weekday_mask !== null) {
                const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
                days.forEach((d, i) => {
                  if ((svc.weekday_mask! & (1 << i)) !== 0) {
                    activeDaysList.push(d);
                  }
                });
              }
              const pickupSummary = resolveAreaSummary(svc.pickup_ds_ids, dsNameMap);
              const dropoffSummary = resolveAreaSummary(svc.dropoff_ds_ids, dsNameMap);
              const pickupExtra =
                pickupSummary.extraCount > 0
                  ? ` +${pluralize(pickupSummary.extraCount, 'pickup')}`
                  : '';
              const dropoffExtra =
                dropoffSummary.extraCount > 0
                  ? ` +${pluralize(dropoffSummary.extraCount, 'drop-off')}`
                  : '';
              const viaCount = (svc.via_ds_ids ?? []).length;

              return (
                <div
                  key={svc.id}
                  className={`card offer-card-item transport-card ${effectiveStatus === 'paused' ? 'paused' : ''} ${effectiveStatus === 'expired' ? 'expired' : ''}`.trim()}
                  aria-busy={cardBusy || undefined}
                >
                  <div className="offer-card-main-info">
                    <div className="product-row">
                      <span className="product-name">{svc.title}</span>
                      <span className={`badge status-badge status-${effectiveStatus}`}>
                        {effectiveStatus === 'published'
                          ? 'Active'
                          : effectiveStatus === 'expired'
                            ? 'Expired'
                            : effectiveStatus}
                      </span>
                    </div>

                    <div className="offer-meta">
                      <span className="meta-item route-meta-item">
                        <Route size={14} aria-hidden="true" />
                        <span className="route-summary">
                          <strong>{pickupSummary.firstName}</strong>
                          {pickupExtra}
                          <ArrowRight
                            className="route-summary-arrow"
                            size={14}
                            aria-hidden="true"
                          />{' '}
                          to <strong>{dropoffSummary.firstName}</strong>
                          {dropoffExtra}
                          {viaCount > 0 ? ` · ${pluralize(viaCount, 'via point')}` : ''}
                        </span>
                      </span>
                      <span className="meta-item">
                        <Calendar size={14} aria-hidden="true" /> Schedule:{' '}
                        {svc.schedule_type === 'date_range' ? (
                          <DateRange from={svc.active_from} to={svc.active_to} />
                        ) : (
                          <strong>Weekly: {activeDaysList.join(', ') || 'No days selected'}</strong>
                        )}
                      </span>
                      <span className="meta-item">
                        <ArrowLeftRight size={14} aria-hidden="true" /> Direction:{' '}
                        <strong>
                          {svc.directionality === 'one_way' ? 'One Way' : 'Round trip'}
                        </strong>
                      </span>
                    </div>

                    {svc.notes && (
                      <p className="service-notes-text">
                        <strong>Route Info:</strong> {svc.notes}
                      </p>
                    )}
                  </div>

                  <div className="offer-actions">
                    {effectiveStatus === 'expired' && (
                      <button
                        ref={renewTarget?.id === svc.id ? renewTriggerRef : undefined}
                        type="button"
                        className="btn btn-primary btn-sm offer-primary-action"
                        onClick={(event) => {
                          renewTriggerRef.current = event.currentTarget;
                          setActionMessage('');
                          setCardNotice(null);
                          setRenewTarget(svc);
                        }}
                        disabled={actionsLocked}
                      >
                        <RefreshCw size={16} aria-hidden="true" />
                        Renew service
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={(event) => {
                        formReturnFocusRef.current = event.currentTarget;
                        void handleEdit(svc.id);
                      }}
                      disabled={actionsLocked}
                    >
                      {pendingAction?.id === svc.id && pendingAction.action === 'edit'
                        ? 'Opening...'
                        : 'Edit'}
                    </button>
                    {effectiveStatus === 'published' && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => void handlePause(svc.id)}
                        disabled={actionsLocked}
                      >
                        {pendingAction?.id === svc.id && pendingAction.action === 'pause'
                          ? 'Pausing...'
                          : 'Pause'}
                      </button>
                    )}
                    {effectiveStatus === 'paused' && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => void handleUnpause(svc.id)}
                        disabled={actionsLocked}
                      >
                        {pendingAction?.id === svc.id && pendingAction.action === 'resume'
                          ? 'Resuming...'
                          : 'Resume'}
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-danger-ghost btn-sm offer-delete-button"
                      aria-label={`Delete ${svc.title}`}
                      title={`Delete ${svc.title}`}
                      disabled={actionsLocked}
                      onClick={(event) => {
                        deleteTriggerRef.current = event.currentTarget;
                        event.currentTarget.focus();
                        setActionMessage('');
                        setCardNotice(null);
                        setDeleteTarget(svc);
                      }}
                    >
                      <Trash2 size={16} aria-hidden="true" />
                      Delete
                    </button>
                  </div>

                  {cardNotice?.id === svc.id && (
                    <WorkspaceNotice
                      title={cardNotice.title}
                      message={cardNotice.message}
                      tone={cardNotice.tone}
                      onDismiss={() => setCardNotice(null)}
                    />
                  )}
                </div>
              );
            })}
          </div>
        )}

        <TradeDealsSection
          deals={deals}
          role="transporter"
          mode="past"
          onDealUpdated={(updated) =>
            setDeals((current) => current.map((d) => (d.id === updated.id ? updated : d)))
          }
        />
      </div>
    </div>
  );
}
