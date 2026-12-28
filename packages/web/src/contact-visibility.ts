import type { ContactSettings } from './types';

export type ContactVisibility = 'unknown' | 'private' | 'public';

export function hasMarketplaceContact(settings: ContactSettings): boolean {
  return Boolean(
    settings.email_visible ||
    (settings.phone?.value && settings.phone.marketplace_visible) ||
    (settings.whatsapp?.value && settings.whatsapp.marketplace_visible)
  );
}
