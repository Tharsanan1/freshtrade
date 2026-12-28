import { test, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import App from '../App';

beforeEach(() => {
  vi.restoreAllMocks();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-08-10T06:00:00Z'));
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  window.history.replaceState(null, '', '/');
});

function jsonOk(data: unknown) {
  return new Response(JSON.stringify(data), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });
}

const DS_DIVISIONS = [
  { id: 'ds_galle', name_en: 'Galle Four Gravets', district_id: 'dist_galle' },
  { id: 'ds_colombo', name_en: 'Colombo', district_id: 'dist_colombo' },
  { id: 'ds_negombo', name_en: 'Negombo', district_id: 'dist_gampaha' },
  { id: 'ds_kandy', name_en: 'Kandy', district_id: 'dist_kandy' },
  { id: 'ds_matara', name_en: 'Matara', district_id: 'dist_matara' },
  { id: 'ds_kurunegala', name_en: 'Kurunegala', district_id: 'dist_kurunegala' },
];

const PRODUCTS = [
  {
    id: 'prod_coconut_thambili',
    slug: 'thambili',
    parent_id: 'prod_coconut',
    name_en: 'King Coconut (Thambili)',
    name_si: null,
    name_ta: null,
    default_unit: 'piece',
    category: 'fruits',
    status: 'active',
  },
];

const SELLER_OFFERS = [
  {
    id: 'offer_single',
    seller_user_id: 'user_seller',
    product_id: 'prod_coconut_thambili',
    title: 'Fresh King Coconuts',
    quantity_available: 100,
    quantity_unit: 'piece',
    min_price_lkr_cents: 1000,
    available_from: '2026-08-17',
    available_to: '2026-08-26',
    origin_ds_id: 'ds_galle',
    delivery_ds_ids: ['ds_colombo'],
    notes: 'Can deliver nearby',
    status: 'published',
    created_at: '2026-05-01T00:00:00Z',
    updated_at: '2026-05-01T00:00:00Z',
    published_at: '2026-05-01T00:00:00Z',
  },
  {
    id: 'offer_multi',
    seller_user_id: 'user_seller',
    product_id: 'prod_coconut_thambili',
    title: 'Coconut multi delivery',
    quantity_available: 50,
    quantity_unit: 'piece',
    min_price_lkr_cents: 900,
    available_from: '2026-08-17',
    available_to: '2026-08-26',
    origin_ds_id: 'ds_galle',
    delivery_ds_ids: ['ds_colombo', 'ds_negombo', 'ds_kandy'],
    notes: null,
    status: 'published',
    created_at: '2026-05-01T00:00:00Z',
    updated_at: '2026-05-01T00:00:00Z',
    published_at: '2026-05-01T00:00:00Z',
  },
  {
    id: 'offer_pickup',
    seller_user_id: 'user_seller',
    product_id: 'prod_coconut_thambili',
    title: 'Galle pickup only',
    quantity_available: 40,
    quantity_unit: 'piece',
    min_price_lkr_cents: 800,
    available_from: '2026-08-17',
    available_to: '2026-08-26',
    origin_ds_id: 'ds_galle',
    delivery_ds_ids: [],
    notes: 'Pickup from Galle only',
    status: 'published',
    created_at: '2026-05-01T00:00:00Z',
    updated_at: '2026-05-01T00:00:00Z',
    published_at: '2026-05-01T00:00:00Z',
  },
];

const BUYER_REQUESTS = [
  {
    id: 'request_single',
    buyer_user_id: 'user_buyer',
    product_id: 'prod_coconut_thambili',
    title: 'Need King Coconuts',
    quantity_required: 20,
    quantity_unit: 'piece',
    max_price_lkr_cents: 1100,
    needed_from: '2026-08-17',
    needed_to: '2026-08-26',
    collection_ds_ids: ['ds_colombo'],
    notes: 'Can collect',
    status: 'published',
    created_at: '2026-05-01T00:00:00Z',
    updated_at: '2026-05-01T00:00:00Z',
    published_at: '2026-05-01T00:00:00Z',
  },
  {
    id: 'request_multi',
    buyer_user_id: 'user_buyer',
    product_id: 'prod_coconut_thambili',
    title: 'Need coconuts across areas',
    quantity_required: 30,
    quantity_unit: 'piece',
    max_price_lkr_cents: 1200,
    needed_from: '2026-08-17',
    needed_to: '2026-08-26',
    collection_ds_ids: ['ds_colombo', 'ds_negombo', 'ds_kandy'],
    notes: null,
    status: 'published',
    created_at: '2026-05-01T00:00:00Z',
    updated_at: '2026-05-01T00:00:00Z',
    published_at: '2026-05-01T00:00:00Z',
  },
];

