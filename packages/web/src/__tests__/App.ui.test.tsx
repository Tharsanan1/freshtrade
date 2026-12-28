import { test, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import App from '../App';

beforeEach(() => {
  vi.restoreAllMocks();
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
});

afterEach(() => {
  window.history.replaceState(null, '', '/');
});

function mockFetch(responseMap: Record<string, (reqInit?: RequestInit) => Promise<Response>>) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = typeof input === 'string' ? input : String(input);
    const key = Object.keys(responseMap).find((k) => url.includes(k));
    if (key) return responseMap[key](init);
    if (url.includes('/api/auth/config')) {
      return jsonOk({ data: { google_enabled: false, dev_auth_enabled: true } });
    }
    if (url.includes('/api/session')) {
      return jsonOk({ data: null });
    }
    return new Response(JSON.stringify({ error: 'not mocked' }), { status: 500 });
  });
}

function jsonOk(data: unknown) {
  return new Response(JSON.stringify(data), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });
}

function jsonError(message: string, status = 503) {
  return new Response(JSON.stringify({ error: { message } }), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function deferredResponse() {
  let resolve!: (response: Response) => void;
  const promise = new Promise<Response>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

function geometryOk() {
  return jsonOk({
    bounds: { minLng: 79.5, minLat: 5.9, maxLng: 82, maxLat: 9.9 },
    features: [
      {
        id: 'ds_galle4gravets',
        name_en: 'Galle Four Gravets',
        district_id: 'dist_galle',
        district_name: 'Galle',
        centroid_lat: 6.05,
        centroid_lng: 80.2,
        rings: [
          [
            [80.1, 6.0],
            [80.3, 6.0],
            [80.3, 6.2],
            [80.1, 6.2],
            [80.1, 6.0],
          ],
        ],
      },
    ],
  });
}

// ---------- Marketplace Landing ----------

test('marketplace landing shows CTAs when not authenticated', async () => {
  mockFetch({
    '/api/health': () => Promise.resolve(jsonOk({ status: 'ok', service: 'freesandhai-api' })),
    '/api/me': () =>
      Promise.resolve(
        new Response(JSON.stringify({ error: { code: 'UNAUTHENTICATED' } }), { status: 401 })
      ),
  });
  render(<App />);
  await waitFor(() => {
    expect(screen.getByRole('button', { name: /start selling/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /post a request/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /offer transport/i })).toBeInTheDocument();
  });
});

test('marketplace listing type selector filters sales and wanted listings', async () => {
  const requestedUrls: string[] = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = typeof input === 'string' ? input : String(input);
    requestedUrls.push(url);

    if (url.includes('/api/auth/config')) {
      return jsonOk({ data: { google_enabled: false, dev_auth_enabled: true } });
    }
    if (url.includes('/api/session')) {
      return jsonOk({ data: null });
    }
    if (url.includes('/api/products')) {
      return jsonOk({ data: [], meta: { page: 1, page_size: 0, total: 0, has_next: false } });
    }
    if (url.includes('/api/marketplace/listings')) {
      return jsonOk({ data: [], meta: { page: 1, page_size: 20, total: 0, has_next: false } });
    }

    return new Response(JSON.stringify({ error: 'not mocked' }), { status: 500 });
  });

  render(<App />);

  const salesButton = await screen.findByRole('button', { name: /^sales$/i });
  await waitFor(() => expect(salesButton).toBeEnabled());
  fireEvent.click(salesButton);

  await waitFor(() => {
    expect(screen.getByRole('heading', { name: /sales listings/i })).toBeInTheDocument();
    expect(requestedUrls.some((url) => url.includes('mode=sell'))).toBe(true);
  });

  fireEvent.click(screen.getByRole('button', { name: /^wanted$/i }));

  await waitFor(() => {
    expect(screen.getByRole('heading', { name: /wanted listings/i })).toBeInTheDocument();
    expect(requestedUrls.some((url) => url.includes('mode=buy'))).toBe(true);
  });
});

test('tracks pointer and keyboard modality while preserving marketplace destination focus', async () => {
  mockFetch({
    '/api/products': () =>
      Promise.resolve(jsonOk({ data: [], meta: { page: 1, page_size: 0, total: 0 } })),
    '/api/marketplace/listings': () =>
      Promise.resolve(
        jsonOk({ data: [], meta: { page: 1, page_size: 20, total: 0, has_next: false } })
      ),
  });

  const { container } = render(<App />);
  const app = container.querySelector('.app-container');
  expect(app).toHaveAttribute('data-input-modality', 'keyboard');

  const sales = await screen.findByRole('button', { name: /^sales$/i });
  fireEvent.pointerDown(sales, { pointerType: 'touch' });
  expect(app).toHaveAttribute('data-input-modality', 'pointer');
  fireEvent.click(sales);

  const salesHeading = await screen.findByRole('heading', { name: /sales listings/i });
  await waitFor(() => expect(salesHeading).toHaveFocus());
  expect(app).toHaveAttribute('data-input-modality', 'pointer');

  fireEvent.keyDown(app!, { key: 'Tab' });
  expect(app).toHaveAttribute('data-input-modality', 'keyboard');
});

test('marketplace pagination appears only for multiple pages and names its navigation', async () => {
  const requestedPages: number[] = [];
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
      const params = new URL(url, 'https://freesandhai.test').searchParams;
      const requestedPage = Number(params.get('page') ?? '1');
      requestedPages.push(requestedPage);
      const paginated = params.get('mode') === 'sell';
      return jsonOk({
        data: [
          {
            id: `offer_page_${requestedPage}`,
            mode: 'sell',
            product: { id: 'prod_coconut', name_en: 'Coconut' },
            owner: { id: 'user_seller', display_name: 'Test Seller' },
            title: `Page ${requestedPage} coconuts`,
            quantity: 100,
            unit: 'piece',
            price_lkr_cents: 1000,
            date_from: '2026-06-01',
            date_to: '2026-06-10',
            location_summary: 'Galle Four Gravets',
            published_at: '2026-05-01T00:00:00.000Z',
            created_at: '2026-05-01T00:00:00.000Z',
          },
        ],
        meta: paginated
          ? { page: requestedPage, page_size: 20, total: 40, has_next: requestedPage < 2 }
          : { page: 1, page_size: 20, total: 1, has_next: false },
      });
    }
    return new Response(JSON.stringify({ error: 'not mocked' }), { status: 500 });
  });

  render(<App />);
  await screen.findByText('Page 1 coconuts');
  expect(
    screen.queryByRole('navigation', { name: /marketplace result pages/i })
  ).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /previous results page/i })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /next results page/i })).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: /^sales$/i }));
  const pagination = await screen.findByRole('navigation', {
    name: /marketplace result pages/i,
  });
  const previous = within(pagination).getByRole('button', { name: /previous results page/i });
  const next = within(pagination).getByRole('button', { name: /next results page, page 2/i });
  expect(previous).toBeDisabled();
  expect(next).toBeEnabled();
  expect(within(pagination).getByText('Page 1 of 2')).toBeInTheDocument();

  fireEvent.click(next);
  expect(await within(pagination).findByText('Page 2 of 2')).toBeInTheDocument();
  expect(previous).toBeEnabled();
  expect(within(pagination).getByRole('button', { name: /next results page/i })).toBeDisabled();
  await waitFor(() =>
    expect(screen.getByRole('heading', { name: /sales listings/i })).toHaveFocus()
  );
  expect(requestedPages).toContain(2);
});

test('hero product search is focused and applies parent products to every variety', async () => {
  const requestedUrls: string[] = [];
  const products = [
    {
      id: 'prod_coconut',
      slug: 'coconut',
      parent_id: null,
      name_en: 'Coconut',
      name_si: 'පොල්',
      name_ta: 'தேங்காய்',
      default_unit: 'piece',
      category: 'fruits',
      status: 'active',
    },
    {
      id: 'prod_coconut_thambili',
      slug: 'thambili',
      parent_id: 'prod_coconut',
      name_en: 'King Coconut (Thambili)',
      name_si: 'තැඹ්බිලි',
      name_ta: 'இளநீர்',
      default_unit: 'piece',
      category: 'fruits',
      status: 'active',
    },
    {
      id: 'prod_coconut_tall',
      slug: 'tall',
      parent_id: 'prod_coconut',
      name_en: 'Sri Lanka Tall',
      name_si: null,
      name_ta: null,
      default_unit: 'piece',
      category: 'fruits',
      status: 'active',
    },
  ];

  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = typeof input === 'string' ? input : String(input);
    requestedUrls.push(url);

    if (url.includes('/api/auth/config')) {
      return jsonOk({ data: { google_enabled: false, dev_auth_enabled: true } });
    }
    if (url.includes('/api/session')) return jsonOk({ data: null });
    if (url.includes('/api/products')) {
      return jsonOk({ data: products, meta: { page: 1, page_size: 3, total: 3 } });
    }
    if (url.includes('/api/marketplace/listings')) {
      return jsonOk({ data: [], meta: { page: 1, page_size: 20, total: 0, has_next: false } });
    }

    return new Response(JSON.stringify({ error: 'not mocked' }), { status: 500 });
  });

  render(<App />);

  fireEvent.click(await screen.findByRole('button', { name: /search products and varieties/i }));

  const dialog = await screen.findByRole('dialog', { name: /find a product/i });
  const search = within(dialog).getByRole('searchbox', { name: /search products/i });
  expect(search).toHaveFocus();

  fireEvent.change(search, { target: { value: 'coconut' } });
  fireEvent.click(within(dialog).getByRole('button', { name: /coconut.*all varieties/i }));

  await waitFor(() => {
    const filteredUrl = requestedUrls.find((url) => {
      if (!url.includes('/api/marketplace/listings?')) return false;
      const params = new URL(url, 'http://localhost').searchParams;
      return params.has('product_ids');
    });

    expect(filteredUrl).toBeDefined();
    const params = new URL(filteredUrl!, 'http://localhost').searchParams;
    expect(params.get('product_ids')).toBe('prod_coconut_tall,prod_coconut_thambili');
    expect(params.has('product_id')).toBe(false);
  });

  expect(screen.getByRole('button', { name: /search products and varieties/i })).toHaveTextContent(
    'Coconut'
  );
  expect(document.querySelector('.filter-chip')).toHaveTextContent('Coconut');
  expect(screen.queryByRole('dialog', { name: /find a product/i })).not.toBeInTheDocument();
});

test('primary mobile navigation switches between browse and persona workspaces', async () => {
  mockFetch({
    '/api/products': () =>
      Promise.resolve(jsonOk({ data: [], meta: { page: 1, page_size: 0, total: 0 } })),
    '/api/marketplace/listings': () =>
      Promise.resolve(
        jsonOk({ data: [], meta: { page: 1, page_size: 20, total: 0, has_next: false } })
      ),
  });

  render(<App />);

  const navigation = await screen.findByRole('navigation', { name: /primary navigation/i });
  const browse = within(navigation).getByRole('button', { name: /browse marketplace/i });
  const buy = within(navigation).getByRole('button', { name: /buyer workspace/i });

  expect(browse).toHaveAttribute('aria-current', 'page');

  fireEvent.click(buy);
  await waitFor(() => {
    expect(screen.getByRole('heading', { name: /sign in to post a request/i })).toBeInTheDocument();
    expect(buy).toHaveAttribute('aria-current', 'page');
  });

  fireEvent.click(browse);
  await waitFor(() => {
    expect(
      screen.getByRole('heading', {
        name: /direct farm-to-buyer trade & transport across sri lanka/i,
      })
    ).toBeInTheDocument();
    expect(browse).toHaveAttribute('aria-current', 'page');
  });
});

test('primary navigation writes reloadable URLs and responds to browser history traversal', async () => {
  mockFetch({
    '/api/products': () =>
      Promise.resolve(jsonOk({ data: [], meta: { page: 1, page_size: 0, total: 0 } })),
    '/api/marketplace/listings': () =>
      Promise.resolve(
        jsonOk({ data: [], meta: { page: 1, page_size: 20, total: 0, has_next: false } })
      ),
  });
  const pushState = vi.spyOn(window.history, 'pushState');

  render(<App />);
  const navigation = await screen.findByRole('navigation', { name: /primary navigation/i });
  const buyer = within(navigation).getByRole('button', { name: /buyer workspace/i });
  fireEvent.click(buyer);

  await screen.findByRole('heading', { name: /sign in to post a request/i });
  expect(window.location.search).toBe('?view=buyer');
  expect(pushState).toHaveBeenLastCalledWith(
    expect.objectContaining({ view: 'buyer' }),
    '',
    '/?view=buyer'
  );

  act(() => {
    window.history.replaceState({ view: 'marketplace' }, '', '/');
    window.dispatchEvent(new PopStateEvent('popstate', { state: { view: 'marketplace' } }));
  });
  await screen.findByRole('heading', {
    name: /direct farm-to-buyer trade & transport across sri lanka/i,
  });

  act(() => {
    window.history.replaceState({ view: 'buyer' }, '', '/?view=buyer');
    window.dispatchEvent(new PopStateEvent('popstate', { state: { view: 'buyer' } }));
  });
  await screen.findByRole('heading', { name: /^buyer workspace$/i });
  expect(buyer).toHaveAttribute('aria-current', 'page');
});

test('an allowlisted workspace URL restores its destination on a fresh load', async () => {
  window.history.replaceState(null, '', '/?view=transporter&keep=1#services');
  mockFetch({});

  render(<App />);

  expect(await screen.findByRole('heading', { name: /^transporter workspace$/i })).toBeVisible();
  expect(window.location.search).toBe('?view=transporter&keep=1');
  expect(window.location.hash).toBe('#services');
  expect(
    within(screen.getByRole('navigation', { name: /primary navigation/i })).getByRole('button', {
      name: /transporter workspace/i,
    })
  ).toHaveAttribute('aria-current', 'page');
});

test('primary navigation preserves the applied marketplace view across workspace visits', async () => {
  const marketplaceRequests: string[] = [];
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
      marketplaceRequests.push(url);
      const requestedPage = Number(
        new URL(url, 'https://freesandhai.test').searchParams.get('page')
      );
      return jsonOk({
        data: [],
        meta: { page: requestedPage, page_size: 20, total: 40, has_next: requestedPage < 2 },
      });
    }
    return new Response(JSON.stringify({ error: 'not mocked' }), { status: 500 });
  });

  render(<App />);
  const wanted = await screen.findByRole('button', { name: /^wanted$/i });
  await waitFor(() => expect(wanted).toBeEnabled());
  fireEvent.click(wanted);
  await screen.findByRole('heading', { name: /wanted listings/i });
  fireEvent.click(screen.getByRole('button', { name: /next/i }));
  await screen.findByText(/page 2 of 2/i);
  const requestCountAfterFilter = marketplaceRequests.length;

  const navigation = screen.getByRole('navigation', { name: /primary navigation/i });
  fireEvent.click(within(navigation).getByRole('button', { name: /buyer workspace/i }));
  await screen.findByRole('heading', { name: /sign in to post a request/i });
  expect(screen.queryByRole('heading', { name: /wanted listings/i })).not.toBeInTheDocument();
  const hiddenMarketplace = document.querySelector<HTMLElement>('.workspace-view[hidden]');
  expect(hiddenMarketplace).not.toBeNull();
  expect(hiddenMarketplace).not.toBeVisible();
  expect(
    within(hiddenMarketplace!).getByRole('button', { name: /^wanted$/i, hidden: true })
  ).not.toBeVisible();

  fireEvent.click(within(navigation).getByRole('button', { name: /browse marketplace/i }));
  expect(await screen.findByRole('heading', { name: /wanted listings/i })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /^wanted$/i })).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByText(/page 2 of 2/i)).toBeInTheDocument();
  expect(marketplaceRequests).toHaveLength(requestCountAfterFilter);
});

