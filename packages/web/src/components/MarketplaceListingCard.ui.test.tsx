import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';
import type { ContactRevealResponse, MarketplaceListing } from '../types';
import MarketplaceListingCard from './MarketplaceListingCard';

type Revealed = ContactRevealResponse['data'];

const revealedContact: Revealed = {
  owner: { id: 'user_seller', display_name: 'Kamala Seller', email: 'kamala@example.com' },
  contacts: [
    { kind: 'phone', label: 'Mobile', value: '0771234567' },
    { kind: 'whatsapp', label: null, value: '0771234567' },
  ],
  revealed_at: '2026-06-01T00:00:00.000Z',
};

const sellListing: MarketplaceListing = {
  id: 'offer_1',
  mode: 'sell',
  product: {
    id: 'prod_coconut_thambili',
    name_en: 'King Coconut (Thambili)',
    name_si: 'තැඹිලි',
    name_ta: 'இளநீர்',
  },
  owner: { id: 'user_seller', display_name: 'Kamala Seller' },
  title: 'Fresh King Coconuts',
  quantity: 100,
  unit: 'piece',
  price_lkr_cents: 1000,
  date_from: '2026-06-01',
  date_to: '2026-06-10',
  location_summary: 'Galle (+1 delivery areas)',
  published_at: '2026-05-01T00:00:00.000Z',
  created_at: '2026-05-01T00:00:00.000Z',
};

const buyListing: MarketplaceListing = {
  id: 'request_1',
  mode: 'buy',
  product: {
    id: 'prod_coconut_thambili',
    name_en: 'King Coconut (Thambili)',
    name_si: 'තැඹිලි',
    name_ta: 'இளநீர்',
  },
  owner: { id: 'user_buyer', display_name: 'Ravi Buyer' },
  title: 'Need King Coconuts',
  quantity: 20,
  unit: 'piece',
  price_lkr_cents: 800,
  date_from: '2026-06-02',
  date_to: '2026-06-05',
  location_summary: 'Colombo',
  published_at: '2026-05-01T00:00:00.000Z',
  created_at: '2026-05-01T00:00:00.000Z',
};

const transportListing: MarketplaceListing = {
  id: 'transport_1',
  mode: 'transport',
  owner: { id: 'user_transporter', display_name: 'Saman Transporter' },
  title: 'Galle to Colombo route',
  schedule_type: 'date_range',
  directionality: 'one_way',
  date_from: '2026-01-01',
  date_to: '2026-12-31',
  location_summary: 'Galle → Colombo',
  published_at: '2026-05-01T00:00:00.000Z',
  created_at: '2026-05-01T00:00:00.000Z',
};

function getFacts(article: HTMLElement) {
  const facts = article.querySelector('dl[aria-label="Listing facts"]');
  if (!(facts instanceof HTMLDListElement)) {
    throw new Error('Expected a semantic listing facts definition list');
  }
  return facts;
}

