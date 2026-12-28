import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { MarketplaceListing } from '../types';
import App from '../App';

function jsonOk(data: unknown) {
  return new Response(JSON.stringify(data), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });
}

function setViewportWidth(width: number) {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
}

function deferredResponse() {
  let resolve!: (response: Response) => void;
  const promise = new Promise<Response>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

const resilientSaleListing: MarketplaceListing = {
  id: 'offer_resilient',
  mode: 'sell',
  product: {
    id: 'prod_coconut',
    name_en: 'Coconut',
    name_si: 'Pol',
    name_ta: 'Tenkay',
  },
  owner: { id: 'seller_resilient', display_name: 'Resilient Seller' },
  title: 'Reliable coconuts',
  quantity: 100,
  unit: 'piece',
  price_lkr_cents: 1000,
  date_from: '2026-08-01',
  date_to: '2026-08-31',
  location_summary: 'Galle',
  published_at: '2026-08-01T00:00:00.000Z',
  created_at: '2026-08-01T00:00:00.000Z',
};

const resilientWantedListing: MarketplaceListing = {
  id: 'request_resilient',
  mode: 'buy',
  product: resilientSaleListing.product,
  owner: { id: 'buyer_resilient', display_name: 'Resilient Buyer' },
  title: 'Wanted coconuts now',
  quantity: 20,
  unit: 'piece',
  price_lkr_cents: 1100,
  date_from: '2026-08-10',
  date_to: '2026-08-20',
  location_summary: 'Colombo',
  published_at: '2026-08-02T00:00:00.000Z',
  created_at: '2026-08-02T00:00:00.000Z',
};

function listingPayload(listing: MarketplaceListing) {
  return jsonOk({
    data: [listing],
    meta: { page: 1, page_size: 20, total: 1, has_next: false },
  });
}

function mockListingSearch(
  handler: (attempt: number, url: string) => Response | Promise<Response>
) {
  let attempt = 0;

  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = typeof input === 'string' ? input : String(input);

    if (url.includes('/api/auth/config')) {
      return jsonOk({ data: { google_enabled: false, dev_auth_enabled: true } });
    }
    if (url.includes('/api/session')) return jsonOk({ data: null });
    if (url.includes('/api/products')) {
      return jsonOk({ data: [], meta: { page: 1, page_size: 0, total: 0 } });
    }
    if (url.includes('/api/marketplace/listings')) {
      attempt += 1;
      return handler(attempt, url);
    }

    return new Response(JSON.stringify({ error: 'not mocked' }), { status: 500 });
  });

  return () => attempt;
}

function mockMarketplace(options: { failAfterInitial?: boolean } = {}) {
  const listingRequests: string[] = [];

  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = typeof input === 'string' ? input : String(input);

    if (url.includes('/api/auth/config')) {
      return jsonOk({ data: { google_enabled: false, dev_auth_enabled: true } });
    }
    if (url.includes('/api/session')) return jsonOk({ data: null });
    if (url.includes('/api/products')) {
      return jsonOk({ data: [], meta: { page: 1, page_size: 0, total: 0 } });
    }
    if (url.includes('/api/marketplace/listings')) {
      listingRequests.push(url);
      if (options.failAfterInitial && listingRequests.length > 1) {
        return new Response(JSON.stringify({ error: 'Search unavailable' }), { status: 500 });
      }
      return jsonOk({ data: [], meta: { page: 1, page_size: 20, total: 0, has_next: false } });
    }

    return new Response(JSON.stringify({ error: 'not mocked' }), { status: 500 });
  });

  return listingRequests;
}

beforeEach(() => {
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  setViewportWidth(1024);
});

afterEach(() => {
  window.history.replaceState(null, '', '/');
  setViewportWidth(1024);
  document.body.style.overflow = '';
});

