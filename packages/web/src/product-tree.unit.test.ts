import { describe, expect, test } from 'vitest';
import type { Product } from './types';
import { getProductFilterIds } from './product-tree';

function product(id: string, parentId: string | null): Product {
  return {
    id,
    slug: id,
    parent_id: parentId,
    name_en: id,
    name_si: null,
    name_ta: null,
    default_unit: 'kg',
    category: 'fruits',
    status: 'active',
  };
}

describe('getProductFilterIds', () => {
  const products = [
    product('coconut', null),
    product('tall', 'coconut'),
    product('dwarf', 'coconut'),
    product('green-dwarf', 'dwarf'),
    product('red-dwarf', 'dwarf'),
    product('banana', null),
  ];

  test('expands a parent product to every leaf variety', () => {
    expect(getProductFilterIds(products, 'coconut')).toEqual(['green-dwarf', 'red-dwarf', 'tall']);
  });

  test('keeps a leaf product as an exact filter', () => {
    expect(getProductFilterIds(products, 'tall')).toEqual(['tall']);
  });

  test('returns no filters when no product is selected', () => {
    expect(getProductFilterIds(products, null)).toEqual([]);
  });
});
