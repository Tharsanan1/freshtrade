import type {
  ApiListResponse,
  ApiError,
  AuthConfig,
  User,
  Product,
  Province,
  District,
  DsDivision,
  SellOffer,
  BuyRequest,
  TransportService,
  BuyerMatchResult,
  SellerMatchResult,
  ContactRevealResponse,
  ContactSettings,
  ContactSettingsUpdate,
  MarketplaceListing,
  MarketPriceBoard,
  TradeDeal,
  CreateTradeDealInput,
  Role,
} from './types';

const NETWORK_FAILURE_MESSAGE = 'Connection lost. Check your connection and try again.';

const GENERIC_API_MESSAGES = new Set([
  'access denied',
  'authentication required',
  'internal server error',
  'not found',
]);

function fallbackApiErrorMessage(status: number): string {
  if (status === 401) return 'Sign in to continue.';
  if (status === 403) return 'You do not have permission to do that.';
  if (status === 404) return 'This item is no longer available. Refresh and try again.';
  if (status === 409) return 'This item changed. Refresh and try again.';
  if (status === 429) return 'Too many requests. Wait a moment and try again.';
  if (status >= 500) return 'FreshTrade is temporarily unavailable. Try again.';
  return 'The request could not be completed. Try again.';
}

function apiErrorMessage(body: ApiError, status: number): string {
  if (status >= 500) return fallbackApiErrorMessage(status);

  const message = typeof body.error?.message === 'string' ? body.error.message.trim() : '';
  const normalizedMessage = message.replace(/[.!]+$/, '').toLowerCase();
  const isTechnicalFallback = /^http \d{3}$/i.test(message);

  if (message && !GENERIC_API_MESSAGES.has(normalizedMessage) && !isTechnicalFallback) {
    return message;
  }
  return fallbackApiErrorMessage(status);
}

async function api<T>(path: string, options?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      headers: { 'Content-Type': 'application/json' },
      ...options,
    });
  } catch {
    throw new Error(NETWORK_FAILURE_MESSAGE);
  }
  if (res.status === 204) {
    return undefined as T;
  }
  let data: unknown = {};
  let validJson = true;
  try {
    data = await res.json();
  } catch {
    validJson = false;
  }
  if (!res.ok) {
    throw new ApiClientError(data as ApiError, res.status);
  }
  if (!validJson) {
    throw new ApiClientError({ error: { code: 'INVALID_RESPONSE', message: '' } }, 502);
  }
  return data as T;
}

export class ApiClientError extends Error {
  constructor(
    public readonly body: ApiError,
    public readonly status: number
  ) {
    super(apiErrorMessage(body, status));
  }
}

export function getHealth() {
  return api<{ status: string; service: string }>('/api/health');
}

export function getMe() {
  return api<{ data: User }>('/api/me');
}

export function getSession() {
  return api<{ data: User | null }>('/api/session');
}

export function getAuthConfig() {
  return api<{ data: AuthConfig }>('/api/auth/config');
}

export function devLogin(userId: string) {
  return api<{ data: User }>('/api/dev/login', {
    method: 'POST',
    body: JSON.stringify({ user_id: userId }),
  });
}

export function logout() {
  return api<{ data: true }>('/api/auth/logout', { method: 'POST' });
}

export function getContactSettings() {
  return api<{ data: ContactSettings }>('/api/me/contact-settings');
}

export function updateContactSettings(body: ContactSettingsUpdate) {
  return api<{ data: ContactSettings }>('/api/me/contact-settings', {
    method: 'PUT',
    body: JSON.stringify(body),
  });
}

export function listProducts(q?: string, category?: string) {
  const params = new URLSearchParams();
  if (q) params.set('q', q);
  if (category) params.set('category', category);
  return api<ApiListResponse<Product>>(`/api/products?${params.toString()}`);
}

export function listProvinces() {
  return api<ApiListResponse<Province>>('/api/geo/provinces');
}

export function listDistricts(provinceId?: string) {
  const params = new URLSearchParams();
  if (provinceId) params.set('province_id', provinceId);
  return api<ApiListResponse<District>>(`/api/geo/districts?${params.toString()}`);
}