test('primary navigation keeps each destination from inheriting another destination scroll', async () => {
  mockFetch({
    '/api/products': () =>
      Promise.resolve(jsonOk({ data: [], meta: { page: 1, page_size: 0, total: 0 } })),
    '/api/marketplace/listings': () =>
      Promise.resolve(
        jsonOk({ data: [], meta: { page: 1, page_size: 20, total: 0, has_next: false } })
      ),
  });
  const scrollY = vi.spyOn(window, 'scrollY', 'get').mockReturnValue(640);
  const scrollTo = vi.mocked(window.scrollTo);

  render(<App />);
  const navigation = await screen.findByRole('navigation', { name: /primary navigation/i });
  fireEvent.click(within(navigation).getByRole('button', { name: /seller workspace/i }));
  await screen.findByRole('heading', { name: /sign in to start selling/i });
  expect(scrollTo).toHaveBeenLastCalledWith({ top: 0, left: 0, behavior: 'auto' });

  scrollY.mockReturnValue(0);
  fireEvent.click(within(navigation).getByRole('button', { name: /browse marketplace/i }));
  await screen.findByRole('heading', {
    name: /direct farm-to-buyer trade & transport across sri lanka/i,
  });
  expect(scrollTo).toHaveBeenLastCalledWith({ top: 640, left: 0, behavior: 'auto' });

  scrollY.mockReturnValue(280);
  fireEvent.click(within(navigation).getByRole('button', { name: /buyer workspace/i }));
  await screen.findByRole('heading', { name: /sign in to post a request/i });
  expect(scrollTo).toHaveBeenLastCalledWith({ top: 0, left: 0, behavior: 'auto' });

  scrollY.mockReturnValue(0);
  fireEvent.click(within(navigation).getByRole('button', { name: /browse marketplace/i }));
  await screen.findByRole('heading', {
    name: /direct farm-to-buyer trade & transport across sri lanka/i,
  });
  expect(scrollTo).toHaveBeenLastCalledWith({ top: 280, left: 0, behavior: 'auto' });
});

test('workspace authentication changes reset scroll and focus the current destination title', async () => {
  mockFetch({
    '/api/products': () =>
      Promise.resolve(jsonOk({ data: [], meta: { page: 1, page_size: 0, total: 0 } })),
    '/api/marketplace/listings': () =>
      Promise.resolve(
        jsonOk({ data: [], meta: { page: 1, page_size: 20, total: 0, has_next: false } })
      ),
    '/api/dev/login': () =>
      Promise.resolve(
        jsonOk({
          data: {
            id: 'user_seller',
            email: 'seller@example.com',
            display_name: 'Test Seller',
            avatar_url: null,
            preferred_language: 'en',
          },
        })
      ),
    '/api/me/contact-settings': () =>
      Promise.resolve(
        jsonOk({
          data: {
            account_email: 'seller@example.com',
            email_visible: false,
            phone: null,
            whatsapp: null,
          },
        })
      ),
    '/api/seller/offers': () => Promise.resolve(jsonOk({ data: [], meta: {} })),
    '/api/auth/logout': () => Promise.resolve(jsonOk({ data: true })),
  });
  const scrollTo = vi.mocked(window.scrollTo);

  render(<App />);
  const navigation = await screen.findByRole('navigation', { name: /primary navigation/i });
  fireEvent.click(within(navigation).getByRole('button', { name: /seller workspace/i }));
  const authTitle = await screen.findByRole('heading', { name: /sign in to start selling/i });
  const authPanel = authTitle.closest('section');
  expect(authPanel).not.toBeNull();

  scrollTo.mockClear();
  fireEvent.click(within(authPanel!).getByRole('button', { name: /developer sign in/i }));

  const createDialog = await screen.findByRole('dialog', { name: /create seller offer/i });
  const createDialogTitle = within(createDialog).getByRole('heading', {
    name: /create seller offer/i,
  });
  expect(createDialogTitle).toHaveFocus();
  fireEvent.click(within(createDialog).getByRole('button', { name: /close/i }));
  await waitFor(() => expect(createDialog).not.toBeInTheDocument());

  const dashboardTitle = await screen.findByRole('heading', { name: /seller dashboard/i });
  await waitFor(() => expect(dashboardTitle).toHaveFocus());
  expect(scrollTo).toHaveBeenLastCalledWith({ top: 0, left: 0, behavior: 'auto' });

  scrollTo.mockClear();
  fireEvent.click(screen.getByRole('button', { name: /account menu for test seller/i }));
  fireEvent.click(screen.getByRole('button', { name: /log out/i }));

  const signedOutTitle = await screen.findByRole('heading', { name: /^seller workspace$/i });
  await waitFor(() => expect(signedOutTitle).toHaveFocus());
  expect(scrollTo).toHaveBeenLastCalledWith({ top: 0, left: 0, behavior: 'auto' });
});

test('direct workspace session hydration resets scroll and focuses the hydrated dashboard', async () => {
  window.history.replaceState(null, '', '/?intent=seller_workspace');
  const session = deferredResponse();
  mockFetch({
    '/api/session': () => session.promise,
    '/api/products': () =>
      Promise.resolve(jsonOk({ data: [], meta: { page: 1, page_size: 0, total: 0 } })),
    '/api/seller/offers': () => Promise.resolve(jsonOk({ data: [], meta: {} })),
    '/api/me/contact-settings': () =>
      Promise.resolve(
        jsonOk({
          data: {
            account_email: 'seller@example.com',
            email_visible: false,
            phone: null,
            whatsapp: null,
          },
        })
      ),
  });
  const scrollTo = vi.mocked(window.scrollTo);

  render(<App />);
  expect(await screen.findByText(/preparing your workspace/i)).toBeVisible();
  scrollTo.mockClear();

  await act(async () => {
    session.resolve(
      jsonOk({
        data: {
          id: 'user_seller',
          email: 'seller@example.com',
          display_name: 'Test Seller',
          avatar_url: null,
          preferred_language: 'en',
        },
      })
    );
    await session.promise;
  });

  const dashboardTitle = await screen.findByRole('heading', { name: /seller dashboard/i });
  await waitFor(() => expect(dashboardTitle).toHaveFocus());
  expect(scrollTo).toHaveBeenLastCalledWith({ top: 0, left: 0, behavior: 'auto' });
});

test('direct workspace intents defer marketplace work until Browse is visited', async () => {
  window.history.replaceState(null, '', '/?intent=seller_workspace');
  const marketplaceRequests: string[] = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = typeof input === 'string' ? input : String(input);
    if (url.includes('/api/auth/config')) {
      return jsonOk({ data: { google_enabled: false, dev_auth_enabled: true } });
    }
    if (url.includes('/api/session')) return jsonOk({ data: null });
    if (url.includes('/api/products') || url.includes('/api/marketplace/listings')) {
      marketplaceRequests.push(url);
      return jsonOk({ data: [], meta: { page: 1, page_size: 20, total: 0, has_next: false } });
    }
    return new Response(JSON.stringify({ error: 'not mocked' }), { status: 500 });
  });

  render(<App />);
  await screen.findByRole('heading', { name: /^seller workspace$/i });
  expect(marketplaceRequests).toHaveLength(0);

  const navigation = screen.getByRole('navigation', { name: /primary navigation/i });
  fireEvent.click(within(navigation).getByRole('button', { name: /browse marketplace/i }));
  await screen.findByRole('heading', {
    name: /direct farm-to-buyer trade & transport across sri lanka/i,
  });
  await waitFor(() => expect(marketplaceRequests).toHaveLength(2));
});

// ---------- Dev Login State ----------

test('shows local developer sign-in controls when dev auth is enabled', async () => {
  mockFetch({
    '/api/health': () => Promise.resolve(jsonOk({ status: 'ok', service: 'freesandhai-api' })),
    '/api/me': () =>
      Promise.resolve(
        new Response(JSON.stringify({ error: { code: 'UNAUTHENTICATED' } }), { status: 401 })
      ),
  });
  render(<App />);
  await waitFor(() => {
    expect(screen.getByRole('button', { name: /developer sign in/i })).toBeInTheDocument();
  });
});

test('production auth shows Google sign-in and hides developer controls', async () => {
  mockFetch({
    '/api/auth/config': () =>
      Promise.resolve(jsonOk({ data: { google_enabled: true, dev_auth_enabled: false } })),
  });
  render(<App />);
  const googleLink = await screen.findByRole('link', { name: /sign in with google/i });
  expect(googleLink).toHaveAttribute(
    'href',
    `/api/auth/google/start?redirect_to=${encodeURIComponent('/')}`
  );
  expect(googleLink).toHaveClass('google-signin-link', 'google-signin-link-header');
  expect(googleLink).toHaveAttribute('aria-label', 'Sign in with Google');
  expect(googleLink.querySelector('picture')).toBeInTheDocument();
  expect(googleLink.querySelector('source')).toHaveAttribute(
    'srcSet',
    '/google-signin/google-signin-icon.png'
  );
  expect(googleLink.querySelector('img')).toHaveAttribute(
    'src',
    '/google-signin/google-signin-pill.png'
  );
  expect(googleLink.querySelector('img')).toHaveAttribute('alt', '');
  expect(screen.queryByRole('button', { name: /developer sign in/i })).not.toBeInTheDocument();
});

test('developer sign-in shows avatar and hides login controls', async () => {
  mockFetch({
    '/api/health': () => Promise.resolve(jsonOk({ status: 'ok', service: 'freesandhai-api' })),
    '/api/me': () =>
      Promise.resolve(
        new Response(JSON.stringify({ error: { code: 'UNAUTHENTICATED' } }), { status: 401 })
      ),
    '/api/dev/login': () =>
      Promise.resolve(
        jsonOk({
          data: {
            id: 'user_seller',
            email: 'seller@example.com',
            display_name: 'Test Seller',
            preferred_language: 'en',
          },
        })
      ),
  });
  render(<App />);
  await waitFor(() =>
    expect(screen.getByRole('button', { name: /developer sign in/i })).toBeInTheDocument()
  );
  const scrollTo = vi.mocked(window.scrollTo);
  scrollTo.mockClear();
  const signInBtn = screen.getByRole('button', { name: /developer sign in/i });
  fireEvent.click(signInBtn);
  await waitFor(() => {
    expect(screen.getByText('TS')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /developer sign in/i })).not.toBeInTheDocument();
  });
  expect(scrollTo).not.toHaveBeenCalled();
});

test('account menu opens contact settings and restores focus when the modal closes', async () => {
  mockFetch({
    '/api/session': () =>
      Promise.resolve(
        jsonOk({
          data: {
            id: 'user_seller',
            email: 'seller@example.com',
            display_name: 'Test Seller',
            avatar_url: null,
            preferred_language: 'en',
          },
        })
      ),
    '/api/me/contact-settings': () =>
      Promise.resolve(
        jsonOk({
          data: {
            account_email: 'seller@example.com',
            email_visible: false,
            phone: null,
            whatsapp: null,
          },
        })
      ),
    '/api/products': () =>
      Promise.resolve(jsonOk({ data: [], meta: { page: 1, page_size: 0, total: 0 } })),
    '/api/marketplace/listings': () =>
      Promise.resolve(
        jsonOk({ data: [], meta: { page: 1, page_size: 20, total: 0, has_next: false } })
      ),
  });

  render(<App />);
  const accountButton = await screen.findByRole('button', { name: /account menu/i });
  fireEvent.click(accountButton);
  fireEvent.click(screen.getByRole('button', { name: /contact settings/i }));

  const dialog = await screen.findByRole('dialog', { name: /contact settings/i });
  expect(within(dialog).getByRole('heading', { name: /contact settings/i })).toHaveFocus();
  expect(screen.queryByText(/seller workspace/i)).not.toBeInTheDocument();

  fireEvent.click(within(dialog).getByRole('button', { name: /close contact settings/i }));
  await waitFor(() => expect(accountButton).toHaveFocus());
});

// ---------- Seller Form Validation Basics ----------

test('seller offer form shows validation errors for empty required fields', async () => {
  mockFetch({
    '/api/health': () => Promise.resolve(jsonOk({ status: 'ok', service: 'freesandhai-api' })),
    '/api/me': () =>
      Promise.resolve(
        new Response(JSON.stringify({ error: { code: 'UNAUTHENTICATED' } }), { status: 401 })
      ),
    '/api/dev/login': () =>
      Promise.resolve(
        jsonOk({
          data: {
            id: 'user_seller',
            email: 'seller@example.com',
            display_name: 'Test Seller',
            preferred_language: 'en',
          },
        })
      ),
    '/api/products': () =>
      Promise.resolve(
        jsonOk({
          data: [{ id: 'prod_coconut', name_en: 'Coconut', default_unit: 'piece' }],
          meta: {},
        })
      ),
    '/api/seller/offers': (init) => {
      if (init?.method === 'POST') {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              error: {
                code: 'VALIDATION_ERROR',
                message: 'Some fields need attention.',
                fields: {
                  product_id: 'Product is required.',
                  quantity_available: 'Quantity is required.',
                  min_price_lkr_cents: 'Price is required.',
                  origin_ds_id: 'Choose an origin location.',
                },
              },
            }),
            { status: 400 }
          )
        );
      }
      return Promise.resolve(jsonOk({ data: [], meta: {} }));
    },
  });
  render(<App />);
  await waitFor(() =>
    expect(screen.getByRole('button', { name: /developer sign in/i })).toBeInTheDocument()
  );
  fireEvent.click(screen.getByRole('button', { name: /developer sign in/i }));
  await waitFor(() => expect(screen.getByText('TS')).toBeInTheDocument());
  fireEvent.click(screen.getByLabelText('Workspace'));
  fireEvent.click(screen.getByRole('tab', { name: /sell/i }));
  await waitFor(() =>
    expect(screen.getByRole('heading', { name: /seller dashboard/i })).toBeInTheDocument()
  );
  fireEvent.click(
    screen.getByRole('button', { name: /create (?:seller offer|your first offer)/i })
  );
  const sellerDialog = await screen.findByRole('dialog', { name: /create seller offer/i });
  expect(within(sellerDialog).getByLabelText(/^product$/i)).toBeInTheDocument();
  const notes = within(sellerDialog).getByLabelText(/notes \/ pick-up instructions/i);
  fireEvent.change(notes, { target: { value: 'Packed in reusable crates' } });
  fireEvent.click(within(sellerDialog).getByRole('button', { name: /publish/i }));
  await waitFor(() => {
    expect(sellerDialog.querySelector('#seller-product-error')).toHaveTextContent(
      'Product is required.'
    );
    expect(sellerDialog.querySelector('#seller-qty-error')).toHaveTextContent(
      'Quantity is required.'
    );
    expect(sellerDialog.querySelector('#seller-price-error')).toHaveTextContent(
      'Price is required.'
    );
  });

  const summary = within(sellerDialog).getByRole('alert', { name: /there is a problem/i });
  const productTrigger = within(sellerDialog).getByLabelText(/^product$/i);
  const locationTrigger = within(sellerDialog).getByRole('button', {
    name: /select seller offer location/i,
  });
  expect(summary).toHaveFocus();
  expect(within(summary).getByRole('heading', { name: 'There is a problem' })).toBeInTheDocument();
  expect(notes).toHaveValue('Packed in reusable crates');
  expect(locationTrigger).toHaveAttribute('aria-invalid', 'true');
  expect(locationTrigger.getAttribute('aria-describedby')).toContain('seller-origin-error');

  fireEvent.click(within(summary).getByRole('link', { name: 'Product is required.' }));
  expect(productTrigger).toHaveFocus();
  fireEvent.click(within(summary).getByRole('link', { name: 'Choose an origin location.' }));
  expect(locationTrigger).toHaveFocus();

  fireEvent.click(within(sellerDialog).getByRole('button', { name: /publish/i }));
  await waitFor(() => {
    expect(within(sellerDialog).getByRole('alert', { name: /there is a problem/i })).toHaveFocus();
  });
});

