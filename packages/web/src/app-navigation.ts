import type { Role } from './types';

export const APP_VIEW_QUERY_KEY = 'view';

export type AppView = 'marketplace' | Role;

const APP_VIEWS = new Set<AppView>(['marketplace', 'seller', 'buyer', 'transporter']);

export function parseAppView(value: unknown): AppView | null {
  if (typeof value !== 'string') return null;
  return APP_VIEWS.has(value as AppView) ? (value as AppView) : null;
}

export function readAppViewFromSearch(search: string): {
  present: boolean;
  view: AppView | null;
} {
  const params = new URLSearchParams(search);
  const values = params.getAll(APP_VIEW_QUERY_KEY);

  return {
    present: values.length > 0,
    view: values.length === 1 ? parseAppView(values[0]) : null,
  };
}

export function buildAppViewPath(view: AppView, input: string): string {
  const url = new URL(input, 'https://freesandhai.invalid');
  if (view === 'marketplace') url.searchParams.delete(APP_VIEW_QUERY_KEY);
  else url.searchParams.set(APP_VIEW_QUERY_KEY, view);
  return `${url.pathname}${url.search}${url.hash}`;
}