test('mobile filters use a modal draft and submit one batched search', async () => {
  setViewportWidth(390);
  const listingRequests = mockMarketplace();
  render(<App />);

  const trigger = await screen.findByRole('button', { name: /filter & sort/i });
  await waitFor(() => expect(listingRequests).toHaveLength(1));
  fireEvent.click(trigger);

  const dialog = await screen.findByRole('dialog', { name: /filters & sort/i });
  expect(document.body.style.overflow).toBe('hidden');
  expect(within(dialog).getByRole('button', { name: /show results/i })).toBeInTheDocument();

  const requestsBeforeDraftChanges = listingRequests.length;
  fireEvent.change(within(dialog).getByRole('spinbutton', { name: /minimum price/i }), {
    target: { value: '500' },
  });
  fireEvent.click(within(dialog).getByRole('button', { name: /clear all/i }));
  expect(within(dialog).getByRole('spinbutton', { name: /minimum price/i })).toHaveValue(null);
  expect(listingRequests).toHaveLength(requestsBeforeDraftChanges);

  fireEvent.change(within(dialog).getByRole('spinbutton', { name: /minimum price/i }), {
    target: { value: '500' },
  });
  fireEvent.change(within(dialog).getByRole('spinbutton', { name: /maximum price/i }), {
    target: { value: '1000' },
  });
  fireEvent.click(within(dialog).getByRole('button', { name: /^wanted$/i }));

  expect(listingRequests).toHaveLength(requestsBeforeDraftChanges);

  fireEvent.click(within(dialog).getByRole('button', { name: /show results/i }));

  await waitFor(() => expect(listingRequests).toHaveLength(requestsBeforeDraftChanges + 1));
  const appliedUrl = new URL(listingRequests.at(-1)!, 'http://localhost');
  expect(appliedUrl.searchParams.get('min_price')).toBe('50000');
  expect(appliedUrl.searchParams.get('max_price')).toBe('100000');
  expect(appliedUrl.searchParams.get('mode')).toBe('buy');
  await waitFor(() => expect(screen.queryByRole('dialog', { name: /filters & sort/i })).toBeNull());
  expect(screen.getByRole('button', { name: /filter & sort \(1\)/i })).toBeInTheDocument();
  expect(screen.queryByText('Type:')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: /clear filters/i })).toBeVisible();
  expect(document.body.style.overflow).toBe('');
});

test('restores a shareable wanted search from the URL and keeps unrelated state', async () => {
  setViewportWidth(320);
  window.history.replaceState(
    { view: 'marketplace' },
    '',
    '/?type=wanted&min-price=8&max-price=11&from=2026-08-10&to=2026-08-20' +
      '&sort=price&order=asc&page=2&campaign=harvest#listings'
  );
  const listingRequests = mockMarketplace();

  render(<App />);

  await waitFor(() => expect(listingRequests).toHaveLength(1));
  const request = new URL(listingRequests[0], 'http://localhost');
  expect(request.searchParams.get('mode')).toBe('buy');
  expect(request.searchParams.get('min_price')).toBe('800');
  expect(request.searchParams.get('max_price')).toBe('1100');
  expect(request.searchParams.get('available_from')).toBe('2026-08-10');
  expect(request.searchParams.get('available_to')).toBe('2026-08-20');
  expect(request.searchParams.get('sort_by')).toBe('price');
  expect(request.searchParams.get('sort_order')).toBe('asc');
  expect(request.searchParams.get('page')).toBe('2');

  expect(screen.getByRole('button', { name: /^wanted$/i })).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByRole('heading', { name: /^wanted listings$/i })).toBeVisible();
  expect(window.location.search).toContain('campaign=harvest');
  expect(window.location.hash).toBe('#listings');
});

test('a shared broad product search waits for the catalog and expands every leaf variety', async () => {
  window.history.replaceState(null, '', '/?product=prod_coconut');
  const productsResponse = deferredResponse();
  const listingRequests: string[] = [];

  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = typeof input === 'string' ? input : String(input);
    if (url.includes('/api/auth/config')) {
      return jsonOk({ data: { google_enabled: false, dev_auth_enabled: true } });
    }
    if (url.includes('/api/session')) return jsonOk({ data: null });
    if (url.includes('/api/products')) return productsResponse.promise;
    if (url.includes('/api/marketplace/listings')) {
      listingRequests.push(url);
      return jsonOk({ data: [], meta: { page: 1, page_size: 20, total: 0, has_next: false } });
    }
    return new Response(JSON.stringify({ error: 'not mocked' }), { status: 500 });
  });

  render(<App />);
  await act(async () => Promise.resolve());
  expect(listingRequests).toHaveLength(0);

  productsResponse.resolve(
    jsonOk({
      data: [
        {
          id: 'prod_coconut',
          slug: 'coconut',
          parent_id: null,
          name_en: 'Coconut',
          name_si: null,
          name_ta: null,
          default_unit: 'piece',
          category: 'produce',
          status: 'active',
        },
        {
          id: 'prod_coconut_green',
          slug: 'green-coconut',
          parent_id: 'prod_coconut',
          name_en: 'Green Coconut',
          name_si: null,
          name_ta: null,
          default_unit: 'piece',
          category: 'produce',
          status: 'active',
        },
        {
          id: 'prod_coconut_thambili',
          slug: 'king-coconut',
          parent_id: 'prod_coconut',
          name_en: 'King Coconut',
          name_si: null,
          name_ta: null,
          default_unit: 'piece',
          category: 'produce',
          status: 'active',
        },
      ],
      meta: { page: 1, page_size: 3, total: 3 },
    })
  );

  await waitFor(() => expect(listingRequests).toHaveLength(1));
  const request = new URL(listingRequests[0], 'http://localhost');
  expect(request.searchParams.get('product_ids')).toBe('prod_coconut_green,prod_coconut_thambili');
  expect(request.searchParams.has('product_id')).toBe(false);
});

