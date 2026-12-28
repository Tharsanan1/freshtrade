import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import FormErrorSummary from './FormErrorSummary';

describe('FormErrorSummary', () => {
  test('focuses a general-only error without rendering a broken link', () => {
    render(
      <FormErrorSummary
        errors={{ general: 'Unable to save right now.' }}
        focusKey={1}
        targets={[{ field: 'general' }]}
      />
    );

    const summary = screen.getByRole('alert', { name: /there is a problem/i });
    expect(summary).toHaveFocus();
    expect(screen.getByText('Unable to save right now.')).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  test('moves focus from a field-error link to its exact control', () => {
    render(
      <>
        <button id="product-field" type="button">
          Product
        </button>
        <FormErrorSummary
          errors={{ product_id: 'Choose a product.' }}
          focusKey={1}
          targets={[{ field: 'product_id', targetId: 'product-field' }]}
        />
      </>
    );

    fireEvent.click(screen.getByRole('link', { name: 'Choose a product.' }));
    expect(screen.getByRole('button', { name: 'Product' })).toHaveFocus();
  });

  test('refocuses the same summary whenever the failure revision changes', () => {
    const props = {
      errors: { product_id: 'Choose a product.' },
      targets: [{ field: 'product_id', targetId: 'product-field' }] as const,
    };
    const { rerender } = render(
      <>
        <button id="product-field" type="button">
          Product
        </button>
        <FormErrorSummary {...props} focusKey={1} />
      </>
    );
    const product = screen.getByRole('button', { name: 'Product' });
    const summary = screen.getByRole('alert', { name: /there is a problem/i });

    product.focus();
    rerender(
      <>
        <button id="product-field" type="button">
          Product
        </button>
        <FormErrorSummary {...props} focusKey={2} />
      </>
    );
    expect(summary).toHaveFocus();

    product.focus();
    rerender(
      <>
        <button id="product-field" type="button">
          Product
        </button>
        <FormErrorSummary {...props} focusKey={3} />
      </>
    );
    expect(summary).toHaveFocus();
  });
});
