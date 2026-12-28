import { useRef, useState } from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import ConfirmActionDialog from './ConfirmActionDialog';

function DialogHarness({ onConfirm = vi.fn() }: { onConfirm?: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);

  return (
    <>
      <button ref={triggerRef} type="button" onClick={() => setOpen(true)}>
        Delete offer
      </button>
      {open && (
        <ConfirmActionDialog
          title="Delete seller offer?"
          description="Fresh coconuts will disappear from your workspace and the marketplace. You cannot restore it."
          confirmLabel="Delete offer"
          confirmingLabel="Deleting offer..."
          returnFocusRef={triggerRef}
          onClose={() => setOpen(false)}
          onConfirm={onConfirm}
        />
      )}
    </>
  );
}

function RemovedTriggerHarness() {
  const [deleted, setDeleted] = useState(false);
  const [open, setOpen] = useState(false);
  const fallbackRef = useRef<HTMLHeadingElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  return (
    <>
      <h1 ref={fallbackRef} tabIndex={-1}>
        Seller Dashboard
      </h1>
      {!deleted && (
        <button ref={triggerRef} type="button" onClick={() => setOpen(true)}>
          Delete offer
        </button>
      )}
      {open && (
        <ConfirmActionDialog
          title="Delete seller offer?"
          description="This offer cannot be restored."
          confirmLabel="Delete offer"
          confirmingLabel="Deleting offer..."
          fallbackFocusRef={fallbackRef}
          returnFocusRef={triggerRef}
          onClose={() => setOpen(false)}
          onConfirm={async () => setDeleted(true)}
        />
      )}
    </>
  );
}

function renderHarness(onConfirm?: () => Promise<void>) {
  const root = document.createElement('div');
  root.id = 'root';
  document.body.append(root);
  return render(<DialogHarness onConfirm={onConfirm} />, { container: root });
}

afterEach(() => {
  document.querySelectorAll('#root').forEach((root) => root.remove());
});

describe('ConfirmActionDialog', () => {
  test('uses an alert dialog, makes the page inert, and initially focuses Cancel', async () => {
    renderHarness();
    fireEvent.click(screen.getByRole('button', { name: /delete offer/i }));

    const dialog = screen.getByRole('alertdialog', { name: /delete seller offer/i });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAccessibleDescription(/fresh coconuts.*cannot restore/i);
    expect(document.getElementById('root')).toHaveAttribute('inert');
    expect(document.body.style.overflow).toBe('hidden');
    await waitFor(() =>
      expect(within(dialog).getByRole('button', { name: /^cancel$/i })).toHaveFocus()
    );
  });

  test('contains focus, closes with Escape, and restores focus to the trigger', async () => {
    renderHarness();
    const trigger = screen.getByRole('button', { name: /delete offer/i });
    trigger.focus();
    fireEvent.click(trigger);

    const dialog = screen.getByRole('alertdialog');
    const cancel = within(dialog).getByRole('button', { name: /^cancel$/i });
    const confirm = within(dialog).getByRole('button', { name: /^delete offer$/i });

    confirm.focus();
    fireEvent.keyDown(confirm, { key: 'Tab' });
    expect(cancel).toHaveFocus();

    cancel.focus();
    fireEvent.keyDown(cancel, { key: 'Tab', shiftKey: true });
    expect(confirm).toHaveFocus();

    fireEvent.keyDown(cancel, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
      expect(trigger).toHaveFocus();
      expect(document.body.style.overflow).toBe('');
    });
  });

  test('keeps the dialog open and announces a recoverable API failure', async () => {
    const onConfirm = vi.fn().mockRejectedValue(new Error('Connection lost. Try again.'));
    renderHarness(onConfirm);
    fireEvent.click(screen.getByRole('button', { name: /delete offer/i }));

    const dialog = screen.getByRole('alertdialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /^delete offer$/i }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Connection lost. Try again.'
    );
    expect(within(dialog).getByRole('button', { name: /^delete offer$/i })).toBeEnabled();
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
  });

  test('disables dismissal while deleting and closes only after success', async () => {
    let resolveDelete: (() => void) | undefined;
    const onConfirm = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveDelete = resolve;
        })
    );
    renderHarness(onConfirm);
    fireEvent.click(screen.getByRole('button', { name: /delete offer/i }));

    const dialog = screen.getByRole('alertdialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /^delete offer$/i }));

    expect(dialog).toHaveAttribute('aria-busy', 'true');
    expect(within(dialog).getByRole('button', { name: /deleting offer/i })).toBeDisabled();
    expect(within(dialog).getByRole('button', { name: /^cancel$/i })).toBeDisabled();
    fireEvent.keyDown(dialog, { key: 'Escape' });
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();

    resolveDelete?.();
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
  });

  test('moves focus to a stable fallback when the deleted trigger no longer exists', async () => {
    const root = document.createElement('div');
    root.id = 'root';
    document.body.append(root);
    render(<RemovedTriggerHarness />, { container: root });

    fireEvent.click(screen.getByRole('button', { name: /delete offer/i }));
    fireEvent.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: /^delete offer$/i })
    );

    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    const fallback = screen.getByRole('heading', { name: /seller dashboard/i });
    await waitFor(() => expect(fallback).toHaveFocus());
  });
});
