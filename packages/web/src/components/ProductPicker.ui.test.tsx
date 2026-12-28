import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import type { Product } from '../types';
import ProductPicker from './ProductPicker';

const products: Product[] = [
  {
    id: 'prod_coconut',
    slug: 'coconut',
    parent_id: null,
    name_en: 'Coconut',
    name_si: 'පොල්',
    name_ta: 'தேங்காய்',
    default_unit: 'piece',
    category: 'fruits',
    status: 'active',
  },
  {
    id: 'prod_coconut_thambili',
    slug: 'thambili',
    parent_id: 'prod_coconut',
    name_en: 'King Coconut (Thambili)',
    name_si: 'තැඹ්බිලි',
    name_ta: 'இளநீர்',
    default_unit: 'piece',
    category: 'fruits',
    status: 'active',
  },
  {
    id: 'prod_rice_keeri_samba',
    slug: 'keeri-samba',
    parent_id: null,
    name_en: 'Keeri Samba',
    name_si: 'කීරි සම්බා',
    name_ta: 'கீரி சம்பா',
    default_unit: 'kg',
    category: 'grains',
    status: 'active',
    aliases: ['kirisamba', 'keerisamba'],
  },
];

test('matches products by alias in global search', () => {
  const onChange = vi.fn();
  render(<ProductPicker value={null} onChange={onChange} products={products} />);

  fireEvent.click(screen.getByRole('button', { name: /select product/i }));
  const dialog = screen.getByRole('dialog', { name: /find a product/i });
  fireEvent.change(within(dialog).getByRole('searchbox', { name: /search products/i }), {
    target: { value: 'kirisamba' },
  });

  fireEvent.click(within(dialog).getByRole('button', { name: /keeri samba.*kg/i }));
  expect(onChange).toHaveBeenCalledWith('prod_rice_keeri_samba');
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

test('leaf picker opens varieties when a parent is chosen from global search', () => {
  const onChange = vi.fn();
  render(<ProductPicker value={null} onChange={onChange} products={products} />);

  fireEvent.click(screen.getByRole('button', { name: /select product/i }));
  const dialog = screen.getByRole('dialog', { name: /find a product/i });
  fireEvent.change(within(dialog).getByRole('searchbox', { name: /search products/i }), {
    target: { value: 'coconut' },
  });
  const parentResult = within(dialog).getByRole('button', { name: /^coconut/i });
  expect(parentResult).not.toHaveAttribute('aria-pressed');
  fireEvent.click(parentResult);

  expect(screen.getByRole('dialog', { name: /coconut.*select/i })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /king coconut.*piece/i }));
  expect(onChange).toHaveBeenCalledWith('prod_coconut_thambili');
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

test('uses an associated visible label when the trigger has an id', () => {
  render(
    <>
      <label htmlFor="offer-product">Product</label>
      <ProductPicker
        triggerId="offer-product"
        value={null}
        onChange={vi.fn()}
        products={products}
      />
    </>
  );

  expect(screen.getByRole('button', { name: 'Product' })).not.toHaveAttribute('aria-label');
});

test('isolates the background and restores focus when the product dialog closes', async () => {
  const { container } = render(
    <ProductPicker value={null} onChange={vi.fn()} products={products} />
  );
  const trigger = screen.getByRole('button', { name: /select product/i });
  trigger.focus();

  fireEvent.click(trigger);

  const dialog = screen.getByRole('dialog', { name: /find a product/i });
  expect(container).toHaveAttribute('inert');
  expect(container).toHaveAttribute('aria-hidden', 'true');
  expect(within(dialog).getByRole('searchbox', { name: /search products/i })).toHaveFocus();

  fireEvent.keyDown(dialog, { key: 'Escape' });

  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  await waitFor(() => expect(trigger).toHaveFocus());
  expect(container).not.toHaveAttribute('inert');
  expect(container).not.toHaveAttribute('aria-hidden');
});