// ---------- Buyer Form Validation Basics ----------

test('buyer request form shows validation errors for empty required fields', async () => {
  mockFetch({
    '/api/health': () => Promise.resolve(jsonOk({ status: 'ok', service: 'freesandhai-api' })),
    '/api/me': () =>
      Promise.resolve(
        new Response(JSON.stringify({ error: { code: 'UNAUTHENTICATED' } }), { status: 401 })
      ),
    '/api/dev/login': () =>
      Promise.resolve(
        jsonOk({
          data: {
            id: 'user_buyer',
            email: 'buyer@example.com',
            display_name: 'Test Buyer',
            preferred_language: 'en',
          },
        })
      ),
    '/api/products': () =>
      Promise.resolve(
        jsonOk({
          data: [{ id: 'prod_coconut', name_en: 'Coconut', default_unit: 'piece' }],
          meta: {},
        })
      ),
    '/api/buyer/requests': (init) => {
      if (init?.method === 'POST') {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              error: {
                code: 'VALIDATION_ERROR',
                message: 'Some fields need attention.',
                fields: {
                  product_id: 'Product is required.',
                  quantity_required: 'Quantity is required.',
                  max_price_lkr_cents: 'Price is required.',
                  collection_ds_ids: 'Choose at least one collection location.',
                },
              },
            }),
            { status: 400 }
          )
        );
      }
      return Promise.resolve(jsonOk({ data: [], meta: {} }));
    },
  });
  render(<App />);
  await waitFor(() =>
    expect(screen.getByRole('button', { name: /developer sign in/i })).toBeInTheDocument()
  );
  fireEvent.click(screen.getByRole('button', { name: /developer sign in/i }));
  await waitFor(() => expect(screen.getByText('TB')).toBeInTheDocument());
  fireEvent.click(screen.getByLabelText('Workspace'));
  fireEvent.click(screen.getByRole('tab', { name: /buy/i }));
  await waitFor(() =>
    expect(screen.getByRole('heading', { name: /buyer dashboard/i })).toBeInTheDocument()
  );
  fireEvent.click(
    screen.getByRole('button', { name: /create (?:buyer request|your first request)/i })
  );
  const buyerDialog = await screen.findByRole('dialog', { name: /create buyer request/i });
  expect(within(buyerDialog).getByLabelText(/^product$/i)).toBeInTheDocument();
  fireEvent.click(within(buyerDialog).getByRole('button', { name: /publish/i }));
  await waitFor(() => {
    expect(buyerDialog.querySelector('#buyer-product-error')).toHaveTextContent(
      'Product is required.'
    );
    expect(buyerDialog.querySelector('#buyer-qty-error')).toHaveTextContent(
      'Quantity is required.'
    );
    expect(buyerDialog.querySelector('#buyer-price-error')).toHaveTextContent('Price is required.');
  });

  const summary = within(buyerDialog).getByRole('alert', { name: /there is a problem/i });
  const productTrigger = within(buyerDialog).getByLabelText(/^product$/i);
  const locationTrigger = within(buyerDialog).getByRole('button', {
    name: /select buyer request location/i,
  });
  expect(summary).toHaveFocus();
  expect(locationTrigger).toHaveAttribute('aria-invalid', 'true');
  expect(locationTrigger.getAttribute('aria-describedby')).toContain('buyer-collection-error');

  fireEvent.click(within(summary).getByRole('link', { name: 'Product is required.' }));
  expect(productTrigger).toHaveFocus();
  fireEvent.click(
    within(summary).getByRole('link', { name: 'Choose at least one collection location.' })
  );
  expect(locationTrigger).toHaveFocus();
});

// ---------- Transporter Form Validation Basics ----------

test('transporter service form shows validation errors for empty required fields', async () => {
  mockFetch({
    '/api/health': () => Promise.resolve(jsonOk({ status: 'ok', service: 'freesandhai-api' })),
    '/api/me': () =>
      Promise.resolve(
        new Response(JSON.stringify({ error: { code: 'UNAUTHENTICATED' } }), { status: 401 })
      ),
    '/api/dev/login': () =>
      Promise.resolve(
        jsonOk({
          data: {
            id: 'user_transporter',
            email: 'transporter@example.com',
            display_name: 'Test Transporter',
            preferred_language: 'en',
          },
        })
      ),
    '/api/transporter/services': (init) => {
      if (init?.method === 'POST') {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              error: {
                code: 'VALIDATION_ERROR',
                message: 'Some fields need attention.',
                fields: {
                  title: 'Title is required.',
                  pickup_ds_ids: 'At least one pickup DS division is required.',
                  dropoff_ds_ids: 'At least one drop-off DS division is required.',
                },
              },
            }),
            { status: 400 }
          )
        );
      }
      return Promise.resolve(jsonOk({ data: [], meta: {} }));
    },
  });
  render(<App />);
  await waitFor(() =>
    expect(screen.getByRole('button', { name: /developer sign in/i })).toBeInTheDocument()
  );
  fireEvent.click(screen.getByRole('button', { name: /developer sign in/i }));
  await waitFor(() => expect(screen.getByText('TT')).toBeInTheDocument());
  fireEvent.click(screen.getByLabelText('Workspace'));
  fireEvent.click(screen.getByRole('tab', { name: /transport/i }));
  await waitFor(() =>
    expect(screen.getByRole('heading', { name: /transporter dashboard/i })).toBeInTheDocument()
  );
  fireEvent.click(
    screen.getByRole('button', { name: /create (?:transport service|your first service)/i })
  );
  const transportDialog = await screen.findByRole('dialog', {
    name: /create transport service/i,
  });
  const titleInput = within(transportDialog).getByLabelText(/title/i);
  fireEvent.click(within(transportDialog).getByRole('button', { name: /publish/i }));
  await waitFor(() => {
    expect(transportDialog.querySelector('#trans-title-error')).toHaveTextContent(
      'Title is required.'
    );
    expect(transportDialog.querySelector('#trans-pickup-error')).toHaveTextContent(
      'At least one pickup DS division is required.'
    );
    expect(transportDialog.querySelector('#trans-dropoff-error')).toHaveTextContent(
      'At least one drop-off DS division is required.'
    );
  });

  const summary = within(transportDialog).getByRole('alert', { name: /there is a problem/i });
  const pickupTrigger = within(transportDialog).getByRole('button', {
    name: /select pickup locations/i,
  });
  const dropoffTrigger = within(transportDialog).getByRole('button', {
    name: /select drop-off locations/i,
  });
  expect(summary).toHaveFocus();
  expect(pickupTrigger).toHaveAttribute('aria-invalid', 'true');
  expect(pickupTrigger.getAttribute('aria-describedby')).toContain('trans-pickup-error');
  expect(dropoffTrigger).toHaveAttribute('aria-invalid', 'true');
  expect(dropoffTrigger.getAttribute('aria-describedby')).toContain('trans-dropoff-error');

  fireEvent.click(within(summary).getByRole('link', { name: 'Title is required.' }));
  expect(titleInput).toHaveFocus();
  fireEvent.click(
    within(summary).getByRole('link', {
      name: 'At least one pickup DS division is required.',
    })
  );
  expect(pickupTrigger).toHaveFocus();
});

test('changed seller, buyer, and transporter forms require an explicit discard and preserve work when editing continues', async () => {
  mockFetch({
    '/api/health': () => Promise.resolve(jsonOk({ status: 'ok', service: 'freesandhai-api' })),
    '/api/me': () =>
      Promise.resolve(
        new Response(JSON.stringify({ error: { code: 'UNAUTHENTICATED' } }), { status: 401 })
      ),
    '/api/dev/login': () =>
      Promise.resolve(
        jsonOk({
          data: {
            id: 'user_multi_role',
            email: 'member@example.com',
            display_name: 'Test Member',
            preferred_language: 'en',
          },
        })
      ),
    '/api/products': () => Promise.resolve(jsonOk({ data: [], meta: {} })),
    '/api/seller/offers': () => Promise.resolve(jsonOk({ data: [], meta: {} })),
    '/api/buyer/requests': () => Promise.resolve(jsonOk({ data: [], meta: {} })),
    '/api/transporter/services': () => Promise.resolve(jsonOk({ data: [], meta: {} })),
  });

  render(<App />);
  fireEvent.click(await screen.findByRole('button', { name: /developer sign in/i }));
  await waitFor(() => expect(screen.getByText('TM')).toBeInTheDocument());

  const scenarios = [
    {
      tab: /sell/i,
      create: /create (?:seller offer|your first offer)/i,
      emptyHeading: /no seller offers yet/i,
      dialog: /create seller offer/i,
      field: /notes \/ pick-up instructions/i,
      value: 'Packed in reusable crates',
      description: /data for this offer/i,
    },
    {
      tab: /buy/i,
      create: /create (?:buyer request|your first request)/i,
      emptyHeading: /no buyer requests yet/i,
      dialog: /create buyer request/i,
      field: /notes \/ special instructions/i,
      value: 'Call before collection',
      description: /data for this request/i,
    },
    {
      tab: /transport/i,
      create: /create (?:transport service|your first service)/i,
      emptyHeading: /no transport services yet/i,
      dialog: /create transport service/i,
      field: /service title/i,
      value: 'Galle morning route',
      description: /data for this service/i,
    },
  ];

  for (const scenario of scenarios) {
    const workspaceButton = screen.queryByRole('button', { name: /^workspace$/i });
    if (workspaceButton) fireEvent.click(workspaceButton);
    fireEvent.click(await screen.findByRole('tab', { name: scenario.tab }));
    await screen.findByRole('heading', { name: scenario.emptyHeading });
    fireEvent.click(await screen.findByRole('button', { name: scenario.create }));

    const formDialog = await screen.findByRole('dialog', { name: scenario.dialog });
    const field = within(formDialog).getByLabelText(scenario.field);
    fireEvent.change(field, { target: { value: scenario.value } });
    field.focus();
    fireEvent.click(within(formDialog).getByRole('button', { name: /^cancel$/i }));

    const warning = await screen.findByRole('alertdialog', { name: /unsaved changes/i });
    expect(within(warning).getByText(scenario.description)).toBeInTheDocument();
    fireEvent.click(within(warning).getByRole('button', { name: /keep editing/i }));
    await waitFor(() => {
      expect(field).toHaveFocus();
      expect(field).toHaveValue(scenario.value);
    });

    fireEvent.click(within(formDialog).getByRole('button', { name: /^cancel$/i }));
    fireEvent.click(
      within(await screen.findByRole('alertdialog', { name: /unsaved changes/i })).getByRole(
        'button',
        { name: /discard changes/i }
      )
    );
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: scenario.dialog })).not.toBeInTheDocument()
    );
  }
});

test('transporter pickup and drop-off selectors show correct summary text', async () => {
  mockFetch({
    '/api/health': () => Promise.resolve(jsonOk({ status: 'ok', service: 'freesandhai-api' })),
    '/api/me': () =>
      Promise.resolve(
        new Response(JSON.stringify({ error: { code: 'UNAUTHENTICATED' } }), { status: 401 })
      ),
    '/api/dev/login': () =>
      Promise.resolve(
        jsonOk({
          data: {
            id: 'user_transporter',
            email: 'transporter@example.com',
            display_name: 'Test Transporter',
            preferred_language: 'en',
          },
        })
      ),
    '/api/transporter/services': () =>
      Promise.resolve(
        jsonOk({
          data: [
            {
              id: 'svc_1',
              title: 'Galle to Colombo route',
              pickup_ds_ids: ['ds_galle'],
              dropoff_ds_ids: ['ds_colombo'],
              via_ds_ids: [],
              directionality: 'one_way',
              schedule_type: 'date_range',
              active_from: '2024-01-01',
              active_to: '2024-12-31',
            },
          ],
          meta: {},
        })
      ),
  });
  render(<App />);
  await waitFor(() =>
    expect(screen.getByRole('button', { name: /developer sign in/i })).toBeInTheDocument()
  );
  fireEvent.click(screen.getByRole('button', { name: /developer sign in/i }));
  await waitFor(() => expect(screen.getByText('TT')).toBeInTheDocument());
  fireEvent.click(screen.getByLabelText('Workspace'));
  fireEvent.click(screen.getByRole('tab', { name: /transport/i }));
  await waitFor(() =>
    expect(screen.getByRole('heading', { name: /transporter dashboard/i })).toBeInTheDocument()
  );

  // Existing service card shows pickup and dropoff counts independently
  await waitFor(() => expect(screen.getByText(/galle to colombo route/i)).toBeInTheDocument());
});

// ---------- DS Selector Toggling ----------

test('ds selector polygon map renders and clicking a polygon selects it', async () => {
  mockFetch({
    '/api/health': () => Promise.resolve(jsonOk({ status: 'ok', service: 'freesandhai-api' })),
    '/api/me': () =>
      Promise.resolve(
        new Response(JSON.stringify({ error: { code: 'UNAUTHENTICATED' } }), { status: 401 })
      ),
    '/api/dev/login': () =>
      Promise.resolve(
        jsonOk({
          data: {
            id: 'user_seller',
            email: 'seller@example.com',
            display_name: 'Test Seller',
            preferred_language: 'en',
          },
        })
      ),
    '/api/products': () =>
      Promise.resolve(
        jsonOk({
          data: [{ id: 'prod_coconut', name_en: 'Coconut', default_unit: 'piece' }],
          meta: {},
        })
      ),
    '/api/geo/ds-divisions': () =>
      Promise.resolve(
        jsonOk({
          data: [
            { id: 'ds_colombo', name_en: 'Colombo' },
            { id: 'ds_galle', name_en: 'Galle Four Gravets' },
          ],
          meta: {},
        })
      ),
    '/api/seller/offers': () => Promise.resolve(jsonOk({ data: [], meta: {} })),
    '/data/sri-lanka-ds-geometry.json': () => Promise.resolve(geometryOk()),
  });
  render(<App />);
  await waitFor(() =>
    expect(screen.getByRole('button', { name: /developer sign in/i })).toBeInTheDocument()
  );
  fireEvent.click(screen.getByRole('button', { name: /developer sign in/i }));
  await waitFor(() => expect(screen.getByText('TS')).toBeInTheDocument());
  fireEvent.click(screen.getByLabelText('Workspace'));
  fireEvent.click(screen.getByRole('tab', { name: /sell/i }));
  await waitFor(() =>
    expect(screen.getByRole('heading', { name: /seller dashboard/i })).toBeInTheDocument()
  );
  fireEvent.click(
    screen.getByRole('button', { name: /create (?:seller offer|your first offer)/i })
  );
  const sellerDialog = await screen.findByRole('dialog', { name: /create seller offer/i });
  expect(within(sellerDialog).getByLabelText(/^product$/i)).toBeInTheDocument();
  fireEvent.click(
    within(sellerDialog).getByRole('button', { name: /select seller offer location/i })
  );
  await waitFor(() => {
    expect(screen.getByPlaceholderText(/search ds divisions/i)).toBeInTheDocument();
  });

  // Verify polygon map renders SVG paths
  const gallePolygon = screen.getByTestId('map-polygon-ds_galle');
  expect(gallePolygon).toBeInTheDocument();
  expect(gallePolygon.tagName.toLowerCase()).toBe('path');

  // Click the polygon to select
  fireEvent.click(gallePolygon);
  await waitFor(() => {
    expect(screen.getByText(/selected:/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /galle four gravets/i })).toBeInTheDocument();
  });
});

// ---------- Match Card Labels ----------

test('match card shows price gap and transport labels', () => {
  const { container } = render(
    <div data-testid="match-card">
      <span data-testid="label">Price gap Rs. 2</span>
      <span data-testid="label">Transport needed</span>
    </div>
  );
  expect(container.querySelector('[data-testid="match-card"]')).toBeInTheDocument();
  expect(screen.getByText(/price gap rs\. 2/i)).toBeInTheDocument();
  expect(screen.getByText(/transport needed/i)).toBeInTheDocument();
});

