import { useId, type ReactNode } from 'react';
import { PencilLine, UserRoundSearch } from 'lucide-react';
import type { ContactRevealResponse, MarketplaceListing } from '../types';
import DateRange from './DateRange';

export type MarketplaceListingCardProps = {
  listing: MarketplaceListing;
  revealedContact?: ContactRevealResponse['data'] | null;
  revealLoading?: boolean;
  revealError?: string | null;
  isOwned?: boolean;
  onReveal: (listing: MarketplaceListing) => void;
  onManage?: (listing: MarketplaceListing) => void;
};

type Fact = { key: string; label: string; value: ReactNode };

const TYPE_BADGES: Record<string, { label: string; className: string }> = {
  sell: { label: 'For Sale', className: 'type-badge-sell' },
  buy: { label: 'Wanted', className: 'type-badge-buy' },
  transport: { label: 'Transport', className: 'type-badge-transport' },
};

function formatMoney(cents: number | undefined): string {
  if (cents === undefined || !Number.isFinite(cents)) return 'Not specified';
  const rupees = cents / 100;
  if (cents % 100 === 0) return `Rs. ${rupees.toFixed(0)}`;
  return `Rs. ${rupees.toFixed(2)}`;
}

function present(value: string | undefined): string {
  const trimmed = value?.trim();
  return trimmed || 'Not specified';
}

function humanize(value: string | undefined): string {
  const readable = value?.trim().replace(/_/g, ' ');
  if (!readable) return 'Not specified';
  return readable.charAt(0).toUpperCase() + readable.slice(1);
}

