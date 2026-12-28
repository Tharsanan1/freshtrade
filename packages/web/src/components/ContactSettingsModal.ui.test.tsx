import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import ContactSettingsModal from './ContactSettingsModal';

function jsonResponse(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('ContactSettingsModal', () => {
  test('loads private controls and saves the exact channels the owner approves', async () => {
    const requests: Array<{ method: string; body: unknown }> = [];
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (_input, init) => {
      if (init?.method === 'PUT') {
        const body = JSON.parse(String(init.body));
        requests.push({ method: 'PUT', body });
        return jsonResponse({
          data: {
            account_email: 'seller@example.com',
            email_visible: false,
            phone: null,
            whatsapp: { value: '+94772223344', marketplace_visible: true },
          },
        });
      }
      return jsonResponse({
        data: {
          account_email: 'seller@example.com',
          email_visible: true,
          phone: { value: '+94771234567', marketplace_visible: true },
          whatsapp: null,
        },
      });
    });

    render(<ContactSettingsModal onClose={vi.fn()} />);
    const dialog = screen.getByRole('dialog', { name: /contact settings/i });

    expect(await within(dialog).findByDisplayValue('seller@example.com')).toHaveAttribute(
      'readonly'
    );
    const emailToggle = within(dialog).getByRole('checkbox', {
      name: /show email in marketplace contacts/i,
    });
    const phone = within(dialog).getByRole('textbox', { name: /^phone number/i });
    const phoneToggle = within(dialog).getByRole('checkbox', {
      name: /show phone in marketplace contacts/i,
    });

    expect(emailToggle).toBeChecked();
    expect(phoneToggle).toBeChecked();

    fireEvent.click(emailToggle);
    fireEvent.change(phone, { target: { value: '' } });
    expect(phoneToggle).not.toBeChecked();
    expect(phoneToggle).toBeDisabled();
    expect(within(dialog).getByRole('status')).toHaveTextContent(/people cannot contact you/i);

    const whatsapp = within(dialog).getByRole('textbox', { name: /^whatsapp number/i });
    fireEvent.change(whatsapp, { target: { value: '077 222 3344' } });
    const whatsappToggle = within(dialog).getByRole('checkbox', {
      name: /show whatsapp in marketplace contacts/i,
    });
    fireEvent.click(whatsappToggle);
    fireEvent.click(within(dialog).getByRole('button', { name: /save settings/i }));

    await waitFor(() => {
      expect(requests).toEqual([
        {
          method: 'PUT',
          body: {
            email_visible: false,
            phone: null,
            whatsapp: { value: '077 222 3344', marketplace_visible: true },
          },
        },
      ]);
    });
    expect(within(dialog).getByRole('status')).toHaveTextContent(/contact settings saved/i);
    expect(whatsapp).toHaveValue('+94772223344');
  });

  test('places server validation beside the affected field and keeps the form editable', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (_input, init) => {
      if (init?.method === 'PUT') {
        return jsonResponse(
          {
            error: {
              code: 'VALIDATION_ERROR',
              message: 'Some fields need attention.',
              fields: { 'phone.value': 'Enter a valid Sri Lankan phone number.' },
            },
          },
          400
        );
      }
      return jsonResponse({
        data: {
          account_email: 'seller@example.com',
          email_visible: false,
          phone: null,
          whatsapp: null,
        },
      });
    });

    render(<ContactSettingsModal onClose={vi.fn()} />);
    const dialog = screen.getByRole('dialog', { name: /contact settings/i });
    const phone = await within(dialog).findByRole('textbox', { name: /^phone number/i });
    fireEvent.change(phone, { target: { value: 'call me' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /save settings/i }));

    expect(await within(dialog).findByText(/enter a valid sri lankan phone number/i)).toBeVisible();
    expect(phone).toHaveAttribute('aria-invalid', 'true');
    expect(phone).toHaveFocus();
    expect(within(dialog).getByRole('button', { name: /save settings/i })).toBeEnabled();
  });
});