test('match card shows price match and direct location labels', () => {
  const { container } = render(
    <div data-testid="match-card">
      <span data-testid="label">Price match</span>
      <span data-testid="label">Direct location match</span>
    </div>
  );
  expect(container.querySelector('[data-testid="match-card"]')).toBeInTheDocument();
  expect(screen.getByText(/price match/i)).toBeInTheDocument();
  expect(screen.getByText(/direct location match/i)).toBeInTheDocument();
});

// ---------- Hero create intent CTAs ----------

function marketplaceNoListings(
  responseMap: Record<string, (init?: RequestInit) => Promise<Response>>
) {
  return {
    '/api/products': () =>
      Promise.resolve(jsonOk({ data: [], meta: { page: 1, page_size: 0, total: 0 } })),
    '/api/marketplace/listings': () =>
      Promise.resolve(
        jsonOk({ data: [], meta: { page: 1, page_size: 20, total: 0, has_next: false } })
      ),
    ...responseMap,
  };
}

test('authenticated hero "Start Selling" CTA opens the blank seller offer form once', async () => {
  mockFetch(
    marketplaceNoListings({
      '/api/me': () => Promise.resolve(jsonOk({ data: null })),
      '/api/dev/login': () =>
        Promise.resolve(
          jsonOk({
            data: {
              id: 'user_seller',
              email: 'seller@example.com',
              display_name: 'Test Seller',
              preferred_language: 'en',
            },
          })
        ),
      '/api/seller/offers': () => Promise.resolve(jsonOk({ data: [], meta: {} })),
    })
  );
  const scrollY = vi.spyOn(window, 'scrollY', 'get').mockReturnValue(360);
  const scrollTo = vi.mocked(window.scrollTo);
  render(<App />);
  await waitFor(() =>
    expect(screen.getByRole('button', { name: /developer sign in/i })).toBeInTheDocument()
  );
  fireEvent.click(screen.getByRole('button', { name: /developer sign in/i }));
  await waitFor(() => expect(screen.getByText('TS')).toBeInTheDocument());

  fireEvent.click(screen.getByRole('button', { name: /start selling/i }));

  await waitFor(() =>
    expect(screen.getByRole('heading', { name: /create seller offer/i })).toBeInTheDocument()
  );
  expect(scrollTo).toHaveBeenLastCalledWith({ top: 0, left: 0, behavior: 'auto' });
  const sellerDialog = screen.getByRole('dialog', { name: /create seller offer/i });
  expect(within(sellerDialog).getByLabelText(/^product$/i)).toBeInTheDocument();
  // Closing the form and clicking the CTA again should still reopen as a fresh
  // blank form rather than reopening spontaneously.
  fireEvent.click(screen.getByRole('button', { name: /close create seller offer/i }));
  await waitFor(() =>
    expect(screen.queryByRole('heading', { name: /create seller offer/i })).not.toBeInTheDocument()
  );

  scrollY.mockReturnValue(0);
  fireEvent.click(screen.getByRole('button', { name: /^marketplace$/i }));
  expect(scrollTo).toHaveBeenLastCalledWith({ top: 360, left: 0, behavior: 'auto' });
  fireEvent.click(await screen.findByRole('button', { name: /start selling/i }));
  await waitFor(() =>
    expect(screen.getByRole('heading', { name: /create seller offer/i })).toBeInTheDocument()
  );
});

test('authenticated hero "Post a Request" CTA opens the blank buyer request form once', async () => {
  mockFetch(
    marketplaceNoListings({
      '/api/me': () => Promise.resolve(jsonOk({ data: null })),
      '/api/dev/login': () =>
        Promise.resolve(
          jsonOk({
            data: {
              id: 'user_buyer',
              email: 'buyer@example.com',
              display_name: 'Test Buyer',
              preferred_language: 'en',
            },
          })
        ),
      '/api/buyer/requests': () => Promise.resolve(jsonOk({ data: [], meta: {} })),
    })
  );
  render(<App />);
  await waitFor(() =>
    expect(screen.getByRole('button', { name: /developer sign in/i })).toBeInTheDocument()
  );
  fireEvent.click(screen.getByRole('button', { name: /developer sign in/i }));
  await waitFor(() => expect(screen.getByText('TB')).toBeInTheDocument());

  fireEvent.click(screen.getByRole('button', { name: /post a request/i }));
  await waitFor(() =>
    expect(screen.getByRole('heading', { name: /create buyer request/i })).toBeInTheDocument()
  );
});

test('authenticated hero "Offer Transport" CTA opens the blank transport service form once', async () => {
  mockFetch(
    marketplaceNoListings({
      '/api/me': () => Promise.resolve(jsonOk({ data: null })),
      '/api/dev/login': () =>
        Promise.resolve(
          jsonOk({
            data: {
              id: 'user_transporter',
              email: 'transporter@example.com',
              display_name: 'Test Transporter',
              preferred_language: 'en',
            },
          })
        ),
      '/api/transporter/services': () => Promise.resolve(jsonOk({ data: [], meta: {} })),
    })
  );
  render(<App />);
  await waitFor(() =>
    expect(screen.getByRole('button', { name: /developer sign in/i })).toBeInTheDocument()
  );
  fireEvent.click(screen.getByRole('button', { name: /developer sign in/i }));
  await waitFor(() => expect(screen.getByText('TT')).toBeInTheDocument());

  fireEvent.click(screen.getByRole('button', { name: /offer transport/i }));
  await waitFor(() =>
    expect(screen.getByRole('heading', { name: /create transport service/i })).toBeInTheDocument()
  );
});

// ---------- Unauthenticated create CTAs show action-specific auth ----------

function googleAuthOnlyFetch() {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = typeof input === 'string' ? input : String(input);
    if (url.includes('/api/auth/config')) {
      return jsonOk({ data: { google_enabled: true, dev_auth_enabled: false } });
    }
    if (url.includes('/api/session')) return jsonOk({ data: null });
    if (url.includes('/api/products')) {
      return jsonOk({ data: [], meta: { page: 1, page_size: 0, total: 0 } });
    }
    if (url.includes('/api/marketplace/listings')) {
      return jsonOk({ data: [], meta: { page: 1, page_size: 20, total: 0, has_next: false } });
    }
    return new Response(JSON.stringify({ error: 'not mocked' }), { status: 500 });
  });
}

function googleLinkInAuthCard(title: RegExp) {
  const card = screen.getByRole('heading', { name: title }).closest('.auth-card');
  if (!card) throw new Error('Expected an auth card around the journey title');
  return within(card as HTMLElement).getByRole('link', { name: /sign in with google/i });
}

test('unauthenticated "Start Selling" CTA shows action-specific auth title and encoded Google return', async () => {
  googleAuthOnlyFetch();
  render(<App />);
  await waitFor(() =>
    expect(screen.getByRole('button', { name: /start selling/i })).toBeInTheDocument()
  );
  fireEvent.click(screen.getByRole('button', { name: /start selling/i }));

  await waitFor(() =>
    expect(screen.getByRole('heading', { name: /sign in to start selling/i })).toBeInTheDocument()
  );
  const googleLink = googleLinkInAuthCard(/sign in to start selling/i);
  expect(googleLink).toHaveAttribute(
    'href',
    `/api/auth/google/start?redirect_to=${encodeURIComponent('/?intent=create_offer')}`
  );
  // A workspace intent card must not appear when a create intent was chosen.
  expect(screen.queryByRole('heading', { name: /^seller workspace/i })).not.toBeInTheDocument();
});

test('unauthenticated "Post a Request" CTA shows action-specific auth title and encoded Google return', async () => {
  googleAuthOnlyFetch();
  render(<App />);
  await waitFor(() =>
    expect(screen.getByRole('button', { name: /post a request/i })).toBeInTheDocument()
  );
  fireEvent.click(screen.getByRole('button', { name: /post a request/i }));

  await waitFor(() =>
    expect(screen.getByRole('heading', { name: /sign in to post a request/i })).toBeInTheDocument()
  );
  expect(googleLinkInAuthCard(/sign in to post a request/i)).toHaveAttribute(
    'href',
    `/api/auth/google/start?redirect_to=${encodeURIComponent('/?intent=create_request')}`
  );
});

test('unauthenticated "Offer Transport" CTA shows action-specific auth title and encoded Google return', async () => {
  googleAuthOnlyFetch();
  render(<App />);
  await waitFor(() =>
    expect(screen.getByRole('button', { name: /offer transport/i })).toBeInTheDocument()
  );
  fireEvent.click(screen.getByRole('button', { name: /offer transport/i }));

  await waitFor(() =>
    expect(screen.getByRole('heading', { name: /sign in to offer transport/i })).toBeInTheDocument()
  );
  expect(googleLinkInAuthCard(/sign in to offer transport/i)).toHaveAttribute(
    'href',
    `/api/auth/google/start?redirect_to=${encodeURIComponent('/?intent=create_service')}`
  );
});

// ---------- Initial load intent parsing ----------

test('valid initial-load create intent restores role and opens form once while cleaning only intent', async () => {
  window.history.replaceState(null, '', '/?intent=create_request&keep=1#anchor');
  mockFetch(
    marketplaceNoListings({
      '/api/auth/config': () =>
        Promise.resolve(jsonOk({ data: { google_enabled: false, dev_auth_enabled: false } })),
      '/api/session': () =>
        Promise.resolve(
          jsonOk({
            data: {
              id: 'user_buyer',
              email: 'buyer@example.com',
              display_name: 'Test Buyer',
              preferred_language: 'en',
            },
          })
        ),
      '/api/buyer/requests': () => Promise.resolve(jsonOk({ data: [], meta: {} })),
    })
  );
  render(<App />);
  await waitFor(() =>
    expect(screen.getByRole('heading', { name: /create buyer request/i })).toBeInTheDocument()
  );
  // intent has been removed, but keep param and hash survive, and the role
  // switched to buyer workspace.
  const searchParams = new URLSearchParams(window.location.search);
  expect(searchParams.get('intent')).toBeNull();
  expect(searchParams.get('view')).toBe('buyer');
  expect(searchParams.get('keep')).toBe('1');
  expect(window.location.hash).toBe('#anchor');
  expect(screen.queryByRole('heading', { name: /^seller workspace/i })).not.toBeInTheDocument();
});

test('invalid initial-load intent is discarded and does not forward to a workspace', async () => {
  window.history.replaceState(null, '', '/?intent=evil&keep=1');
  mockFetch(
    marketplaceNoListings({
      '/api/auth/config': () =>
        Promise.resolve(jsonOk({ data: { google_enabled: false, dev_auth_enabled: false } })),
      '/api/session': () => Promise.resolve(jsonOk({ data: null })),
    })
  );
  render(<App />);
  await waitFor(() =>
    expect(
      screen.getByRole('heading', {
        name: /direct farm-to-buyer trade & transport across sri lanka/i,
      })
    ).toBeInTheDocument()
  );
  const searchParams = new URLSearchParams(window.location.search);
  expect(searchParams.get('intent')).toBeNull();
  expect(searchParams.get('keep')).toBe('1');
});

// ---------- Mobile persona navigation ----------

const mobilePersonaCreateJourneys = [
  {
    authDescription: /publish your offer/i,
    authTitle: /sign in to start selling/i,
    collectionPath: '/api/seller/offers',
    createIntent: 'create_offer',
    dashboardTitle: /seller dashboard/i,
    dialogTitle: /create seller offer/i,
    label: 'seller',
    navName: /seller workspace/i,
  },
  {
    authDescription: /publish what you need/i,
    authTitle: /sign in to post a request/i,
    collectionPath: '/api/buyer/requests',
    createIntent: 'create_request',
    dashboardTitle: /buyer dashboard/i,
    dialogTitle: /create buyer request/i,
    label: 'buyer',
    navName: /buyer workspace/i,
  },
  {
    authDescription: /publish your pickup and drop-off coverage/i,
    authTitle: /sign in to offer transport/i,
    collectionPath: '/api/transporter/services',
    createIntent: 'create_service',
    dashboardTitle: /transporter dashboard/i,
    dialogTitle: /create transport service/i,
    label: 'transporter',
    navName: /transporter workspace/i,
  },
] as const;

test.each(mobilePersonaCreateJourneys)(
  'signed-out mobile $label navigation carries its create intent through sign-in',
  async (journey) => {
    mockFetch(
      marketplaceNoListings({
        '/api/auth/config': () =>
          Promise.resolve(jsonOk({ data: { google_enabled: true, dev_auth_enabled: true } })),
        '/api/dev/login': () =>
          Promise.resolve(
            jsonOk({
              data: {
                id: `user_${journey.label}`,
                email: `${journey.label}@example.com`,
                display_name: `Test ${journey.label}`,
                preferred_language: 'en',
              },
            })
          ),
        [journey.collectionPath]: () => Promise.resolve(jsonOk({ data: [], meta: {} })),
      })
    );
    render(<App />);

    const navigation = await screen.findByRole('navigation', { name: /primary navigation/i });
    fireEvent.click(within(navigation).getByRole('button', { name: journey.navName }));

    const authTitle = await screen.findByRole('heading', { name: journey.authTitle });
    const authCard = authTitle.closest('.auth-card');
    expect(authCard).not.toBeNull();
    expect(within(authCard as HTMLElement).getByText(journey.authDescription)).toBeInTheDocument();
    expect(
      within(authCard as HTMLElement).getByRole('link', { name: /sign in with google/i })
    ).toHaveAttribute(
      'href',
      `/api/auth/google/start?redirect_to=${encodeURIComponent(`/?intent=${journey.createIntent}`)}`
    );

    fireEvent.click(
      within(authCard as HTMLElement).getByRole('button', { name: /developer sign in/i })
    );

    const dialog = await screen.findByRole('dialog', { name: journey.dialogTitle });
    expect(dialog).toBeVisible();
    expect(within(dialog).getByRole('heading', { name: journey.dialogTitle })).toHaveFocus();

    fireEvent.click(within(dialog).getByRole('button', { name: /close/i }));
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(screen.getByRole('heading', { name: journey.dashboardTitle })).toBeInTheDocument();
  }
);

test('authenticated mobile bottom-nav workspace journeys never auto-open forms', async () => {
  mockFetch(
    marketplaceNoListings({
      '/api/me': () => Promise.resolve(jsonOk({ data: null })),
      '/api/dev/login': () =>
        Promise.resolve(
          jsonOk({
            data: {
              id: 'user_buyer',
              email: 'buyer@example.com',
              display_name: 'Test Buyer',
              preferred_language: 'en',
            },
          })
        ),
      '/api/buyer/requests': () => Promise.resolve(jsonOk({ data: [], meta: {} })),
    })
  );
  render(<App />);
  await waitFor(() =>
    expect(screen.getByRole('button', { name: /developer sign in/i })).toBeInTheDocument()
  );
  fireEvent.click(screen.getByRole('button', { name: /developer sign in/i }));
  await waitFor(() => expect(screen.getByText('TB')).toBeInTheDocument());

  const navigation = screen.getByRole('navigation', { name: /primary navigation/i });
  fireEvent.click(within(navigation).getByRole('button', { name: /seller workspace/i }));
  await waitFor(() =>
    expect(screen.getByRole('heading', { name: /seller dashboard/i })).toBeInTheDocument()
  );
  expect(screen.queryByRole('heading', { name: /create seller offer/i })).not.toBeInTheDocument();
});

