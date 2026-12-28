import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { AuthContext, type AuthContextValue } from '../auth-context';
import BuyerDashboard from './BuyerDashboard';
import SellerDashboard from './SellerDashboard';
import TransporterDashboard from './TransporterDashboard';

const authValue: AuthContextValue = {
  user: {
    id: 'owner_1',
    email: 'owner@example.com',
    display_name: 'Listing Owner',
    avatar_url: null,
    preferred_language: 'en',
  },
  authConfig: { google_enabled: false, dev_auth_enabled: true },
  loading: false,
  error: null,
  devLogin: vi.fn(),
  logout: vi.fn(),
  refresh: vi.fn(),
};

const sellerOffer = {
  id: 'offer_expired',
  seller_user_id: 'owner_1',
  product_id: 'prod_coconut',
  title: 'Expired coconuts',
  quantity_available: 100,
  quantity_unit: 'piece',
  min_price_lkr_cents: 1000,
  available_from: '2000-01-01',
  available_to: '2000-01-31',
  origin_ds_id: 'ds_galle',
  delivery_ds_ids: ['ds_colombo'],
  notes: null,
  status: 'published',
  created_at: '2000-01-01T00:00:00.000Z',
  updated_at: '2000-01-01T00:00:00.000Z',
  published_at: '2000-01-01T00:00:00.000Z',
};

const buyerRequest = {
  id: 'request_expired',
  buyer_user_id: 'owner_1',
  product_id: 'prod_coconut',
  title: 'Expired coconut request',
  quantity_required: 20,
  quantity_unit: 'piece',
  max_price_lkr_cents: 1100,
  needed_from: '2000-01-01',
  needed_to: '2000-01-31',
  collection_ds_ids: ['ds_colombo'],
  notes: null,
  status: 'published',
  created_at: '2000-01-01T00:00:00.000Z',
  updated_at: '2000-01-01T00:00:00.000Z',
  published_at: '2000-01-01T00:00:00.000Z',
};

const transportService = {
  id: 'service_expired',
  transporter_user_id: 'owner_1',
  title: 'Expired Galle route',
  schedule_type: 'date_range',
  active_from: '2000-01-01',
  active_to: '2000-01-31',
  weekday_mask: null,
  directionality: 'one_way',
  pickup_ds_ids: ['ds_galle'],
  dropoff_ds_ids: ['ds_colombo'],
  via_ds_ids: [],
  notes: null,
  status: 'published',
  created_at: '2000-01-01T00:00:00.000Z',
  updated_at: '2000-01-01T00:00:00.000Z',
  published_at: '2000-01-01T00:00:00.000Z',
};

const scenarios = [
  {
    kind: 'offer',
    component: <SellerDashboard />,
    listing: sellerOffer,
    listPath: '/api/seller/offers',
    renewPath: '/api/seller/offers/offer_expired/renew',
    renewName: /^renew offer$/i,
    title: 'Expired coconuts',
    dateFields: ['available_from', 'available_to'],
    success: /seller offer renewed/i,
    count: /1 offer.*1 active/i,
  },
  {
    kind: 'request',
    component: <BuyerDashboard />,
    listing: buyerRequest,
    listPath: '/api/buyer/requests',
    renewPath: '/api/buyer/requests/request_expired/renew',
    renewName: /^renew request$/i,
    title: 'Expired coconut request',
    dateFields: ['needed_from', 'needed_to'],
    success: /buyer request renewed/i,
    count: /1 request.*1 active/i,
  },
  {
    kind: 'service',
    component: <TransporterDashboard />,
    listing: transportService,
    listPath: '/api/transporter/services',
    renewPath: '/api/transporter/services/service_expired/renew',
    renewName: /^renew service$/i,
    title: 'Expired Galle route',
    dateFields: ['active_from', 'active_to'],
    success: /transport service renewed/i,
    count: /1 service.*1 active/i,
  },
] as const;

function jsonOk(data: unknown) {
  return new Response(JSON.stringify(data), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  document.querySelectorAll('#root').forEach((root) => root.remove());
});

describe('expired listing renewal', () => {
  test.each(scenarios)(
    'treats a stale published $kind as expired and renews it in place',
    async (scenario) => {
      const requestedUrls: string[] = [];
      const renewBodies: unknown[] = [];
      vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
        const url = typeof input === 'string' ? input : String(input);
        const path = new URL(url, 'http://localhost').pathname;
        requestedUrls.push(path);

        if (path === '/api/products') {
          return jsonOk({
            data: [
              {
                id: 'prod_coconut',
                name_en: 'Coconut',
                name_si: null,
                name_ta: null,
                default_unit: 'piece',
              },
            ],
            meta: {},
          });
        }
        if (path === scenario.renewPath && init?.method === 'POST') {
          const body = JSON.parse(String(init.body));
          renewBodies.push(body);
          const [fromField, toField] = scenario.dateFields;
          return jsonOk({
            data: {
              ...scenario.listing,
              status: 'published',
              [fromField]: body[fromField],
              [toField]: body[toField],
            },
          });
        }
        if (path === scenario.listPath) {
          return jsonOk({ data: [scenario.listing], meta: {} });
        }
        if (path.endsWith('/matches')) return jsonOk({ data: [], meta: {} });
        return jsonOk({ data: [], meta: {} });
      });

      const root = document.createElement('div');
      root.id = 'root';
      document.body.append(root);
      render(<AuthContext.Provider value={authValue}>{scenario.component}</AuthContext.Provider>, {
        container: root,
      });

      const card = (await screen.findByText(scenario.title)).closest('.offer-card-item');
      expect(card).not.toBeNull();
      expect(within(card as HTMLElement).getByText('Expired')).toBeInTheDocument();
      expect(
        within(card as HTMLElement).queryByRole('button', { name: /pause|resume/i })
      ).toBeNull();
      expect(
        within(card as HTMLElement).queryByRole('button', { name: /view matches/i })
      ).toBeNull();
      expect(requestedUrls.some((path) => path.endsWith('/matches'))).toBe(false);

      const renewTrigger = within(card as HTMLElement).getByRole('button', {
        name: scenario.renewName,
      });
      renewTrigger.focus();
      fireEvent.click(renewTrigger);
      const dialog = await screen.findByRole('dialog', { name: scenario.renewName });
      fireEvent.click(within(dialog).getByRole('button', { name: scenario.renewName }));

      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      expect(within(card as HTMLElement).getByText('Active')).toBeInTheDocument();
      expect(screen.getByRole('status')).toHaveTextContent(scenario.success);
      expect(screen.getByText(scenario.count)).toBeInTheDocument();
      expect(renewBodies).toHaveLength(1);
      expect(Object.keys(renewBodies[0] as object).sort()).toEqual([...scenario.dateFields].sort());
      await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveFocus());
    }
  );
});
