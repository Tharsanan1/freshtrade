import { useId } from 'react';
import { AlertCircle, CheckCircle2, LoaderCircle, RefreshCw, X } from 'lucide-react';

type Props = {
  actionAriaLabel?: string;
  actionLabel?: string;
  busy?: boolean;
  busyLabel?: string;
  message: string;
  onAction?: () => void;
  onDismiss?: () => void;
  title: string;
  tone?: 'error' | 'success';
};

export default function WorkspaceNotice({
  actionAriaLabel,
  actionLabel = 'Try again',
  busy = false,
  busyLabel = 'Retrying...',
  message,
  onAction,
  onDismiss,
  title,
  tone = 'error',
}: Props) {
  const titleId = `${useId()}-workspace-notice-title`;
  const messageId = `${useId()}-workspace-notice-message`;
  const dismissLabel = tone === 'error' ? 'Dismiss error' : 'Dismiss message';

  return (
    <div
      className={`workspace-notice workspace-notice-${tone}`}
      role={tone === 'error' ? 'alert' : 'status'}
      aria-labelledby={titleId}
      aria-describedby={messageId}
      aria-atomic="true"
      aria-busy={busy || undefined}
    >
      <span className="workspace-notice-icon" aria-hidden="true">
        {tone === 'error' ? <AlertCircle size={21} /> : <CheckCircle2 size={21} />}
      </span>
      <div className="workspace-notice-copy">
        <h3 id={titleId} className="workspace-notice-title">
          {title}
        </h3>
        <p id={messageId} className="workspace-notice-message">
          {message}
        </p>
      </div>
      {(onAction || onDismiss) && (
        <div className="workspace-notice-actions">
          {onAction && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={onAction}
              disabled={busy}
              aria-label={actionAriaLabel}
            >
              {busy ? (
                <LoaderCircle className="spin" size={17} aria-hidden="true" />
              ) : (
                <RefreshCw size={17} aria-hidden="true" />
              )}
              {busy ? busyLabel : actionLabel}
            </button>
          )}
          {onDismiss && (
            <button
              type="button"
              className="workspace-notice-dismiss"
              onClick={onDismiss}
              aria-label={dismissLabel}
              title={dismissLabel}
            >
              <X size={18} aria-hidden="true" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