const TRANSPORT_SERVICES = [
  {
    id: 'svc_simple',
    transporter_user_id: 'user_transporter',
    title: 'Galle to Colombo route',
    schedule_type: 'date_range',
    active_from: '2026-08-17',
    active_to: '2026-08-26',
    weekday_mask: null,
    directionality: 'one_way',
    pickup_ds_ids: ['ds_galle'],
    dropoff_ds_ids: ['ds_colombo'],
    via_ds_ids: [],
    notes: 'Small lorry available',
    status: 'published',
    created_at: '2026-05-01T00:00:00Z',
    updated_at: '2026-05-01T00:00:00Z',
    published_at: '2026-05-01T00:00:00Z',
  },
  {
    id: 'svc_multi',
    transporter_user_id: 'user_transporter',
    title: 'Southern to central route',
    schedule_type: 'date_range',
    active_from: '2026-08-17',
    active_to: '2026-08-26',
    weekday_mask: null,
    directionality: 'bidirectional',
    pickup_ds_ids: ['ds_galle', 'ds_matara'],
    dropoff_ds_ids: ['ds_colombo', 'ds_negombo', 'ds_kandy'],
    via_ds_ids: ['ds_kurunegala'],
    notes: null,
    status: 'published',
    created_at: '2026-05-01T00:00:00Z',
    updated_at: '2026-05-01T00:00:00Z',
    published_at: '2026-05-01T00:00:00Z',
  },
];

function setupDashboardFetch({ dsResponse }: { dsResponse?: () => Promise<Response> } = {}) {
  const dsDivisionUrls: string[] = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = typeof input === 'string' ? input : String(input);

    if (url.includes('/api/auth/config')) {
      return jsonOk({ data: { google_enabled: false, dev_auth_enabled: true } });
    }
    if (url.includes('/api/session')) return jsonOk({ data: null });
    if (url.includes('/api/dev/login')) {
      return jsonOk({
        data: {
          id: 'user_seller',
          email: 'seller@example.com',
          display_name: 'Test Seller',
          avatar_url: null,
          preferred_language: 'en',
        },
      });
    }
    if (url.includes('/api/me/contact-settings')) {
      return jsonOk({
        data: {
          account_email: 'seller@example.com',
          email_visible: false,
          phone: null,
          whatsapp: null,
        },
      });
    }
    if (url.includes('/api/products'))
      return jsonOk({ data: PRODUCTS, meta: { page: 1, page_size: 1, total: 1 } });
    if (url.includes('/api/marketplace/listings')) {
      return jsonOk({ data: [], meta: { page: 1, page_size: 20, total: 0, has_next: false } });
    }
    if (url.includes('/api/geo/ds-divisions')) {
      dsDivisionUrls.push(url);
      if (dsResponse) return dsResponse();
      return jsonOk({
        data: DS_DIVISIONS,
        meta: { page: 1, page_size: DS_DIVISIONS.length, total: DS_DIVISIONS.length },
      });
    }
    if (url.includes('/api/seller/offers/') && url.includes('/matches')) {
      return jsonOk({ data: [], meta: { page: 1, page_size: 0, total: 0, has_next: false } });
    }
    if (url.includes('/api/buyer/requests/') && url.includes('/matches')) {
      return jsonOk({ data: [], meta: { page: 1, page_size: 0, total: 0, has_next: false } });
    }
    if (url.includes('/api/seller/offers'))
      return jsonOk({ data: SELLER_OFFERS, meta: { page: 1, page_size: 3, total: 3 } });
    if (url.includes('/api/buyer/requests'))
      return jsonOk({ data: BUYER_REQUESTS, meta: { page: 1, page_size: 2, total: 2 } });
    if (url.includes('/api/transporter/services')) {
      return jsonOk({ data: TRANSPORT_SERVICES, meta: { page: 1, page_size: 2, total: 2 } });
    }
    return new Response(JSON.stringify({ error: 'not mocked' }), { status: 500 });
  });
  return { dsDivisionUrls };
}

async function loginAndEnterWorkspace(role: 'seller' | 'buyer' | 'transporter') {
  fireEvent.click(await screen.findByRole('button', { name: /developer sign in/i }));
  await waitFor(() => expect(screen.getByText('TS')).toBeInTheDocument());
  const navigation = screen.getByRole('navigation', { name: /primary navigation/i });
  fireEvent.click(
    within(navigation).getByRole('button', { name: new RegExp(`${role} workspace`, 'i') })
  );
  const headingName =
    role === 'seller'
      ? /seller dashboard/i
      : role === 'buyer'
        ? /buyer dashboard/i
        : /transporter dashboard/i;
  await screen.findByRole('heading', { name: headingName });
}

