import { useEffect, useId, useRef, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { LoaderCircle, RefreshCw, X } from 'lucide-react';
import type { AuthConfig, ContactRevealResponse, MarketplaceMode } from '../types';
import ContactActions from './ContactActions';
import GoogleSignInLink from './GoogleSignInLink';

export type ContactTarget = {
  listingId: string;
  mode: MarketplaceMode;
  title?: string;
  ownerId?: string;
  ownerName?: string;
};

type Props = {
  authConfig: AuthConfig;
  contact: ContactRevealResponse['data'] | null;
  error: string | null;
  googleHref: string;
  loading: boolean;
  onClose: () => void;
  onDevLogin: () => void;
  onRetry: () => void;
  returnFocusRef?: RefObject<HTMLElement | null>;
  fallbackFocusRef?: RefObject<HTMLElement | null>;
  signedIn: boolean;
  target: ContactTarget;
};

const FOCUSABLE_SELECTOR = [
  'button:not([disabled])',
  'a[href]',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

function roleName(mode: MarketplaceMode): string {
  if (mode === 'sell') return 'seller';
  if (mode === 'buy') return 'buyer';
  return 'transporter';
}

export default function ContactDialog({
  authConfig,
  contact,
  error,
  fallbackFocusRef,
  googleHref,
  loading,
  onClose,
  onDevLogin,
  onRetry,
  returnFocusRef,
  signedIn,
  target,
}: Props) {
  const panelRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const onCloseRef = useRef(onClose);
  const titleId = `${useId()}-contact-title`;
  const descriptionId = `${useId()}-contact-description`;
  const personRole = roleName(target.mode);
  const dialogTitle = `Contact ${personRole}`;
  const description = target.title
    ? `${target.title}${target.ownerName ? ` from ${target.ownerName}` : ''}`
    : `Contact details for the selected ${personRole} listing`;

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const returnFocusTo = returnFocusRef?.current ?? (document.activeElement as HTMLElement | null);
    const fallbackFocusTo = fallbackFocusRef?.current;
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
        onCloseRef.current();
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
        titleRef.current?.focus();
        return;
      }
      if (
        event.shiftKey &&
        (document.activeElement === first || document.activeElement === titleRef.current)
      ) {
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

  return createPortal(
    <div
      className="modal-backdrop contact-dialog-backdrop open"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        className="modal-panel contact-dialog-panel animate-pop-in"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        aria-busy={loading || undefined}
      >
        <div className="sheet-grab-handle" aria-hidden="true" />
        <header className="contact-dialog-header">
          <div>
            <p className="contact-dialog-eyebrow">Marketplace contact</p>
            <h2 ref={titleRef} id={titleId} className="contact-dialog-title" tabIndex={-1}>
              {dialogTitle}
            </h2>
            <p id={descriptionId} className="contact-dialog-description">
              {description}
            </p>
          </div>
          <button
            type="button"
            className="modal-close contact-dialog-close"
            onClick={onClose}
            aria-label={`Close ${dialogTitle.toLowerCase()}`}
          >
            <X size={20} aria-hidden="true" />
          </button>
        </header>

        <div className="contact-dialog-body">
          {loading ? (
            <div className="contact-dialog-loading" role="status">
              <LoaderCircle className="spin" size={22} aria-hidden="true" />
              Loading contact details...
            </div>
          ) : error ? (
            <div className="contact-dialog-error" role="alert">
              <p>{error}</p>
              <button type="button" className="btn btn-secondary" onClick={onRetry}>
                <RefreshCw size={17} aria-hidden="true" />
                Try again
              </button>
            </div>
          ) : !signedIn ? (
            <div className="contact-signin-content">
              <h3>Sign in to view contact details</h3>
              <p>Your selected listing will stay ready after sign-in.</p>
              <div className="contact-signin-actions">
                {authConfig.google_enabled && (
                  <GoogleSignInLink href={googleHref} placement="panel" />
                )}
                {authConfig.dev_auth_enabled && (
                  <button type="button" className="btn btn-dev btn-full-width" onClick={onDevLogin}>
                    Developer sign in
                  </button>
                )}
                {!authConfig.google_enabled && !authConfig.dev_auth_enabled && (
                  <p className="contact-dialog-unavailable">
                    Sign-in is not configured for this environment.
                  </p>
                )}
              </div>
            </div>
          ) : contact ? (
            <>
              <p className="sr-only" role="status">
                Contact details ready
              </p>
              <ContactActions contact={contact} />
            </>
          ) : (
            <div className="contact-dialog-error" role="alert">
              <p>Contact details are not available.</p>
              <button type="button" className="btn btn-secondary" onClick={onRetry}>
                <RefreshCw size={17} aria-hidden="true" />
                Try again
              </button>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