function parseDate(iso: string): Date | null {
  if (!iso.trim()) return null;
  const date = new Date(iso.includes('T') ? iso : `${iso}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

function formatPublishedDate(iso: string): string {
  const date = parseDate(iso);
  if (!date) return 'Not specified';
  return date.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function getFacts(listing: MarketplaceListing): Fact[] {
  if (listing.mode === 'transport') {
    return [
      { key: 'direction', label: 'Direction', value: humanize(listing.directionality ?? '') },
      { key: 'schedule', label: 'Schedule', value: humanize(listing.schedule_type ?? '') },
      {
        key: 'date',
        label: 'Active',
        value: <DateRange from={listing.date_from} to={listing.date_to} />,
      },
      { key: 'route', label: 'Route', value: present(listing.location_summary) },
    ];
  }

  const dateLabel = listing.mode === 'sell' ? 'Available' : 'Needed';
  const locationLabel = listing.mode === 'sell' ? 'Locations' : 'Collection';
  const priceLabel = listing.mode === 'sell' ? 'Price' : 'Budget';
  const pricePrefix = listing.mode === 'sell' ? 'From ' : 'Up to ';
  const price = formatMoney(listing.price_lkr_cents);
  const unit = listing.unit?.trim();

  return [
    {
      key: 'price',
      label: priceLabel,
      value:
        price === 'Not specified' ? price : `${pricePrefix}${price}${unit ? ` / ${unit}` : ''}`,
    },
    {
      key: 'date',
      label: dateLabel,
      value: <DateRange from={listing.date_from} to={listing.date_to} />,
    },
    {
      key: 'quantity',
      label: 'Quantity',
      value:
        listing.quantity === undefined || !Number.isFinite(listing.quantity)
          ? 'Not specified'
          : `${listing.quantity}${unit ? ` ${unit}` : ''}`,
    },
    { key: 'location', label: locationLabel, value: present(listing.location_summary) },
  ];
}

function contactLabel(mode: MarketplaceListing['mode']): string {
  if (mode === 'sell') return 'View seller contact';
  if (mode === 'buy') return 'View buyer contact';
  return 'View transporter contact';
}

function compactContactLabel(mode: MarketplaceListing['mode']): string {
  if (mode === 'sell') return 'Contact seller';
  if (mode === 'buy') return 'Contact buyer';
  return 'Contact transporter';
}

function ownerRole(mode: MarketplaceListing['mode']): string {
  if (mode === 'sell') return 'Seller';
  if (mode === 'buy') return 'Buyer';
  return 'Transporter';
}

function ownerInitials(displayName: string, isOwned: boolean): string {
  if (isOwned) return 'Y';
  const parts = displayName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  return parts
    .map((p) => p[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
}

function manageLabel(mode: MarketplaceListing['mode']): string {
  if (mode === 'sell') return 'Manage offer';
  if (mode === 'buy') return 'Manage request';
  return 'Manage service';
}

export default function MarketplaceListingCard({
  listing,
  revealedContact,
  revealLoading,
  revealError,
  isOwned = false,
  onReveal,
  onManage,
}: MarketplaceListingCardProps) {
  const titleId = useId();
  const facts = getFacts(listing);
  const typeBadge = TYPE_BADGES[listing.mode];

  const headingText = listing.title ?? listing.product?.name_en ?? 'Transport Service';
  const isTitlePresent = !!listing.title;
  const productName = listing.product
    ? [
        ...(isTitlePresent ? [listing.product.name_en] : []),
        listing.product.name_si,
        listing.product.name_ta,
      ]
        .filter((v): v is string => !!v)
        .join(' / ')
    : null;

  return (
    <article className="marketplace-list-item" aria-labelledby={titleId} data-mode={listing.mode}>
      <div className="list-item-main">
        <div className="list-item-header">
          <div className="list-item-heading-group">
            <h3 className="list-item-title" id={titleId}>
              {headingText}
            </h3>
            {productName && <p className="list-product-name">{productName}</p>}
          </div>
          <div className="list-header-badges">
            {typeBadge && (
              <span className={`list-type-badge ${typeBadge.className}`}>{typeBadge.label}</span>
            )}
            <time className="list-published" dateTime={listing.published_at || undefined}>
              Posted {formatPublishedDate(listing.published_at)}
            </time>
          </div>
        </div>

        <dl className="list-item-facts" aria-label="Listing facts">
          {facts.map((fact) => (
            <div className="list-fact" key={fact.key} data-fact={fact.key}>
              <dt>{fact.label}</dt>
              <dd>{fact.value}</dd>
            </div>
          ))}
        </dl>
      </div>

      <div className="list-item-footer">
        <p className="list-item-owner">
          <span className="owner-avatar-dot" aria-hidden="true">
            {ownerInitials(listing.owner.display_name, isOwned)}
          </span>
          <span>
            {ownerRole(listing.mode)}: {isOwned ? 'You' : listing.owner.display_name}
          </span>
        </p>
        {isOwned ? (
          <button
            type="button"
            className="btn btn-primary btn-sm list-contact-btn list-manage-btn"
            onClick={() => onManage?.(listing)}
            aria-label={manageLabel(listing.mode)}
          >
            <PencilLine size={16} aria-hidden="true" />
            <span>{manageLabel(listing.mode)}</span>
          </button>
        ) : revealedContact ? (
          <div className="revealed-contact-panel" role="status">
            <div className="contact-field">
              <strong>{revealedContact.owner.display_name}</strong>
            </div>
            {revealedContact.owner.email && (
              <div className="contact-field">{revealedContact.owner.email}</div>
            )}
            {revealedContact.contacts.length > 0 && (
              <div className="contact-list">
                {revealedContact.contacts.map((c, i) => (
                  <span key={`${c.kind}-${i}`} className="contact-chip">
                    {c.label || c.kind}: {c.value}
                  </span>
                ))}
              </div>
            )}
            {!revealedContact.owner.email && revealedContact.contacts.length === 0 && (
              <div className="contact-field">No marketplace contact methods shared yet.</div>
            )}
          </div>
        ) : (
          <button
            type="button"
            className="btn btn-primary btn-sm list-contact-btn"
            onClick={() => onReveal(listing)}
            disabled={revealLoading}
            aria-busy={revealLoading || undefined}
            aria-label={contactLabel(listing.mode)}
          >
            <UserRoundSearch size={16} aria-hidden="true" />
            <span className="contact-label-full">{contactLabel(listing.mode)}</span>
            <span className="contact-label-compact">{compactContactLabel(listing.mode)}</span>
          </button>
        )}
        {!isOwned && revealError && (
          <div className="reveal-error-banner" role="alert">
            {revealError}
          </div>
        )}
      </div>
    </article>
  );
}