test('successful refinements replace the shareable Browse URL without adding navigation entries', async () => {
  setViewportWidth(320);
  const listingRequests = mockMarketplace();
  const replaceState = vi.spyOn(window.history, 'replaceState');
  const pushState = vi.spyOn(window.history, 'pushState');
  render(<App />);

  const wanted = await screen.findByRole('button', { name: /^wanted$/i });
  await waitFor(() => expect(listingRequests).toHaveLength(1));
  const pushesBeforeRefinement = pushState.mock.calls.length;
  fireEvent.click(wanted);

  await waitFor(() => expect(listingRequests).toHaveLength(2));
  await waitFor(() => expect(window.location.search).toBe('?type=wanted'));
  expect(pushState).toHaveBeenCalledTimes(pushesBeforeRefinement);
  expect(replaceState).toHaveBeenCalled();

  fireEvent.click(screen.getByRole('button', { name: /filter & sort/i }));
  const dialog = await screen.findByRole('dialog', { name: /filters & sort/i });
  fireEvent.change(within(dialog).getByRole('spinbutton', { name: /minimum price/i }), {
    target: { value: '500' },
  });
  fireEvent.click(within(dialog).getByRole('button', { name: /show results/i }));

  await waitFor(() => expect(listingRequests).toHaveLength(3));
  await waitFor(() => expect(window.location.search).toBe('?type=wanted&min-price=500'));
  expect(pushState).toHaveBeenCalledTimes(pushesBeforeRefinement);
});

test('mobile filters expose only effective controls and use mode-specific language', async () => {
  setViewportWidth(320);
  const listingRequests = mockMarketplace();
  render(<App />);

  const trigger = await screen.findByRole('button', { name: /filter & sort/i });
  await waitFor(() => expect(listingRequests).toHaveLength(1));
  fireEvent.click(trigger);

  const dialog = await screen.findByRole('dialog', { name: /filters & sort/i });
  expect(within(dialog).getByText('Product price (LKR)')).toBeVisible();
  expect(within(dialog).getByLabelText(/from date/i)).toBeVisible();
  expect(within(dialog).getByLabelText(/to date/i)).toBeVisible();
  expect(within(dialog).queryByRole('combobox', { name: /sort listings by/i })).toBeNull();

  let order = within(dialog).getByRole('combobox', { name: /sort order/i });
  expect(within(order).getByRole('option', { name: /newest first/i })).toBeInTheDocument();
  expect(within(order).getByRole('option', { name: /oldest first/i })).toBeInTheDocument();

  fireEvent.click(within(dialog).getByRole('button', { name: /^sales$/i }));
  expect(within(dialog).getByLabelText(/available from/i)).toBeVisible();
  expect(within(dialog).getByLabelText(/available to/i)).toBeVisible();
  const sortBy = within(dialog).getByRole('combobox', { name: /sort listings by/i });
  fireEvent.change(sortBy, { target: { value: 'price' } });
  order = within(dialog).getByRole('combobox', { name: /sort order/i });
  expect(within(order).getByRole('option', { name: /highest price first/i })).toBeInTheDocument();
  expect(within(order).getByRole('option', { name: /lowest price first/i })).toBeInTheDocument();
  fireEvent.change(within(dialog).getByRole('spinbutton', { name: /minimum price/i }), {
    target: { value: '500' },
  });

  fireEvent.click(within(dialog).getByRole('button', { name: /^wanted$/i }));
  expect(within(dialog).getByText('Budget (LKR)')).toBeVisible();
  expect(within(dialog).getByLabelText(/needed from/i)).toBeVisible();
  expect(within(dialog).getByLabelText(/needed to/i)).toBeVisible();
  expect(within(dialog).getByRole('spinbutton', { name: /minimum price/i })).toHaveValue(500);
  expect(within(dialog).getByRole('combobox', { name: /sort listings by/i })).toHaveValue('price');

  fireEvent.click(within(dialog).getByRole('button', { name: /^transport$/i }));
  expect(within(dialog).queryByRole('button', { name: /^product$/i })).toBeNull();
  expect(within(dialog).queryByRole('spinbutton', { name: /minimum price/i })).toBeNull();
  expect(within(dialog).queryByRole('spinbutton', { name: /maximum price/i })).toBeNull();
  expect(within(dialog).queryByRole('combobox', { name: /sort listings by/i })).toBeNull();
  expect(within(dialog).getByLabelText(/active from/i)).toBeVisible();
  expect(within(dialog).getByLabelText(/active to/i)).toBeVisible();

  fireEvent.click(within(dialog).getByRole('button', { name: /show results/i }));
  await waitFor(() => expect(listingRequests).toHaveLength(2));
  const appliedUrl = new URL(listingRequests.at(-1)!, 'http://localhost');
  expect(appliedUrl.searchParams.get('mode')).toBe('transport');
  expect(appliedUrl.searchParams.get('sort_by')).toBe('published_at');
  expect(appliedUrl.searchParams.get('sort_order')).toBe('desc');
  expect(appliedUrl.searchParams.has('min_price')).toBe(false);
  expect(appliedUrl.searchParams.has('max_price')).toBe(false);
  expect(appliedUrl.searchParams.has('product_id')).toBe(false);
  expect(appliedUrl.searchParams.has('product_ids')).toBe(false);
});

