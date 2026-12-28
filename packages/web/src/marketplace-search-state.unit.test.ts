import { describe, expect, test } from 'vitest';
import {
  buildMarketplaceSearchPath,
  freshDefaultMarketplaceFilters,
  marketplacePriceToCents,
  mergeMarketplaceFilterPatch,
  readMarketplaceSearchState,
} from './marketplace-search-state';

describe('marketplace search URL state', () => {
  test('uses an unfiltered first page when no marketplace parameters are present', () => {
    expect(readMarketplaceSearchState('?campaign=harvest')).toEqual({
      filters: freshDefaultMarketplaceFilters(),
      page: 1,
      present: false,
    });
  });

  test('reads a complete allowlisted wanted search', () => {
    const state = readMarketplaceSearchState(
      '?type=wanted&product=prod_coconut&variety=prod_king&variety=prod_green' +
        '&area=ds_galle&area=ds_colombo&min-price=8&max-price=11.50' +
        '&from=2026-08-21&to=2026-08-30&sort=price&order=asc&page=3'
    );

    expect(state).toEqual({
      present: true,
      page: 3,
      filters: {
        product: 'prod_coconut',
        selectedVarieties: ['prod_king', 'prod_green'],
        dsIds: ['ds_galle', 'ds_colombo'],
        minPrice: '8',
        maxPrice: '11.50',
        dateFrom: '2026-08-21',
        dateTo: '2026-08-30',
        listingMode: 'buy',
        sortBy: 'price',
        sortOrder: 'asc',
      },
    });
  });

  test('maps user-facing listing type values to domain modes', () => {
    expect(readMarketplaceSearchState('?type=sales').filters.listingMode).toBe('sell');
    expect(readMarketplaceSearchState('?type=wanted').filters.listingMode).toBe('buy');
    expect(readMarketplaceSearchState('?type=transport').filters.listingMode).toBe('transport');
  });

  test('converts user-facing rupees to the API cents contract without floating-point drift', () => {
    expect(marketplacePriceToCents('500')).toBe('50000');
    expect(marketplacePriceToCents('11.50')).toBe('1150');
    expect(marketplacePriceToCents('0.05')).toBe('5');
    expect(marketplacePriceToCents('')).toBeNull();
    expect(marketplacePriceToCents('12.345')).toBeNull();
  });

  test('rejects malformed scalar values and duplicate scalar parameters', () => {
    const state = readMarketplaceSearchState(
      '?type=sales&type=wanted&product=prod_ok&product=prod_other' +
        '&min-price=-1&max-price=12.345&from=2026-02-30&to=21-08-2026' +
        '&sort=popular&order=sideways&page=0'
    );

    expect(state.present).toBe(true);
    expect(state.filters).toEqual(freshDefaultMarketplaceFilters());
    expect(state.page).toBe(1);
  });

  test('deduplicates valid repeated IDs and discards unsafe IDs', () => {
    const state = readMarketplaceSearchState(
      '?product=prod_coconut&variety=prod_king&variety=prod_king&variety=bad%20id' +
        '&area=ds_galle&area=ds_galle&area=%00unsafe'
    );

    expect(state.filters.product).toBe('prod_coconut');
    expect(state.filters.selectedVarieties).toEqual(['prod_king']);
    expect(state.filters.dsIds).toEqual(['ds_galle']);
  });

  test('removes product, variety, price, and comparable sorting from transport state', () => {
    const state = readMarketplaceSearchState(
      '?type=transport&product=prod_coconut&variety=prod_king&min-price=5' +
        '&max-price=10&sort=price&order=asc&area=ds_galle&from=2026-08-21'
    );

    expect(state.filters).toEqual({
      ...freshDefaultMarketplaceFilters(),
      listingMode: 'transport',
      dsIds: ['ds_galle'],
      dateFrom: '2026-08-21',
    });
  });

  test('allows chronological ordering for combined and transport searches', () => {
    expect(readMarketplaceSearchState('?order=asc').filters.sortOrder).toBe('asc');
    expect(readMarketplaceSearchState('?type=transport&order=asc').filters.sortOrder).toBe('asc');
  });

  test('clears varieties when their parent product is absent', () => {
    expect(readMarketplaceSearchState('?variety=prod_king').filters.selectedVarieties).toEqual([]);
  });

  test('builds a canonical shareable path while preserving unrelated state and the hash', () => {
    const filters = mergeMarketplaceFilterPatch(freshDefaultMarketplaceFilters(), {
      listingMode: 'buy',
      product: 'prod_coconut',
      selectedVarieties: ['prod_king', 'prod_green'],
      dsIds: ['ds_galle'],
      minPrice: '8',
      maxPrice: '11',
      dateFrom: '2026-08-21',
      dateTo: '2026-08-30',
      sortBy: 'quantity',
      sortOrder: 'asc',
    });

    const path = buildMarketplaceSearchPath(
      filters,
      4,
      '/?campaign=harvest&type=broken&area=old&view=seller#results'
    );
    const url = new URL(path, 'https://freesandhai.invalid');

    expect(url.pathname).toBe('/');
    expect(url.hash).toBe('#results');
    expect(url.searchParams.get('campaign')).toBe('harvest');
    expect(url.searchParams.get('view')).toBe('seller');
    expect(url.searchParams.get('type')).toBe('wanted');
    expect(url.searchParams.get('product')).toBe('prod_coconut');
    expect(url.searchParams.getAll('variety')).toEqual(['prod_king', 'prod_green']);
    expect(url.searchParams.getAll('area')).toEqual(['ds_galle']);
    expect(url.searchParams.get('min-price')).toBe('8');
    expect(url.searchParams.get('max-price')).toBe('11');
    expect(url.searchParams.get('from')).toBe('2026-08-21');
    expect(url.searchParams.get('to')).toBe('2026-08-30');
    expect(url.searchParams.get('sort')).toBe('quantity');
    expect(url.searchParams.get('order')).toBe('asc');
    expect(url.searchParams.get('page')).toBe('4');
  });

  test('omits every default from the clean marketplace URL', () => {
    expect(
      buildMarketplaceSearchPath(
        freshDefaultMarketplaceFilters(),
        1,
        '/?type=wanted&product=old&area=old&page=8&campaign=harvest#top'
      )
    ).toBe('/?campaign=harvest#top');
  });

  test('normalizes incompatible values when merging a mode change', () => {
    const filters = mergeMarketplaceFilterPatch(
      {
        ...freshDefaultMarketplaceFilters(),
        product: 'prod_coconut',
        selectedVarieties: ['prod_king'],
        minPrice: '8',
        sortBy: 'price',
        sortOrder: 'asc',
      },
      { listingMode: 'transport' }
    );

    expect(filters).toEqual({
      ...freshDefaultMarketplaceFilters(),
      listingMode: 'transport',
    });
  });
});
