import { useEffect, useId, useRef, type RefObject } from 'react';
import { TriangleAlert } from 'lucide-react';

type Props = {
  description: string;
  onDiscard: () => void;
  onKeepEditing: () => void;
  returnFocusRef: RefObject<HTMLElement | null>;
};

const FOCUSABLE_SELECTOR = [
  'button:not([disabled])',
  'a[href]',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

export default function UnsavedChangesDialog({
  description,
  onDiscard,
  onKeepEditing,
  returnFocusRef,
}: Props) {
  const panelRef = useRef<HTMLDivElement>(null);
  const keepEditingRef = useRef<HTMLButtonElement>(null);
  const onKeepEditingRef = useRef(onKeepEditing);
  const titleId = `${useId()}-unsaved-title`;
  const descriptionId = `${useId()}-unsaved-description`;

  useEffect(() => {
    onKeepEditingRef.current = onKeepEditing;
  }, [onKeepEditing]);

  useEffect(() => {
    const returnFocusTo = returnFocusRef.current;
    keepEditingRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        onKeepEditingRef.current();
        return;
      }
      if (event.key !== 'Tab') return;

      const focusable = Array.from(
        panelRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR) ?? []
      );
      const first = focusable.at(0);
      const last = focusable.at(-1);
      if (!first || !last) {
        event.preventDefault();
        return;
      }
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
      window.setTimeout(() => {
        if (returnFocusTo?.isConnected) returnFocusTo.focus();
      }, 0);
    };
  }, [returnFocusRef]);

  return (
    <div className="modal-backdrop confirmation-backdrop unsaved-changes-backdrop open">
      <div
        ref={panelRef}
        className="modal-panel confirm-action-panel animate-pop-in"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
      >
        <div className="confirm-action-content">
          <span className="confirm-action-icon unsaved-changes-icon" aria-hidden="true">
            <TriangleAlert size={24} />
          </span>
          <div className="confirm-action-copy">
            <h2 id={titleId} className="confirm-action-title">
              Unsaved changes
            </h2>
            <p id={descriptionId} className="confirm-action-description">
              {description}
            </p>
          </div>
        </div>

        <div className="confirm-action-buttons">
          <button
            ref={keepEditingRef}
            type="button"
            className="btn btn-secondary"
            onClick={onKeepEditing}
          >
            Keep editing
          </button>
          <button type="button" className="btn btn-danger-ghost" onClick={onDiscard}>
            Discard changes
          </button>
        </div>
      </div>
    </div>
  );
}
