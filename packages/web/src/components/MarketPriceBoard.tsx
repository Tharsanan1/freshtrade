import { BarChart3, CheckCircle2, CircleAlert, MapPin, TrendingUp } from 'lucide-react';
import type { DistrictMarketSignal, MarketPriceBoard } from '../types';

function formatMoney(cents: number | null): string {
  if (cents === null || !Number.isFinite(cents)) return '—';
  const rupees = cents / 100;
  return cents % 100 === 0 ? `Rs. ${rupees.toFixed(0)}` : `Rs. ${rupees.toFixed(2)}`;
}

function formatQty(value: number, unit: string | null): string {
  const formatted = Number.isInteger(value) ? String(value) : value.toFixed(1);
  return unit ? `${formatted} ${unit}` : formatted;
}

function signalMeta(signal: DistrictMarketSignal): { label: string; className: string } {
  if (signal === 'clearing') return { label: 'Match Ready', className: 'is-clearing' };
  if (signal === 'price_gap') return { label: 'Price Gap', className: 'is-gap' };
  if (signal === 'seller_ask_only') return { label: 'Supply', className: 'is-supply' };
  return { label: 'Demand', className: 'is-demand' };
}

type Props = {
  board: MarketPriceBoard;
  onSelectDistrict: (dsIds: string[]) => void;
  onSelectProduct: (productId: string) => void;
  onSelectPool?: (productId: string, dsId: string) => void;
};