test.each([
  {
    mode: 'Sales',
    emptyTitle: 'No offers found',
    action: 'Post a request',
    destination: 'Sign in to post a request',
  },
  {
    mode: 'Wanted',
    emptyTitle: 'No buyer requests found',
    action: 'Create an offer',
    destination: 'Sign in to start selling',
  },
  {
    mode: 'Transport',
    emptyTitle: 'No transport services found',
    action: 'Offer transport',
    destination: 'Sign in to offer transport',
  },
])(
  'a mobile empty $mode search offers the useful marketplace next step',
  async ({ mode, emptyTitle, action, destination }) => {
    setViewportWidth(320);
    mockMarketplace();
    render(<App />);

    const modeButton = await screen.findByRole('button', { name: mode });
    await waitFor(() => expect(modeButton).toBeEnabled());
    fireEvent.click(modeButton);

    const emptyHeading = await screen.findByRole('heading', { name: emptyTitle });
    const emptyState = emptyHeading.closest('.empty-state-card');
    expect(emptyState).not.toBeNull();
    expect(within(emptyState as HTMLElement).getByRole('button', { name: action })).toHaveClass(
      'btn-primary'
    );
    expect(
      within(emptyState as HTMLElement).getByRole('button', { name: 'Clear filters' })
    ).toHaveClass('btn-secondary');

    fireEvent.click(within(emptyState as HTMLElement).getByRole('button', { name: action }));
    expect(await screen.findByRole('heading', { name: destination })).toBeVisible();
  }
);

test('the unfiltered all-listings empty state does not guess the user persona', async () => {
  setViewportWidth(320);
  mockMarketplace();
  render(<App />);

  const emptyHeading = await screen.findByRole('heading', { name: 'No listings yet' });
  const emptyState = emptyHeading.closest('.empty-state-card');
  expect(emptyState).not.toBeNull();
  expect(within(emptyState as HTMLElement).queryByRole('button')).not.toBeInTheDocument();
});

test('closing mobile filters discards draft changes', async () => {
  setViewportWidth(390);
  const listingRequests = mockMarketplace();
  render(<App />);

  const trigger = await screen.findByRole('button', { name: /filter & sort/i });
  await waitFor(() => expect(listingRequests).toHaveLength(1));
  fireEvent.click(trigger);

  let dialog = await screen.findByRole('dialog', { name: /filters & sort/i });
  fireEvent.change(within(dialog).getByRole('spinbutton', { name: /minimum price/i }), {
    target: { value: '750' },
  });
  fireEvent.click(within(dialog).getByRole('button', { name: /close filters & sort/i }));

  expect(listingRequests).toHaveLength(1);
  fireEvent.click(trigger);
  dialog = await screen.findByRole('dialog', { name: /filters & sort/i });
  expect(within(dialog).getByRole('spinbutton', { name: /minimum price/i })).toHaveValue(null);
});

