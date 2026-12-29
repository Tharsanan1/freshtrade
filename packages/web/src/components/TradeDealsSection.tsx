import { useState } from 'react';
import {
  Check,
  CheckCircle2,
  CircleAlert,
  Clock,
  Handshake,
  KeyRound,
  PackageCheck,
  Star,
  Truck,
  X,
  Zap,
} from 'lucide-react';
import { cancelDeal, confirmDeal, confirmDealDelivery, rateDeal, recordDealPickup } from '../api';
import type { DealStatus, PartyRatingSummary, Role, TradeDeal } from '../types';

function formatMoney(cents: number): string {
  const rupees = cents / 100;
  return cents % 100 === 0 ? `Rs. ${rupees.toFixed(0)}` : `Rs. ${rupees.toFixed(2)}`;
}

const STATUS_META: Record<DealStatus, { label: string; className: string }> = {
  proposed: { label: 'Awaiting Confirmation', className: 'is-proposed' },
  confirmed: { label: 'Confirmed · Ready for Pickup', className: 'is-confirmed' },
  picked_up: { label: 'In Transit', className: 'is-transit' },
  delivered: { label: 'Delivered & Settled', className: 'is-delivered' },
  cancelled: { label: 'Cancelled', className: 'is-cancelled' },
};

function renderPartyRating(summary: PartyRatingSummary | null | undefined) {
  if (!summary || summary.count === 0 || summary.avg === null) return null;
  return (
    <span className="deal-party-rating" aria-label={`Rated ${summary.avg.toFixed(1)} out of 5`}>
      <Star size={11} aria-hidden="true" />
      {summary.avg.toFixed(1)} ({summary.count})
    </span>
  );
}

type Props = {
  deals: TradeDeal[];
  role: Role;
  mode: 'active' | 'past';
  onDealUpdated: (deal: TradeDeal) => void;
};