describe('MarketplaceListingCard', () => {
  test('renders a sell listing as a semantic article with a labelled heading and key-fact dl', () => {
    render(<MarketplaceListingCard listing={sellListing} onReveal={vi.fn()} />);

    const article = screen.getByRole('article');
    expect(article).toBeInTheDocument();

    const heading = screen.getByRole('heading', { name: /fresh king coconuts/i });
    expect(article).toContainElement(heading);
    expect(article.getAttribute('aria-labelledby')).toBeTruthy();
    expect(article.getAttribute('aria-labelledby')).toBe(heading.id);

    // Product name must remain visible even when a specific title is present.
    expect(within(article).getByText(/king coconut \(thambili\)/i)).toBeVisible();

    const facts = getFacts(article);
    expect(facts).not.toHaveAttribute('role');
    expect(within(facts).getByText(/price/i)).toBeVisible();
    expect(within(facts).getByText(/from rs\. 10 \/ piece/i)).toBeVisible();
    expect(within(facts).getByText(/quantity/i)).toBeVisible();
    expect(within(facts).getByText(/100 piece/i)).toBeVisible();
    expect(within(facts).getByText(/available/i)).toBeVisible();
    expect(within(facts).getByText(/locations/i)).toBeVisible();
    expect(within(facts).getByText(/galle/i)).toBeVisible();

    // Intent + published date preserved.
    expect(within(article).getByText(/for sale/i)).toBeVisible();
    expect(within(article).getByText(/seller: kamala seller/i)).toBeVisible();
    expect(within(article).getByText(/posted 1 may 2026/i)).toBeVisible();

    const contactBtn = within(article).getByRole('button', { name: /view seller contact/i });
    expect(contactBtn).toBeVisible();
  });

  test('renders a buy listing with budget semantics and a buyer contact action', () => {
    render(<MarketplaceListingCard listing={buyListing} onReveal={vi.fn()} />);

    const article = screen.getByRole('article');
    const facts = getFacts(article);
    expect(within(facts).getByText(/budget/i)).toBeVisible();
    expect(within(facts).getByText(/up to rs\. 8 \/ piece/i)).toBeVisible();
    expect(within(facts).getByText(/needed/i)).toBeVisible();
    expect(within(facts).getByText(/collection/i)).toBeVisible();

    expect(within(article).getByText(/wanted/i)).toBeVisible();
    expect(within(article).getByText(/buyer: ravi buyer/i)).toBeVisible();
    expect(within(article).getByRole('button', { name: /view buyer contact/i })).toBeVisible();
  });

  test('renders a transport listing with schedule, humanized directionality, dates and route', () => {
    render(<MarketplaceListingCard listing={transportListing} onReveal={vi.fn()} />);

    const article = screen.getByRole('article');
    expect(within(article).getByRole('heading', { name: /galle to colombo route/i })).toBeVisible();

    const facts = getFacts(article);
    expect(within(facts).getByText(/schedule/i)).toBeVisible();
    expect(within(facts).getByText(/date range/i)).toBeVisible();
    expect(within(facts).getByText(/direction/i)).toBeVisible();
    expect(within(facts).getByText(/one way/i)).toBeVisible();
    expect(within(facts).getByText(/active/i)).toBeVisible();
    expect(within(facts).getByText(/galle → colombo/i)).toBeVisible();

    expect(within(article).getByText(/transporter: saman transporter/i)).toBeVisible();
    expect(
      within(article).getByRole('button', { name: /view transporter contact/i })
    ).toBeVisible();
  });

  test('keeps cross-year marketplace ranges unambiguous and machine-readable', () => {
    render(
      <MarketplaceListingCard
        listing={{
          ...transportListing,
          date_from: '2026-07-21',
          date_to: '2027-07-21',
        }}
        onReveal={vi.fn()}
      />
    );

    const facts = getFacts(screen.getByRole('article'));
    const activeTerm = within(facts).getByText('Active', { exact: true });
    const activeValue = activeTerm.nextElementSibling;
    if (!(activeValue instanceof HTMLElement)) {
      throw new Error('Expected Active to have a definition value');
    }
    expect(activeValue).toHaveTextContent(/^21 Jul 2026 – 21 Jul 2027$/);

    const dates = activeValue.querySelectorAll('time');
    expect(dates).toHaveLength(2);
    expect(dates[0]).toHaveAttribute('datetime', '2026-07-21');
    expect(dates[1]).toHaveAttribute('datetime', '2027-07-21');
  });

  test('invokes onReveal with the listing when the contextual contact action is pressed', () => {
    const onReveal = vi.fn();
    render(<MarketplaceListingCard listing={sellListing} onReveal={onReveal} />);

    fireEvent.click(screen.getByRole('button', { name: /view seller contact/i }));
    expect(onReveal).toHaveBeenCalledTimes(1);
    expect(onReveal).toHaveBeenCalledWith(sellListing);
  });

  test('shows revealed contact data as a polite status and hides the trigger', () => {
    render(
      <MarketplaceListingCard
        listing={sellListing}
        revealedContact={revealedContact}
        onReveal={vi.fn()}
      />
    );

    const status = screen.getByRole('status');
    expect(within(status).getByText(/kamala seller/i)).toBeVisible();
    expect(within(status).getByText(/kamala@example.com/i)).toBeVisible();
    expect(within(status).getByText(/mobile: 0771234567/i)).toBeVisible();
    expect(screen.queryByRole('button', { name: /view seller contact/i })).not.toBeInTheDocument();
  });

  test('reports a reveal error with role=alert', () => {
    render(
      <MarketplaceListingCard listing={buyListing} revealError="Reveal failed" onReveal={vi.fn()} />
    );

    expect(screen.getByRole('alert')).toHaveTextContent(/reveal failed/i);
  });

  test('shows a loading state on the contact action without disabling the semantic structure', () => {
    render(<MarketplaceListingCard listing={sellListing} revealLoading onReveal={vi.fn()} />);

    const article = screen.getByRole('article');
    const facts = getFacts(article);
    expect(facts).toBeVisible();
    expect(within(article).getByRole('button', { name: /view seller contact/i })).toBeDisabled();
  });

  test('keeps local product names visible when the listing has no custom title', () => {
    render(<MarketplaceListingCard listing={{ ...sellListing, title: null }} onReveal={vi.fn()} />);

    const article = screen.getByRole('article');
    expect(
      within(article).getByRole('heading', { name: /king coconut \(thambili\)/i })
    ).toBeVisible();
    expect(within(article).getByText('තැඹිලි / இளநீர்')).toBeVisible();
  });

  describe('owned listing card', () => {
    test('owned sell card shows "Seller: You", a Manage offer action, and no reveal/status/error affordances', () => {
      const onManage = vi.fn();
      render(
        <MarketplaceListingCard
          listing={sellListing}
          isOwned
          onReveal={vi.fn()}
          onManage={onManage}
        />
      );

      const article = screen.getByRole('article');
      expect(within(article).getByText(/seller: you/i)).toBeVisible();
      expect(within(article).queryByText(/seller: kamala seller/i)).not.toBeInTheDocument();

      const manageBtn = within(article).getByRole('button', { name: /manage offer/i });
      expect(manageBtn).toBeVisible();

      expect(
        within(article).queryByRole('button', { name: /view seller contact/i })
      ).not.toBeInTheDocument();
      expect(
        within(article).queryByRole('button', { name: /contact seller/i })
      ).not.toBeInTheDocument();
      expect(within(article).queryByRole('status')).not.toBeInTheDocument();
      expect(within(article).queryByRole('alert')).not.toBeInTheDocument();

      fireEvent.click(manageBtn);
      expect(onManage).toHaveBeenCalledTimes(1);
      expect(onManage).toHaveBeenCalledWith(sellListing);
    });

    test('owned buy card shows "Buyer: You" and a Manage request action', () => {
      render(
        <MarketplaceListingCard
          listing={buyListing}
          isOwned
          onReveal={vi.fn()}
          onManage={vi.fn()}
        />
      );

      const article = screen.getByRole('article');
      expect(within(article).getByText(/buyer: you/i)).toBeVisible();
      expect(within(article).getByRole('button', { name: /manage request/i })).toBeVisible();
      expect(
        within(article).queryByRole('button', { name: /view buyer contact/i })
      ).not.toBeInTheDocument();
    });

    test('owned transport card shows "Transporter: You" and a Manage service action', () => {
      render(
        <MarketplaceListingCard
          listing={transportListing}
          isOwned
          onReveal={vi.fn()}
          onManage={vi.fn()}
        />
      );

      const article = screen.getByRole('article');
      expect(within(article).getByText(/transporter: you/i)).toBeVisible();
      expect(within(article).getByRole('button', { name: /manage service/i })).toBeVisible();
      expect(
        within(article).queryByRole('button', { name: /view transporter contact/i })
      ).not.toBeInTheDocument();
    });

    test('owned card suppresses a supplied revealed contact panel and reveal error', () => {
      render(
        <MarketplaceListingCard
          listing={buyListing}
          isOwned
          revealedContact={revealedContact}
          revealError="Reveal failed"
          onReveal={vi.fn()}
          onManage={vi.fn()}
        />
      );

      const article = screen.getByRole('article');
      expect(within(article).queryByRole('status')).not.toBeInTheDocument();
      expect(within(article).queryByRole('alert')).not.toBeInTheDocument();
    });

    test('non-owned card preserves contact reveal behavior and owner display name', () => {
      const onReveal = vi.fn();
      render(
        <MarketplaceListingCard
          listing={sellListing}
          isOwned={false}
          onReveal={onReveal}
          onManage={vi.fn()}
        />
      );

      const article = screen.getByRole('article');
      expect(within(article).getByText(/seller: kamala seller/i)).toBeVisible();
      expect(
        within(article).queryByRole('button', { name: /manage offer/i })
      ).not.toBeInTheDocument();
      fireEvent.click(within(article).getByRole('button', { name: /view seller contact/i }));
      expect(onReveal).toHaveBeenCalledWith(sellListing);
    });
  });

  test('uses honest fallbacks instead of invented zeroes or invalid dates', () => {
    const incompleteListing: MarketplaceListing = {
      ...sellListing,
      title: null,
      quantity: undefined,
      unit: undefined,
      price_lkr_cents: undefined,
      date_from: '',
      date_to: '',
      location_summary: '',
      published_at: '',
    };

    render(<MarketplaceListingCard listing={incompleteListing} onReveal={vi.fn()} />);

    const article = screen.getByRole('article');
    const facts = getFacts(article);
    expect(within(facts).getAllByText('Not specified')).toHaveLength(4);
    expect(within(article).getByText('Posted Not specified')).toBeVisible();
    expect(within(article).queryByText(/invalid date/i)).not.toBeInTheDocument();
    expect(within(article).queryByText(/rs\. 0/i)).not.toBeInTheDocument();
  });
});
