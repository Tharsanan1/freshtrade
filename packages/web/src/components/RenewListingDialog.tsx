import { useMemo, useState, type FormEvent, type RefObject } from 'react';
import { ApiClientError } from '../api';
import { addIsoCalendarDays, getColomboDate } from '../listing-status';
import FormErrorSummary, { type FormErrorTarget } from './FormErrorSummary';
import FormModal from './FormModal';

type RenewalKind = 'offer' | 'request' | 'service';

type Props = {
  kind: RenewalKind;
  onClose: () => void;
  onRenew: (dates: { from: string; to: string }) => Promise<void>;
  returnFocusRef?: RefObject<HTMLElement | null>;
  fallbackFocusRef?: RefObject<HTMLElement | null>;
};

const CONFIG = {
  offer: {
    title: 'Renew offer',
    startLabel: 'Available from',
    endLabel: 'Available to',
    startField: 'available_from',
    endField: 'available_to',
  },
  request: {
    title: 'Renew request',
    startLabel: 'Needed from',
    endLabel: 'Needed to',
    startField: 'needed_from',
    endField: 'needed_to',
  },
  service: {
    title: 'Renew service',
    startLabel: 'Active from',
    endLabel: 'Active to',
    startField: 'active_from',
    endField: 'active_to',
  },
} as const;

export default function RenewListingDialog({
  kind,
  onClose,
  onRenew,
  returnFocusRef,
  fallbackFocusRef,
}: Props) {
  const config = CONFIG[kind];
  const defaults = useMemo(() => {
    const today = getColomboDate();
    return { today, from: today, to: addIsoCalendarDays(today, 30) };
  }, []);
  const [from, setFrom] = useState(defaults.from);
  const [to, setTo] = useState(defaults.to);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [validationAttempt, setValidationAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const fromId = `renew-${kind}-from`;
  const toId = `renew-${kind}-to`;
  const errorTargets: readonly FormErrorTarget[] = [
    { field: 'general' },
    { field: config.startField, targetId: fromId },
    { field: config.endField, targetId: toId },
  ];

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextErrors: Record<string, string> = {};
    if (!from) nextErrors[config.startField] = 'Start date is required.';
    else if (from < defaults.today)
      nextErrors[config.startField] = 'Start date must be today or later.';
    if (!to) nextErrors[config.endField] = 'End date is required.';
    else if (from && to < from)
      nextErrors[config.endField] = 'End date must be on or after start date.';

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      setValidationAttempt((attempt) => attempt + 1);
      return;
    }

    setErrors({});
    setSaving(true);
    try {
      await onRenew({ from, to });
      onClose();
    } catch (error) {
      if (error instanceof ApiClientError && error.status === 409) {
        setErrors({
          general: 'This listing changed and could not be renewed. Close this window or try again.',
        });
      } else if (error instanceof ApiClientError && error.body.error?.fields) {
        setErrors(error.body.error.fields);
      } else {
        setErrors({
          general: error instanceof Error ? error.message : 'Renewal failed. Try again.',
        });
      }
      setValidationAttempt((attempt) => attempt + 1);
    } finally {
      setSaving(false);
    }
  }

  return (
    <FormModal
      title={config.title}
      panelClassName="renew-listing-modal"
      isDirty={from !== defaults.from || to !== defaults.to}
      discardDescription="Your new listing dates have not been saved. Leave without renewing?"
      onClose={onClose}
      onSubmit={handleSubmit}
      submitLabel={config.title}
      submitting={saving}
      submittingLabel="Renewing..."
      returnFocusRef={returnFocusRef}
      fallbackFocusRef={fallbackFocusRef}
    >
      <FormErrorSummary errors={errors} focusKey={validationAttempt} targets={errorTargets} />
      <div className="renew-listing-dates form-row-2">
        <div className="form-group">
          <label htmlFor={fromId}>{config.startLabel}</label>
          <input
            id={fromId}
            type="date"
            min={defaults.today}
            value={from}
            onChange={(event) => setFrom(event.target.value)}
            aria-invalid={!!errors[config.startField]}
            aria-describedby={errors[config.startField] ? `${fromId}-error` : undefined}
          />
          {errors[config.startField] && (
            <span id={`${fromId}-error`} className="field-error">
              {errors[config.startField]}
            </span>
          )}
        </div>
        <div className="form-group">
          <label htmlFor={toId}>{config.endLabel}</label>
          <input
            id={toId}
            type="date"
            min={from > defaults.today ? from : defaults.today}
            value={to}
            onChange={(event) => setTo(event.target.value)}
            aria-invalid={!!errors[config.endField]}
            aria-describedby={errors[config.endField] ? `${toId}-error` : undefined}
          />
          {errors[config.endField] && (
            <span id={`${toId}-error`} className="field-error">
              {errors[config.endField]}
            </span>
          )}
        </div>
      </div>
    </FormModal>
  );
}
