import { useRef, useState } from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import type { ContactRevealResponse } from '../types';
import ContactDialog from './ContactDialog';

const contact: ContactRevealResponse['data'] = {
  owner: {
    id: 'user_seller',
    display_name: 'Kamala Seller',
    email: 'kamala@example.com',
  },
  contacts: [{ kind: 'phone', label: 'Mobile', value: '0771234567' }],
  revealed_at: '2026-08-14T00:00:00.000Z',
};

function DialogHarness({
  error = null,
  signedIn = false,
}: {
  error?: string | null;
  signedIn?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button ref={triggerRef} type="button" onClick={() => setOpen(true)}>
        Contact seller
      </button>
      {open && (
        <ContactDialog
          authConfig={{ google_enabled: true, dev_auth_enabled: true }}
          contact={signedIn ? contact : null}
          error={error}
          googleHref="/api/auth/google/start?redirect_to=%2F%3Fcontact%3Dsell%253Aoffer_1"
          loading={false}
          onClose={() => setOpen(false)}
          onDevLogin={vi.fn()}
          onRetry={vi.fn()}
          returnFocusRef={triggerRef}
          signedIn={signedIn}
          target={{
            listingId: 'offer_1',
            mode: 'sell',
            title: 'Fresh King Coconuts',
            ownerName: 'Kamala Seller',
          }}
        />
      )}
    </>
  );
}

function FallbackFocusHarness() {
  const [open, setOpen] = useState(false);
  const fallbackRef = useRef<HTMLHeadingElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  return (
    <>
      <h2 ref={fallbackRef} tabIndex={-1}>
        Marketplace results
      </h2>
      {!open && (
        <button ref={triggerRef} type="button" onClick={() => setOpen(true)}>
          Contact seller
        </button>
      )}
      {open && (
        <ContactDialog
          authConfig={{ google_enabled: false, dev_auth_enabled: false }}
          contact={contact}
          error={null}
          fallbackFocusRef={fallbackRef}
          googleHref="/"
          loading={false}
          onClose={() => setOpen(false)}
          onDevLogin={vi.fn()}
          onRetry={vi.fn()}
          returnFocusRef={triggerRef}
          signedIn
          target={{ listingId: 'offer_1', mode: 'sell' }}
        />
      )}
    </>
  );
}

afterEach(() => {
  document.querySelectorAll('#root').forEach((root) => root.remove());
});

describe('ContactDialog', () => {
  test('keeps listing context, exposes the OAuth return path, and manages modal focus', async () => {
    const root = document.createElement('div');
    root.id = 'root';
    document.body.append(root);
    render(<DialogHarness />, { container: root });

    const trigger = screen.getByRole('button', { name: /contact seller/i });
    trigger.focus();
    fireEvent.click(trigger);

    const dialog = screen.getByRole('dialog', { name: /^contact seller$/i });
    const title = within(dialog).getByRole('heading', { name: /^contact seller$/i });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAccessibleDescription(/fresh king coconuts.*kamala seller/i);
    expect(document.getElementById('root')).toHaveAttribute('inert');
    await waitFor(() => expect(title).toHaveFocus());

    const googleLink = within(dialog).getByRole('link', { name: /sign in with google/i });
    expect(googleLink).toHaveAttribute(
      'href',
      '/api/auth/google/start?redirect_to=%2F%3Fcontact%3Dsell%253Aoffer_1'
    );
    expect(googleLink).toHaveClass('google-signin-link-panel');
    expect(googleLink.querySelector('picture')).not.toBeInTheDocument();
    expect(googleLink.querySelector('img')).toHaveAttribute(
      'src',
      '/google-signin/google-signin-pill.png'
    );
    expect(within(dialog).getByRole('button', { name: /developer sign in/i })).toBeVisible();

    const close = within(dialog).getByRole('button', { name: /close contact seller/i });
    const devLogin = within(dialog).getByRole('button', { name: /developer sign in/i });
    devLogin.focus();
    fireEvent.keyDown(devLogin, { key: 'Tab' });
    expect(close).toHaveFocus();
    fireEvent.keyDown(title, { key: 'Escape' });

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(trigger).toHaveFocus();
      expect(document.body.style.overflow).toBe('');
    });
  });

  test('shows direct contact actions after a successful reveal', () => {
    render(<DialogHarness signedIn />);
    fireEvent.click(screen.getByRole('button', { name: /contact seller/i }));

    const dialog = screen.getByRole('dialog', { name: /^contact seller$/i });
    expect(within(dialog).getByRole('status')).toHaveTextContent(/contact details ready/i);
    expect(within(dialog).getByRole('link', { name: /email kamala seller/i })).toBeVisible();
    expect(within(dialog).getByRole('link', { name: /call kamala seller/i })).toBeVisible();
    expect(
      within(dialog).queryByRole('link', { name: /sign in with google/i })
    ).not.toBeInTheDocument();
  });

  test('keeps a signed-out failure visible and retryable in context', () => {
    render(<DialogHarness error="Sign in failed" />);
    fireEvent.click(screen.getByRole('button', { name: /contact seller/i }));

    const dialog = screen.getByRole('dialog', { name: /^contact seller$/i });
    expect(within(dialog).getByRole('alert')).toHaveTextContent(/sign in failed/i);
    expect(within(dialog).getByRole('button', { name: /try again/i })).toBeVisible();
    expect(
      within(dialog).queryByRole('button', { name: /developer sign in/i })
    ).not.toBeInTheDocument();
  });

  test('returns focus to the results fallback when the invoking control no longer exists', async () => {
    render(<FallbackFocusHarness />);
    fireEvent.click(screen.getByRole('button', { name: /contact seller/i }));

    const dialog = screen.getByRole('dialog', { name: /^contact seller$/i });
    fireEvent.click(within(dialog).getByRole('button', { name: /close contact seller/i }));

    await waitFor(() =>
      expect(screen.getByRole('heading', { name: /marketplace results/i })).toHaveFocus()
    );
  });
});
