import { test } from '@playwright/test';
import { devLogin } from './helpers';

test.describe('Form screenshots mobile', () => {
  test('screenshot seller create form mobile', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');

    await devLogin(page, 'user_seller');

    await page.getByRole('button', { name: /seller workspace/i }).click();

    await page.getByRole('button', { name: /create seller offer/i }).click();
    const dialog = page.getByRole('dialog', { name: /create seller offer/i });
    await dialog.waitFor();

    await dialog.screenshot({
      path: 'e2e/screenshots/seller-form-mobile.png',
      animations: 'disabled',
    });
  });

  test('screenshot buyer create form mobile', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');

    await devLogin(page, 'user_seller');

    await page.getByRole('button', { name: /buyer workspace/i }).click();

    await page
      .getByRole('button', { name: /create (?:buyer request|your first request)/i })
      .click();
    const dialog = page.getByRole('dialog', { name: /create buyer request/i });
    await dialog.waitFor();

    await dialog.screenshot({
      path: 'e2e/screenshots/buyer-form-mobile.png',
      animations: 'disabled',
    });
  });

  test('screenshot transporter create form mobile', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');

    await devLogin(page, 'user_seller');

    await page.getByRole('button', { name: /transporter workspace/i }).click();

    await page
      .getByRole('button', { name: /create (?:transport service|your first service)/i })
      .click();
    const dialog = page.getByRole('dialog', { name: /create transport service/i });
    await dialog.waitFor();

    await dialog.screenshot({
      path: 'e2e/screenshots/transporter-form-mobile.png',
      animations: 'disabled',
    });
  });
});
