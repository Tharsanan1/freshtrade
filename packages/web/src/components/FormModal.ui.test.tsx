import { useState } from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';
import FormModal from './FormModal';

function ModalHarness({
  onClosed = vi.fn(),
  onSubmit = vi.fn(),
  submitting = false,
}: {
  onClosed?: () => void;
  onSubmit?: () => void;
  submitting?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [cropName, setCropName] = useState('');

  function close() {
    setOpen(false);
    onClosed();
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Create offer
      </button>
      {open && (
        <FormModal
          title="Create Seller Offer"
          discardDescription="You entered data for this offer. Leave without saving?"
          isDirty={cropName !== ''}
          onClose={close}
          onSubmit={(event) => {
            event.preventDefault();
            onSubmit();
          }}
          submitLabel="Publish offer"
          submitting={submitting}
          submittingLabel="Publishing offer..."
        >
          <label htmlFor="crop-name">Crop name</label>
          <input
            id="crop-name"
            value={cropName}
            onChange={(event) => setCropName(event.target.value)}
          />
        </FormModal>
      )}
    </>
  );
}

describe('FormModal', () => {
  test('labels the dialog, locks page scroll, and submits through the fixed action area', async () => {
    const onSubmit = vi.fn();
    render(<ModalHarness onSubmit={onSubmit} />);

    fireEvent.click(screen.getByRole('button', { name: /create offer/i }));

    const dialog = screen.getByRole('dialog', { name: /create seller offer/i });
    expect(dialog).toBeInTheDocument();
    expect(document.body.style.overflow).toBe('hidden');
    expect(within(dialog).getByTestId('form-modal-actions')).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('button', { name: /publish offer/i }));
    expect(onSubmit).toHaveBeenCalledOnce();
  });

  test('contains keyboard focus, closes with Escape, and restores focus to its trigger', async () => {
    render(<ModalHarness />);
    const trigger = screen.getByRole('button', { name: /create offer/i });
    trigger.focus();
    fireEvent.click(trigger);

    const dialog = screen.getByRole('dialog', { name: /create seller offer/i });
    const title = within(dialog).getByRole('heading', { name: /create seller offer/i });
    const close = within(dialog).getByRole('button', { name: /close create seller offer/i });
    const submit = within(dialog).getByRole('button', { name: /publish offer/i });

    await waitFor(() => expect(title).toHaveFocus());

    submit.focus();
    fireEvent.keyDown(submit, { key: 'Tab' });
    expect(close).toHaveFocus();

    close.focus();
    fireEvent.keyDown(close, { key: 'Tab', shiftKey: true });
    expect(submit).toHaveFocus();

    fireEvent.keyDown(title, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(trigger).toHaveFocus();
      expect(document.body.style.overflow).toBe('');
    });
  });

  test('requires explicit discard for changed data and keeps the value and field focus when editing continues', async () => {
    const onClosed = vi.fn();
    render(<ModalHarness onClosed={onClosed} />);
    const trigger = screen.getByRole('button', { name: /create offer/i });
    trigger.focus();
    fireEvent.click(trigger);

    const dialog = screen.getByRole('dialog', { name: /create seller offer/i });
    const input = within(dialog).getByLabelText(/crop name/i);
    fireEvent.change(input, { target: { value: 'King coconuts' } });
    input.focus();

    fireEvent.click(within(dialog).getByRole('button', { name: /close create seller offer/i }));

    const warning = screen.getByRole('alertdialog', { name: /unsaved changes/i });
    expect(onClosed).not.toHaveBeenCalled();
    expect(input).toHaveValue('King coconuts');
    await waitFor(() =>
      expect(within(warning).getByRole('button', { name: /keep editing/i })).toHaveFocus()
    );

    fireEvent.click(within(warning).getByRole('button', { name: /keep editing/i }));
    await waitFor(() => {
      expect(
        screen.queryByRole('alertdialog', { name: /unsaved changes/i })
      ).not.toBeInTheDocument();
      expect(input).toHaveFocus();
      expect(input).toHaveValue('King coconuts');
    });

    fireEvent.click(within(dialog).getByRole('button', { name: /cancel/i }));
    fireEvent.click(
      within(screen.getByRole('alertdialog', { name: /unsaved changes/i })).getByRole('button', {
        name: /discard changes/i,
      })
    );

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(onClosed).toHaveBeenCalledOnce();
      expect(trigger).toHaveFocus();
    });
  });

  test('warns the browser before unloading a changed form and stops warning after the change is reverted', () => {
    render(<ModalHarness />);
    fireEvent.click(screen.getByRole('button', { name: /create offer/i }));
    const input = screen.getByLabelText(/crop name/i);

    const unchangedUnload = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(unchangedUnload);
    expect(unchangedUnload.defaultPrevented).toBe(false);

    fireEvent.change(input, { target: { value: 'Coconuts' } });
    const changedUnload = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(changedUnload);
    expect(changedUnload.defaultPrevented).toBe(true);

    fireEvent.change(input, { target: { value: '' } });
    const revertedUnload = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(revertedUnload);
    expect(revertedUnload.defaultPrevented).toBe(false);
  });

  test('cannot close from the header, footer, or Escape while a submission is in flight', () => {
    const onClosed = vi.fn();
    render(<ModalHarness onClosed={onClosed} submitting />);
    fireEvent.click(screen.getByRole('button', { name: /create offer/i }));

    const dialog = screen.getByRole('dialog', { name: /create seller offer/i });
    const close = within(dialog).getByRole('button', { name: /close create seller offer/i });
    const cancel = within(dialog).getByRole('button', { name: /cancel/i });
    expect(close).toBeDisabled();
    expect(cancel).toBeDisabled();

    fireEvent.keyDown(within(dialog).getByRole('heading'), { key: 'Escape' });
    expect(dialog).toBeInTheDocument();
    expect(onClosed).not.toHaveBeenCalled();
  });
});
