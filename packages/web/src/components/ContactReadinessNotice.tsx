import { useId, type RefObject } from 'react';
import { LockKeyhole, X } from 'lucide-react';
import type { ContactVisibility } from '../contact-visibility';
import type { Role } from '../types';

const ROLE_COPY: Record<Role, { title: string; description: string }> = {
  seller: {
    title: 'Let buyers reach you',
    description: 'Your offers are live, but every contact method is private.',
  },
  buyer: {
    title: 'Let sellers reach you',
    description: 'Your requests are live, but every contact method is private.',
  },
  transporter: {
    title: 'Let customers reach you',
    description: 'Your transport services are live, but every contact method is private.',
  },
};

export type ContactReadinessControls = {
  visibility: ContactVisibility;
  dismissed: boolean;
  onOpen: (trigger: HTMLButtonElement) => void;
  onDismiss: () => void;
};

type Props = {
  role: Role;
  publishedCount: number;
  controls: ContactReadinessControls;
  dismissFocusRef: RefObject<HTMLElement | null>;
};

export default function ContactReadinessNotice({
  role,
  publishedCount,
  controls,
  dismissFocusRef,
}: Props) {
  const titleId = `${useId()}-contact-readiness-title`;

  if (publishedCount < 1 || controls.visibility !== 'private' || controls.dismissed) {
    return null;
  }

  const copy = ROLE_COPY[role];

  return (
    <section
      className="contact-readiness-notice"
      role="status"
      aria-atomic="true"
      aria-labelledby={titleId}
    >
      <span className="contact-readiness-icon" aria-hidden="true">
        <LockKeyhole size={20} />
      </span>
      <div className="contact-readiness-copy">
        <p id={titleId} className="contact-readiness-title">
          {copy.title}
        </p>
        <p className="contact-readiness-description">{copy.description}</p>
      </div>
      <button
        type="button"
        className="btn btn-secondary btn-sm contact-readiness-action"
        onClick={(event) => controls.onOpen(event.currentTarget)}
      >
        Choose contact method
      </button>
      <button
        type="button"
        className="contact-readiness-dismiss"
        aria-label="Dismiss contact reminder"
        title="Dismiss contact reminder"
        onClick={() => {
          controls.onDismiss();
          window.setTimeout(() => dismissFocusRef.current?.focus(), 0);
        }}
      >
        <X size={18} aria-hidden="true" />
      </button>
    </section>
  );
}