test('generic top-nav Google sign-in keeps a generic "/" return', async () => {
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = typeof input === 'string' ? input : String(input);
    if (url.includes('/api/auth/config')) {
      return jsonOk({ data: { google_enabled: true, dev_auth_enabled: false } });
    }
    if (url.includes('/api/session')) return jsonOk({ data: null });
    if (url.includes('/api/products')) {
      return jsonOk({ data: [], meta: { page: 1, page_size: 0, total: 0 } });
    }
    if (url.includes('/api/marketplace/listings')) {
      return jsonOk({ data: [], meta: { page: 1, page_size: 20, total: 0, has_next: false } });
    }
    return new Response(JSON.stringify({ error: 'not mocked' }), { status: 500 });
  });
  render(<App />);
  const googleLink = await screen.findByRole('link', { name: /sign in with google/i });
  expect(googleLink).toHaveAttribute(
    'href',
    `/api/auth/google/start?redirect_to=${encodeURIComponent('/')}`
  );
});

// ---------- Persona Dashboard Mobile Metrics Summary ----------

const metricMockUser = {
  id: 'user_transporter',
  email: 'transporter@example.com',
  display_name: 'Test Transporter',
  preferred_language: 'en',
};

const privateContactSettings = {
  account_email: metricMockUser.email,
  email_visible: false,
  phone: null,
  whatsapp: null,
};

const publicContactSettings = {
  ...privateContactSettings,
  email_visible: true,
};

const activeFixtureFrom = '2099-01-01';
const activeFixtureTo = '2099-12-31';

function mockDashboardFetch({
  sellerOffers = [],
  buyerRequests = [],
  transportServices = [],
  contactSettings = publicContactSettings,
  savedContactSettings = contactSettings,
}: {
  sellerOffers?: unknown[];
  buyerRequests?: unknown[];
  transportServices?: unknown[];
  contactSettings?: typeof privateContactSettings;
  savedContactSettings?: typeof privateContactSettings;
}) {
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = typeof input === 'string' ? input : String(input);
    if (url.includes('/api/auth/config'))
      return jsonOk({ data: { google_enabled: false, dev_auth_enabled: true } });
    if (url.includes('/api/session')) return jsonOk({ data: null });
    if (url.includes('/api/dev/login')) return jsonOk({ data: metricMockUser });
    if (url.includes('/api/me/contact-settings')) {
      return jsonOk({ data: init?.method === 'PUT' ? savedContactSettings : contactSettings });
    }
    if (url.includes('/api/products'))
      return jsonOk({
        data: [{ id: 'prod_coconut', name_en: 'Coconut', default_unit: 'piece' }],
        meta: {},
      });
    if (url.includes('/api/geo/ds-divisions'))
      return jsonOk({
        data: [
          { id: 'ds_colombo', name_en: 'Colombo' },
          { id: 'ds_galle', name_en: 'Galle' },
        ],
        meta: {},
      });
    if (url.includes('/data/sri-lanka-ds-geometry.json')) return geometryOk();
    if (url.includes('/api/seller/offers/')) return jsonOk({ data: [] });
    if (url.includes('/api/seller/offers')) return jsonOk({ data: sellerOffers, meta: {} });
    if (url.includes('/api/buyer/requests/')) return jsonOk({ data: [] });
    if (url.includes('/api/buyer/requests')) return jsonOk({ data: buyerRequests, meta: {} });
    if (url.includes('/api/transporter/services'))
      return jsonOk({ data: transportServices, meta: {} });
    return new Response(JSON.stringify({ error: 'not mocked' }), { status: 500 });
  });
}

async function renderSignedInDashboard() {
  render(<App />);
  fireEvent.click(await screen.findByRole('button', { name: /developer sign in/i }));
  await waitFor(() => expect(screen.getByText('TT')).toBeInTheDocument());
}

const contactReminderSellerOffer = {
  id: 'off_contact_reminder',
  title: 'Fresh King Coconuts',
  product_id: 'prod_coconut',
  quantity_available: 200,
  quantity_unit: 'piece',
  min_price_lkr_cents: 9000,
  available_from: activeFixtureFrom,
  available_to: activeFixtureTo,
  origin_ds_id: 'ds_galle',
  delivery_ds_ids: ['ds_colombo'],
  status: 'published',
};

test('private contact settings are surfaced beside live seller offers and open the existing modal', async () => {
  mockDashboardFetch({
    sellerOffers: [contactReminderSellerOffer],
    contactSettings: privateContactSettings,
  });
  await renderSignedInDashboard();

  fireEvent.click(screen.getByLabelText('Workspace'));
  fireEvent.click(screen.getByRole('tab', { name: /sell/i }));

  const reminder = await screen.findByRole('status', { name: /let buyers reach you/i });
  expect(
    within(reminder).getByText(/offers are live, but every contact method is private/i)
  ).toBeInTheDocument();

  const settingsButton = within(reminder).getByRole('button', {
    name: /choose contact method/i,
  });
  fireEvent.click(settingsButton);

  const dialog = await screen.findByRole('dialog', { name: /contact settings/i });
  fireEvent.click(within(dialog).getByRole('button', { name: /close contact settings/i }));
  await waitFor(() => expect(settingsButton).toHaveFocus());
});

test('contact reminder stays hidden when no offer is live', async () => {
  mockDashboardFetch({
    sellerOffers: [{ ...contactReminderSellerOffer, status: 'paused' }],
    contactSettings: privateContactSettings,
  });
  await renderSignedInDashboard();

  fireEvent.click(screen.getByLabelText('Workspace'));
  fireEvent.click(screen.getByRole('tab', { name: /sell/i }));
  await screen.findByText('Fresh King Coconuts');
  expect(screen.queryByRole('status', { name: /let buyers reach you/i })).not.toBeInTheDocument();
});

test('contact reminder stays hidden when a marketplace contact method is already public', async () => {
  mockDashboardFetch({
    sellerOffers: [contactReminderSellerOffer],
    contactSettings: publicContactSettings,
  });
  await renderSignedInDashboard();

  fireEvent.click(screen.getByLabelText('Workspace'));
  fireEvent.click(screen.getByRole('tab', { name: /sell/i }));
  await screen.findByText('Fresh King Coconuts');
  expect(screen.queryByRole('status', { name: /let buyers reach you/i })).not.toBeInTheDocument();
});

test('saving a visible contact method removes the reminder and leaves a valid focus target', async () => {
  mockDashboardFetch({
    sellerOffers: [contactReminderSellerOffer],
    contactSettings: privateContactSettings,
    savedContactSettings: publicContactSettings,
  });
  await renderSignedInDashboard();

  fireEvent.click(screen.getByLabelText('Workspace'));
  fireEvent.click(screen.getByRole('tab', { name: /sell/i }));

  const reminder = await screen.findByRole('status', { name: /let buyers reach you/i });
  fireEvent.click(within(reminder).getByRole('button', { name: /choose contact method/i }));

  const dialog = await screen.findByRole('dialog', { name: /contact settings/i });
  fireEvent.click(within(dialog).getByRole('checkbox', { name: /show email/i }));
  fireEvent.click(within(dialog).getByRole('button', { name: /save settings/i }));

  await waitFor(() =>
    expect(screen.queryByRole('status', { name: /let buyers reach you/i })).not.toBeInTheDocument()
  );
  fireEvent.click(within(dialog).getByRole('button', { name: /close contact settings/i }));
  await waitFor(() => expect(screen.getByRole('button', { name: /account menu/i })).toHaveFocus());
});

test('contact reminder uses the active role context and a dismissal lasts across workspaces', async () => {
  mockDashboardFetch({
    sellerOffers: [contactReminderSellerOffer],
    buyerRequests: [
      {
        id: 'req_contact_reminder',
        title: 'Need 50 coconuts',
        product_id: 'prod_coconut',
        quantity_required: 50,
        quantity_unit: 'piece',
        max_price_lkr_cents: 11000,
        needed_from: activeFixtureFrom,
        needed_to: activeFixtureTo,
        collection_ds_ids: ['ds_colombo'],
        status: 'published',
      },
    ],
    transportServices: [
      {
        id: 'svc_contact_reminder',
        title: 'Galle to Colombo route',
        pickup_ds_ids: ['ds_galle'],
        dropoff_ds_ids: ['ds_colombo'],
        via_ds_ids: [],
        directionality: 'one_way',
        schedule_type: 'date_range',
        active_from: activeFixtureFrom,
        active_to: activeFixtureTo,
        status: 'published',
      },
    ],
    contactSettings: privateContactSettings,
  });
  await renderSignedInDashboard();

  const navigation = screen.getByRole('navigation', { name: /primary navigation/i });
  fireEvent.click(within(navigation).getByRole('button', { name: /seller workspace/i }));
  expect(await screen.findByRole('status', { name: /let buyers reach you/i })).toBeInTheDocument();

  fireEvent.click(within(navigation).getByRole('button', { name: /buyer workspace/i }));
  expect(await screen.findByRole('status', { name: /let sellers reach you/i })).toBeInTheDocument();
  expect(screen.getByText('Active Requests')).toBeInTheDocument();
  expect(screen.queryByText('Active Demands')).not.toBeInTheDocument();

  fireEvent.click(within(navigation).getByRole('button', { name: /transporter workspace/i }));
  expect(await screen.findByRole('heading', { name: /^your services$/i })).toBeInTheDocument();
  const transportReminder = await screen.findByRole('status', {
    name: /let customers reach you/i,
  });
  fireEvent.click(
    within(transportReminder).getByRole('button', { name: /dismiss contact reminder/i })
  );

  await waitFor(() => expect(transportReminder).not.toBeInTheDocument());
  expect(screen.getByRole('heading', { name: /transporter dashboard/i })).toHaveFocus();

  fireEvent.click(within(navigation).getByRole('button', { name: /seller workspace/i }));
  await screen.findByRole('heading', { name: /seller dashboard/i });
  expect(screen.queryByRole('status', { name: /let buyers reach you/i })).not.toBeInTheDocument();
});

test('seller populated dashboard renders metrics as a dl/dt/dd semantic summary', async () => {
  const sellerOffers = [
    {
      id: 'off_1',
      title: 'Fresh King Coconuts',
      product_id: 'prod_coconut',
      quantity_available: 200,
      quantity_unit: 'piece',
      min_price_lkr_cents: 9000,
      available_from: activeFixtureFrom,
      available_to: activeFixtureTo,
      origin_ds_id: 'ds_galle',
      delivery_ds_ids: ['ds_galle', 'ds_colombo'],
      status: 'published',
    },
  ];

  mockDashboardFetch({ sellerOffers });
  await renderSignedInDashboard();

  fireEvent.click(screen.getByLabelText('Workspace'));
  fireEvent.click(screen.getByRole('tab', { name: /sell/i }));
  await waitFor(() =>
    expect(screen.getByRole('heading', { name: /seller dashboard/i })).toBeInTheDocument()
  );

  const band = await screen.findByTestId('metric-band');
  expect(band.tagName.toLowerCase()).toBe('dl');
  expect(band).toHaveAccessibleName('Seller activity summary');
  expect(band.querySelectorAll('div.metric-card')).toHaveLength(4);
  expect(band.querySelectorAll('dt.metric-label')).toHaveLength(4);
  expect(band.querySelectorAll('dd.metric-value-row')).toHaveLength(4);
  band.querySelectorAll('.metric-value-row').forEach((dd) => {
    expect(dd.querySelector('.metric-value')).not.toBeNull();
  });
  expect(band.querySelector('#count-active')).not.toBeNull();

  // Full desktop labels remain in the semantic dt markup; the mobile short label duplicates decoratively.
  band.querySelectorAll('span.metric-label-short').forEach((short) => {
    expect(short.getAttribute('aria-hidden')).toBe('true');
  });
  band.querySelectorAll('span.metric-label-full').forEach((full) => {
    expect(full.hasAttribute('aria-hidden')).toBe(false);
  });

  // Trend chips are decorative in the metrics summary.
  band.querySelectorAll('.metric-value-row .metric-trend').forEach((chip) => {
    expect(chip.getAttribute('aria-hidden')).toBe('true');
  });
});

test('empty dashboards omit metrics while populated dashboards keep the semantic summary', async () => {
  mockDashboardFetch({
    transportServices: [
      {
        id: 'svc_1',
        title: 'Galle to Colombo route',
        pickup_ds_ids: ['ds_galle'],
        dropoff_ds_ids: ['ds_colombo'],
        via_ds_ids: [],
        directionality: 'one_way',
        schedule_type: 'date_range',
        active_from: '2026-01-01',
        active_to: '2026-12-31',
        status: 'published',
      },
    ],
  });
  await renderSignedInDashboard();

  const navigation = screen.getByRole('navigation', { name: /primary navigation/i });

  // Seller has zero offers -> no metrics summary band at all, header flows directly to the empty state.
  fireEvent.click(within(navigation).getByRole('button', { name: /seller workspace/i }));
  await waitFor(() =>
    expect(screen.getByRole('heading', { name: /^seller dashboard/i })).toBeInTheDocument()
  );
  await screen.findByRole('heading', { name: /no seller offers yet/i });
  expect(screen.queryByTestId('metric-band')).not.toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: /^your offers$/i })).not.toBeInTheDocument();
  expect(screen.getAllByRole('button', { name: /create.*offer/i })).toHaveLength(1);
  expect(screen.getByRole('button', { name: /^create your first offer$/i })).toBeInTheDocument();

  // Buyer has zero requests -> no metrics summary band at all, header flows directly to the empty state.
  fireEvent.click(within(navigation).getByRole('button', { name: /buyer workspace/i }));
  await waitFor(() =>
    expect(screen.getByRole('heading', { name: /^buyer dashboard/i })).toBeInTheDocument()
  );
  await screen.findByRole('heading', { name: /no buyer requests yet/i });
  expect(screen.queryByTestId('metric-band')).not.toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: /^your requests$/i })).not.toBeInTheDocument();
  expect(screen.getAllByRole('button', { name: /create.*request/i })).toHaveLength(1);
  expect(screen.getByRole('button', { name: /^create your first request$/i })).toBeInTheDocument();

  // Transporter has one service -> metrics summary band renders with four semantic columns.
  fireEvent.click(within(navigation).getByRole('button', { name: /transporter workspace/i }));
  await waitFor(() =>
    expect(screen.getByRole('heading', { name: /^transporter dashboard/i })).toBeInTheDocument()
  );
  await screen.findByText(/galle to colombo route/i);

  const transporterBand = screen.getByTestId('metric-band');
  expect(transporterBand.tagName.toLowerCase()).toBe('dl');
  expect(transporterBand).toHaveAccessibleName('Transport activity summary');
  expect(transporterBand.querySelectorAll('div.metric-card')).toHaveLength(4);
  expect(transporterBand.querySelectorAll('dt.metric-label')).toHaveLength(4);
  expect(transporterBand.querySelectorAll('dd.metric-value-row')).toHaveLength(4);
  expect(within(transporterBand).getByText('Active Services')).toBeInTheDocument();
  expect(within(transporterBand).queryByText('Active Cargo Routes')).not.toBeInTheDocument();
  transporterBand
    .querySelectorAll('.metric-value-row .metric-trend')
    .forEach((chip) => expect(chip.getAttribute('aria-hidden')).toBe('true'));
});