function cardTitled(title: string) {
  const needle = title.toLowerCase();
  const names = Array.from(document.querySelectorAll<HTMLElement>('.product-name'));
  const match = names.find((el) => el.textContent?.toLowerCase().includes(needle));
  if (!match) throw new Error(`No card found titled ${title}`);
  return match.closest('.offer-card-item') as HTMLElement;
}

function deferredResponse() {
  let resolve!: (response: Response) => void;
  const promise = new Promise<Response>((next) => {
    resolve = next;
  });
  return { promise, resolve };
}

function metaItem(card: HTMLElement, needle: RegExp): HTMLElement {
  const items = Array.from(card.querySelectorAll<HTMLElement>('.meta-item'));
  const match = items.find((el) =>
    (el.textContent ?? '').replace(/\s+/g, ' ').trim().match(needle)
  );
  if (!match) throw new Error(`No meta-item matching ${needle}`);
  return match;
}

async function expectMeta(card: HTMLElement, needle: RegExp, text: RegExp) {
  await waitFor(() => {
    expect(metaItem(card, needle)).toHaveTextContent(text);
  });
}

test('owner dashboard cards name locations, format dates, and stay accessible across all three personas', async () => {
  const { dsDivisionUrls } = setupDashboardFetch();

  render(<App />);

  // Anonymous marketplace browsing must not load DS divisions.
  await screen.findByRole('button', { name: /start selling/i });
  expect(dsDivisionUrls).toHaveLength(0);

  await loginAndEnterWorkspace('seller');

  // ----- Seller cards -----
  await waitFor(() => expect(cardTitled('Fresh King Coconuts')).toBeInTheDocument());

  const singleCard = cardTitled('Fresh King Coconuts');
  await expectMeta(singleCard, /From/i, /^From Galle Four Gravets$/i);
  await expectMeta(singleCard, /Delivers to/i, /^Delivers to Colombo$/i);
  expect(metaItem(singleCard, /Delivers to/i)).not.toHaveTextContent(/\+\d+ areas/);

  const multiCard = cardTitled('Coconut multi delivery');
  await expectMeta(multiCard, /Delivers to/i, /^Delivers to Colombo \+2 areas$/i);

  const pickupCard = cardTitled('Galle pickup only');
  await expectMeta(pickupCard, /Pickup only/i, /^Pickup only$/i);

  // Visible date is humanized, not raw ISO, and machine-readable dateTime is preserved.
  const dateMeta = singleCard.querySelector('.meta-item time[datetime]')?.parentElement;
  expect(dateMeta).not.toBeNull();
  expect(dateMeta!.textContent).toMatch(/17 Aug/);
  expect(dateMeta!.textContent).toMatch(/26 Aug/);
  expect(dateMeta!.textContent).not.toMatch(/\d{4}-\d{2}-\d{2}/);
  const times = singleCard.querySelectorAll('time[datetime]');
  expect(Array.from(times).some((t) => t.getAttribute('datetime') === '2026-08-17')).toBe(true);
  expect(Array.from(times).some((t) => t.getAttribute('datetime') === '2026-08-26')).toBe(true);

  // Every meta svg is aria-hidden so visible text remains the source of meaning.
  const metaSvgs = singleCard.querySelectorAll('.meta-item svg');
  expect(metaSvgs.length).toBeGreaterThan(0);
  expect(Array.from(metaSvgs).every((svg) => svg.getAttribute('aria-hidden') === 'true')).toBe(
    true
  );

  // Product name and status badge coexist in the product row.
  expect(within(singleCard).getByText(/Fresh King Coconuts/i)).toBeInTheDocument();
  expect(within(singleCard).getByText(/active/i)).toBeInTheDocument();

  // DS divisions were loaded once on first workspace entry.
  expect(dsDivisionUrls).toHaveLength(1);

  // ----- Buyer cards (DS map retained across persona switch, no reload) -----
  const navigation = screen.getByRole('navigation', { name: /primary navigation/i });
  fireEvent.click(within(navigation).getByRole('button', { name: /buyer workspace/i }));
  await screen.findByRole('heading', { name: /buyer dashboard/i });
  await waitFor(() => expect(cardTitled('Need King Coconuts')).toBeInTheDocument());

  expect(dsDivisionUrls).toHaveLength(1);

  const buyerSingle = cardTitled('Need King Coconuts');
  await expectMeta(buyerSingle, /Collects in/i, /^Collects in Colombo$/i);
  const buyerDateMeta = buyerSingle.querySelector('.meta-item time[datetime]')?.parentElement;
  expect(buyerDateMeta!.textContent).toMatch(/17 Aug/);
  expect(buyerDateMeta!.textContent).not.toMatch(/\d{4}-\d{2}-\d{2}/);
  expect(
    Array.from(buyerSingle.querySelectorAll('time[datetime]')).some(
      (t) => t.getAttribute('datetime') === '2026-08-17'
    )
  ).toBe(true);

  const buyerMulti = cardTitled('Need coconuts across areas');
  await expectMeta(buyerMulti, /Collects in/i, /^Collects in Colombo \+2 areas$/i);

  // ----- Transporter cards -----
  fireEvent.click(within(navigation).getByRole('button', { name: /transporter workspace/i }));
  await screen.findByRole('heading', { name: /transporter dashboard/i });
  await waitFor(() => expect(cardTitled('Galle to Colombo route')).toBeInTheDocument());

  expect(dsDivisionUrls).toHaveLength(1);

  const transportSimple = cardTitled('Galle to Colombo route');
  // Named route keeps the visible word "to" as the source of meaning.
  await expectMeta(transportSimple, /Galle Four Gravets/i, /Galle Four Gravets to Colombo/i);
  // No redundant Locations/Pickups/Drops/Midpoints blocks.
  expect(within(transportSimple).queryByText(/^\d+ locations$/i)).toBeNull();
  expect(within(transportSimple).queryByText(/midpoints/i)).toBeNull();
  // Via count hidden when zero.
  expect(within(transportSimple).queryByText(/via point/i)).toBeNull();
  // Schedule and directionality retained.
  const scheduleTime = transportSimple.querySelector('time[datetime="2026-08-17"]');
  expect(scheduleTime).not.toBeNull();
  expect(within(transportSimple).getByText(/one way/i)).toBeInTheDocument();

  const transportMulti = cardTitled('Southern to central route');
  await expectMeta(
    transportMulti,
    /Galle Four Gravets/i,
    /Galle Four Gravets \+1 pickup to Colombo \+2 drop-offs · 1 via point/i
  );
  expect(within(transportMulti).getByText(/round trip/i)).toBeInTheDocument();

  // Transport meta svgs are aria-hidden too.
  const transportMetaSvgs = transportSimple.querySelectorAll('.meta-item svg');
  expect(transportMetaSvgs.length).toBeGreaterThan(0);
  expect(
    Array.from(transportMetaSvgs).every((svg) => svg.getAttribute('aria-hidden') === 'true')
  ).toBe(true);
});

