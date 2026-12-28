import { useEffect, useId, useState, type FormEvent } from 'react';
import { CircleAlert, ShieldCheck, Truck } from 'lucide-react';
import FormModal from './FormModal';
import { createDeal } from '../api';
import type { DealSettlement, TradeDeal, TransportFeePayer, TransportSuggestion } from '../types';

function formatMoney(cents: number): string {
  const rupees = cents / 100;
  return cents % 100 === 0 ? `Rs. ${rupees.toFixed(0)}` : `Rs. ${rupees.toFixed(2)}`;
}

function previewSettlement(
  goodsTotalCents: number,
  transportFeeCents: number,
  feePayer: TransportFeePayer,
  hasTransporter: boolean
): DealSettlement {
  if (!hasTransporter) {
    return {
      goods_total_lkr_cents: goodsTotalCents,
      transport_fee_lkr_cents: 0,
      transport_fee_payer: feePayer,
      seller_transport_share_cents: 0,
      buyer_transport_share_cents: 0,
      seller_net_payout_cents: goodsTotalCents,
      buyer_total_due_cents: goodsTotalCents,
      transporter_advance_cents: 0,
      transporter_settlement_cents: 0,
    };
  }
  let sellerShare = 0;
  let buyerShare = 0;
  if (feePayer === 'buyer') {
    buyerShare = transportFeeCents;
  } else if (feePayer === 'seller') {
    sellerShare = transportFeeCents;
  } else {
    sellerShare = Math.floor(transportFeeCents / 2);
    buyerShare = transportFeeCents - sellerShare;
  }
  const sellerNet = goodsTotalCents - sellerShare;
  const buyerDue = goodsTotalCents + buyerShare;
  return {
    goods_total_lkr_cents: goodsTotalCents,
    transport_fee_lkr_cents: transportFeeCents,
    transport_fee_payer: feePayer,
    seller_transport_share_cents: sellerShare,
    buyer_transport_share_cents: buyerShare,
    seller_net_payout_cents: sellerNet,
    buyer_total_due_cents: buyerDue,
    transporter_advance_cents: sellerNet,
    transporter_settlement_cents: buyerDue,
  };
}

export type ProposeDealModalProps = {
  open: boolean;
  view: 'seller' | 'buyer';
  sellOfferId: string;
  buyRequestId: string;
  productName: string;
  unit: string;
  defaultQuantity: number;
  defaultUnitPriceCents: number;
  transportSuggestions: TransportSuggestion[];
  onClose: () => void;
  onCreated: (deal: TradeDeal) => void;
};