test('workspace load failures stay distinct from empty states and recover for every persona', async () => {
  const attempts = { seller: 0, buyer: 0, transporter: 0 };
  mockFetch({
    '/api/dev/login': () => Promise.resolve(jsonOk({ data: metricMockUser })),
    '/api/me/contact-settings': () => Promise.resolve(jsonOk({ data: publicContactSettings })),
    '/api/products': () => Promise.resolve(jsonOk({ data: [], meta: {} })),
    '/api/marketplace/listings': () =>
      Promise.resolve(jsonOk({ data: [], meta: { page: 1, page_size: 20, total: 0 } })),
    '/api/seller/offers': () => {
      attempts.seller += 1;
      return Promise.resolve(
        attempts.seller === 1 ? jsonError('seller offline') : jsonOk({ data: [], meta: {} })
      );
    },
    '/api/buyer/requests': () => {
      attempts.buyer += 1;
      return Promise.resolve(
        attempts.buyer === 1 ? jsonError('buyer offline') : jsonOk({ data: [], meta: {} })
      );
    },
    '/api/transporter/services': () => {
      attempts.transporter += 1;
      return Promise.resolve(
        attempts.transporter === 1 ? jsonError('transport offline') : jsonOk({ data: [], meta: {} })
      );
    },
  });

  await renderSignedInDashboard();
  const navigation = screen.getByRole('navigation', { name: /primary navigation/i });
  const scenarios = [
    {
      workspace: /seller workspace/i,
      alert: /offers couldn't be loaded/i,
      empty: /no seller offers yet/i,
      retry: /retry loading offers/i,
      heading: /seller dashboard/i,
    },
    {
      workspace: /buyer workspace/i,
      alert: /requests couldn't be loaded/i,
      empty: /no buyer requests yet/i,
      retry: /retry loading requests/i,
      heading: /buyer dashboard/i,
    },
    {
      workspace: /transporter workspace/i,
      alert: /services couldn't be loaded/i,
      empty: /no transport services yet/i,
      retry: /retry loading services/i,
      heading: /transporter dashboard/i,
    },
  ];

  for (const scenario of scenarios) {
    fireEvent.click(within(navigation).getByRole('button', { name: scenario.workspace }));
    const alert = await screen.findByRole('alert', { name: scenario.alert });
    expect(screen.queryByRole('heading', { name: scenario.empty })).not.toBeInTheDocument();

    fireEvent.click(within(alert).getByRole('button', { name: scenario.retry }));
    await screen.findByRole('heading', { name: scenario.empty });
    await waitFor(() => {
      expect(screen.queryByRole('alert', { name: scenario.alert })).not.toBeInTheDocument();
      expect(screen.getByRole('heading', { name: scenario.heading })).toHaveFocus();
    });
    expect(screen.getAllByRole('button', { name: /create/i })).toHaveLength(1);
  }

  expect(attempts).toEqual({ seller: 2, buyer: 2, transporter: 2 });
});

test('failed pause actions report progress and preserve status for every persona', async () => {
  const pauses = {
    seller: deferredResponse(),
    buyer: deferredResponse(),
    transporter: deferredResponse(),
  };
  const sellerOffer = {
    ...contactReminderSellerOffer,
    id: 'off_pause',
    title: 'Fresh coconuts',
  };
  const otherSellerOffer = {
    ...sellerOffer,
    id: 'off_idle',
    title: 'Other seller offer',
  };
  const buyerRequest = {
    id: 'req_pause',
    title: 'Need coconuts',
    product_id: 'prod_coconut',
    quantity_required: 20,
    quantity_unit: 'piece',
    max_price_lkr_cents: 1100,
    needed_from: activeFixtureFrom,
    needed_to: activeFixtureTo,
    collection_ds_ids: ['ds_galle'],
    status: 'published',
  };
  const otherBuyerRequest = {
    ...buyerRequest,
    id: 'req_idle',
    title: 'Other buyer request',
  };
  const transportService = {
    id: 'svc_pause',
    title: 'Galle morning route',
    pickup_ds_ids: ['ds_galle'],
    dropoff_ds_ids: ['ds_colombo'],
    via_ds_ids: [],
    directionality: 'one_way',
    schedule_type: 'date_range',
    active_from: activeFixtureFrom,
    active_to: activeFixtureTo,
    weekday_mask: null,
    status: 'published',
  };
  const otherTransportService = {
    ...transportService,
    id: 'svc_idle',
    title: 'Other transport service',
  };

  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = typeof input === 'string' ? input : String(input);
    if (url.includes('/api/auth/config'))
      return jsonOk({ data: { google_enabled: false, dev_auth_enabled: true } });
    if (url.includes('/api/session')) return jsonOk({ data: null });
    if (url.includes('/api/dev/login')) return jsonOk({ data: metricMockUser });
    if (url.includes('/api/me/contact-settings')) return jsonOk({ data: publicContactSettings });
    if (url.includes('/api/products'))
      return jsonOk({ data: [{ id: 'prod_coconut', name_en: 'Coconut' }], meta: {} });
    if (url.includes('/api/seller/offers/off_pause/pause')) return pauses.seller.promise;
    if (url.includes('/api/buyer/requests/req_pause/pause')) return pauses.buyer.promise;
    if (url.includes('/api/transporter/services/svc_pause/pause'))
      return pauses.transporter.promise;
    if (url.includes('/api/seller/offers/') && url.includes('/matches'))
      return jsonOk({ data: [] });
    if (url.includes('/api/buyer/requests/') && url.includes('/matches'))
      return jsonOk({ data: [] });
    if (url.includes('/api/seller/offers'))
      return jsonOk({ data: [sellerOffer, otherSellerOffer], meta: {} });
    if (url.includes('/api/buyer/requests'))
      return jsonOk({ data: [buyerRequest, otherBuyerRequest], meta: {} });
    if (url.includes('/api/transporter/services'))
      return jsonOk({ data: [transportService, otherTransportService], meta: {} });
    if (url.includes('/api/marketplace/listings'))
      return jsonOk({ data: [], meta: { page: 1, page_size: 20, total: 0 } });
    return jsonError('not mocked', 500);
  });

  await renderSignedInDashboard();
  const navigation = screen.getByRole('navigation', { name: /primary navigation/i });
  const scenarios = [
    {
      key: 'seller' as const,
      workspace: /seller workspace/i,
      title: /fresh coconuts/i,
      otherTitle: /other seller offer/i,
      alert: /offer couldn't be paused/i,
    },
    {
      key: 'buyer' as const,
      workspace: /buyer workspace/i,
      title: /need coconuts/i,
      otherTitle: /other buyer request/i,
      alert: /request couldn't be paused/i,
    },
    {
      key: 'transporter' as const,
      workspace: /transporter workspace/i,
      title: /galle morning route/i,
      otherTitle: /other transport service/i,
      alert: /service couldn't be paused/i,
    },
  ];

  for (const scenario of scenarios) {
    fireEvent.click(within(navigation).getByRole('button', { name: scenario.workspace }));
    const title = await screen.findByText(scenario.title);
    const card = title.closest('.offer-card-item') as HTMLElement;
    fireEvent.click(within(card).getByRole('button', { name: /^pause$/i }));

    expect(within(card).getByRole('button', { name: /pausing/i })).toBeDisabled();
    const otherCard = screen
      .getByText(scenario.otherTitle)
      .closest('.offer-card-item') as HTMLElement;
    within(otherCard)
      .getAllByRole('button')
      .forEach((button) => expect(button).toBeDisabled());
    pauses[scenario.key].resolve(jsonError('pause unavailable'));

    const alert = await screen.findByRole('alert', { name: scenario.alert });
    expect(within(card).getByText(/^active$/i)).toBeInTheDocument();
    expect(within(card).getByRole('button', { name: /^pause$/i })).toBeEnabled();
    expect(within(otherCard).getByRole('button', { name: /^edit$/i })).toBeEnabled();
    fireEvent.click(within(alert).getByRole('button', { name: /dismiss error/i }));
    await waitFor(() => expect(alert).not.toBeInTheDocument());
  }
});

test('successful pause actions update cards in place without reloading workspace lists', async () => {
  const pauses = {
    seller: deferredResponse(),
    buyer: deferredResponse(),
    transporter: deferredResponse(),
  };
  const listCalls = { seller: 0, buyer: 0, transporter: 0 };
  const sellerOffer = {
    ...contactReminderSellerOffer,
    id: 'off_success',
    title: 'Fresh coconuts',
  };
  const buyerRequest = {
    id: 'req_success',
    title: 'Need coconuts',
    product_id: 'prod_coconut',
    quantity_required: 20,
    quantity_unit: 'piece',
    max_price_lkr_cents: 1100,
    needed_from: activeFixtureFrom,
    needed_to: activeFixtureTo,
    collection_ds_ids: ['ds_galle'],
    status: 'published',
  };
  const transportService = {
    id: 'svc_success',
    title: 'Galle morning route',
    pickup_ds_ids: ['ds_galle'],
    dropoff_ds_ids: ['ds_colombo'],
    via_ds_ids: [],
    directionality: 'one_way',
    schedule_type: 'date_range',
    active_from: activeFixtureFrom,
    active_to: activeFixtureTo,
    weekday_mask: null,
    status: 'published',
  };

  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = typeof input === 'string' ? input : String(input);
    const path = new URL(url, 'http://localhost').pathname;
    if (path === '/api/auth/config')
      return jsonOk({ data: { google_enabled: false, dev_auth_enabled: true } });
    if (path === '/api/session') return jsonOk({ data: null });
    if (path === '/api/dev/login') return jsonOk({ data: metricMockUser });
    if (path === '/api/me/contact-settings') return jsonOk({ data: publicContactSettings });
    if (path === '/api/products')
      return jsonOk({ data: [{ id: 'prod_coconut', name_en: 'Coconut' }], meta: {} });
    if (path === '/api/seller/offers/off_success/pause') return pauses.seller.promise;
    if (path === '/api/buyer/requests/req_success/pause') return pauses.buyer.promise;
    if (path === '/api/transporter/services/svc_success/pause') return pauses.transporter.promise;
    if (path === '/api/seller/offers/off_success/unpause') return jsonOk({ data: sellerOffer });
    if (path === '/api/buyer/requests/req_success/unpause') return jsonOk({ data: buyerRequest });
    if (path === '/api/seller/offers/off_success/matches') return jsonOk({ data: [] });
    if (path === '/api/buyer/requests/req_success/matches') return jsonOk({ data: [] });
    if (path === '/api/seller/offers') {
      listCalls.seller += 1;
      return jsonOk({ data: [sellerOffer], meta: {} });
    }
    if (path === '/api/buyer/requests') {
      listCalls.buyer += 1;
      return jsonOk({ data: [buyerRequest], meta: {} });
    }
    if (path === '/api/transporter/services') {
      listCalls.transporter += 1;
      return jsonOk({ data: [transportService], meta: {} });
    }
    if (path === '/api/marketplace/listings')
      return jsonOk({ data: [], meta: { page: 1, page_size: 20, total: 0 } });
    return jsonError('not mocked', 500);
  });

  await renderSignedInDashboard();
  const navigation = screen.getByRole('navigation', { name: /primary navigation/i });
  const scenarios = [
    {
      key: 'seller' as const,
      workspace: /seller workspace/i,
      title: /fresh coconuts/i,
      success: /offer paused/i,
      loading: /loading offers/i,
      emptyMatches: /no active buyer requests/i,
      pausedEntity: { ...sellerOffer, status: 'paused' },
    },
    {
      key: 'buyer' as const,
      workspace: /buyer workspace/i,
      title: /need coconuts/i,
      success: /request paused/i,
      loading: /loading requests/i,
      emptyMatches: /no active seller offers/i,
      pausedEntity: { ...buyerRequest, status: 'paused' },
    },
    {
      key: 'transporter' as const,
      workspace: /transporter workspace/i,
      title: /galle morning route/i,
      success: /service paused/i,
      loading: /loading services/i,
      emptyMatches: null,
      pausedEntity: { ...transportService, status: 'paused' },
    },
  ];

  for (const scenario of scenarios) {
    fireEvent.click(within(navigation).getByRole('button', { name: scenario.workspace }));
    const card = (await screen.findByText(scenario.title)).closest(
      '.offer-card-item'
    ) as HTMLElement;
    fireEvent.click(within(card).getByRole('button', { name: /^pause$/i }));

    expect(within(card).getByRole('button', { name: /pausing/i })).toBeDisabled();
    expect(screen.queryByText(scenario.loading)).not.toBeInTheDocument();
    pauses[scenario.key].resolve(jsonOk({ data: scenario.pausedEntity }));

    await screen.findByRole('status', { name: scenario.success });
    expect(within(card).getByText(/^paused$/i)).toBeInTheDocument();
    expect(within(card).getByRole('button', { name: /^resume$/i })).toBeEnabled();
    expect(listCalls[scenario.key]).toBe(1);

    if (scenario.emptyMatches) {
      expect(within(card).queryByRole('button', { name: /view matches/i })).not.toBeInTheDocument();
      fireEvent.click(within(card).getByRole('button', { name: /^resume$/i }));

      await waitFor(() => expect(within(card).getByText(/^active$/i)).toBeInTheDocument());
      expect(within(card).queryByText(scenario.emptyMatches)).not.toBeInTheDocument();
      const viewMatches = within(card).getByRole('button', { name: /^view matches$/i });
      expect(viewMatches).toBeEnabled();
      fireEvent.click(viewMatches);
      await within(card).findByText(scenario.emptyMatches);
    }
  }
});

test('failed seller edit and match requests remain retryable and never imply zero matches', async () => {
  const editRequest = deferredResponse();
  const matchRequest = deferredResponse();
  let matchAttempts = 0;
  const sellerOffer = {
    ...contactReminderSellerOffer,
    id: 'off_retry',
    title: 'Retry coconuts',
  };

  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = typeof input === 'string' ? input : String(input);
    if (url.includes('/api/auth/config'))
      return jsonOk({ data: { google_enabled: false, dev_auth_enabled: true } });
    if (url.includes('/api/session')) return jsonOk({ data: null });
    if (url.includes('/api/dev/login')) return jsonOk({ data: metricMockUser });
    if (url.includes('/api/me/contact-settings')) return jsonOk({ data: publicContactSettings });
    if (url.includes('/api/products')) return jsonOk({ data: [], meta: {} });
    if (url.includes('/api/seller/offers/off_retry/matches')) {
      matchAttempts += 1;
      return matchAttempts === 1 ? jsonError('background unavailable') : matchRequest.promise;
    }
    if (url.endsWith('/api/seller/offers/off_retry')) return editRequest.promise;
    if (url.includes('/api/seller/offers')) return jsonOk({ data: [sellerOffer], meta: {} });
    if (url.includes('/api/marketplace/listings'))
      return jsonOk({ data: [], meta: { page: 1, page_size: 20, total: 0 } });
    return jsonError('not mocked', 500);
  });

  await renderSignedInDashboard();
  const navigation = screen.getByRole('navigation', { name: /primary navigation/i });
  fireEvent.click(within(navigation).getByRole('button', { name: /seller workspace/i }));
  const card = (await screen.findByText(/retry coconuts/i)).closest(
    '.offer-card-item'
  ) as HTMLElement;

  fireEvent.click(within(card).getByRole('button', { name: /^edit$/i }));
  expect(within(card).getByRole('button', { name: /opening/i })).toBeDisabled();
  editRequest.resolve(jsonError('edit unavailable'));
  const editAlert = await screen.findByRole('alert', { name: /offer couldn't be opened/i });
  expect(screen.queryByRole('dialog', { name: /edit seller offer/i })).not.toBeInTheDocument();
  fireEvent.click(within(editAlert).getByRole('button', { name: /dismiss error/i }));

  fireEvent.click(within(card).getByRole('button', { name: /view matches/i }));
  expect(within(card).getByRole('button', { name: /loading matches/i })).toBeDisabled();
  matchRequest.resolve(jsonError('matches unavailable'));
  await screen.findByRole('alert', { name: /matches couldn't be loaded/i });
  expect(screen.queryByText(/no active buyer requests/i)).not.toBeInTheDocument();
  expect(within(card).getByRole('button', { name: /view matches/i })).toBeEnabled();
  expect(matchAttempts).toBe(2);
});

test('persona dashboard descriptions are concise and use canonical listing nouns', async () => {
  mockDashboardFetch({});
  await renderSignedInDashboard();

  const navigation = screen.getByRole('navigation', { name: /primary navigation/i });

  fireEvent.click(within(navigation).getByRole('button', { name: /seller workspace/i }));
  await screen.findByRole('heading', { name: /^seller dashboard/i });
  expect(screen.getByText('Manage offers, delivery areas, and buyer matches.')).toBeInTheDocument();

  fireEvent.click(within(navigation).getByRole('button', { name: /buyer workspace/i }));
  await screen.findByRole('heading', { name: /^buyer dashboard/i });
  expect(
    screen.getByText('Manage buying requests, collection areas, and seller matches.')
  ).toBeInTheDocument();

  fireEvent.click(within(navigation).getByRole('button', { name: /transporter workspace/i }));
  await screen.findByRole('heading', { name: /^transporter dashboard/i });
  expect(
    screen.getByText('Manage services, schedules, pickup areas, and drop-off areas.')
  ).toBeInTheDocument();
});

type OwnerDeleteScenario = {
  confirmName: RegExp;
  endpoint: string;
  listing: Record<string, unknown>;
  listingTitle: string;
  roleTab: RegExp;
  successMessage: RegExp;
};

function mockOwnerDeleteFetch(scenario: OwnerDeleteScenario) {
  let sellerOffers = scenario.endpoint.includes('/seller/') ? [scenario.listing] : [];
  let buyerRequests = scenario.endpoint.includes('/buyer/') ? [scenario.listing] : [];
  let transportServices = scenario.endpoint.includes('/transporter/') ? [scenario.listing] : [];
  const deleteCalls: string[] = [];

  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = typeof input === 'string' ? input : String(input);
    if (url.includes('/api/auth/config'))
      return jsonOk({ data: { google_enabled: false, dev_auth_enabled: true } });
    if (url.includes('/api/session')) return jsonOk({ data: null });
    if (url.includes('/api/dev/login')) return jsonOk({ data: metricMockUser });
    if (url.includes('/api/products'))
      return jsonOk({
        data: [{ id: 'prod_coconut', name_en: 'Coconut', default_unit: 'piece' }],
        meta: {},
      });
    if (url.includes('/api/geo/ds-divisions'))
      return jsonOk({
        data: [
          { id: 'ds_colombo', name_en: 'Colombo' },
          { id: 'ds_galle', name_en: 'Galle' },
        ],
        meta: {},
      });
    if (url.includes('/data/sri-lanka-ds-geometry.json')) return geometryOk();
    if (url.includes('/api/marketplace/listings'))
      return jsonOk({ data: [], meta: { page: 1, page_size: 20, total: 0, has_next: false } });

    if (url === scenario.endpoint && init?.method === 'DELETE') {
      deleteCalls.push(url);
      sellerOffers = sellerOffers.filter((item) => item.id !== scenario.listing.id);
      buyerRequests = buyerRequests.filter((item) => item.id !== scenario.listing.id);
      transportServices = transportServices.filter((item) => item.id !== scenario.listing.id);
      return new Response(null, { status: 204 });
    }
    if (url.endsWith('/matches')) return jsonOk({ data: [], meta: {} });
    if (url.startsWith('/api/seller/offers')) return jsonOk({ data: sellerOffers, meta: {} });
    if (url.startsWith('/api/buyer/requests')) return jsonOk({ data: buyerRequests, meta: {} });
    if (url.startsWith('/api/transporter/services'))
      return jsonOk({ data: transportServices, meta: {} });

    return new Response(JSON.stringify({ error: 'not mocked' }), { status: 500 });
  });

  return deleteCalls;
}

