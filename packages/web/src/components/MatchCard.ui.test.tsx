import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, expect, test, vi } from 'vitest';
import { revealContact } from '../api';
import type { SellerMatchResult } from '../types';
import MatchCard from './MatchCard';

vi.mock('../api', () => ({ revealContact: vi.fn() }));

const result: SellerMatchResult = {
  buy_request: {
    id: 'buy_1',
    buyer_user_id: 'buyer_1',
    product_id: 'prod_coconut_king',
    title: 'Need King Coconuts',
    quantity_required: 20,
    quantity_unit: 'piece',
    max_price_lkr_cents: 800,
    needed_from: '2026-06-01',
    needed_to: '2026-06-05',
    notes: 'Can collect from Colombo',
    status: 'published',
    created_at: '2026-05-01T00:00:00.000Z',
    updated_at: '2026-05-01T00:00:00.000Z',
    published_at: '2026-05-01T00:00:00.000Z',
    collection_ds_ids: ['ds_colombo'],
  },
  report: {
    product: {
      status: 'matched',
      product_id: 'prod_coconut_king',
      name: 'King Coconut',
    },
    price: {
      status: 'gap',
      seller_min_price_lkr_cents: 1000,
      buyer_max_price_lkr_cents: 800,
      gap_lkr_cents: 200,
      buyer_headroom_lkr_cents: 0,
    },
    quantity: {
      status: 'partial',
      seller_available_quantity: 10,
      buyer_required_quantity: 20,
      matched_quantity: 10,
      unit: 'piece',
    },
    date: {
      status: 'gap_before',
      seller_available_from: '2026-06-10',
      seller_available_to: '2026-06-20',
      buyer_needed_from: '2026-06-01',
      buyer_needed_to: '2026-06-05',
      overlap_from: null,
      overlap_to: null,
      gap_days: 5,
    },
    location: {
      status: 'transport_needed',
      seller_side_ds_ids: ['ds_galle'],
      buyer_side_ds_ids: ['ds_colombo'],
      direct_overlap_ds_ids: [],
    },
    transport: {
      status: 'not_found',
      suggestions: [],
    },
    score: {
      value: 48,
      label: 'Negotiation needed',
    },
    summary_labels: [
      'Product match',
      'Price gap Rs. 2',
      'Quantity partial',
      'Dates do not overlap',
      'No transport found',
    ],
  },
};

beforeEach(() => {
  vi.mocked(revealContact).mockReset();
});

