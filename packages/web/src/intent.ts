import type { MarketplaceMode, Role } from './types';

export const INTENT_QUERY_KEY = 'intent';
export const CONTACT_INTENT_QUERY_KEY = 'contact';

export type WorkspaceIntentId = 'seller_workspace' | 'buyer_workspace' | 'transporter_workspace';
export type CreateIntentId = 'create_offer' | 'create_request' | 'create_service';
export type AppIntentId = WorkspaceIntentId | CreateIntentId;

export type AppIntent =
  | { id: WorkspaceIntentId; role: Role; creates: false }
  | { id: CreateIntentId; role: Role; creates: true };

export type ContactIntent = {
  mode: MarketplaceMode;
  listingId: string;
};

export const INTENTS: readonly AppIntent[] = [
  { id: 'seller_workspace', role: 'seller', creates: false },
  { id: 'buyer_workspace', role: 'buyer', creates: false },
  { id: 'transporter_workspace', role: 'transporter', creates: false },
  { id: 'create_offer', role: 'seller', creates: true },
  { id: 'create_request', role: 'buyer', creates: true },
  { id: 'create_service', role: 'transporter', creates: true },
];

const INTENTS_BY_ID = new Map(INTENTS.map((intent) => [intent.id, intent]));

const WORKSPACE_INTENTS: Record<Role, WorkspaceIntentId> = {
  seller: 'seller_workspace',
  buyer: 'buyer_workspace',
  transporter: 'transporter_workspace',
};

const CREATE_INTENTS: Record<Role, CreateIntentId> = {
  seller: 'create_offer',
  buyer: 'create_request',
  transporter: 'create_service',
};

export function parseIntent(value: unknown): AppIntent | null {
  if (typeof value !== 'string') return null;
  return INTENTS_BY_ID.get(value as AppIntentId) ?? null;
}

export function readIntentFromSearch(search: string): {
  present: boolean;
  intent: AppIntent | null;
} {
  const params = new URLSearchParams(search);
  const values = params.getAll(INTENT_QUERY_KEY);

  return {
    present: values.length > 0,
    intent: values.length === 1 ? parseIntent(values[0]) : null,
  };
}

export function workspaceIntentForRole(role: Role): WorkspaceIntentId {
  return WORKSPACE_INTENTS[role];
}

export function createIntentForRole(role: Role): CreateIntentId {
  return CREATE_INTENTS[role];
}

export function buildIntentReturnPath(intent: AppIntentId): string {
  return `/?${INTENT_QUERY_KEY}=${intent}`;
}

export function removeIntentFromUrl(input: string): string {
  const url = new URL(input, 'https://freesandhai.invalid');
  url.searchParams.delete(INTENT_QUERY_KEY);
  return `${url.pathname}${url.search}${url.hash}`;
}

export function parseContactIntent(value: unknown): ContactIntent | null {
  if (typeof value !== 'string') return null;
  const match = /^(sell|buy|transport):([A-Za-z0-9_-]{1,128})$/.exec(value);
  if (!match) return null;

  return {
    mode: match[1] as MarketplaceMode,
    listingId: match[2],
  };
}

export function readContactIntentFromSearch(search: string): {
  present: boolean;
  intent: ContactIntent | null;
} {
  const params = new URLSearchParams(search);
  const values = params.getAll(CONTACT_INTENT_QUERY_KEY);

  return {
    present: values.length > 0,
    intent: values.length === 1 ? parseContactIntent(values[0]) : null,
  };
}

export function buildContactReturnPath(
  mode: MarketplaceMode,
  listingId: string,
  input = '/'
): string {
  const value = `${mode}:${listingId}`;
  if (!parseContactIntent(value)) throw new Error('Invalid contact intent');

  const url = new URL(input, 'https://freesandhai.invalid');
  url.searchParams.delete(CONTACT_INTENT_QUERY_KEY);
  url.searchParams.set(CONTACT_INTENT_QUERY_KEY, value);
  return `${url.pathname}${url.search}${url.hash}`;
}

export function removeContactIntentFromUrl(input: string): string {
  const url = new URL(input, 'https://freesandhai.invalid');
  url.searchParams.delete(CONTACT_INTENT_QUERY_KEY);
  return `${url.pathname}${url.search}${url.hash}`;
}