test('a failed mobile search keeps the draft open and reports the error', async () => {
  setViewportWidth(390);
  const listingRequests = mockMarketplace({ failAfterInitial: true });
  render(<App />);

  const trigger = await screen.findByRole('button', { name: /filter & sort/i });
  await waitFor(() => expect(listingRequests).toHaveLength(1));
  fireEvent.click(trigger);

  const dialog = await screen.findByRole('dialog', { name: /filters & sort/i });
  fireEvent.change(within(dialog).getByRole('spinbutton', { name: /minimum price/i }), {
    target: { value: '500' },
  });
  fireEvent.click(within(dialog).getByRole('button', { name: /show results/i }));

  await waitFor(() => expect(listingRequests).toHaveLength(2));
  const alert = await within(dialog).findByRole('alert');
  expect(alert).toHaveTextContent(/FreshTrade is temporarily unavailable\. Try again\./i);
  expect(alert).not.toHaveTextContent(/HTTP|500/i);
  expect(within(dialog).getByRole('spinbutton', { name: /minimum price/i })).toHaveValue(500);
});

test('desktop filters remain an inline disclosure', async () => {
  setViewportWidth(1280);
  mockMarketplace();
  render(<App />);

  fireEvent.click(await screen.findByRole('button', { name: /filter & sort/i }));

  expect(screen.queryByRole('dialog', { name: /filters & sort/i })).toBeNull();
  expect(document.querySelector('.filter-collapsible-wrapper')).toHaveClass('is-expanded');
});

test('desktop transport filters hide inapplicable controls without leaving empty grid tracks', async () => {
  setViewportWidth(1280);
  const listingRequests = mockMarketplace();
  render(<App />);

  const trigger = await screen.findByRole('button', { name: /filter & sort/i });
  await waitFor(() => expect(listingRequests).toHaveLength(1));
  fireEvent.click(trigger);
  fireEvent.click(screen.getByRole('button', { name: /^transport$/i }));

  await waitFor(() => expect(listingRequests).toHaveLength(2));
  const panel = document.querySelector('.desktop-filter-panel .marketplace-filters');
  expect(panel).not.toBeNull();
  const filters = within(panel as HTMLElement);

  expect(filters.queryByRole('button', { name: /^product$/i })).toBeNull();
  expect(filters.queryByRole('spinbutton', { name: /minimum price/i })).toBeNull();
  expect(filters.queryByRole('combobox', { name: /sort listings by/i })).toBeNull();
  expect(filters.getByLabelText(/active from/i)).toBeVisible();
  expect(filters.getByLabelText(/active to/i)).toBeVisible();
  expect(filters.getByRole('combobox', { name: /sort order/i })).toBeVisible();
  expect(panel!.querySelector('.filter-group-primary')).toHaveClass('single-field');
  expect(panel!.querySelector('.filter-group-secondary')).toHaveClass('without-price');
});

test('an initial marketplace failure is recoverable and never presented as zero results', async () => {
  setViewportWidth(320);
  const retryResponse = deferredResponse();
  mockListingSearch((attempt) =>
    attempt === 1
      ? new Response(
          JSON.stringify({ error: { message: 'Marketplace is temporarily unavailable' } }),
          {
            status: 503,
            headers: { 'content-type': 'application/json' },
          }
        )
      : retryResponse.promise
  );

  render(<App />);

  const alert = await screen.findByRole('alert');
  expect(alert).toHaveTextContent(/all listings couldn't be loaded/i);
  expect(alert).toHaveTextContent(/FreshTrade is temporarily unavailable\. Try again\./i);
  expect(screen.queryByText(/0 result\(s\)/i)).not.toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: /no listings found/i })).not.toBeInTheDocument();

  const retry = within(alert).getByRole('button', { name: /retry loading all listings/i });
  await waitFor(() => expect(retry).toHaveFocus());
  fireEvent.click(retry);
  expect(retry).toBeDisabled();
  expect(retry).toHaveTextContent(/retrying/i);

  retryResponse.resolve(listingPayload(resilientSaleListing));
  expect(await screen.findByRole('heading', { name: /reliable coconuts/i })).toBeVisible();
  const resultsHeading = screen.getByRole('heading', { name: /^all listings$/i });
  await waitFor(() => expect(resultsHeading).toHaveFocus());
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

