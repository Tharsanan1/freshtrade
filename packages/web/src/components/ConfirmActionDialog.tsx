import { useEffect, useId, useRef, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { LoaderCircle, Trash2, TriangleAlert } from 'lucide-react';

type Props = {
  confirmLabel: string;
  confirmingLabel: string;
  description: string;
  fallbackFocusRef?: RefObject<HTMLElement>;
  onClose: () => void;
  onConfirm: () => Promise<void>;
  returnFocusRef?: RefObject<HTMLElement>;
  title: string;
};

const FOCUSABLE_SELECTOR = [
  'button:not([disabled])',
  'a[href]',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

export default function ConfirmActionDialog({
  confirmLabel,
  confirmingLabel,
  description,
  fallbackFocusRef,
  onClose,
  onConfirm,
  returnFocusRef,
  title,
}: Props) {
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  const submittingRef = useRef(submitting);
  const titleId = `${useId()}-confirmation-title`;
  const descriptionId = `${useId()}-confirmation-description`;

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    submittingRef.current = submitting;
  }, [submitting]);

  useEffect(() => {
    const returnFocusTo = returnFocusRef?.current ?? (document.activeElement as HTMLElement | null);
    const fallbackFocusTo = fallbackFocusRef?.current;
    const previousOverflow = document.body.style.overflow;
    const appRoot = document.getElementById('root');
    const rootWasInert = appRoot?.hasAttribute('inert') ?? false;
    const previousAriaHidden = appRoot?.getAttribute('aria-hidden');

    cancelRef.current?.focus();
    document.body.style.overflow = 'hidden';
    appRoot?.setAttribute('inert', '');
    appRoot?.setAttribute('aria-hidden', 'true');

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        if (!submittingRef.current) onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab') return;

      const focusable = Array.from(
        panelRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR) ?? []
      );
      if (focusable.length === 0) {
        event.preventDefault();
        return;
      }

      const first = focusable.at(0);
      const last = focusable.at(-1);
      if (!first || !last) return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    const panel = panelRef.current;
    panel?.addEventListener('keydown', handleKeyDown);

    return () => {
      panel?.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
      if (!rootWasInert) appRoot?.removeAttribute('inert');
      if (typeof previousAriaHidden === 'string') {
        appRoot?.setAttribute('aria-hidden', previousAriaHidden);
      } else {
        appRoot?.removeAttribute('aria-hidden');
      }
      window.setTimeout(() => {
        const canRestoreTrigger =
          returnFocusTo?.isConnected &&
          returnFocusTo !== document.body &&
          returnFocusTo !== document.documentElement;
        if (canRestoreTrigger) returnFocusTo.focus();
        else fallbackFocusTo?.focus();
      }, 0);
    };
  }, [fallbackFocusRef, returnFocusRef]);

  async function handleConfirm() {
    if (submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      await onConfirm();
      setSubmitting(false);
      onClose();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Delete failed. Please try again.');
      setSubmitting(false);
    }
  }

  return createPortal(
    <div className="modal-backdrop confirmation-backdrop open">
      <div
        ref={panelRef}
        className="modal-panel confirm-action-panel animate-pop-in"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        aria-busy={submitting}
      >
        <div className="confirm-action-content">
          <span className="confirm-action-icon" aria-hidden="true">
            <TriangleAlert size={24} />
          </span>
          <div className="confirm-action-copy">
            <h2 id={titleId} className="confirm-action-title">
              {title}
            </h2>
            <p id={descriptionId} className="confirm-action-description">
              {description}
            </p>
          </div>
        </div>

        {error && (
          <p className="confirm-action-error" role="alert">
            {error}
          </p>
        )}

        <div className="confirm-action-buttons">
          <button
            ref={cancelRef}
            type="button"
            className="btn btn-secondary"
            onClick={onClose}
            disabled={submitting}
          >
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-danger"
            onClick={handleConfirm}
            disabled={submitting}
          >
            {submitting ? (
              <LoaderCircle className="spin" size={18} aria-hidden="true" />
            ) : (
              <Trash2 size={18} aria-hidden="true" />
            )}
            {submitting ? confirmingLabel : confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
