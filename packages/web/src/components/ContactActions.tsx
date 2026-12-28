import { ArrowUpRight, Mail, MessageCircle, Phone } from 'lucide-react';
import type { ContactMethod, ContactRevealResponse } from '../types';

type Props = {
  contact: ContactRevealResponse['data'];
};

function hasControlCharacters(value: string): boolean {
  return Array.from(value).some((character) => {
    const code = character.charCodeAt(0);
    return code <= 31 || code === 127;
  });
}

function validEmail(value: string | null): string | null {
  if (!value) return null;
  const email = value.trim();
  if (hasControlCharacters(email) || /[?#%]/.test(email)) return null;
  return /^[A-Za-z0-9.!'$*+/=_~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)+$/.test(
    email
  )
    ? email
    : null;
}

function sriLankanPhone(value: string): string | null {
  if (hasControlCharacters(value)) return null;
  const compact = value.trim().replace(/[\s()-]/g, '');
  if (!/^\+?\d+$/.test(compact)) return null;

  const digits = compact.replace(/^\+/, '');
  if (/^0\d{9}$/.test(digits)) return `94${digits.slice(1)}`;
  if (/^94\d{9}$/.test(digits)) return digits;
  return null;
}

function ContactMethodRow({ method, ownerName }: { method: ContactMethod; ownerName: string }) {
  const label = method.label?.trim() || method.kind;

  if (method.kind === 'phone') {
    const phone = sriLankanPhone(method.value);
    if (phone) {
      return (
        <a
          className="contact-action contact-action-phone"
          href={`tel:+${phone}`}
          aria-label={`Call ${ownerName}`}
        >
          <span className="contact-action-icon" aria-hidden="true">
            <Phone size={18} />
          </span>
          <span className="contact-action-copy">
            <strong>{label}</strong>
            <small>{method.value}</small>
          </span>
          <ArrowUpRight className="contact-action-arrow" size={16} aria-hidden="true" />
        </a>
      );
    }
  }

  if (method.kind === 'whatsapp') {
    const phone = sriLankanPhone(method.value);
    if (phone) {
      return (
        <a
          className="contact-action contact-action-whatsapp"
          href={`https://wa.me/${phone}`}
          target="_blank"
          rel="noreferrer"
          aria-label={`WhatsApp ${ownerName}`}
        >
          <span className="contact-action-icon" aria-hidden="true">
            <MessageCircle size={18} />
          </span>
          <span className="contact-action-copy">
            <strong>{label}</strong>
            <small>{method.value}</small>
          </span>
          <ArrowUpRight className="contact-action-arrow" size={16} aria-hidden="true" />
        </a>
      );
    }
  }

  if (method.kind === 'email') {
    const email = validEmail(method.value);
    if (email) {
      return (
        <a
          className="contact-action contact-action-email"
          href={`mailto:${email}`}
          aria-label={`Email ${ownerName}`}
        >
          <span className="contact-action-icon" aria-hidden="true">
            <Mail size={18} />
          </span>
          <span className="contact-action-copy">
            <strong>{label}</strong>
            <small>{method.value}</small>
          </span>
          <ArrowUpRight className="contact-action-arrow" size={16} aria-hidden="true" />
        </a>
      );
    }
  }

  return <p className="contact-detail-plain">{`${label}: ${method.value}`}</p>;
}

export default function ContactActions({ contact }: Props) {
  const ownerName = contact.owner.display_name;
  const email = validEmail(contact.owner.email);

  return (
    <div className="contact-actions-content">
      <h3 className="contact-owner-name" tabIndex={-1}>
        {ownerName}
      </h3>
      <div className="contact-actions-list">
        {email ? (
          <a
            className="contact-action contact-action-email"
            href={`mailto:${email}`}
            aria-label={`Email ${ownerName}`}
          >
            <span className="contact-action-icon" aria-hidden="true">
              <Mail size={18} />
            </span>
            <span className="contact-action-copy">
              <strong>Email</strong>
              <small>{contact.owner.email}</small>
            </span>
            <ArrowUpRight className="contact-action-arrow" size={16} aria-hidden="true" />
          </a>
        ) : contact.owner.email ? (
          <p className="contact-detail-plain">{`Email: ${contact.owner.email}`}</p>
        ) : null}
        {contact.contacts.map((method, index) => (
          <ContactMethodRow
            key={`${method.kind}-${method.label ?? ''}-${index}`}
            method={method}
            ownerName={ownerName}
          />
        ))}
      </div>
      {!contact.owner.email && contact.contacts.length === 0 && (
        <p className="contact-detail-plain">
          This person has not shared a marketplace contact method yet.
        </p>
      )}
    </div>
  );
}