test('an unstructured marketplace failure uses one human-readable recovery message', async () => {
  setViewportWidth(320);
  mockListingSearch(
    () =>
      new Response('<h1>upstream gateway failure</h1>', {
        status: 500,
        headers: { 'content-type': 'text/html' },
      })
  );

  render(<App />);

  const alert = await screen.findByRole('alert', {
    name: /all listings couldn't be loaded/i,
  });
  expect(alert.querySelector('.workspace-notice-message')).toHaveTextContent(
    /^FreshTrade is temporarily unavailable\. Try again\.$/
  );
  expect(alert).not.toHaveTextContent(/HTTP|500|upstream gateway|failed to fetch/i);
  expect(screen.queryByText(/0 result\(s\)/i)).not.toBeInTheDocument();
});

test('a failed mobile refresh keeps applied results coherent and retries the intended query', async () => {
  setViewportWidth(320);
  const failedRefresh = deferredResponse();
  const successfulRetry = deferredResponse();
  mockListingSearch((attempt) => {
    if (attempt === 1) return listingPayload(resilientSaleListing);
    if (attempt === 2) return failedRefresh.promise;
    return successfulRetry.promise;
  });

  render(<App />);
  expect(await screen.findByRole('heading', { name: /reliable coconuts/i })).toBeVisible();
  expect(window.location.search).toBe('');

  fireEvent.click(screen.getByRole('button', { name: /^wanted$/i }));
  const results = document.querySelector('.marketplace-results');
  expect(results).toHaveAttribute('aria-busy', 'true');
  expect(screen.getByRole('status')).toHaveTextContent(/loading wanted listings/i);
  expect(screen.getByRole('heading', { name: /reliable coconuts/i })).toBeVisible();

  failedRefresh.resolve(
    new Response(JSON.stringify({ error: { message: 'Connection dropped' } }), {
      status: 503,
      headers: { 'content-type': 'application/json' },
    })
  );

  const alert = await screen.findByRole('alert');
  expect(alert).toHaveTextContent(/wanted listings couldn't be loaded/i);
  expect(alert).toHaveTextContent(/previous results are still available/i);
  expect(screen.getByRole('heading', { name: /^all listings$/i })).toBeVisible();
  expect(screen.getByRole('button', { name: /^all$/i })).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByRole('heading', { name: /reliable coconuts/i })).toBeVisible();
  expect(window.location.search).toBe('');

  const retry = within(alert).getByRole('button', { name: /retry loading wanted listings/i });
  await waitFor(() => expect(retry).toHaveFocus());
  fireEvent.click(retry);
  successfulRetry.resolve(listingPayload(resilientWantedListing));

  expect(await screen.findByRole('heading', { name: /wanted coconuts now/i })).toBeVisible();
  expect(screen.queryByRole('heading', { name: /reliable coconuts/i })).not.toBeInTheDocument();
  const wantedHeading = screen.getByRole('heading', { name: /^wanted listings$/i });
  await waitFor(() => expect(wantedHeading).toHaveFocus());
  expect(window.location.search).toBe('?type=wanted');
});

test('the newest marketplace query wins when rapid searches resolve out of order', async () => {
  setViewportWidth(320);
  const slowSales = deferredResponse();
  const fastWanted = deferredResponse();
  const attempts = mockListingSearch((attempt) => {
    if (attempt === 1) return listingPayload(resilientSaleListing);
    if (attempt === 2) return slowSales.promise;
    return fastWanted.promise;
  });

  render(<App />);
  expect(await screen.findByRole('heading', { name: /reliable coconuts/i })).toBeVisible();

  const sales = screen.getByRole('button', { name: /^sales$/i });
  const wanted = screen.getByRole('button', { name: /^wanted$/i });
  act(() => {
    sales.click();
    wanted.click();
  });
  expect(attempts()).toBe(3);

  fastWanted.resolve(listingPayload(resilientWantedListing));
  expect(await screen.findByRole('heading', { name: /wanted coconuts now/i })).toBeVisible();
  slowSales.resolve(listingPayload(resilientSaleListing));
  await act(async () => Promise.resolve());

  expect(screen.getByRole('heading', { name: /^wanted listings$/i })).toBeVisible();
  expect(screen.getByRole('button', { name: /^wanted$/i })).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByRole('heading', { name: /wanted coconuts now/i })).toBeVisible();
  expect(screen.queryByRole('heading', { name: /reliable coconuts/i })).not.toBeInTheDocument();
});

