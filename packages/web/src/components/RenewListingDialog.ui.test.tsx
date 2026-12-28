import { useRef, useState } from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { ApiClientError } from '../api';
import { addIsoCalendarDays, getColomboDate } from '../listing-status';
import RenewListingDialog from './RenewListingDialog';

function DialogHarness({
  kind = 'offer',
  onRenew = vi.fn().mockResolvedValue(undefined),
}: {
  kind?: 'offer' | 'request' | 'service';
  onRenew?: (dates: { from: string; to: string }) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const fallbackRef = useRef<HTMLHeadingElement>(null);

  return (
    <>
      <h1 ref={fallbackRef} tabIndex={-1}>
        Workspace
      </h1>
      <button ref={triggerRef} type="button" onClick={() => setOpen(true)}>
        Open renewal
      </button>
      {open && (
        <RenewListingDialog
          kind={kind}
          returnFocusRef={triggerRef}
          fallbackFocusRef={fallbackRef}
          onClose={() => setOpen(false)}
          onRenew={onRenew}
        />
      )}
    </>
  );
}

function renderHarness(ui: React.ReactElement) {
  const root = document.createElement('div');
  root.id = 'root';
  document.body.append(root);
  return render(ui, { container: root });
}

afterEach(() => {
  cleanup();
  document.querySelectorAll('#root').forEach((root) => root.remove());
});

describe('RenewListingDialog', () => {
  test.each([
    ['offer', /renew offer/i, /available from/i, /available to/i],
    ['request', /renew request/i, /needed from/i, /needed to/i],
    ['service', /renew service/i, /active from/i, /active to/i],
  ] as const)('uses the %s date contract and safe defaults', async (kind, title, from, to) => {
    renderHarness(<DialogHarness kind={kind} />);
    fireEvent.click(screen.getByRole('button', { name: /open renewal/i }));

    const dialog = screen.getByRole('dialog', { name: title });
    const today = getColomboDate();
    expect(within(dialog).getByLabelText(from)).toHaveValue(today);
    expect(within(dialog).getByLabelText(to)).toHaveValue(addIsoCalendarDays(today, 30));
    expect(within(dialog).getByLabelText(from)).toHaveAttribute('min', today);
    expect(within(dialog).getByLabelText(to)).toHaveAttribute('min', today);
    await waitFor(() => expect(within(dialog).getByRole('heading', { name: title })).toHaveFocus());
  });

  test('blocks an inverted date range before calling the API', async () => {
    const onRenew = vi.fn().mockResolvedValue(undefined);
    renderHarness(<DialogHarness onRenew={onRenew} />);
    fireEvent.click(screen.getByRole('button', { name: /open renewal/i }));

    const dialog = screen.getByRole('dialog', { name: /renew offer/i });
    fireEvent.change(within(dialog).getByLabelText(/available to/i), {
      target: { value: '2000-01-01' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: /^renew offer$/i }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      /end date must be on or after start date/i
    );
    expect(onRenew).not.toHaveBeenCalled();
  });

  test('keeps a changed listing recoverable when the server rejects renewal', async () => {
    const onRenew = vi
      .fn()
      .mockRejectedValue(
        new ApiClientError(
          { error: { code: 'CONFLICT', message: 'Only expired offers can be renewed.' } },
          409
        )
      );
    renderHarness(<DialogHarness onRenew={onRenew} />);
    fireEvent.click(screen.getByRole('button', { name: /open renewal/i }));

    const dialog = screen.getByRole('dialog', { name: /renew offer/i });
    fireEvent.click(within(dialog).getByRole('button', { name: /^renew offer$/i }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(/listing changed/i);
    expect(within(dialog).getByRole('button', { name: /^renew offer$/i })).toBeEnabled();
    expect(screen.getByRole('dialog', { name: /renew offer/i })).toBeInTheDocument();
  });
});