test('keeps every decision-critical mismatch visible while details are collapsed', () => {
  render(<MatchCard result={result} view="seller" />);

  const card = screen.getByTestId('match-card');
  expect(within(card).getByText('4 issues to discuss')).toBeVisible();
  expect(within(card).queryByText(/weak match|negotiation needed/i)).not.toBeInTheDocument();
  expect(within(card).getByText('Price Gap Rs. 2')).toBeVisible();
  expect(within(card).getByText('Partial Quantity')).toBeVisible();
  expect(within(card).getByText('Date Mismatch (5 days)')).toBeVisible();
  expect(within(card).getByText('Location Gap')).toBeVisible();
  expect(within(card).getByText('No Transport Found')).toBeVisible();
  expect(within(card).getByText('No route currently covers both areas')).toBeVisible();
  expect(within(card).getByRole('list', { name: /compatibility breakdown/i })).toBeVisible();
  expect(within(card).getAllByRole('listitem')).toHaveLength(5);
  expect(within(card).getByRole('button', { name: /reveal buyer contact/i })).toBeVisible();

  const detailsButton = within(card).getByRole('button', { name: /view details/i });
  expect(detailsButton).toHaveAttribute('aria-expanded', 'false');
  const details = document.getElementById(detailsButton.getAttribute('aria-controls')!);
  expect(details).not.toBeNull();
  expect(details).not.toBeVisible();
  expect(detailsButton.compareDocumentPosition(details!)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
});

test('never calls a high-scoring opportunity strong while its handoff is unresolved', () => {
  const unresolvedHandoff = structuredClone(result);
  unresolvedHandoff.report.price = {
    ...unresolvedHandoff.report.price,
    status: 'matched',
    gap_lkr_cents: 0,
    buyer_headroom_lkr_cents: 100,
  };
  unresolvedHandoff.report.quantity = {
    ...unresolvedHandoff.report.quantity,
    status: 'full',
    matched_quantity: 20,
  };
  unresolvedHandoff.report.date = {
    ...unresolvedHandoff.report.date,
    status: 'overlap',
    overlap_from: '2026-06-01',
    overlap_to: '2026-06-05',
    gap_days: 0,
  };
  unresolvedHandoff.report.score = { value: 80, label: 'Strong' };

  render(<MatchCard result={unresolvedHandoff} view="seller" />);

  const card = screen.getByTestId('match-card');
  expect(within(card).getByText('1 issue to discuss')).toBeVisible();
  expect(within(card).queryByText(/strong match/i)).not.toBeInTheDocument();
  expect(within(card).getByText('Location Gap')).toBeVisible();
  expect(within(card).getByText('No Transport Found')).toBeVisible();
});

test('reveals secondary timing, location, notes, and actionable transporter contact on demand', async () => {
  const resultWithTransport: SellerMatchResult = {
    ...result,
    report: {
      ...result.report,
      date: {
        ...result.report.date,
        status: 'overlap',
        overlap_from: '2026-06-02',
        overlap_to: '2026-06-05',
        gap_days: 0,
      },
      transport: {
        status: 'available',
        suggestions: [
          {
            service_id: 'transport_1',
            title: 'Galle to Colombo route',
            directionality: 'one_way',
            schedule_summary: 'Every Monday',
            matched_pickup_ds_ids: ['ds_galle'],
            matched_dropoff_ds_ids: ['ds_colombo'],
            via_ds_ids: [],
          },
        ],
      },
    },
  };
  vi.mocked(revealContact).mockResolvedValue({
    data: {
      owner: {
        id: 'transporter_1',
        display_name: 'Nimal Transport',
        email: null,
      },
      contacts: [{ kind: 'whatsapp', label: 'WhatsApp', value: '077 555 1212' }],
      revealed_at: '2026-06-01T00:00:00.000Z',
    },
  });

  render(<MatchCard result={resultWithTransport} view="seller" />);

  expect(screen.getByText('Transport Available')).toBeVisible();
  expect(screen.getByText('1 transporter available')).toBeVisible();
  expect(screen.getByText('Galle to Colombo route')).not.toBeVisible();

  const detailsButton = screen.getByRole('button', { name: /view details/i });
  fireEvent.click(detailsButton);

  expect(detailsButton).toHaveAttribute('aria-expanded', 'true');
  expect(screen.getByText('Timing & Location')).toBeVisible();
  expect(screen.getByText(/DS division: Colombo/i)).toBeVisible();
  expect(screen.getByText('Can collect from Colombo')).toBeVisible();
  expect(screen.getByText('Galle to Colombo route')).toBeVisible();

  fireEvent.click(
    screen.getByRole('button', { name: /view transporter contact for galle to colombo route/i })
  );
  const whatsapp = await screen.findByRole('link', { name: /whatsapp nimal transport/i });
  expect(whatsapp).toHaveAttribute('href', 'https://wa.me/94775551212');
  expect(whatsapp).toHaveFocus();
  expect(revealContact).toHaveBeenCalledWith('transport_service', 'transport_1');

  fireEvent.click(screen.getByRole('button', { name: /hide details/i }));
  expect(screen.getByText('Galle to Colombo route')).not.toBeVisible();
});

test('keeps cross-year match timing unambiguous in summaries and details', () => {
  const crossYearResult = structuredClone(result);
  crossYearResult.buy_request.needed_from = '2026-12-30';
  crossYearResult.buy_request.needed_to = '2027-01-02';
  crossYearResult.report.date = {
    ...crossYearResult.report.date,
    status: 'overlap',
    overlap_from: '2026-12-30',
    overlap_to: '2027-01-02',
    gap_days: 0,
  };

  render(<MatchCard result={crossYearResult} view="seller" />);

  const dateSignal = screen.getByText('Dates Overlap').closest('li');
  expect(dateSignal).toHaveTextContent('30 Dec 2026 – 2 Jan 2027');

  fireEvent.click(screen.getByRole('button', { name: /view details/i }));
  const timing = screen.getByText('Timing & Location').closest('.match-details-col');
  expect(timing).toHaveTextContent('Needed: 30 Dec 2026 – 2 Jan 2027');
  expect(timing?.querySelectorAll('time')).toHaveLength(4);
});

test('keeps the primary contact action usable without expanding details', async () => {
  const contactResponse = {
    data: {
      owner: {
        id: 'buyer_1',
        display_name: 'Test Buyer',
        email: 'buyer@example.com',
      },
      contacts: [{ kind: 'phone', label: 'Mobile', value: '0712345678' }],
      revealed_at: '2026-06-01T00:00:00.000Z',
    },
  };
  let resolveContact!: (value: typeof contactResponse) => void;
  vi.mocked(revealContact).mockImplementation(
    () => new Promise((resolve) => (resolveContact = resolve))
  );

  render(<MatchCard result={result} view="seller" />);
  const reveal = screen.getByRole('button', { name: /reveal buyer contact/i });
  fireEvent.click(reveal);

  expect(screen.getByRole('button', { name: /revealing/i })).toBeDisabled();
  expect(screen.getByRole('button', { name: /revealing/i })).toHaveAttribute('aria-busy', 'true');
  resolveContact(contactResponse);

  const call = await screen.findByRole('link', { name: /call test buyer/i });
  expect(call).toHaveAttribute('href', 'tel:+94712345678');
  expect(screen.getByRole('link', { name: /email test buyer/i })).toHaveAttribute(
    'href',
    'mailto:buyer@example.com'
  );
  expect(screen.getByRole('link', { name: /email test buyer/i })).toHaveFocus();
  expect(revealContact).toHaveBeenCalledWith('buy_request', 'buy_1');
  expect(screen.getByRole('button', { name: /view details/i })).toHaveAttribute(
    'aria-expanded',
    'false'
  );
});

test('keeps failed contact reveals in context and retries from the focused action', async () => {
  vi.mocked(revealContact)
    .mockRejectedValueOnce(new Error('Temporary contact service outage'))
    .mockResolvedValueOnce({
      data: {
        owner: {
          id: 'buyer_1',
          display_name: 'Test Buyer',
          email: null,
        },
        contacts: [{ kind: 'phone', label: 'Mobile', value: '0712345678' }],
        revealed_at: '2026-06-01T00:00:00.000Z',
      },
    });

  render(<MatchCard result={result} view="seller" />);
  fireEvent.click(screen.getByRole('button', { name: /reveal buyer contact/i }));

  const alert = await screen.findByRole('alert');
  expect(alert).toHaveTextContent(/temporary contact service outage/i);
  const retry = screen.getByRole('button', { name: /try buyer contact again/i });
  await waitFor(() => expect(retry).toHaveFocus());

  fireEvent.click(retry);
  expect(await screen.findByRole('link', { name: /call test buyer/i })).toHaveAttribute(
    'href',
    'tel:+94712345678'
  );
  expect(revealContact).toHaveBeenCalledTimes(2);
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

test('uses readable fallbacks for incomplete counterpart details and an exact zero price gap', () => {
  const incompleteResult = structuredClone(result);
  incompleteResult.buy_request.needed_from = '';
  incompleteResult.buy_request.needed_to = '';
  incompleteResult.buy_request.collection_ds_ids = [''];
  incompleteResult.report.price.gap_lkr_cents = 0;

  render(<MatchCard result={incompleteResult} view="seller" />);

  expect(screen.getByText('Within Budget')).toBeVisible();
  expect(screen.getByText('At the asking price')).toBeVisible();

  fireEvent.click(screen.getByRole('button', { name: /view details/i }));
  expect(screen.getByText('Needed: Not specified')).toBeVisible();
  expect(screen.getByText('DS division: Not specified')).toBeVisible();
});

test('resolves transporter suggestion DS IDs to readable names when dsNameMap is provided', () => {
  const withTransport = structuredClone(result);
  withTransport.report.transport = {
    status: 'available',
    suggestions: [
      {
        service_id: 'transport_named',
        title: 'Southern Express',
        directionality: 'two_way',
        schedule_summary: 'Mon, Wed, Fri',
        matched_pickup_ds_ids: ['ds_galle_four_gravets', 'ds_matara'],
        matched_dropoff_ds_ids: ['ds_colombo'],
        via_ds_ids: [],
      },
    ],
  };

  render(
    <MatchCard
      result={withTransport}
      view="seller"
      dsNameMap={{
        ds_galle_four_gravets: 'Galle Four Gravets',
        ds_matara: 'Matara',
        ds_colombo: 'Colombo',
      }}
    />
  );

  fireEvent.click(screen.getByRole('button', { name: /view details/i }));
  expect(screen.getByText('Galle Four Gravets +1 more → Colombo')).toBeVisible();
  expect(screen.queryByText(/ds_galle_four_gravets/i)).not.toBeInTheDocument();
});