test('returning to Browse restarts a canceled initial search instead of showing a false empty state', async () => {
  setViewportWidth(1024);
  const canceledInitial = deferredResponse();
  const resumedSearch = deferredResponse();
  const attempts = mockListingSearch((attempt) =>
    attempt === 1 ? canceledInitial.promise : resumedSearch.promise
  );

  render(<App />);
  await waitFor(() => expect(attempts()).toBe(1));
  fireEvent.click(screen.getByRole('button', { name: /^workspace$/i }));

  canceledInitial.resolve(listingPayload(resilientSaleListing));
  await act(async () => Promise.resolve());
  expect(screen.queryByRole('heading', { name: /reliable coconuts/i })).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: /^marketplace$/i }));
  await waitFor(() => expect(attempts()).toBe(2));
  expect(screen.queryByRole('heading', { name: /no listings found/i })).not.toBeInTheDocument();

  resumedSearch.resolve(listingPayload(resilientSaleListing));
  expect(await screen.findByRole('heading', { name: /reliable coconuts/i })).toBeVisible();
});

test('desktop popular produce quick chips toggle the product filter on and off', async () => {
  setViewportWidth(1280);
  const listingRequests: string[] = [];

  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = typeof input === 'string' ? input : String(input);
    if (url.includes('/api/auth/config')) {
      return jsonOk({ data: { google_enabled: false, dev_auth_enabled: true } });
    }
    if (url.includes('/api/session')) return jsonOk({ data: null });
    if (url.includes('/api/products')) {
      return jsonOk({
        data: [
          {
            id: 'prod_coconut',
            slug: 'coconut',
            parent_id: null,
            name_en: 'Coconut',
            name_si: null,
            name_ta: null,
            default_unit: 'piece',
            category: 'fruits',
            status: 'active',
          },
          {
            id: 'prod_rice',
            slug: 'rice',
            parent_id: null,
            name_en: 'Rice',
            name_si: null,
            name_ta: null,
            default_unit: 'kg',
            category: 'grains',
            status: 'active',
          },
        ],
        meta: { page: 1, page_size: 2, total: 2 },
      });
    }
    if (url.includes('/api/marketplace/listings')) {
      listingRequests.push(url);
      return listingPayload(resilientSaleListing);
    }
    return new Response(JSON.stringify({ error: 'not mocked' }), { status: 500 });
  });

  render(<App />);
  const quickGroup = await screen.findByRole('group', { name: /popular produce/i });
  const coconutChip = within(quickGroup).getByRole('button', { name: /^coconut$/i });
  await waitFor(() => expect(listingRequests).toHaveLength(1));

  fireEvent.click(coconutChip);
  await waitFor(() => expect(coconutChip).toHaveAttribute('aria-pressed', 'true'));
  await waitFor(() => expect(listingRequests).toHaveLength(2));
  expect(new URL(listingRequests[1], 'http://localhost').searchParams.get('product_id')).toBe(
    'prod_coconut'
  );

  fireEvent.click(coconutChip);
  await waitFor(() => expect(coconutChip).toHaveAttribute('aria-pressed', 'false'));
  await waitFor(() => expect(listingRequests).toHaveLength(3));
  expect(new URL(listingRequests[2], 'http://localhost').searchParams.has('product_id')).toBe(
    false
  );
});

test('unfiltered empty marketplace renders Launch Hub role cards and starts the seller journey', async () => {
  mockMarketplace();
  render(<App />);

  const launchHub = await screen.findByLabelText('Get started with FreshTrade');
  expect(within(launchHub).getByRole('button', { name: /publish an offer/i })).toBeInTheDocument();
  expect(
    within(launchHub).getByRole('button', { name: /post a buying need/i })
  ).toBeInTheDocument();
  expect(
    within(launchHub).getByRole('button', { name: /list a delivery route/i })
  ).toBeInTheDocument();

  fireEvent.click(within(launchHub).getByRole('button', { name: /publish an offer/i }));
  expect(await screen.findByRole('heading', { name: /sign in to start selling/i })).toBeVisible();
});