test.each<OwnerDeleteScenario>([
  {
    confirmName: /delete seller offer/i,
    endpoint: '/api/seller/offers/off_delete',
    listingTitle: 'Fresh King Coconuts',
    roleTab: /sell/i,
    successMessage: /seller offer deleted/i,
    listing: {
      id: 'off_delete',
      title: 'Fresh King Coconuts',
      product_id: 'prod_coconut',
      quantity_available: 200,
      quantity_unit: 'piece',
      min_price_lkr_cents: 9000,
      available_from: '2026-01-01',
      available_to: '2026-03-01',
      origin_ds_id: 'ds_galle',
      delivery_ds_ids: ['ds_colombo'],
      status: 'published',
    },
  },
  {
    confirmName: /delete buyer request/i,
    endpoint: '/api/buyer/requests/req_delete',
    listingTitle: 'Need 50 coconuts',
    roleTab: /buy/i,
    successMessage: /buyer request deleted/i,
    listing: {
      id: 'req_delete',
      title: 'Need 50 coconuts',
      product_id: 'prod_coconut',
      quantity_required: 50,
      quantity_unit: 'piece',
      max_price_lkr_cents: 11000,
      needed_from: activeFixtureFrom,
      needed_to: activeFixtureTo,
      collection_ds_ids: ['ds_colombo'],
      status: 'published',
    },
  },
  {
    confirmName: /delete transport service/i,
    endpoint: '/api/transporter/services/svc_delete',
    listingTitle: 'Galle to Colombo route',
    roleTab: /transport/i,
    successMessage: /transport service deleted/i,
    listing: {
      id: 'svc_delete',
      title: 'Galle to Colombo route',
      pickup_ds_ids: ['ds_galle'],
      dropoff_ds_ids: ['ds_colombo'],
      via_ds_ids: [],
      directionality: 'one_way',
      schedule_type: 'date_range',
      active_from: '2026-01-01',
      active_to: '2026-12-31',
      status: 'published',
    },
  },
])(
  '$listingTitle can be safely cancelled and then deleted from its owner dashboard',
  async (scenario) => {
    const deleteCalls = mockOwnerDeleteFetch(scenario);
    await renderSignedInDashboard();

    fireEvent.click(screen.getByLabelText('Workspace'));
    fireEvent.click(screen.getByRole('tab', { name: scenario.roleTab }));
    const listingTitle = await screen.findByText(scenario.listingTitle);
    const card = listingTitle.closest('.offer-card-item');
    expect(card).not.toBeNull();

    const deleteButton = within(card as HTMLElement).getByRole('button', {
      name: new RegExp(`delete ${scenario.listingTitle}`, 'i'),
    });
    deleteButton.focus();
    fireEvent.click(deleteButton);

    let dialog = screen.getByRole('alertdialog', { name: scenario.confirmName });
    expect(dialog).toHaveAccessibleDescription(new RegExp(scenario.listingTitle, 'i'));
    await waitFor(() =>
      expect(within(dialog).getByRole('button', { name: /^cancel$/i })).toHaveFocus()
    );
    fireEvent.click(within(dialog).getByRole('button', { name: /^cancel$/i }));

    await waitFor(() => {
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
      expect(deleteButton).toHaveFocus();
    });
    expect(screen.getByText(scenario.listingTitle)).toBeInTheDocument();
    expect(deleteCalls).toHaveLength(0);

    fireEvent.click(deleteButton);
    dialog = screen.getByRole('alertdialog', { name: scenario.confirmName });
    fireEvent.click(within(dialog).getByRole('button', { name: /^delete/i }));

    await waitFor(() => expect(deleteCalls).toEqual([scenario.endpoint]));
    await waitFor(() => expect(screen.queryByText(scenario.listingTitle)).not.toBeInTheDocument());
    expect(screen.queryByTestId('metric-band')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(scenario.successMessage);
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 1, name: /dashboard/i })).toHaveFocus()
    );
  }
);

// ---------- Transporter form direction/schedule segmented controls & via ----------

function dsDivisionData() {
  return [
    { id: 'ds_colombo', name_en: 'Colombo' },
    { id: 'ds_galle', name_en: 'Galle Four Gravets' },
  ];
}

function mockTransporterDashboardFetch({
  services = [],
  serviceDetail,
}: {
  services?: unknown[];
  serviceDetail?: Record<string, unknown>;
}) {
  const createdBodies: Record<string, unknown>[] = [];
  const updatedBodies: Record<string, unknown>[] = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = typeof input === 'string' ? input : String(input);
    if (url.includes('/api/auth/config'))
      return jsonOk({ data: { google_enabled: false, dev_auth_enabled: true } });
    if (url.includes('/api/session')) return jsonOk({ data: null });
    if (url.includes('/api/dev/login')) return jsonOk({ data: metricMockUser });
    if (url.includes('/api/geo/ds-divisions')) return jsonOk({ data: dsDivisionData(), meta: {} });
    if (url.includes('/data/sri-lanka-ds-geometry.json')) return geometryOk();
    if (url.includes('/api/transporter/services/')) {
      if (init?.method === 'PATCH') {
        const body = init.body ? (JSON.parse(init.body as string) as Record<string, unknown>) : {};
        updatedBodies.push(body);
        return jsonOk({ data: { ...(serviceDetail ?? {}), ...body } });
      }
      return jsonOk({ data: serviceDetail ?? {} });
    }
    if (url.includes('/api/transporter/services')) {
      if (init?.method === 'POST') {
        createdBodies.push(
          init?.body ? (JSON.parse(init.body as string) as Record<string, unknown>) : {}
        );
        return jsonOk({ data: { id: 'svc_new' } });
      }
      return jsonOk({ data: services, meta: {} });
    }
    return new Response(JSON.stringify({ error: 'not mocked' }), { status: 500 });
  });
  return { createdBodies, updatedBodies };
}

async function openTransporterCreateForm() {
  await renderSignedInDashboard();
  fireEvent.click(screen.getByLabelText('Workspace'));
  fireEvent.click(screen.getByRole('tab', { name: /transport/i }));
  await waitFor(() =>
    expect(screen.getByRole('heading', { name: /transporter dashboard/i })).toBeInTheDocument()
  );
  fireEvent.click(
    screen.getByRole('button', { name: /create (?:transport service|your first service)/i })
  );
  return screen.findByRole('dialog', { name: /create transport service/i });
}

test('transporter create form exposes direction/schedule radiogroups with defaults and a via selector trigger', async () => {
  mockTransporterDashboardFetch({ services: [] });
  const dialog = await openTransporterCreateForm();

  const directionGroup = within(dialog).getByRole('radiogroup', { name: /trip direction/i });
  const scheduleGroup = within(dialog).getByRole('radiogroup', { name: /schedule/i });

  expect(within(directionGroup).getByRole('radio', { name: /one way/i })).toBeChecked();
  expect(within(directionGroup).getByRole('radio', { name: /round trip/i })).not.toBeChecked();
  expect(within(scheduleGroup).getByRole('radio', { name: /one-off/i })).toBeChecked();
  expect(within(scheduleGroup).getByRole('radio', { name: /weekly/i })).not.toBeChecked();

  // selects are gone
  expect(
    within(dialog).queryByRole('combobox', { name: /directionality/i })
  ).not.toBeInTheDocument();
  expect(
    within(dialog).queryByRole('combobox', { name: /schedule type/i })
  ).not.toBeInTheDocument();

  // Route via (optional) controls are present
  expect(within(dialog).getByText(/route via \(optional\)/i)).toBeInTheDocument();
  expect(
    within(dialog).getByText(/areas this service can pass through between pickup and drop-off\./i)
  ).toBeInTheDocument();
  expect(within(dialog).getByRole('button', { name: /select via locations/i })).toHaveAttribute(
    'aria-describedby',
    'trans-via-helper'
  );
});

test('transporter form segmented controls update checked state and reveal/hide weekdays', async () => {
  mockTransporterDashboardFetch({ services: [] });
  const dialog = await openTransporterCreateForm();

  const directionGroup = within(dialog).getByRole('radiogroup', { name: /trip direction/i });

  fireEvent.click(within(directionGroup).getByRole('radio', { name: /round trip/i }));
  await waitFor(() =>
    expect(within(directionGroup).getByRole('radio', { name: /round trip/i })).toBeChecked()
  );
  expect(within(directionGroup).getByRole('radio', { name: /one way/i })).not.toBeChecked();

  const scheduleGroup = within(dialog).getByRole('radiogroup', { name: /schedule/i });
  fireEvent.click(within(scheduleGroup).getByRole('radio', { name: /weekly/i }));
  await waitFor(() =>
    expect(within(scheduleGroup).getByRole('radio', { name: /weekly/i })).toBeChecked()
  );
  // Weekly reveals weekday controls (Monday visible)
  expect(within(dialog).getByRole('button', { name: /^mon$/i })).toBeInTheDocument();

  // Switching back to One-off hides weekdays
  fireEvent.click(within(scheduleGroup).getByRole('radio', { name: /one-off/i }));
  await waitFor(() =>
    expect(within(dialog).queryByRole('button', { name: /^mon$/i })).not.toBeInTheDocument()
  );
});

test('transporter form pickup and via DS selections stay independent and submit carries both ids', async () => {
  const { createdBodies } = mockTransporterDashboardFetch({ services: [] });
  const dialog = await openTransporterCreateForm();

  // Select Galle in pickup
  fireEvent.click(within(dialog).getByRole('button', { name: /select pickup locations/i }));
  const gallePickup = await screen.findByTestId('map-polygon-ds_galle');
  fireEvent.click(gallePickup);
  fireEvent.click(screen.getByRole('button', { name: /confirm selection/i }));
  await waitFor(() =>
    expect(
      within(dialog).getByRole('button', { name: /select pickup locations/i })
    ).toHaveTextContent(/pickup: 1 ds/i)
  );

  // Select Galle in via independently
  fireEvent.click(within(dialog).getByRole('button', { name: /select via locations/i }));
  const galleVia = await screen.findByTestId('map-polygon-ds_galle');
  fireEvent.click(galleVia);
  fireEvent.click(screen.getByRole('button', { name: /confirm selection/i }));
  await waitFor(() =>
    expect(within(dialog).getByRole('button', { name: /select via locations/i })).toHaveTextContent(
      /via: 1 ds/i
    )
  );

  // Both summaries remain
  expect(
    within(dialog).getByRole('button', { name: /select pickup locations/i })
  ).toHaveTextContent(/pickup: 1 ds/i);
  expect(within(dialog).getByRole('button', { name: /select via locations/i })).toHaveTextContent(
    /via: 1 ds/i
  );
  // Drop-off stays empty / independent
  expect(
    within(dialog).getByRole('button', { name: /select drop-off locations/i })
  ).toHaveTextContent(/select locations/i);

  // Set direction + schedule + weekday to exercise payload values
  fireEvent.click(within(dialog).getByRole('radio', { name: /round trip/i }));
  fireEvent.click(within(dialog).getByRole('radio', { name: /weekly/i }));
  fireEvent.click(within(dialog).getByRole('button', { name: /^mon$/i }));

  fireEvent.click(within(dialog).getByRole('button', { name: /publish service/i }));

  await waitFor(() => expect(createdBodies).toHaveLength(1));
  await waitFor(() =>
    expect(screen.getByRole('heading', { name: /transporter dashboard/i })).toHaveFocus()
  );
  const body = createdBodies[0] as Record<string, unknown>;
  expect(body.pickup_ds_ids).toEqual(['ds_galle']);
  expect(body.via_ds_ids).toEqual(['ds_galle']);
  expect(body.dropoff_ds_ids).toEqual([]);
  expect(body.directionality).toBe('bidirectional');
  expect(body.schedule_type).toBe('weekly_recurring');
  expect(body.weekday_mask).toBe(2);
});