test('a failed DS division load is swallowed silently and cards still render humanized names', async () => {
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = typeof input === 'string' ? input : String(input);
    if (url.includes('/api/auth/config')) {
      return jsonOk({ data: { google_enabled: false, dev_auth_enabled: true } });
    }
    if (url.includes('/api/session')) return jsonOk({ data: null });
    if (url.includes('/api/dev/login')) {
      return jsonOk({
        data: {
          id: 'user_seller',
          email: 'seller@example.com',
          display_name: 'Test Seller',
          avatar_url: null,
          preferred_language: 'en',
        },
      });
    }
    if (url.includes('/api/me/contact-settings')) {
      return jsonOk({
        data: {
          account_email: 'seller@example.com',
          email_visible: false,
          phone: null,
          whatsapp: null,
        },
      });
    }
    if (url.includes('/api/products')) return jsonOk({ data: PRODUCTS, meta: {} });
    if (url.includes('/api/marketplace/listings')) {
      return jsonOk({ data: [], meta: { page: 1, page_size: 20, total: 0, has_next: false } });
    }
    if (url.includes('/api/geo/ds-divisions')) {
      return new Response(JSON.stringify({ error: { message: 'unavailable' } }), { status: 503 });
    }
    if (url.includes('/api/seller/offers/') && url.includes('/matches')) {
      return jsonOk({ data: [], meta: {} });
    }
    if (url.includes('/api/seller/offers')) return jsonOk({ data: SELLER_OFFERS, meta: {} });
    return new Response(JSON.stringify({ error: 'not mocked' }), { status: 500 });
  });

  render(<App />);
  await screen.findByRole('button', { name: /start selling/i });
  await loginAndEnterWorkspace('seller');

  const singleCard = await waitFor(() => cardTitled('Fresh King Coconuts'));
  // Humanized fallback, never uppercase database tokens.
  await expectMeta(singleCard, /From/i, /^From Galle$/i);
  expect(metaItem(singleCard, /From/i).textContent ?? '').not.toMatch(/GALLE/);
  await expectMeta(singleCard, /Delivers to/i, /^Delivers to Colombo$/i);
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