test('unfiltered empty marketplace renders Sri Lanka Produce Catalog and filters when a chip is clicked', async () => {
  const listingRequests: string[] = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = typeof input === 'string' ? input : String(input);
    if (url.includes('/api/auth/config')) {
      return jsonOk({ data: { google_enabled: false, dev_auth_enabled: true } });
    }
    if (url.includes('/api/session')) return jsonOk({ data: null });
    if (url.includes('/api/geo/ds-divisions')) {
      return jsonOk({ data: [], meta: { page: 1, page_size: 0, total: 0 } });
    }
    if (url.includes('/api/products')) {
      return jsonOk({
        data: [
          {
            id: 'prod_coconut',
            slug: 'coconut',
            parent_id: null,
            name_en: 'Coconut',
            name_si: null,
            name_ta: null,
            default_unit: 'piece',
            category: 'fruits',
            status: 'active',
          },
          {
            id: 'prod_rice',
            slug: 'rice',
            parent_id: null,
            name_en: 'Rice',
            name_si: null,
            name_ta: null,
            default_unit: 'kg',
            category: 'grains',
            status: 'active',
          },
          {
            id: 'prod_rice_samba',
            slug: 'samba',
            parent_id: 'prod_rice',
            name_en: 'Samba',
            name_si: null,
            name_ta: null,
            default_unit: 'kg',
            category: 'grains',
            status: 'active',
          },
          {
            id: 'prod_carrot',
            slug: 'carrot',
            parent_id: null,
            name_en: 'Carrot',
            name_si: null,
            name_ta: null,
            default_unit: 'kg',
            category: 'vegetables',
            status: 'active',
          },
          {
            id: 'prod_chillies',
            slug: 'chillies',
            parent_id: null,
            name_en: 'Chillies',
            name_si: null,
            name_ta: null,
            default_unit: 'kg',
            category: 'spices',
            status: 'active',
          },
        ],
        meta: { page: 1, page_size: 5, total: 5 },
      });
    }
    if (url.includes('/api/marketplace/listings')) {
      listingRequests.push(url);
      return jsonOk({ data: [], meta: { page: 1, page_size: 20, total: 0, has_next: false } });
    }
    return new Response(JSON.stringify({ error: 'not mocked' }), { status: 500 });
  });

  render(<App />);
  const launchHub = await screen.findByLabelText('Get started with FreshTrade');
  expect(
    within(launchHub).getByRole('heading', { name: 'Sri Lanka Produce Catalog' })
  ).toBeVisible();
  expect(within(launchHub).getByText('5 products & varieties')).toBeVisible();
  expect(within(launchHub).getByRole('heading', { name: 'Fruits' })).toBeVisible();
  expect(within(launchHub).getByRole('heading', { name: 'Grains & Rice' })).toBeVisible();
  // Variety supplements top-level item when a category has fewer than 4 top-level products.
  expect(within(launchHub).getByRole('button', { name: 'Samba' })).toBeVisible();

  fireEvent.click(within(launchHub).getByRole('button', { name: 'Carrot' }));
  await waitFor(() => expect(listingRequests).toHaveLength(2));
  expect(new URL(listingRequests[1], 'http://localhost').searchParams.get('product_id')).toBe(
    'prod_carrot'
  );
  // Once a filter is applied, Launch Hub hides cleanly.
  await waitFor(() =>
    expect(screen.queryByLabelText('Get started with FreshTrade')).not.toBeInTheDocument()
  );
});

test('Launch Hub does not render when listings are returned or when a listing mode is selected', async () => {
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = typeof input === 'string' ? input : String(input);
    if (url.includes('/api/auth/config')) {
      return jsonOk({ data: { google_enabled: false, dev_auth_enabled: true } });
    }
    if (url.includes('/api/session')) return jsonOk({ data: null });
    if (url.includes('/api/geo/ds-divisions')) {
      return jsonOk({ data: [], meta: { page: 1, page_size: 0, total: 0 } });
    }
    if (url.includes('/api/products')) {
      return jsonOk({ data: [], meta: { page: 1, page_size: 0, total: 0 } });
    }
    if (url.includes('/api/marketplace/listings')) {
      if (url.includes('mode=sell')) {
        return jsonOk({ data: [], meta: { page: 1, page_size: 20, total: 0, has_next: false } });
      }
      return jsonOk({
        data: [resilientSaleListing],
        meta: { page: 1, page_size: 20, total: 1, has_next: false },
      });
    }
    return new Response(JSON.stringify({ error: 'not mocked' }), { status: 500 });
  });

  render(<App />);
  await screen.findByText('Reliable coconuts');
  expect(screen.queryByLabelText('Get started with FreshTrade')).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: /^sales$/i }));
  await screen.findByRole('heading', { name: 'No offers found' });
  expect(screen.queryByLabelText('Get started with FreshTrade')).not.toBeInTheDocument();
});
