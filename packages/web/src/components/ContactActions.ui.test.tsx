import { render, screen } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { ContactRevealResponse } from '../types';
import ContactActions from './ContactActions';

const contact: ContactRevealResponse['data'] = {
  owner: {
    id: 'user_seller',
    display_name: 'Kamala Seller',
    email: 'kamala@example.com',
  },
  contacts: [
    { kind: 'phone', label: 'Mobile', value: '077 123 4567' },
    { kind: 'whatsapp', label: 'WhatsApp', value: '+94 77 123 4567' },
    { kind: 'other', label: 'Farm gate', value: 'Ask for Kamala' },
  ],
  revealed_at: '2026-08-14T00:00:00.000Z',
};

describe('ContactActions', () => {
  test('turns revealed details into direct, contextual mobile actions', () => {
    render(<ContactActions contact={contact} />);

    expect(screen.getByRole('heading', { name: /kamala seller/i })).toBeVisible();
    expect(screen.getByRole('link', { name: /email kamala seller/i })).toHaveAttribute(
      'href',
      'mailto:kamala@example.com'
    );
    expect(screen.getByRole('link', { name: /call kamala seller/i })).toHaveAttribute(
      'href',
      'tel:+94771234567'
    );
    expect(screen.getByRole('link', { name: /whatsapp kamala seller/i })).toHaveAttribute(
      'href',
      'https://wa.me/94771234567'
    );
    expect(screen.getByText(/farm gate: ask for kamala/i)).toBeVisible();
  });

  test('does not create unsafe action links from malformed contact values', () => {
    render(
      <ContactActions
        contact={{
          ...contact,
          owner: { ...contact.owner, email: 'not-an-email' },
          contacts: [
            { kind: 'phone', label: 'Mobile', value: 'call me' },
            { kind: 'whatsapp', label: null, value: 'unknown' },
            { kind: 'phone', label: 'Hidden control', value: '077\n1234567' },
          ],
        }}
      />
    );

    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.getByText(/mobile: call me/i)).toBeVisible();
    expect(screen.getByText(/whatsapp: unknown/i)).toBeVisible();
    expect(screen.getByText(/hidden control:/i)).toBeVisible();
  });

  test('rejects URI query injection in an otherwise email-shaped value', () => {
    render(
      <ContactActions
        contact={{
          ...contact,
          owner: {
            ...contact.owner,
            email: 'kamala@example.com?bcc=attacker@example.com',
          },
          contacts: [],
        }}
      />
    );

    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.getByText(/kamala@example\.com\?bcc=attacker@example\.com/i)).toBeVisible();
  });

  test('honestly explains when the owner has not shared any contact method', () => {
    render(
      <ContactActions
        contact={{
          ...contact,
          owner: { ...contact.owner, email: null },
          contacts: [],
        }}
      />
    );

    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.getByText(/has not shared a marketplace contact method yet/i)).toBeVisible();
  });
});