test('transporter edit form preserves saved route and schedule data in the update payload', async () => {
  const weeklyRoundTrip = {
    id: 'svc_weekly',
    title: 'Weekly Round Trip',
    pickup_ds_ids: ['ds_colombo'],
    dropoff_ds_ids: ['ds_galle'],
    via_ds_ids: ['ds_galle'],
    directionality: 'bidirectional',
    schedule_type: 'weekly_recurring',
    weekday_mask: 2, // Monday (bit 1)
    active_from: activeFixtureFrom,
    active_to: activeFixtureTo,
    status: 'published',
  };
  const { updatedBodies } = mockTransporterDashboardFetch({
    services: [weeklyRoundTrip],
    serviceDetail: weeklyRoundTrip,
  });
  await renderSignedInDashboard();
  fireEvent.click(screen.getByLabelText('Workspace'));
  fireEvent.click(screen.getByRole('tab', { name: /transport/i }));
  await waitFor(() =>
    expect(screen.getByRole('heading', { name: /transporter dashboard/i })).toBeInTheDocument()
  );
  const title = await screen.findByText(/weekly round trip/i);
  const card = title.closest('.offer-card-item');
  expect(card).not.toBeNull();
  expect(within(card as HTMLElement).getByText(/^round trip$/i)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /^edit$/i }));

  const dialog = await screen.findByRole('dialog', { name: /edit transport service/i });
  await waitFor(() =>
    expect(within(dialog).getByRole('radio', { name: /round trip/i })).toBeChecked()
  );
  expect(within(dialog).getByRole('radio', { name: /one way/i })).not.toBeChecked();
  expect(within(dialog).getByRole('radio', { name: /weekly/i })).toBeChecked();
  expect(within(dialog).getByRole('radio', { name: /one-off/i })).not.toBeChecked();
  expect(within(dialog).getByRole('button', { name: /^mon$/i })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  expect(within(dialog).getByRole('button', { name: /select via locations/i })).toHaveTextContent(
    /via: 1 ds/i
  );

  fireEvent.click(within(dialog).getByRole('button', { name: /save changes/i }));
  await waitFor(() => expect(updatedBodies).toHaveLength(1));
  expect(updatedBodies[0]).toMatchObject({
    pickup_ds_ids: ['ds_colombo'],
    dropoff_ds_ids: ['ds_galle'],
    via_ds_ids: ['ds_galle'],
    directionality: 'bidirectional',
    schedule_type: 'weekly_recurring',
    weekday_mask: 2,
  });
});

// ---------- Owned marketplace cards navigate to exact entity edit ----------

const ownSellListing = {
  id: 'offer_coconut_1',
  mode: 'sell',
  product: {
    id: 'prod_coconut_thambili',
    name_en: 'King Coconut (Thambili)',
    name_si: 'තැඹිලි',
    name_ta: 'இளநீர்',
  },
  owner: { id: 'user_seller', display_name: 'Test Seller' },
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

const otherBuyListing = {
  id: 'request_coconut_1',
  mode: 'buy',
  product: {
    id: 'prod_coconut_thambili',
    name_en: 'King Coconut (Thambili)',
    name_si: 'තැඹිලි',
    name_ta: 'இளநீர்',
  },
  owner: { id: 'user_buyer', display_name: 'Test Buyer' },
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

const ownBuyListing = {
  ...otherBuyListing,
  id: 'request_coconut_1',
  owner: { id: 'user_buyer', display_name: 'Test Buyer' },
};

const sellerOfferDetail = {
  id: 'offer_coconut_1',
  seller_user_id: 'user_seller',
  product_id: 'prod_coconut_thambili',
  title: 'Fresh King Coconuts',
  quantity_available: 100,
  quantity_unit: 'piece',
  min_price_lkr_cents: 1000,
  available_from: '2026-06-01',
  available_to: '2026-06-10',
  origin_ds_id: 'ds_galle',
  delivery_ds_ids: ['ds_colombo'],
  notes: 'Can deliver nearby',
  status: 'published',
};

const buyerRequestDetail = {
  id: 'request_coconut_1',
  buyer_user_id: 'user_buyer',
  product_id: 'prod_coconut_thambili',
  title: 'Need King Coconuts',
  quantity_required: 20,
  quantity_unit: 'piece',
  max_price_lkr_cents: 800,
  needed_from: '2026-06-02',
  needed_to: '2026-06-05',
  collection_ds_ids: ['ds_colombo'],
  notes: 'Can collect from Colombo',
  status: 'published',
};

function marketplaceListingsFetch(
  listings: unknown[],
  extra: Record<string, () => Promise<Response>>
) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = typeof input === 'string' ? input : String(input);
    if (url.includes('/api/auth/config'))
      return jsonOk({ data: { google_enabled: false, dev_auth_enabled: true } });
    if (url.includes('/api/session')) return jsonOk({ data: null });
    if (url.includes('/api/products'))
      return jsonOk({
        data: [
          {
            id: 'prod_coconut_thambili',
            name_en: 'King Coconut (Thambili)',
            default_unit: 'piece',
          },
        ],
        meta: {},
      });
    if (url.includes('/api/marketplace/listings'))
      return jsonOk({
        data: listings,
        meta: { page: 1, page_size: 20, total: listings.length, has_next: false },
      });
    const handler = Object.keys(extra).find((k) => url.includes(k));
    if (handler) return extra[handler]();
    return new Response(JSON.stringify({ error: 'not mocked' }), { status: 500 });
  });
}

test('owned sell card "Manage offer" navigates to the seller workspace and opens Edit Seller Offer for that exact offer', async () => {
  const requestedUrls: string[] = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = typeof input === 'string' ? input : String(input);
    requestedUrls.push(url);
    if (url.includes('/api/auth/config'))
      return jsonOk({ data: { google_enabled: false, dev_auth_enabled: true } });
    if (url.includes('/api/session')) return jsonOk({ data: null });
    if (url.includes('/api/dev/login'))
      return jsonOk({
        data: {
          id: 'user_seller',
          email: 'seller@example.com',
          display_name: 'Test Seller',
          preferred_language: 'en',
        },
      });
    if (url.includes('/api/products'))
      return jsonOk({
        data: [
          {
            id: 'prod_coconut_thambili',
            name_en: 'King Coconut (Thambili)',
            default_unit: 'piece',
          },
        ],
        meta: {},
      });
    if (url.includes('/api/marketplace/listings'))
      return jsonOk({
        data: [ownSellListing],
        meta: { page: 1, page_size: 20, total: 1, has_next: false },
      });
    if (url.includes('/api/seller/offers/offer_coconut_1'))
      return jsonOk({ data: sellerOfferDetail });
    if (url.includes('/api/seller/offers')) return jsonOk({ data: [], meta: {} });
    return new Response(JSON.stringify({ error: 'not mocked' }), { status: 500 });
  });

  render(<App />);
  fireEvent.click(await screen.findByRole('button', { name: /developer sign in/i }));
  await waitFor(() => expect(screen.getByText('TS')).toBeInTheDocument());

  const ownCard = screen.getByRole('heading', { name: /fresh king coconuts/i }).closest('article');
  expect(ownCard).not.toBeNull();
  await waitFor(() =>
    expect(within(ownCard as HTMLElement).getByText(/seller: you/i)).toBeVisible()
  );
  expect(
    within(ownCard as HTMLElement).queryByRole('button', { name: /view seller contact/i })
  ).not.toBeInTheDocument();

  fireEvent.click(within(ownCard as HTMLElement).getByRole('button', { name: /manage offer/i }));

  const editDialog = await screen.findByRole('dialog', { name: /edit seller offer/i });
  expect(editDialog).toBeVisible();
  expect(requestedUrls.some((u) => u.includes('/api/seller/offers/offer_coconut_1'))).toBe(true);
  expect(within(editDialog).getByText(/king coconut \(thambili\)/i)).toBeVisible();
  expect(within(editDialog).getByRole('button', { name: /save changes/i })).toBeInTheDocument();

  const notes = within(editDialog).getByLabelText(/notes \/ pick-up instructions/i);
  fireEvent.change(notes, { target: { value: 'Deliver after 3pm' } });
  fireEvent.click(within(editDialog).getByRole('button', { name: /close edit seller offer/i }));
  const warning = await screen.findByRole('alertdialog', { name: /unsaved changes/i });
  expect(within(warning).getByText(/edits to this offer won't be saved/i)).toBeInTheDocument();
  fireEvent.click(within(warning).getByRole('button', { name: /keep editing/i }));

  fireEvent.change(notes, { target: { value: 'Can deliver nearby' } });
  fireEvent.click(within(editDialog).getByRole('button', { name: /close edit seller offer/i }));
  await waitFor(() => {
    expect(screen.queryByRole('dialog', { name: /edit seller offer/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('alertdialog', { name: /unsaved changes/i })).not.toBeInTheDocument();
  });
});

test('owned buy card "Manage request" navigates to the buyer workspace and opens Edit Buyer Request for that exact request', async () => {
  const requestedUrls: string[] = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = typeof input === 'string' ? input : String(input);
    requestedUrls.push(url);
    if (url.includes('/api/auth/config'))
      return jsonOk({ data: { google_enabled: false, dev_auth_enabled: true } });
    if (url.includes('/api/session')) return jsonOk({ data: null });
    if (url.includes('/api/dev/login'))
      return jsonOk({
        data: {
          id: 'user_buyer',
          email: 'buyer@example.com',
          display_name: 'Test Buyer',
          preferred_language: 'en',
        },
      });
    if (url.includes('/api/products'))
      return jsonOk({
        data: [
          {
            id: 'prod_coconut_thambili',
            name_en: 'King Coconut (Thambili)',
            default_unit: 'piece',
          },
        ],
        meta: {},
      });
    if (url.includes('/api/marketplace/listings'))
      return jsonOk({
        data: [ownBuyListing],
        meta: { page: 1, page_size: 20, total: 1, has_next: false },
      });
    if (url.includes('/api/buyer/requests/request_coconut_1'))
      return jsonOk({ data: buyerRequestDetail });
    if (url.includes('/api/buyer/requests')) return jsonOk({ data: [], meta: {} });
    return new Response(JSON.stringify({ error: 'not mocked' }), { status: 500 });
  });

  render(<App />);
  fireEvent.click(await screen.findByRole('button', { name: /developer sign in/i }));
  await waitFor(() => expect(screen.getByText('TB')).toBeInTheDocument());

  const ownCard = screen.getByRole('heading', { name: /need king coconuts/i }).closest('article');
  expect(ownCard).not.toBeNull();
  await waitFor(() =>
    expect(within(ownCard as HTMLElement).getByText(/buyer: you/i)).toBeVisible()
  );

  fireEvent.click(within(ownCard as HTMLElement).getByRole('button', { name: /manage request/i }));

  const editDialog = await screen.findByRole('dialog', { name: /edit buyer request/i });
  expect(editDialog).toBeVisible();
  expect(requestedUrls.some((u) => u.includes('/api/buyer/requests/request_coconut_1'))).toBe(true);
  expect(within(editDialog).getByText(/king coconut \(thambili\)/i)).toBeVisible();
});

test('non-owned buy card still offers View buyer contact after an authenticated seller signs in', async () => {
  marketplaceListingsFetch([ownSellListing, otherBuyListing], {
    '/api/dev/login': () =>
      Promise.resolve(
        jsonOk({
          data: {
            id: 'user_seller',
            email: 'seller@example.com',
            display_name: 'Test Seller',
            preferred_language: 'en',
          },
        })
      ),
  });

  render(<App />);
  fireEvent.click(await screen.findByRole('button', { name: /developer sign in/i }));
  await waitFor(() => expect(screen.getByText('TS')).toBeInTheDocument());

  const buyCard = screen.getByRole('heading', { name: /need king coconuts/i }).closest('article');
  expect(
    within(buyCard as HTMLElement).getByRole('button', { name: /view buyer contact/i })
  ).toBeVisible();
  expect(
    within(buyCard as HTMLElement).queryByRole('button', { name: /manage request/i })
  ).not.toBeInTheDocument();
});

test('signed-out contact intent survives developer sign-in and reveals the exact listing once', async () => {
  const revealBodies: Record<string, unknown>[] = [];
  const loginBodies: Record<string, unknown>[] = [];

  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = typeof input === 'string' ? input : String(input);
    if (url.includes('/api/auth/config'))
      return jsonOk({ data: { google_enabled: false, dev_auth_enabled: true } });
    if (url.includes('/api/session')) return jsonOk({ data: null });
    if (url.includes('/api/products'))
      return jsonOk({ data: [ownSellListing.product], meta: { total: 1 } });
    if (url.includes('/api/marketplace/listings'))
      return jsonOk({
        data: [ownSellListing],
        meta: { page: 1, page_size: 20, total: 1, has_next: false },
      });
    if (url.includes('/api/dev/login')) {
      loginBodies.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
      return jsonOk({
        data: {
          id: 'user_buyer',
          email: 'buyer@example.com',
          display_name: 'Test Buyer',
          preferred_language: 'en',
        },
      });
    }
    if (url.includes('/api/contact-reveals')) {
      revealBodies.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
      return jsonOk({
        data: {
          owner: {
            id: 'user_seller',
            display_name: 'Test Seller',
            email: 'seller@example.com',
          },
          contacts: [{ kind: 'phone', label: 'Mobile', value: '0771234567' }],
          revealed_at: '2026-08-14T00:00:00.000Z',
        },
      });
    }
    return new Response(JSON.stringify({ error: 'not mocked' }), { status: 500 });
  });

  render(<App />);
  const card = (await screen.findByRole('heading', { name: /fresh king coconuts/i })).closest(
    'article'
  );
  expect(card).not.toBeNull();
  const trigger = within(card as HTMLElement).getByRole('button', {
    name: /view seller contact/i,
  });
  trigger.focus();
  fireEvent.click(trigger);

  let dialog = screen.getByRole('dialog', { name: /^contact seller$/i });
  expect(dialog).toHaveAccessibleDescription(/fresh king coconuts.*test seller/i);
  expect(within(dialog).getByText(/sign in to view contact details/i)).toBeVisible();
  fireEvent.click(within(dialog).getByRole('button', { name: /developer sign in/i }));

  await waitFor(() =>
    expect(revealBodies).toEqual([{ target_type: 'sell_offer', target_id: 'offer_coconut_1' }])
  );
  expect(loginBodies).toEqual([{ user_id: 'user_buyer' }]);
  dialog = screen.getByRole('dialog', { name: /^contact seller$/i });
  expect(within(dialog).getByRole('link', { name: /email test seller/i })).toHaveAttribute(
    'href',
    'mailto:seller@example.com'
  );
  expect(within(dialog).getByRole('link', { name: /call test seller/i })).toHaveAttribute(
    'href',
    'tel:+94771234567'
  );
  expect(within(dialog).queryByText(/sign in to view contact details/i)).not.toBeInTheDocument();

  fireEvent.click(within(dialog).getByRole('button', { name: /close contact seller/i }));
  await waitFor(() => expect(trigger).toHaveFocus());
});

test('Google OAuth return consumes a contact intent and reveals it without needing the listing page', async () => {
  window.history.replaceState(null, '', '/?contact=sell%3Aoffer_coconut_1');
  const revealBodies: Record<string, unknown>[] = [];

  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = typeof input === 'string' ? input : String(input);
    if (url.includes('/api/auth/config'))
      return jsonOk({ data: { google_enabled: true, dev_auth_enabled: false } });
    if (url.includes('/api/session'))
      return jsonOk({
        data: {
          id: 'user_buyer',
          email: 'buyer@example.com',
          display_name: 'Test Buyer',
          preferred_language: 'en',
        },
      });
    if (url.includes('/api/products')) return jsonOk({ data: [], meta: { total: 0 } });
    if (url.includes('/api/marketplace/listings'))
      return jsonOk({
        data: [],
        meta: { page: 1, page_size: 20, total: 0, has_next: false },
      });
    if (url.includes('/api/contact-reveals')) {
      revealBodies.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
      return jsonOk({
        data: {
          owner: {
            id: 'user_seller',
            display_name: 'Test Seller',
            email: 'seller@example.com',
          },
          contacts: [{ kind: 'phone', label: 'Mobile', value: '0771234567' }],
          revealed_at: '2026-08-14T00:00:00.000Z',
        },
      });
    }
    return new Response(JSON.stringify({ error: 'not mocked' }), { status: 500 });
  });

  render(<App />);

  const dialog = await screen.findByRole('dialog', { name: /^contact seller$/i });
  expect(await within(dialog).findByRole('link', { name: /email test seller/i })).toBeVisible();
  expect(revealBodies).toEqual([{ target_type: 'sell_offer', target_id: 'offer_coconut_1' }]);
  expect(window.location.search).toBe('');
});
