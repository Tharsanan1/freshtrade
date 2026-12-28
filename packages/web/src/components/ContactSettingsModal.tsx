import { useEffect, useRef, useState, type FormEvent, type RefObject } from 'react';
import { AlertCircle, LoaderCircle, LockKeyhole, RefreshCw } from 'lucide-react';
import { ApiClientError, getContactSettings, updateContactSettings } from '../api';
import { hasMarketplaceContact } from '../contact-visibility';
import type { ContactChannelSettings, ContactSettings, ContactSettingsUpdate } from '../types';
import FormModal from './FormModal';

type Props = {
  onClose: () => void;
  onSaved?: (settings: ContactSettings) => void;
  returnFocusRef?: RefObject<HTMLElement | null>;
};

type ChannelKind = 'phone' | 'whatsapp';

function channelFromValue(
  value: string,
  current: ContactChannelSettings | null
): ContactChannelSettings | null {
  return value ? { value, marketplace_visible: current?.marketplace_visible ?? false } : null;
}

export default function ContactSettingsModal({ onClose, onSaved, returnFocusRef }: Props) {
  const [settings, setSettings] = useState<ContactSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const phoneRef = useRef<HTMLInputElement>(null);
  const whatsappRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(null);
    getContactSettings()
      .then((response) => {
        if (active) setSettings(response.data);
      })
      .catch((error: unknown) => {
        if (active) {
          setLoadError(error instanceof Error ? error.message : 'Could not load contact settings.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reloadKey]);

  function updateChannel(kind: ChannelKind, value: string) {
    setSaved(false);
    setFieldErrors((current) => {
      const next = { ...current };
      delete next[`${kind}.value`];
      return next;
    });
    setSettings((current) =>
      current ? { ...current, [kind]: channelFromValue(value, current[kind]) } : current
    );
  }

  function updateChannelVisibility(kind: ChannelKind, marketplaceVisible: boolean) {
    setSaved(false);
    setSettings((current) => {
      if (!current?.[kind]) return current;
      return {
        ...current,
        [kind]: { ...current[kind], marketplace_visible: marketplaceVisible },
      };
    });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!settings || saving) return;

    const body: ContactSettingsUpdate = {
      email_visible: settings.email_visible,
      phone: settings.phone,
      whatsapp: settings.whatsapp,
    };
    setSaving(true);
    setSaved(false);
    setSaveError(null);
    setFieldErrors({});

    try {
      const response = await updateContactSettings(body);
      setSettings(response.data);
      onSaved?.(response.data);
      setSaved(true);
    } catch (error) {
      if (error instanceof ApiClientError) {
        const fields = error.body.error.fields ?? {};
        setFieldErrors(fields);
        setSaveError(error.body.error.message);
        window.setTimeout(() => {
          if (fields['phone.value']) phoneRef.current?.focus();
          else if (fields['whatsapp.value']) whatsappRef.current?.focus();
        }, 0);
      } else {
        setSaveError(error instanceof Error ? error.message : 'Could not save contact settings.');
      }
    } finally {
      setSaving(false);
    }
  }

  const hasVisibleContact = settings ? hasMarketplaceContact(settings) : false;

  return (
    <FormModal
      title="Contact settings"
      onClose={onClose}
      onSubmit={handleSubmit}
      panelClassName="contact-settings-panel"
      returnFocusRef={returnFocusRef}
      secondaryLabel="Close"
      submitLabel="Save settings"
      submitDisabled={loading || !settings || Boolean(loadError)}
      submitting={saving}
      submittingLabel="Saving..."
    >
      {loading ? (
        <div className="contact-settings-loading" role="status">
          <LoaderCircle className="spin" size={20} aria-hidden="true" />
          Loading contact settings...
        </div>
      ) : loadError ? (
        <div className="contact-settings-load-error" role="alert">
          <AlertCircle size={20} aria-hidden="true" />
          <div>
            <p>{loadError}</p>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setReloadKey((value) => value + 1)}
            >
              <RefreshCw size={16} aria-hidden="true" />
              Try again
            </button>
          </div>
        </div>
      ) : settings ? (
        <>
          <div className="contact-settings-intro">
            <LockKeyhole size={20} aria-hidden="true" />
            <p>
              Only signed-in people who open one of your active listings can see the details you
              enable here.
            </p>
          </div>

          {saveError && (
            <div className="form-error" role="alert">
              {saveError}
            </div>
          )}
          {saved && (
            <p className="contact-settings-success" role="status">
              Contact settings saved.
            </p>
          )}

          <section className="contact-settings-section" aria-labelledby="contact-email-heading">
            <h3 id="contact-email-heading">Email</h3>
            <div className="form-group">
              <label htmlFor="contact-account-email">Account email</label>
              <input
                id="contact-account-email"
                className="input-readonly"
                type="email"
                value={settings.account_email}
                readOnly
              />
              <p className="contact-settings-help">Your Google account provides this address.</p>
            </div>
            <VisibilityToggle
              checked={settings.email_visible}
              label="Show email in marketplace contacts"
              onChange={(checked) => {
                setSaved(false);
                setSettings({ ...settings, email_visible: checked });
              }}
            />
          </section>

          <ContactChannelSection
            kind="phone"
            title="Phone"
            inputLabel="Phone number"
            value={settings.phone}
            inputRef={phoneRef}
            error={fieldErrors['phone.value']}
            onValueChange={(value) => updateChannel('phone', value)}
            onVisibilityChange={(checked) => updateChannelVisibility('phone', checked)}
          />

          <ContactChannelSection
            kind="whatsapp"
            title="WhatsApp"
            inputLabel="WhatsApp number"
            value={settings.whatsapp}
            inputRef={whatsappRef}
            error={fieldErrors['whatsapp.value']}
            onValueChange={(value) => updateChannel('whatsapp', value)}
            onVisibilityChange={(checked) => updateChannelVisibility('whatsapp', checked)}
          />

          {!hasVisibleContact && (
            <p className="contact-settings-warning" role="status">
              People cannot contact you through your marketplace listings until you enable at least
              one method.
            </p>
          )}
        </>
      ) : null}
    </FormModal>
  );
}

type ChannelSectionProps = {
  kind: ChannelKind;
  title: string;
  inputLabel: string;
  value: ContactChannelSettings | null;
  inputRef: RefObject<HTMLInputElement>;
  error?: string;
  onValueChange: (value: string) => void;
  onVisibilityChange: (checked: boolean) => void;
};

function ContactChannelSection({
  kind,
  title,
  inputLabel,
  value,
  inputRef,
  error,
  onValueChange,
  onVisibilityChange,
}: ChannelSectionProps) {
  const errorId = `${kind}-contact-error`;
  const helpId = `${kind}-contact-help`;
  return (
    <section className="contact-settings-section" aria-labelledby={`${kind}-contact-heading`}>
      <h3 id={`${kind}-contact-heading`}>{title}</h3>
      <div className="form-group">
        <label htmlFor={`${kind}-contact-value`}>{inputLabel}</label>
        <input
          ref={inputRef}
          id={`${kind}-contact-value`}
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          placeholder="077 123 4567"
          value={value?.value ?? ''}
          aria-describedby={`${helpId}${error ? ` ${errorId}` : ''}`}
          aria-invalid={error ? 'true' : undefined}
          onChange={(event) => onValueChange(event.target.value)}
        />
        <p id={helpId} className="contact-settings-help">
          Use a Sri Lankan number, for example 077 123 4567.
        </p>
        {error && (
          <p id={errorId} className="field-error">
            {error}
          </p>
        )}
      </div>
      <VisibilityToggle
        checked={value?.marketplace_visible ?? false}
        disabled={!value?.value}
        label={`Show ${title.toLowerCase()} in marketplace contacts`}
        onChange={onVisibilityChange}
      />
    </section>
  );
}

function VisibilityToggle({
  checked,
  disabled = false,
  label,
  onChange,
}: {
  checked: boolean;
  disabled?: boolean;
  label: string;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className={`contact-settings-toggle-row ${disabled ? 'disabled' : ''}`}>
      <span>{label}</span>
      <span className="contact-settings-toggle-control">
        <input
          type="checkbox"
          checked={checked}
          disabled={disabled}
          onChange={(event) => onChange(event.target.checked)}
        />
        <span className="contact-settings-toggle-track" aria-hidden="true">
          <span />
        </span>
      </span>
    </label>
  );
}
