import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEventHandler,
  type ReactNode,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import UnsavedChangesDialog from './UnsavedChangesDialog';

type Props = {
  children: ReactNode;
  discardDescription?: string;
  isDirty?: boolean;
  onClose: () => void;
  onSecondary?: () => void;
  onSubmit: FormEventHandler<HTMLFormElement>;
  panelClassName?: string;
  returnFocusRef?: RefObject<HTMLElement | null>;
  fallbackFocusRef?: RefObject<HTMLElement | null>;
  secondaryLabel?: string;
  submitLabel: string;
  submitDisabled?: boolean;
  submitting?: boolean;
  submittingLabel: string;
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

export default function FormModal({
  children,
  discardDescription = "Your changes haven't been saved. Leave without saving?",
  isDirty = false,
  onClose,
  onSecondary,
  onSubmit,
  panelClassName,
  returnFocusRef,
  fallbackFocusRef,
  secondaryLabel = 'Cancel',
  submitLabel,
  submitDisabled = false,
  submitting = false,
  submittingLabel,
  title,
}: Props) {
  const panelRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const closeAttemptRef = useRef<HTMLElement | null>(null);
  const lastFormFocusRef = useRef<HTMLElement | null>(null);
  const dirtyRef = useRef(isDirty);
  const onCloseRef = useRef(onClose);
  const submittingRef = useRef(submitting);
  const [showDiscardPrompt, setShowDiscardPrompt] = useState(false);
  const titleId = `${useId()}-form-modal-title`;
  const getReturnFocusTarget = useCallback(() => returnFocusRef?.current, [returnFocusRef]);
  const getFallbackFocusTarget = useCallback(() => fallbackFocusRef?.current, [fallbackFocusRef]);

  const requestClose = useCallback(() => {
    if (submittingRef.current) return;
    if (!dirtyRef.current) {
      onCloseRef.current();
      return;
    }
    const activeElement = document.activeElement as HTMLElement | null;
    const activeInFormBody =
      Boolean(activeElement?.closest('.form-modal-scroll')) &&
      Boolean(activeElement && panelRef.current?.contains(activeElement));
    closeAttemptRef.current = activeInFormBody
      ? activeElement
      : (lastFormFocusRef.current ?? activeElement);
    setShowDiscardPrompt(true);
  }, []);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    dirtyRef.current = isDirty;
    if (!isDirty) setShowDiscardPrompt(false);
  }, [isDirty]);

  useEffect(() => {
    submittingRef.current = submitting;
  }, [submitting]);

  useEffect(() => {
    if (!isDirty) return;
    function handleBeforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = '';
    }
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    if (showDiscardPrompt) {
      panel.setAttribute('inert', '');
      panel.setAttribute('aria-hidden', 'true');
    } else {
      panel.removeAttribute('inert');
      panel.removeAttribute('aria-hidden');
    }
    return () => {
      panel.removeAttribute('inert');
      panel.removeAttribute('aria-hidden');
    };
  }, [showDiscardPrompt]);

  useEffect(() => {
    const returnFocusTo = getReturnFocusTarget() ?? (document.activeElement as HTMLElement | null);
    const previousOverflow = document.body.style.overflow;
    const appRoot = document.getElementById('root');
    const rootWasInert = appRoot?.hasAttribute('inert') ?? false;
    const previousAriaHidden = appRoot?.getAttribute('aria-hidden');

    titleRef.current?.focus();
    document.body.style.overflow = 'hidden';
    appRoot?.setAttribute('inert', '');
    appRoot?.setAttribute('aria-hidden', 'true');

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        requestClose();
        return;
      }
      if (event.key !== 'Tab') return;

      const focusable = Array.from(
        panelRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR) ?? []
      );
      if (focusable.length === 0) return;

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
        const currentTarget = getReturnFocusTarget();
        if (currentTarget?.isConnected) currentTarget.focus();
        else if (returnFocusTo?.isConnected) returnFocusTo.focus();
        else {
          const fallbackTarget = getFallbackFocusTarget();
          if (fallbackTarget?.isConnected) fallbackTarget.focus();
        }
      }, 0);
    };
  }, [getFallbackFocusTarget, getReturnFocusTarget, requestClose]);

  return createPortal(
    <>
      <div className="modal-backdrop open">
        <div
          ref={panelRef}
          className={`modal-panel animate-pop-in ${panelClassName ?? ''}`.trim()}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
        >
          <div className="modal-header">
            <h2 ref={titleRef} id={titleId} className="modal-title" tabIndex={-1}>
              {title}
            </h2>
            <button
              type="button"
              className="modal-close"
              onClick={requestClose}
              disabled={submitting}
              aria-label={`Close ${title}`}
            >
              <X size={22} aria-hidden="true" />
            </button>
          </div>

          <form
            onSubmit={onSubmit}
            onFocusCapture={(event) => {
              const target = event.target as HTMLElement;
              if (target.closest('.form-modal-scroll')) lastFormFocusRef.current = target;
            }}
            noValidate
            className="form-card-modal"
            aria-busy={submitting}
          >
            <div className="form-modal-scroll">{children}</div>
            <div className="modal-footer" data-testid="form-modal-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={onSecondary ?? requestClose}
                disabled={submitting}
              >
                {secondaryLabel}
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={submitting || submitDisabled}
              >
                {submitting ? submittingLabel : submitLabel}
              </button>
            </div>
          </form>
        </div>
      </div>
      {showDiscardPrompt && (
        <UnsavedChangesDialog
          description={discardDescription}
          returnFocusRef={closeAttemptRef}
          onKeepEditing={() => setShowDiscardPrompt(false)}
          onDiscard={() => {
            setShowDiscardPrompt(false);
            onCloseRef.current();
          }}
        />
      )}
    </>,
    document.body
  );
}