test('an in-flight DS name request survives a quick marketplace round trip', async () => {
  const pendingDsResponse = deferredResponse();
  const { dsDivisionUrls } = setupDashboardFetch({
    dsResponse: () => pendingDsResponse.promise,
  });

  render(<App />);
  await screen.findByRole('button', { name: /start selling/i });
  await loginAndEnterWorkspace('seller');

  const fallbackCard = await waitFor(() => cardTitled('Fresh King Coconuts'));
  await expectMeta(fallbackCard, /From/i, /^From Galle$/i);

  const navigation = screen.getByRole('navigation', { name: /primary navigation/i });
  fireEvent.click(within(navigation).getByRole('button', { name: /browse marketplace/i }));
  await screen.findByRole('heading', { name: /all listings/i });

  pendingDsResponse.resolve(
    jsonOk({
      data: DS_DIVISIONS,
      meta: { page: 1, page_size: DS_DIVISIONS.length, total: DS_DIVISIONS.length },
    })
  );

  fireEvent.click(within(navigation).getByRole('button', { name: /seller workspace/i }));
  await screen.findByRole('heading', { name: /seller dashboard/i });
  const namedCard = await waitFor(() => cardTitled('Fresh King Coconuts'));
  await expectMeta(namedCard, /From/i, /^From Galle Four Gravets$/i);
  expect(dsDivisionUrls).toHaveLength(1);
});

test('progressive status filter pills appear for mixed statuses and filter visible offer cards', async () => {
  const mixedOffers = [
    SELLER_OFFERS[0],
    {
      ...SELLER_OFFERS[1],
      id: 'offer_paused',
      title: 'Paused Mango Harvest',
      status: 'paused',
    },
  ];
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = typeof input === 'string' ? input : String(input);
    if (url.includes('/api/auth/config')) {
      return jsonOk({ data: { google_enabled: false, dev_auth_enabled: true } });
    }
    if (url.includes('/api/session')) return jsonOk({ data: null });
    if (url.includes('/api/dev/login')) {
      return jsonOk({
        data: {
          id: 'user_seller',
          email: 'seller@example.com',
          display_name: 'Test Seller',
          avatar_url: null,
          preferred_language: 'en',
        },
      });
    }
    if (url.includes('/api/me/contact-settings')) {
      return jsonOk({
        data: {
          account_email: 'seller@example.com',
          email_visible: false,
          phone: null,
          whatsapp: null,
        },
      });
    }
    if (url.includes('/api/products')) return jsonOk({ data: PRODUCTS, meta: {} });
    if (url.includes('/api/marketplace/listings')) {
      return jsonOk({ data: [], meta: { page: 1, page_size: 20, total: 0, has_next: false } });
    }
    if (url.includes('/api/geo/ds-divisions')) {
      return jsonOk({
        data: DS_DIVISIONS,
        meta: { page: 1, page_size: DS_DIVISIONS.length, total: DS_DIVISIONS.length },
      });
    }
    if (url.includes('/api/seller/offers/') && url.includes('/matches')) {
      return jsonOk({ data: [], meta: { page: 1, page_size: 0, total: 0, has_next: false } });
    }
    if (url.includes('/api/seller/offers'))
      return jsonOk({ data: mixedOffers, meta: { page: 1, page_size: 2, total: 2 } });
    return new Response(JSON.stringify({ error: 'not mocked' }), { status: 500 });
  });

  render(<App />);
  await screen.findByRole('button', { name: /start selling/i });
  await loginAndEnterWorkspace('seller');

  const filterGroup = await screen.findByRole('group', { name: /filter offers by status/i });
  expect(cardTitled('Fresh King Coconuts')).toBeInTheDocument();
  expect(cardTitled('Paused Mango Harvest')).toBeInTheDocument();

  const pausedPill = within(filterGroup).getByRole('button', { name: /paused/i });
  fireEvent.click(pausedPill);
  expect(pausedPill).toHaveAttribute('aria-pressed', 'true');
  expect(cardTitled('Paused Mango Harvest')).toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: /fresh king coconuts/i })).not.toBeInTheDocument();

  const allPill = within(filterGroup).getByRole('button', { name: /^all/i });
  fireEvent.click(allPill);
  expect(allPill).toHaveAttribute('aria-pressed', 'true');
  expect(cardTitled('Fresh King Coconuts')).toBeInTheDocument();
});