export function listDsDivisions(q?: string, districtId?: string, provinceId?: string) {
  const params = new URLSearchParams();
  if (q) params.set('q', q);
  if (districtId) params.set('district_id', districtId);
  if (provinceId) params.set('province_id', provinceId);
  return api<ApiListResponse<DsDivision>>(`/api/geo/ds-divisions?${params.toString()}`);
}

// Seller offers
export function listSellerOffers(status?: string) {
  const params = new URLSearchParams();
  if (status) params.set('status', status);
  return api<ApiListResponse<SellOffer>>(`/api/seller/offers?${params.toString()}`);
}

export function createSellerOffer(body: Record<string, unknown>) {
  return api<{ data: SellOffer }>('/api/seller/offers', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function getSellerOffer(offerId: string) {
  return api<{ data: SellOffer }>(`/api/seller/offers/${offerId}`);
}

export function updateSellerOffer(offerId: string, body: Record<string, unknown>) {
  return api<{ data: SellOffer }>(`/api/seller/offers/${offerId}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
}

export function publishSellerOffer(offerId: string) {
  return api<{ data: SellOffer }>(`/api/seller/offers/${offerId}/publish`, { method: 'POST' });
}

export function pauseSellerOffer(offerId: string) {
  return api<{ data: SellOffer }>(`/api/seller/offers/${offerId}/pause`, { method: 'POST' });
}

export function unpauseSellerOffer(offerId: string) {
  return api<{ data: SellOffer }>(`/api/seller/offers/${offerId}/unpause`, { method: 'POST' });
}

export function renewSellerOffer(
  offerId: string,
  body: { available_from: string; available_to: string }
) {
  return api<{ data: SellOffer }>(`/api/seller/offers/${offerId}/renew`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function deleteSellerOffer(offerId: string) {
  return api<void>(`/api/seller/offers/${offerId}`, { method: 'DELETE' });
}

export function getSellerOfferMatches(offerId: string) {
  return api<ApiListResponse<SellerMatchResult>>(`/api/seller/offers/${offerId}/matches`);
}

// Buyer requests
export function listBuyerRequests(status?: string) {
  const params = new URLSearchParams();
  if (status) params.set('status', status);
  return api<ApiListResponse<BuyRequest>>(`/api/buyer/requests?${params.toString()}`);
}

export function createBuyerRequest(body: Record<string, unknown>) {
  return api<{ data: BuyRequest }>('/api/buyer/requests', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function getBuyerRequest(requestId: string) {
  return api<{ data: BuyRequest }>(`/api/buyer/requests/${requestId}`);
}

export function updateBuyerRequest(requestId: string, body: Record<string, unknown>) {
  return api<{ data: BuyRequest }>(`/api/buyer/requests/${requestId}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
}

export function publishBuyerRequest(requestId: string) {
  return api<{ data: BuyRequest }>(`/api/buyer/requests/${requestId}/publish`, { method: 'POST' });
}

export function pauseBuyerRequest(requestId: string) {
  return api<{ data: BuyRequest }>(`/api/buyer/requests/${requestId}/pause`, { method: 'POST' });
}

export function unpauseBuyerRequest(requestId: string) {
  return api<{ data: BuyRequest }>(`/api/buyer/requests/${requestId}/unpause`, { method: 'POST' });
}

export function renewBuyerRequest(
  requestId: string,
  body: { needed_from: string; needed_to: string }
) {
  return api<{ data: BuyRequest }>(`/api/buyer/requests/${requestId}/renew`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function deleteBuyerRequest(requestId: string) {
  return api<void>(`/api/buyer/requests/${requestId}`, { method: 'DELETE' });
}

export function getBuyerRequestMatches(requestId: string) {
  return api<ApiListResponse<BuyerMatchResult>>(`/api/buyer/requests/${requestId}/matches`);
}

// Transport services
export function listTransportServices(status?: string) {
  const params = new URLSearchParams();
  if (status) params.set('status', status);
  return api<ApiListResponse<TransportService>>(`/api/transporter/services?${params.toString()}`);
}

export function createTransportService(body: Record<string, unknown>) {
  return api<{ data: TransportService }>('/api/transporter/services', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function getTransportService(serviceId: string) {
  return api<{ data: TransportService }>(`/api/transporter/services/${serviceId}`);
}

export function updateTransportService(serviceId: string, body: Record<string, unknown>) {
  return api<{ data: TransportService }>(`/api/transporter/services/${serviceId}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
}

export function publishTransportService(serviceId: string) {
  return api<{ data: TransportService }>(`/api/transporter/services/${serviceId}/publish`, {
    method: 'POST',
  });
}

export function pauseTransportService(serviceId: string) {
  return api<{ data: TransportService }>(`/api/transporter/services/${serviceId}/pause`, {
    method: 'POST',
  });
}

export function unpauseTransportService(serviceId: string) {
  return api<{ data: TransportService }>(`/api/transporter/services/${serviceId}/unpause`, {
    method: 'POST',
  });
}

export function renewTransportService(
  serviceId: string,
  body: { active_from: string; active_to: string }
) {
  return api<{ data: TransportService }>(`/api/transporter/services/${serviceId}/renew`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function deleteTransportService(serviceId: string) {
  return api<void>(`/api/transporter/services/${serviceId}`, { method: 'DELETE' });
}

export function revealContact(targetType: string, targetId: string) {
  return api<ContactRevealResponse>('/api/contact-reveals', {
    method: 'POST',
    body: JSON.stringify({ target_type: targetType, target_id: targetId }),
  });
}

export function searchMarketplace(params: {
  mode?: string;
  product_id?: string;
  product_ids?: string;
  ds_ids?: string;
  min_price?: string;
  max_price?: string;
  available_from?: string;
  available_to?: string;
  sort_by?: string;
  sort_order?: string;
  page?: string;
  page_size?: string;
}) {
  const urlParams = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined) urlParams.set(k, v);
  });
  return api<ApiListResponse<MarketplaceListing>>(
    `/api/marketplace/listings?${urlParams.toString()}`
  );
}

export function getMarketplacePriceBoard(params?: { product_id?: string; product_ids?: string }) {
  const urlParams = new URLSearchParams();
  if (params?.product_id) urlParams.set('product_id', params.product_id);
  if (params?.product_ids) urlParams.set('product_ids', params.product_ids);
  const query = urlParams.toString();
  return api<{ data: MarketPriceBoard }>(`/api/marketplace/price-board${query ? `?${query}` : ''}`);
}

export function listDeals(role?: Role) {
  const query = role ? `?role=${encodeURIComponent(role)}` : '';
  return api<{ data: TradeDeal[] }>(`/api/deals${query}`);
}

export function createDeal(body: CreateTradeDealInput) {
  return api<{ data: TradeDeal }>('/api/deals', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function confirmDeal(dealId: string) {
  return api<{ data: TradeDeal }>(`/api/deals/${encodeURIComponent(dealId)}/confirm`, {
    method: 'POST',
  });
}

export function recordDealPickup(dealId: string, code?: string) {
  return api<{ data: TradeDeal }>(`/api/deals/${encodeURIComponent(dealId)}/pickup`, {
    method: 'POST',
    body: JSON.stringify(code !== undefined ? { code } : {}),
  });
}

export function confirmDealDelivery(dealId: string, code?: string) {
  return api<{ data: TradeDeal }>(`/api/deals/${encodeURIComponent(dealId)}/deliver`, {
    method: 'POST',
    body: JSON.stringify(code !== undefined ? { code } : {}),
  });
}

export function cancelDeal(dealId: string) {
  return api<{ data: TradeDeal }>(`/api/deals/${encodeURIComponent(dealId)}/cancel`, {
    method: 'POST',
  });
}

export function rateDeal(
  dealId: string,
  body: { ratee_user_id: string; score: number; comment?: string }
) {
  return api<{ data: TradeDeal }>(`/api/deals/${encodeURIComponent(dealId)}/rate`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}
