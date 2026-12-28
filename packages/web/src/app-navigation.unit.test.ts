import { describe, expect, test } from 'vitest';
import { buildAppViewPath, parseAppView, readAppViewFromSearch } from './app-navigation';

describe('app view navigation contract', () => {
  test.each(['marketplace', 'seller', 'buyer', 'transporter'] as const)(
    'accepts the allowlisted %s view',
    (view) => {
      expect(parseAppView(view)).toBe(view);
    }
  );

  test.each([undefined, null, '', 'sell', 'workspace', '../admin', 'SELLER'])(
    'rejects non-allowlisted view %s',
    (view) => {
      expect(parseAppView(view)).toBeNull();
    }
  );

  test('distinguishes an absent view from invalid or duplicate values', () => {
    expect(readAppViewFromSearch('?product=coconut')).toEqual({
      present: false,
      view: null,
    });
    expect(readAppViewFromSearch('?view=unknown')).toEqual({
      present: true,
      view: null,
    });
    expect(readAppViewFromSearch('?view=seller&view=buyer')).toEqual({
      present: true,
      view: null,
    });
  });

  test('builds reloadable workspace URLs without disturbing unrelated state', () => {
    expect(
      buildAppViewPath('buyer', 'https://example.test/?contact=sell%3Aoffer_1&view=seller#listing')
    ).toBe('/?contact=sell%3Aoffer_1&view=buyer#listing');
  });

  test('uses the clean root URL for the marketplace', () => {
    expect(
      buildAppViewPath('marketplace', 'https://example.test/?view=transporter&q=rice#results')
    ).toBe('/?q=rice#results');
  });
});