export default function MarketPriceBoard({
  board,
  onSelectDistrict,
  onSelectProduct,
  onSelectPool,
}: Props) {
  const { scope, summary, by_district: byDistrict, by_product: byProduct } = board;
  const demandPools = board.demand_pools ?? [];
  const title = scope.product_name
    ? `${scope.product_name} — Area Price Board`
    : 'Sri Lanka Live Market — Area Price Board';
  const unitSuffix = scope.unit ? ` / ${scope.unit}` : '';

  const equilibrium =
    summary.spread_lkr_cents === null
      ? { label: 'Live Ask & Bid', tone: 'neutral', icon: BarChart3 }
      : summary.spread_lkr_cents <= 0
        ? { label: 'Equilibrium Ready', tone: 'clearing', icon: CheckCircle2 }
        : {
            label: `Price Spread ${formatMoney(summary.spread_lkr_cents)}`,
            tone: 'gap',
            icon: CircleAlert,
          };
  const EqIcon = equilibrium.icon;

  return (
    <section
      className="market-price-board"
      data-testid="market-price-board"
      aria-label="Live area price board"
    >
      <div className="price-board-header">
        <div className="price-board-title-group">
          <span className="price-board-eyebrow">
            <TrendingUp size={14} aria-hidden="true" />
            Direct Price Discovery
          </span>
          <h4>{title}</h4>
        </div>
        <span className={`price-board-pill tone-${equilibrium.tone}`}>
          <EqIcon size={14} aria-hidden="true" />
          {equilibrium.label}
        </span>
      </div>

      <dl className="price-board-kpis">
        <div className="price-board-kpi">
          <dt>Lowest Farm Ask</dt>
          <dd>
            {formatMoney(summary.lowest_ask_lkr_cents)}
            {summary.lowest_ask_lkr_cents !== null && (
              <span className="kpi-unit">{unitSuffix}</span>
            )}
          </dd>
        </div>
        <div className="price-board-kpi">
          <dt>Median Ask</dt>
          <dd>
            {formatMoney(summary.median_ask_lkr_cents)}
            {summary.median_ask_lkr_cents !== null && (
              <span className="kpi-unit">{unitSuffix}</span>
            )}
          </dd>
        </div>
        <div className="price-board-kpi">
          <dt>Highest Buyer Bid</dt>
          <dd>
            {formatMoney(summary.highest_bid_lkr_cents)}
            {summary.highest_bid_lkr_cents !== null && (
              <span className="kpi-unit">{unitSuffix}</span>
            )}
          </dd>
        </div>
        <div className="price-board-kpi">
          <dt>Supply vs. Demand</dt>
          <dd className="kpi-volume">
            {summary.active_sell_offers} ask · {summary.active_buy_requests} bid
            {scope.unit && (
              <span className="kpi-sub">
                {formatQty(summary.total_supply_qty, scope.unit)} vs{' '}
                {formatQty(summary.total_demand_qty, scope.unit)}
              </span>
            )}
          </dd>
        </div>
      </dl>

      {byDistrict.length > 0 && (
        <div className="price-board-districts">
          <div className="price-board-section-title">
            <span>Prices by District</span>
            <span className="price-board-hint">Select a district to filter listings</span>
          </div>
          <div className="price-board-district-grid">
            {byDistrict.map((district) => {
              const meta = signalMeta(district.market_signal);
              const askRange =
                district.min_ask_lkr_cents === null
                  ? 'No ask yet'
                  : district.max_ask_lkr_cents !== null &&
                      district.max_ask_lkr_cents !== district.min_ask_lkr_cents
                    ? `${formatMoney(district.min_ask_lkr_cents)}–${formatMoney(district.max_ask_lkr_cents)}`
                    : formatMoney(district.min_ask_lkr_cents);
              return (
                <button
                  key={district.district_id}
                  type="button"
                  className="price-district-row"
                  onClick={() => onSelectDistrict(district.ds_ids)}
                >
                  <div className="price-district-head">
                    <span className="price-district-name">
                      <MapPin size={14} aria-hidden="true" />
                      {district.district_name}
                    </span>
                    <span className={`price-district-signal ${meta.className}`}>{meta.label}</span>
                  </div>
                  <div className="price-district-metrics">
                    <span>
                      <strong>Ask:</strong> {askRange}
                    </span>
                    <span>
                      <strong>Bid:</strong>{' '}
                      {district.max_bid_lkr_cents !== null
                        ? formatMoney(district.max_bid_lkr_cents)
                        : 'No bid yet'}
                    </span>
                  </div>
                  <span className="price-district-volume">
                    {district.sell_offer_count} offer{district.sell_offer_count === 1 ? '' : 's'}
                    {district.supply_qty > 0
                      ? ` (${formatQty(district.supply_qty, district.unit)})`
                      : ''}{' '}
                    · {district.buy_request_count} request
                    {district.buy_request_count === 1 ? '' : 's'}
                    {district.demand_qty > 0
                      ? ` (${formatQty(district.demand_qty, district.unit)})`
                      : ''}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {demandPools.length > 0 && (
        <div className="demand-pools-section" aria-label="Neighborhood demand pools">
          <div className="price-board-section-title">
            <span>Neighborhood Demand Pools</span>
            <span className="price-board-hint">Grouped local demand for farmers &amp; lorries</span>
          </div>
          <div className="demand-pool-grid">
            {demandPools.map((pool) => (
              <button
                key={`${pool.product_id}::${pool.ds_id}`}
                type="button"
                className="demand-pool-row"
                onClick={() =>
                  onSelectPool
                    ? onSelectPool(pool.product_id, pool.ds_id)
                    : onSelectDistrict([pool.ds_id])
                }
              >
                <div className="demand-pool-head">
                  <span className="demand-pool-title">{pool.product_name_en}</span>
                  <span className="demand-pool-qty">{formatQty(pool.total_qty, pool.unit)}</span>
                </div>
                <span className="demand-pool-area">
                  <MapPin size={13} aria-hidden="true" />
                  {pool.ds_name}, {pool.district_name}
                </span>
                <span className="demand-pool-meta">
                  {pool.buyer_count} buyer{pool.buyer_count === 1 ? '' : 's'} · {pool.request_count}{' '}
                  order{pool.request_count === 1 ? '' : 's'}
                  {pool.standing_count > 0 ? ` · ${pool.standing_count} standing` : ''}
                </span>
                <span className="demand-pool-price">
                  Avg {formatMoney(pool.weighted_avg_bid_lkr_cents)} · Up to{' '}
                  {formatMoney(pool.max_bid_lkr_cents)} / {pool.unit}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {!scope.product_id && byProduct.length > 0 && (
        <div className="price-board-crops">
          <span className="price-board-section-label">Active Crops:</span>
          <div className="price-board-crop-pills">
            {byProduct.map((prod) => (
              <button
                key={prod.product_id}
                type="button"
                className="price-crop-pill"
                onClick={() => onSelectProduct(prod.product_id)}
              >
                <span className="price-crop-name">{prod.product_name_en}</span>
                {prod.min_ask_lkr_cents !== null && (
                  <span className="price-crop-price">
                    from {formatMoney(prod.min_ask_lkr_cents)}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