export default function ProposeDealModal({
  open,
  view,
  sellOfferId,
  buyRequestId,
  productName,
  unit,
  defaultQuantity,
  defaultUnitPriceCents,
  transportSuggestions,
  onClose,
  onCreated,
}: ProposeDealModalProps) {
  const formId = useId();
  const [quantity, setQuantity] = useState(String(defaultQuantity));
  const [unitPriceRs, setUnitPriceRs] = useState(String(defaultUnitPriceCents / 100));
  const [transportServiceId, setTransportServiceId] = useState<string>(
    transportSuggestions[0]?.service_id ?? ''
  );
  const [transportFeeRs, setTransportFeeRs] = useState('0');
  const [feePayer, setFeePayer] = useState<TransportFeePayer>('buyer');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setQuantity(String(defaultQuantity));
    setUnitPriceRs(String(defaultUnitPriceCents / 100));
    setTransportServiceId(transportSuggestions[0]?.service_id ?? '');
    setTransportFeeRs('0');
    setFeePayer('buyer');
    setNotes('');
    setError(null);
  }, [open, defaultQuantity, defaultUnitPriceCents, transportSuggestions]);

  if (!open) return null;

  const qtyNum = Number(quantity);
  const priceCents = Number.isFinite(Number(unitPriceRs))
    ? Math.round(Number(unitPriceRs) * 100)
    : 0;
  const hasTransporter = transportServiceId.trim().length > 0;
  const feeCents =
    hasTransporter && Number.isFinite(Number(transportFeeRs))
      ? Math.max(0, Math.round(Number(transportFeeRs) * 100))
      : 0;
  const goodsTotalCents =
    Number.isFinite(qtyNum) && qtyNum > 0 && priceCents >= 0 ? Math.round(qtyNum * priceCents) : 0;

  const settlement = previewSettlement(goodsTotalCents, feeCents, feePayer, hasTransporter);
  const sellerShareTooHigh =
    hasTransporter && settlement.seller_transport_share_cents > goodsTotalCents;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!Number.isFinite(qtyNum) || qtyNum <= 0) {
      setError('Quantity must be greater than zero.');
      return;
    }
    if (!Number.isFinite(Number(unitPriceRs)) || priceCents < 0) {
      setError('Enter a valid non-negative unit price.');
      return;
    }
    if (hasTransporter && (!Number.isFinite(Number(transportFeeRs)) || feeCents < 0)) {
      setError('Enter a valid non-negative delivery fee.');
      return;
    }
    if (sellerShareTooHigh) {
      setError('Seller transport share cannot exceed the total value of the goods.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await createDeal({
        sell_offer_id: sellOfferId,
        buy_request_id: buyRequestId,
        transport_service_id: hasTransporter ? transportServiceId : null,
        quantity: qtyNum,
        unit_price_lkr_cents: priceCents,
        transport_fee_lkr_cents: hasTransporter ? feeCents : 0,
        transport_fee_payer: feePayer,
        notes: notes.trim() || undefined,
      });
      onCreated(res.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not propose trade deal.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <FormModal
      title="Propose trade deal"
      onClose={onClose}
      onSubmit={(e) => void handleSubmit(e)}
      panelClassName="propose-deal-modal"
      submitLabel="Send proposal"
      submitting={submitting}
      submittingLabel="Sending…"
      submitDisabled={sellerShareTooHigh}
      isDirty={notes.trim().length > 0}
    >
      <div className="propose-deal-body">
        <p className="propose-deal-intro">
          Propose clearinghouse terms for <strong>{productName}</strong>. You confirm automatically;
          the {view === 'seller' ? 'buyer' : 'seller'}
          {hasTransporter ? ' and transporter' : ''} must confirm before pickup.
        </p>

        {error && (
          <div className="deal-error-banner" role="alert">
            <CircleAlert size={16} aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <div className="form-grid-two">
          <div className="form-group">
            <label htmlFor={`${formId}-qty`}>Quantity ({unit})</label>
            <input
              id={`${formId}-qty`}
              type="number"
              min="0.01"
              step="any"
              required
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
            />
          </div>
          <div className="form-group">
            <label htmlFor={`${formId}-price`}>Agreed unit price (Rs. / {unit})</label>
            <input
              id={`${formId}-price`}
              type="number"
              min="0"
              step="0.01"
              required
              value={unitPriceRs}
              onChange={(e) => setUnitPriceRs(e.target.value)}
            />
          </div>
        </div>

        <div className="form-group">
          <label htmlFor={`${formId}-transport`}>
            <Truck size={14} aria-hidden="true" /> Transport option
          </label>
          <select
            id={`${formId}-transport`}
            value={transportServiceId}
            onChange={(e) => setTransportServiceId(e.target.value)}
          >
            <option value="">Direct handover — no transporter</option>
            {transportSuggestions.map((s) => (
              <option key={s.service_id} value={s.service_id}>
                {s.title} ({s.directionality.replace('_', ' ')})
              </option>
            ))}
          </select>
        </div>

        {hasTransporter && (
          <div className="deal-transport-fields">
            <div className="form-group">
              <label htmlFor={`${formId}-fee`}>Delivery fee (Rs.)</label>
              <input
                id={`${formId}-fee`}
                type="number"
                min="0"
                step="1"
                value={transportFeeRs}
                onChange={(e) => setTransportFeeRs(e.target.value)}
              />
            </div>

            <div className="form-group">
              <span className="form-label-text" id={`${formId}-payer-label`}>
                Who pays delivery?
              </span>
              <div
                className="deal-fee-payer-group"
                role="group"
                aria-labelledby={`${formId}-payer-label`}
              >
                {(
                  [
                    { value: 'buyer', label: 'Buyer pays' },
                    { value: 'split', label: '50 / 50 Split' },
                    { value: 'seller', label: 'Seller pays' },
                  ] as const
                ).map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    className={`deal-fee-payer-btn ${feePayer === option.value ? 'active' : ''}`}
                    aria-pressed={feePayer === option.value}
                    onClick={() => setFeePayer(option.value)}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        <div className="form-group">
          <label htmlFor={`${formId}-notes`}>Terms &amp; handoff notes (optional)</label>
          <textarea
            id={`${formId}-notes`}
            rows={2}
            placeholder="Pickup window, packaging, or weighing note..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>

        <section
          className="settlement-preview-card"
          aria-label="Clearinghouse settlement preview"
          data-testid="settlement-preview"
        >
          <div className="settlement-preview-head">
            <ShieldCheck size={16} aria-hidden="true" />
            <span>Clearinghouse Settlement Summary</span>
          </div>
          <dl className="settlement-preview-rows">
            <div>
              <dt>Goods total</dt>
              <dd>{formatMoney(settlement.goods_total_lkr_cents)}</dd>
            </div>
            {hasTransporter && (
              <div>
                <dt>Delivery fee ({feePayer === 'split' ? '50/50 split' : `${feePayer} pays`})</dt>
                <dd>{formatMoney(settlement.transport_fee_lkr_cents)}</dd>
              </div>
            )}
            <div className="settlement-highlight">
              <dt>Farmer receives at pickup</dt>
              <dd>{formatMoney(settlement.seller_net_payout_cents)}</dd>
            </div>
            <div className="settlement-highlight">
              <dt>Buyer pays at delivery</dt>
              <dd>{formatMoney(settlement.buyer_total_due_cents)}</dd>
            </div>
            {hasTransporter && (
              <div>
                <dt>Transporter advance → settlement</dt>
                <dd>
                  {formatMoney(settlement.transporter_advance_cents)} →{' '}
                  {formatMoney(settlement.transporter_settlement_cents)}
                </dd>
              </div>
            )}
          </dl>
          {sellerShareTooHigh && (
            <p className="settlement-warning" role="alert">
              Seller&apos;s delivery share cannot exceed the goods total.
            </p>
          )}
        </section>
      </div>
    </FormModal>
  );
}