export default function TradeDealsSection({ deals, role, mode, onDealUpdated }: Props) {
  const [busyDealId, setBusyDealId] = useState<string | null>(null);
  const [errorByDeal, setErrorByDeal] = useState<Record<string, string | null>>({});
  const [codeByDeal, setCodeByDeal] = useState<Record<string, string>>({});
  const [scoreByTarget, setScoreByTarget] = useState<Record<string, number>>({});
  const [commentByTarget, setCommentByTarget] = useState<Record<string, string>>({});

  const filtered = deals.filter((deal) =>
    mode === 'active'
      ? deal.status === 'proposed' || deal.status === 'confirmed' || deal.status === 'picked_up'
      : deal.status === 'delivered' || deal.status === 'cancelled'
  );

  if (filtered.length === 0) return null;

  async function runAction(dealId: string, fn: () => Promise<{ data: TradeDeal }>) {
    setBusyDealId(dealId);
    setErrorByDeal((prev) => ({ ...prev, [dealId]: null }));
    try {
      const res = await fn();
      onDealUpdated(res.data);
      setCodeByDeal((prev) => ({ ...prev, [dealId]: '' }));
    } catch (err) {
      setErrorByDeal((prev) => ({
        ...prev,
        [dealId]: err instanceof Error ? err.message : 'Action failed. Try again.',
      }));
    } finally {
      setBusyDealId(null);
    }
  }

  function renderDealCard(deal: TradeDeal) {
    const meta = STATUS_META[deal.status];
    const busy = busyDealId === deal.id;
    const err = errorByDeal[deal.id];
    const codeInput = codeByDeal[deal.id] ?? '';
    const waitingOn: string[] = [];
    if (deal.status === 'proposed') {
      if (!deal.seller_confirmed_at) waitingOn.push('Seller');
      if (!deal.buyer_confirmed_at) waitingOn.push('Buyer');
      if (deal.transporter_user_id && !deal.transporter_confirmed_at) waitingOn.push('Transporter');
    }

    const canCancel = deal.status === 'proposed' || deal.status === 'confirmed';

    const counterparties: Array<{ role: Role; userId: string; name: string }> = [];
    if (deal.status === 'delivered' && mode === 'past') {
      if (deal.my_role !== 'seller') {
        counterparties.push({
          role: 'seller',
          userId: deal.seller_user_id,
          name: deal.seller_name,
        });
      }
      if (deal.my_role !== 'buyer') {
        counterparties.push({
          role: 'buyer',
          userId: deal.buyer_user_id,
          name: deal.buyer_name,
        });
      }
      if (deal.my_role !== 'transporter' && deal.transporter_user_id) {
        counterparties.push({
          role: 'transporter',
          userId: deal.transporter_user_id,
          name: deal.transporter_name ?? 'Transporter',
        });
      }
    }

    return (
      <article
        key={deal.id}
        className={`deal-card status-${deal.status}`}
        data-testid={`deal-card-${deal.id}`}
      >
        <div className="deal-card-top">
          <div className="deal-card-heading">
            <h4>{deal.product_name_en}</h4>
            <p className="deal-card-terms">
              {deal.quantity} {deal.quantity_unit} × {formatMoney(deal.unit_price_lkr_cents)} ·{' '}
              {deal.pickup_ds_name} → {deal.dropoff_ds_name}
            </p>
          </div>
          <span className={`deal-status-badge ${meta.className}`}>{meta.label}</span>
        </div>

        <ul className="deal-party-strip" aria-label="Confirmation status">
          <li className={deal.seller_confirmed_at ? 'is-confirmed' : ''}>
            {deal.seller_confirmed_at ? (
              <Check size={13} aria-hidden="true" />
            ) : (
              <Clock size={13} aria-hidden="true" />
            )}
            <span>Seller: {deal.seller_name}</span>
            {renderPartyRating(deal.party_ratings?.seller)}
          </li>
          <li className={deal.buyer_confirmed_at ? 'is-confirmed' : ''}>
            {deal.buyer_confirmed_at ? (
              <Check size={13} aria-hidden="true" />
            ) : (
              <Clock size={13} aria-hidden="true" />
            )}
            <span>Buyer: {deal.buyer_name}</span>
            {deal.buyer_auto_approved && (
              <span className="deal-auto-tag" title="Auto-approved within buyer max price">
                <Zap size={11} aria-hidden="true" />
                Auto
              </span>
            )}
            {renderPartyRating(deal.party_ratings?.buyer)}
          </li>
          {deal.transporter_user_id && (
            <li className={deal.transporter_confirmed_at ? 'is-confirmed' : ''}>
              {deal.transporter_confirmed_at ? (
                <Check size={13} aria-hidden="true" />
              ) : (
                <Clock size={13} aria-hidden="true" />
              )}
              <span>Transporter: {deal.transporter_name ?? 'Assigned'}</span>
              {renderPartyRating(deal.party_ratings?.transporter)}
            </li>
          )}
        </ul>

        <dl className="deal-settlement-strip">
          <div>
            <dt>Farmer pickup payout</dt>
            <dd>{formatMoney(deal.settlement.seller_net_payout_cents)}</dd>
          </div>
          <div>
            <dt>Buyer total due</dt>
            <dd>{formatMoney(deal.settlement.buyer_total_due_cents)}</dd>
          </div>
          {deal.transporter_user_id && (
            <div>
              <dt>
                Transport (
                {deal.transport_fee_payer === 'split'
                  ? '50/50 split'
                  : `${deal.transport_fee_payer} pays`}
                )
              </dt>
              <dd>{formatMoney(deal.settlement.transport_fee_lkr_cents)}</dd>
            </div>
          )}
        </dl>

        {deal.notes && <p className="deal-notes">Note: {deal.notes}</p>}

        {err && (
          <div className="deal-error-banner" role="alert">
            <CircleAlert size={15} aria-hidden="true" />
            <span>{err}</span>
          </div>
        )}

        {mode === 'past' && counterparties.length > 0 && (
          <div className="deal-ratings-panel" aria-label="Rate this trade">
            <span className="deal-ratings-heading">Rate this trade</span>
            {counterparties.map((party) => {
              const targetKey = `${deal.id}::${party.userId}`;
              const existing = (deal.my_ratings ?? []).find(
                (entry) => entry.ratee_user_id === party.userId
              );
              const selectedScore = scoreByTarget[targetKey] ?? 0;
              const commentValue = commentByTarget[targetKey] ?? '';
              const roleLabel =
                party.role === 'seller'
                  ? 'Seller'
                  : party.role === 'buyer'
                    ? 'Buyer'
                    : 'Transporter';

              if (existing) {
                return (
                  <div className="deal-rating-row is-done" key={party.userId}>
                    <span className="deal-rating-target">
                      {roleLabel}: {party.name}
                    </span>
                    <span className="deal-rated-badge">
                      <Check size={13} aria-hidden="true" />
                      Rated {existing.score}★
                    </span>
                  </div>
                );
              }

              return (
                <form
                  key={party.userId}
                  className="deal-rating-row"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (selectedScore < 1) return;
                    void runAction(deal.id, () =>
                      rateDeal(deal.id, {
                        ratee_user_id: party.userId,
                        score: selectedScore,
                        comment: commentValue.trim() || undefined,
                      })
                    );
                  }}
                >
                  <span className="deal-rating-target">
                    {roleLabel}: {party.name}
                  </span>
                  <div className="deal-rating-stars" role="group" aria-label={`Rate ${party.name}`}>
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        className={`deal-star-btn ${star <= selectedScore ? 'is-selected' : ''}`}
                        aria-label={`Rate ${party.name} ${star} out of 5 stars`}
                        aria-pressed={selectedScore === star}
                        disabled={busy}
                        onClick={() => setScoreByTarget((prev) => ({ ...prev, [targetKey]: star }))}
                      >
                        <Star size={16} aria-hidden="true" />
                      </button>
                    ))}
                  </div>
                  <div className="deal-rating-submit-row">
                    <input
                      type="text"
                      maxLength={240}
                      placeholder="Short note (optional)"
                      aria-label={`Rating comment for ${party.name}`}
                      value={commentValue}
                      onChange={(e) =>
                        setCommentByTarget((prev) => ({ ...prev, [targetKey]: e.target.value }))
                      }
                    />
                    <button
                      type="submit"
                      className="btn btn-primary btn-sm"
                      disabled={busy || selectedScore < 1}
                    >
                      {busy ? 'Saving…' : 'Submit rating'}
                    </button>
                  </div>
                </form>
              );
            })}
          </div>
        )}

        {mode === 'active' && (
          <div className="deal-actions">
            {deal.status === 'proposed' && deal.awaiting_my_confirmation && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={busy}
                onClick={() => void runAction(deal.id, () => confirmDeal(deal.id))}
              >
                <CheckCircle2 size={16} aria-hidden="true" />
                {busy ? 'Confirming…' : 'Confirm deal'}
              </button>
            )}

            {deal.status === 'proposed' && !deal.awaiting_my_confirmation && (
              <span className="deal-waiting-hint">
                <Clock size={14} aria-hidden="true" />
                Waiting for {waitingOn.join(' & ')}
              </span>
            )}

            {deal.status === 'confirmed' && role === 'seller' && (
              <div className="deal-handoff-row">
                {deal.pickup_code && (
                  <div className="deal-handoff-code" aria-label="Pickup verification code">
                    <KeyRound size={15} aria-hidden="true" />
                    <span>Pickup code:</span>
                    <strong>{deal.pickup_code}</strong>
                  </div>
                )}
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={busy}
                  onClick={() => void runAction(deal.id, () => recordDealPickup(deal.id))}
                >
                  <Truck size={16} aria-hidden="true" />
                  {busy ? 'Updating…' : 'Confirm pickup handover'}
                </button>
              </div>
            )}

            {deal.status === 'confirmed' && role === 'transporter' && (
              <form
                className="deal-code-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction(deal.id, () => recordDealPickup(deal.id, codeInput.trim()));
                }}
              >
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={4}
                  aria-label="Enter pickup verification code"
                  placeholder="4-digit pickup code"
                  value={codeInput}
                  onChange={(e) =>
                    setCodeByDeal((prev) => ({ ...prev, [deal.id]: e.target.value }))
                  }
                />
                <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
                  <Truck size={16} aria-hidden="true" />
                  {busy ? 'Recording…' : 'Record pickup'}
                </button>
              </form>
            )}

            {deal.status === 'confirmed' && role === 'buyer' && !deal.transporter_user_id && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={busy}
                onClick={() => void runAction(deal.id, () => confirmDealDelivery(deal.id))}
              >
                <PackageCheck size={16} aria-hidden="true" />
                {busy ? 'Confirming…' : 'Confirm delivery'}
              </button>
            )}

            {deal.status === 'confirmed' && role === 'buyer' && deal.transporter_user_id && (
              <span className="deal-waiting-hint">
                <Truck size={14} aria-hidden="true" />
                Ready for pickup by {deal.transporter_name ?? 'transporter'}
              </span>
            )}

            {deal.status === 'picked_up' && role === 'buyer' && (
              <div className="deal-handoff-row">
                {deal.delivery_code && (
                  <div className="deal-handoff-code" aria-label="Delivery verification code">
                    <KeyRound size={15} aria-hidden="true" />
                    <span>Delivery code:</span>
                    <strong>{deal.delivery_code}</strong>
                  </div>
                )}
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={busy}
                  onClick={() => void runAction(deal.id, () => confirmDealDelivery(deal.id))}
                >
                  <PackageCheck size={16} aria-hidden="true" />
                  {busy ? 'Confirming…' : 'Confirm delivery'}
                </button>
              </div>
            )}

            {deal.status === 'picked_up' && role === 'transporter' && (
              <form
                className="deal-code-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction(deal.id, () => confirmDealDelivery(deal.id, codeInput.trim()));
                }}
              >
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={4}
                  aria-label="Enter delivery verification code"
                  placeholder="4-digit delivery code"
                  value={codeInput}
                  onChange={(e) =>
                    setCodeByDeal((prev) => ({ ...prev, [deal.id]: e.target.value }))
                  }
                />
                <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
                  <PackageCheck size={16} aria-hidden="true" />
                  {busy ? 'Completing…' : 'Complete delivery'}
                </button>
              </form>
            )}

            {deal.status === 'picked_up' && role === 'seller' && (
              <span className="deal-waiting-hint">
                <Truck size={14} aria-hidden="true" />
                In transit to {deal.buyer_name}
              </span>
            )}

            {canCancel && (
              <button
                type="button"
                className="btn btn-secondary btn-sm deal-cancel-btn"
                disabled={busy}
                onClick={() => void runAction(deal.id, () => cancelDeal(deal.id))}
              >
                <X size={15} aria-hidden="true" />
                Cancel
              </button>
            )}
          </div>
        )}
      </article>
    );
  }

  if (mode === 'past') {
    return (
      <details className="past-deals-disclosure" data-testid="past-deals-section">
        <summary>
          <Handshake size={16} aria-hidden="true" />
          <span>Past trades ({filtered.length})</span>
        </summary>
        <div className="trade-deals-list">{filtered.map(renderDealCard)}</div>
      </details>
    );
  }

  return (
    <section
      className="trade-deals-section"
      aria-label="Active trade deals"
      data-testid="active-deals-section"
    >
      <div className="trade-deals-header">
        <h3>
          <Handshake size={18} aria-hidden="true" />
          Active Trade Deals
        </h3>
        <span className="trade-deals-count">{filtered.length} active</span>
      </div>
      <div className="trade-deals-list">{filtered.map(renderDealCard)}</div>
    </section>
  );
}
