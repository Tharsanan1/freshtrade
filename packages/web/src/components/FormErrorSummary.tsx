import { useEffect, useId, useMemo, useRef, type MouseEvent } from 'react';
import { CircleAlert } from 'lucide-react';

export type FormErrorTarget = {
  field: string;
  targetId?: string;
};

type Props = {
  errors: Record<string, string>;
  focusKey: number;
  targets: readonly FormErrorTarget[];
};

type ErrorEntry = {
  field: string;
  message: string;
  targetId?: string;
};

export default function FormErrorSummary({ errors, focusKey, targets }: Props) {
  const summaryRef = useRef<HTMLElement>(null);
  const headingId = `${useId()}-error-summary-title`;

  const entries = useMemo<ErrorEntry[]>(() => {
    const ordered: ErrorEntry[] = [];
    const handled = new Set<string>();

    for (const target of targets) {
      const message = errors[target.field];
      if (!message) continue;
      ordered.push({ ...target, message });
      handled.add(target.field);
    }

    for (const [field, message] of Object.entries(errors)) {
      if (!message || handled.has(field)) continue;
      ordered.push({ field, message });
    }

    return ordered;
  }, [errors, targets]);

  useEffect(() => {
    if (focusKey > 0 && entries.length > 0) summaryRef.current?.focus();
  }, [entries.length, focusKey]);

  if (entries.length === 0) return null;

  function focusTarget(event: MouseEvent<HTMLAnchorElement>, targetId: string) {
    const target = document.getElementById(targetId);
    if (!target) return;

    event.preventDefault();
    target.focus({ preventScroll: true });
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    target.scrollIntoView?.({
      behavior: reducedMotion ? 'auto' : 'smooth',
      block: 'center',
      inline: 'nearest',
    });
  }

  return (
    <section
      ref={summaryRef}
      className="form-error-summary"
      role="alert"
      aria-labelledby={headingId}
      tabIndex={-1}
    >
      <div className="form-error-summary-heading">
        <CircleAlert size={18} aria-hidden="true" />
        <h3 id={headingId}>There is a problem</h3>
      </div>
      <ul>
        {entries.map(({ field, message, targetId }) => (
          <li key={field}>
            {targetId ? (
              <a href={`#${targetId}`} onClick={(event) => focusTarget(event, targetId)}>
                {message}
              </a>
            ) : (
              message
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
