import { describe, expect, test } from 'vitest';
import { hasMarketplaceContact } from './contact-visibility';
import type { ContactSettings } from './types';

const privateSettings: ContactSettings = {
  account_email: 'seller@example.com',
  email_visible: false,
  phone: null,
  whatsapp: null,
};

describe('hasMarketplaceContact', () => {
  test('returns false when every contact method is private', () => {
    expect(hasMarketplaceContact(privateSettings)).toBe(false);
  });

  test('returns true for each supported visible contact method', () => {
    expect(hasMarketplaceContact({ ...privateSettings, email_visible: true })).toBe(true);
    expect(
      hasMarketplaceContact({
        ...privateSettings,
        phone: { value: '+94771234567', marketplace_visible: true },
      })
    ).toBe(true);
    expect(
      hasMarketplaceContact({
        ...privateSettings,
        whatsapp: { value: '+94771234567', marketplace_visible: true },
      })
    ).toBe(true);
  });

  test('does not count a stored but private channel as marketplace contact', () => {
    expect(
      hasMarketplaceContact({
        ...privateSettings,
        phone: { value: '+94771234567', marketplace_visible: false },
      })
    ).toBe(false);
  });
});
