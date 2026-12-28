import { useId, useRef, useState } from 'react';
import {
  CalendarDays,
  Check,
  ChevronDown,
  ChevronUp,
  CircleAlert,
  Handshake,
  MapPin,
  Package,
  RefreshCw,
  Truck,
  UserRoundSearch,
  X,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type {
  BuyerMatchResult,
  ContactRevealResponse,
  SellerMatchResult,
  TransportSuggestion,
} from '../types';
import { revealContact } from '../api';
import { formatDateRangeUtc, resolveDsName } from '../display';
import { getMatchReadiness } from '../match-readiness';
import ContactActions from './ContactActions';
import DateRange from './DateRange';

function formatMoney(cents: number): string {
  const rupees = cents / 100;
  if (cents % 100 === 0) return `Rs. ${rupees.toFixed(0)}`;
  return `Rs. ${rupees.toFixed(2)}`;
}

function timeAgo(isoDate: string | null | undefined): string {
  if (!isoDate) return '';
  const then = new Date(isoDate).getTime();
  const now = Date.now();
  const diffMs = now - then;
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  if (diffDays <= 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays} days ago`;
  const weeks = Math.floor(diffDays / 7);
  if (diffDays < 30) return `${weeks} week${weeks === 1 ? '' : 's'} ago`;
  const months = Math.floor(diffDays / 30);
  return `${months} month${months === 1 ? '' : 's'} ago`;
}

function formatAreaList(ids: string[] | undefined, dsNameMap: Record<string, string>): string {
  const clean = (ids ?? []).filter(
    (id): id is string => typeof id === 'string' && id.trim().length > 0
  );
  if (clean.length === 0) return '';
  const first = resolveDsName(clean[0], dsNameMap);
  return clean.length > 1 ? `${first} +${clean.length - 1} more` : first;
}

type Props = {
  result: BuyerMatchResult | SellerMatchResult;
  view: 'buyer' | 'seller';
  dsNameMap?: Record<string, string>;
  onProposeDeal?: () => void;
};

type RevealedContact = ContactRevealResponse['data'];

type SignalTone = 'success' | 'warning' | 'error' | 'info';

function MatchSignal({
  className = '',
  detail,
  icon: Icon,
  label,
  tone,
}: {
  className?: string;
  detail: string;
  icon: LucideIcon;
  label: string;
  tone: SignalTone;
}) {
  return (
    <li className={`match-signal tone-${tone} ${className}`.trim()}>
      <span className={`comp-chip ${tone}`} data-testid="label">
        <Icon size={13} strokeWidth={2.5} aria-hidden="true" />
        {label}
      </span>
      <span className="match-signal-detail">{detail}</span>
    </li>
  );
}

export default function MatchCard({ result, view, dsNameMap = {}, onProposeDeal }: Props) {
  const detailsId = useId();
  const titleId = useId();
  const revealErrorId = `${titleId}-contact-error`;
  const [detailsExpanded, setDetailsExpanded] = useState(false);
  const [revealed, setRevealed] = useState<RevealedContact | null>(null);
  const [revealing, setRevealing] = useState(false);
  const [revealError, setRevealError] = useState<string | null>(null);
  const [transporterRevealed, setTransporterRevealed] = useState<
    Record<string, RevealedContact | null>
  >({});
  const [transporterRevealing, setTransporterRevealing] = useState<Record<string, boolean>>({});
  const [transporterRevealErrors, setTransporterRevealErrors] = useState<
    Record<string, string | null>
  >({});
  const revealButtonRef = useRef<HTMLButtonElement>(null);
  const revealedPanelRef = useRef<HTMLDivElement>(null);
  const transporterButtonRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const transporterPanelRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const report = result.report;
  const readiness = getMatchReadiness(report);

  // Identify the counterpart listing
  const counterpart =
    view === 'buyer'
      ? (result as BuyerMatchResult).sell_offer
      : (result as SellerMatchResult).buy_request;

  const counterpartId = counterpart.id;
  const targetType = view === 'buyer' ? 'sell_offer' : 'buy_request';
  const counterpartRole = view === 'buyer' ? 'Seller' : 'Buyer';

  function focusRevealedActions(getContainer: () => HTMLElement | null) {
    window.setTimeout(() => {
      const container = getContainer();
      const firstAction = container?.querySelector<HTMLElement>('a.contact-action[href]');
      const ownerHeading = container?.querySelector<HTMLElement>('.contact-owner-name');
      (firstAction ?? ownerHeading)?.focus();
    }, 0);
  }

  const title =
    counterpart.title ||
    `${counterpart.product_id.replace('prod_', '').replace('_', ' ').toUpperCase()}`;
  const quantity =
    view === 'buyer'
      ? (result as BuyerMatchResult).sell_offer.quantity_available
      : (result as SellerMatchResult).buy_request.quantity_required;
  const price =
    view === 'buyer'
      ? (result as BuyerMatchResult).sell_offer.min_price_lkr_cents
      : (result as SellerMatchResult).buy_request.max_price_lkr_cents;
  const dateFrom =
    view === 'buyer'
      ? (result as BuyerMatchResult).sell_offer.available_from
      : (result as SellerMatchResult).buy_request.needed_from;
  const dateTo =
    view === 'buyer'
      ? (result as BuyerMatchResult).sell_offer.available_to
      : (result as SellerMatchResult).buy_request.needed_to;
  const timingLabel = view === 'buyer' ? 'Available' : 'Needed';
  const locationIds =
    view === 'buyer'
      ? [(result as BuyerMatchResult).sell_offer.origin_ds_id]
      : ((result as SellerMatchResult).buy_request.collection_ds_ids ?? []);
  const presentLocationIds = locationIds.filter(
    (id): id is string => typeof id === 'string' && id.trim().length > 0
  );
  const locationText = presentLocationIds.length
    ? presentLocationIds.map((id) => resolveDsName(id, dsNameMap)).join(', ')
    : 'Not specified';

  const totalValue = formatMoney(price * quantity);

  async function handleRevealContact() {
    if (revealed || revealing) return;
    setRevealing(true);
    setRevealError(null);
    try {
      const res = await revealContact(targetType, counterpartId);
      setRevealed(res.data);
      focusRevealedActions(() => revealedPanelRef.current);
    } catch (err) {
      setRevealError(err instanceof Error ? err.message : 'Failed to reveal contact');
      window.setTimeout(() => revealButtonRef.current?.focus(), 0);
    } finally {
      setRevealing(false);
    }
  }

  async function handleRevealTransporter(serviceId: string) {
    if (transporterRevealed[serviceId] || transporterRevealing[serviceId]) return;
    setTransporterRevealing((prev) => ({ ...prev, [serviceId]: true }));
    setTransporterRevealErrors((prev) => ({ ...prev, [serviceId]: null }));
    try {
      const res = await revealContact('transport_service', serviceId);
      setTransporterRevealed((prev) => ({
        ...prev,
        [serviceId]: res.data,
      }));
      focusRevealedActions(() => transporterPanelRefs.current[serviceId]);
    } catch (err) {
      setTransporterRevealErrors((prev) => ({
        ...prev,
        [serviceId]: err instanceof Error ? err.message : 'Failed to reveal transporter contact',
      }));
      window.setTimeout(() => transporterButtonRefs.current[serviceId]?.focus(), 0);
    } finally {
      setTransporterRevealing((prev) => ({ ...prev, [serviceId]: false }));
    }
  }

  const priceSignal =
    report.price.status === 'matched'
      ? {
          detail:
            report.price.buyer_headroom_lkr_cents > 0
              ? `${formatMoney(report.price.buyer_headroom_lkr_cents)} buyer headroom`
              : 'At the asking price',
          icon: Check,
          label: 'Price Match',
          tone: 'success' as const,
        }
      : report.price.status === 'gap' && report.price.gap_lkr_cents > 0
        ? {
            detail: `Seller needs ${formatMoney(report.price.gap_lkr_cents)} more`,
            icon: X,
            label: `Price Gap ${formatMoney(report.price.gap_lkr_cents)}`,
            tone: 'error' as const,
          }
        : report.price.status === 'gap'
          ? {
              detail:
                report.price.gap_lkr_cents === 0
                  ? 'At the asking price'
                  : `${formatMoney(Math.abs(report.price.gap_lkr_cents))} above asking price`,
              icon: Check,
              label: 'Within Budget',
              tone: 'success' as const,
            }
          : {
              detail: 'Price comparison unavailable',
              icon: CircleAlert,
              label: 'Price Unknown',
              tone: 'info' as const,
            };

  const quantitySignal =
    report.quantity.status === 'full'
      ? {
          detail: `${report.quantity.matched_quantity} ${report.quantity.unit} available`,
          icon: Package,
          label: 'Full Quantity',
          tone: 'success' as const,
        }
      : report.quantity.status === 'partial'
        ? {
            detail: `${report.quantity.matched_quantity} of ${report.quantity.buyer_required_quantity} ${report.quantity.unit}`,
            icon: Package,
            label: 'Partial Quantity',
            tone: 'warning' as const,
          }
        : {
            detail: 'No quantity currently available',
            icon: Package,
            label: 'No Quantity',
            tone: 'error' as const,
          };

  const dateSignal =
    report.date.status === 'overlap'
      ? {
          detail:
            report.date.overlap_from && report.date.overlap_to
              ? formatDateRangeUtc(report.date.overlap_from, report.date.overlap_to)
              : 'Date ranges overlap',
          icon: CalendarDays,
          label: 'Dates Overlap',
          tone: 'success' as const,
        }
      : report.date.status === 'unknown'
        ? {
            detail: 'Date comparison unavailable',
            icon: CalendarDays,
            label: 'Dates Unknown',
            tone: 'info' as const,
          }
        : {
            detail: `${report.date.gap_days} day${report.date.gap_days === 1 ? '' : 's'} apart`,
            icon: CalendarDays,
            label: `Date Mismatch (${report.date.gap_days} day${report.date.gap_days === 1 ? '' : 's'})`,
            tone: 'warning' as const,
          };

  const locationSignal =
    report.location.status === 'direct'
      ? {
          detail: 'Pickup and collection areas overlap',
          icon: MapPin,
          label: 'Direct Location match',
          tone: 'success' as const,
        }
      : report.location.status === 'transport_needed'
        ? {
            detail: 'Pickup and collection areas differ',
            icon: MapPin,
            label: 'Location Gap',
            tone: 'warning' as const,
          }
        : {
            detail: 'Location comparison unavailable',
            icon: MapPin,
            label: 'Location Unknown',
            tone: 'info' as const,
          };

  const transporterCount = report.transport.suggestions.length;
  const transportSignal =
    report.transport.status === 'available'
      ? {
          detail: `${transporterCount} transporter${transporterCount === 1 ? '' : 's'} available`,
          icon: Truck,
          label: 'Transport Available',
          tone: 'success' as const,
        }
      : report.transport.status === 'not_found'
        ? {
            detail: 'No route currently covers both areas',
            icon: Truck,
            label: 'No Transport Found',
            tone: 'warning' as const,
          }
        : report.transport.status === 'not_checked'
          ? {
              detail: 'Route options have not been checked',
              icon: Truck,
              label: 'Transport Not Checked',
              tone: 'info' as const,
            }
          : {
              detail: 'Direct handoff is possible',
              icon: Truck,
              label: 'Transport Not Needed',
              tone: 'success' as const,
            };

  return (
    <article
      aria-labelledby={titleId}
      className={`match-card ${readiness.status === 'ready' ? 'ready-match-border' : ''}`}
      data-testid="match-card"
    >
      <div className="match-header">
        <div className="match-buyer-info">
          <span className="buyer-listing-title" id={titleId}>
            {title}
          </span>
          <span className="match-commercial-summary">
            {formatMoney(price)} / {report.quantity.unit}
            <span aria-hidden="true"> · </span>
            {quantity} {report.quantity.unit}
            <span aria-hidden="true"> · </span>
            {totalValue} total
          </span>
        </div>
        <span className={`match-readiness readiness-${readiness.status}`}>
          {readiness.status === 'ready' ? (
            <Check size={14} strokeWidth={2.5} aria-hidden="true" />
          ) : (
            <CircleAlert size={14} strokeWidth={2.5} aria-hidden="true" />
          )}
          <span>{readiness.label}</span>
        </span>
      </div>

      <ul className="compatibility-grid" aria-label="Compatibility breakdown">
        <MatchSignal {...priceSignal} />
        <MatchSignal {...quantitySignal} />
        <MatchSignal {...dateSignal} />
        <MatchSignal {...locationSignal} />
        <MatchSignal {...transportSignal} className="transport-signal" />
      </ul>

      <div className="match-card-actions">
        {revealed ? (
          <div
            ref={revealedPanelRef}
            className="revealed-contact-panel animate-pop-in"
            role="status"
            aria-label={`${counterpartRole} contact revealed`}
          >
            <ContactActions contact={revealed} />
          </div>
        ) : (
          <button
            ref={revealButtonRef}
            type="button"
            className="btn btn-primary match-contact-btn"
            onClick={handleRevealContact}
            disabled={revealing}
            aria-busy={revealing || undefined}
            aria-describedby={revealError ? revealErrorId : undefined}
            aria-label={revealError ? `Try ${counterpartRole} contact again` : undefined}
          >
            {revealError ? (
              <RefreshCw size={17} aria-hidden="true" />
            ) : (
              <UserRoundSearch size={17} aria-hidden="true" />
            )}
            {revealing
              ? 'Revealing...'
              : revealError
                ? 'Try again'
                : `Reveal ${counterpartRole} Contact`}
          </button>
        )}
        <button
          type="button"
          className="btn btn-secondary match-disclosure-btn"
          aria-controls={detailsId}
          aria-expanded={detailsExpanded}
          onClick={() => setDetailsExpanded((expanded) => !expanded)}
        >
          {detailsExpanded ? (
            <ChevronUp size={17} aria-hidden="true" />
          ) : (
            <ChevronDown size={17} aria-hidden="true" />
          )}
          {detailsExpanded ? 'Hide details' : 'View details'}
        </button>
        {revealError && !revealed && (
          <div className="reveal-error-banner" id={revealErrorId} role="alert">
            <CircleAlert size={17} aria-hidden="true" />
            <span>{revealError}</span>
          </div>
        )}
      </div>

      <div className="match-expanded-content" id={detailsId} hidden={!detailsExpanded}>
        <div className="match-details-panel">
          <div className="match-details-col">
            <span className="col-label">
              {view === 'buyer' ? 'Seller Offer Details' : 'Buyer Request Details'}
            </span>
            <span className="col-val match-primary-value">
              {formatMoney(price)} / {report.quantity.unit} ({quantity} {report.quantity.unit})
            </span>
            <span className="buyer-meta">Total value: {totalValue}</span>
            {report.price.status === 'matched' && report.price.buyer_headroom_lkr_cents > 0 && (
              <span className="buyer-meta match-detail-positive">
                Buyer can pay up to {formatMoney(report.price.buyer_headroom_lkr_cents)} more
              </span>
            )}
            {report.price.status === 'gap' && report.price.gap_lkr_cents > 0 && (
              <span className="buyer-meta match-detail-negative">
                Seller needs {formatMoney(report.price.gap_lkr_cents)} more to match
              </span>
            )}
          </div>

          <div className="match-details-col">
            <span className="col-label">Timing &amp; Location</span>
            <span className="col-val">
              {timingLabel}:{' '}
              {dateFrom && dateTo ? <DateRange from={dateFrom} to={dateTo} /> : 'Not specified'}
            </span>
            <span className="buyer-meta">DS division: {locationText}</span>
            {report.date.status === 'overlap' &&
              report.date.overlap_from &&
              report.date.overlap_to && (
                <span className="buyer-meta match-detail-positive">
                  Overlap: <DateRange from={report.date.overlap_from} to={report.date.overlap_to} />
                </span>
              )}
          </div>
        </div>

        {onProposeDeal && (
          <div className="match-deal-cta">
            <span className="match-deal-cta-copy">
              Lock in price, quantity &amp; transport with 3-way confirmation.
            </span>
            <button type="button" className="btn btn-primary btn-sm" onClick={onProposeDeal}>
              <Handshake size={16} aria-hidden="true" />
              Propose trade deal
            </button>
          </div>
        )}

        {counterpart.notes && (
          <div className="match-notes-box">
            <span className="col-label">Notes</span>
            <p className="match-notes-text">{counterpart.notes}</p>
          </div>
        )}

        {report.transport.status === 'available' && report.transport.suggestions.length > 0 && (
          <div className="transport-suggestion-box">
            <div className="trans-box-title">
              <Truck size={15} strokeWidth={2.5} aria-hidden="true" />
              Transport options
            </div>
            <div className="transporter-options-grid">
              {report.transport.suggestions.slice(0, 3).map((s: TransportSuggestion) => {
                const tRevealed = transporterRevealed[s.service_id];
                const tRevealing = transporterRevealing[s.service_id];
                const tRevealError = transporterRevealErrors[s.service_id];
                const transporterErrorId = `${detailsId}-${s.service_id}-contact-error`;

                return (
                  <div key={s.service_id} className="transporter-opt-card animate-fade-in">
                    <div className="transporter-name-row">
                      <span className="transporter-name">{s.title}</span>
                      <span className="badge badge-success">
                        {s.directionality.replace('_', ' ')}
                      </span>
                    </div>
                    <span className="transporter-schedule">{s.schedule_summary}</span>
                    <span className="transporter-route">
                      {(() => {
                        const pickupText = formatAreaList(s.matched_pickup_ds_ids, dsNameMap);
                        const dropoffText = formatAreaList(s.matched_dropoff_ds_ids, dsNameMap);
                        if (pickupText && dropoffText) return `${pickupText} → ${dropoffText}`;
                        return `Covers ${(s.matched_pickup_ds_ids ?? []).length} pickup and ${(s.matched_dropoff_ds_ids ?? []).length} drop-off area(s)`;
                      })()}
                    </span>

                    {tRevealed ? (
                      <div
                        ref={(panel) => {
                          transporterPanelRefs.current[s.service_id] = panel;
                        }}
                        className="revealed-transporter-info animate-pop-in"
                        role="status"
                        aria-label={`Transporter contact revealed for ${s.title}`}
                      >
                        <ContactActions contact={tRevealed} />
                      </div>
                    ) : (
                      <>
                        <button
                          ref={(button) => {
                            transporterButtonRefs.current[s.service_id] = button;
                          }}
                          type="button"
                          className="btn btn-secondary btn-sm transporter-contact-btn"
                          onClick={() => handleRevealTransporter(s.service_id)}
                          disabled={tRevealing}
                          aria-busy={tRevealing || undefined}
                          aria-describedby={tRevealError ? transporterErrorId : undefined}
                          aria-label={
                            tRevealing
                              ? `Loading transporter contact for ${s.title}`
                              : tRevealError
                                ? `Try transporter contact for ${s.title} again`
                                : `View transporter contact for ${s.title}`
                          }
                        >
                          {tRevealError ? (
                            <RefreshCw size={15} aria-hidden="true" />
                          ) : (
                            <Truck size={15} aria-hidden="true" />
                          )}
                          {tRevealing ? 'Loading...' : tRevealError ? 'Try again' : 'View contact'}
                        </button>
                        {tRevealError && (
                          <div
                            className="transporter-reveal-error"
                            id={transporterErrorId}
                            role="alert"
                          >
                            <CircleAlert size={15} aria-hidden="true" />
                            <span>{tRevealError}</span>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="match-posted-time">
          <span className="buyer-meta">
            Posted {timeAgo(counterpart.published_at ?? counterpart.created_at)}
          </span>
        </div>
      </div>
    </article>
  );
}
