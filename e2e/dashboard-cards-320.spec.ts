import { test, expect, type Locator, type Page } from '@playwright/test';
import { devLogin } from './helpers';

async function expectMachineReadableDates(parent: Locator) {
  const times = parent.locator('time[datetime]');
  const count = await times.count();
  expect(count).toBeGreaterThan(0);
  const values = await times.evaluateAll((els) => els.map((e) => e.getAttribute('datetime') ?? ''));
  expect(values.every((v) => /^\d{4}-\d{2}-\d{2}$/.test(v))).toBe(true);
}

async function expectCardFitsViewport(card: Locator, viewportWidth: number) {
  const layout = await card.evaluate((element) => {
    const bounds = element.getBoundingClientRect();
    return {
      clientWidth: element.clientWidth,
      scrollWidth: element.scrollWidth,
      left: bounds.left,
      right: bounds.right,
    };
  });
  expect(layout.left).toBeGreaterThanOrEqual(0);
  expect(layout.right).toBeLessThanOrEqual(viewportWidth);
  expect(layout.scrollWidth).toBeLessThanOrEqual(layout.clientWidth);
}

async function enterWorkspace(page: Page, role: 'seller' | 'buyer' | 'transporter') {
  await page
    .getByRole('navigation', { name: /primary navigation/i })
    .getByRole('button', { name: new RegExp(`${role} workspace`, 'i') })
    .click();
  const heading =
    role === 'seller'
      ? /seller dashboard/i
      : role === 'buyer'
        ? /buyer dashboard/i
        : /transporter dashboard/i;
  await expect(page.getByRole('heading', { name: heading })).toBeVisible();
  return page.locator('.workspace-view:not([hidden])');
}

test.describe('Owner dashboard cards at 320px', () => {
  test('seller, buyer, and transporter cards name locations, hide ISO dates, and never overflow', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 568 });

    // ---------- Seller ----------
    await page.goto('/');
    await devLogin(page, 'user_seller');
    const sellerWorkspace = await enterWorkspace(page, 'seller');

    const sellerCard = sellerWorkspace
      .locator('.offer-card-item')
      .filter({ hasText: 'Fresh King Coconuts' });
    await expect(sellerCard.getByText(/From Galle Four Gravets/i)).toBeVisible();
    await expect(sellerCard.getByText(/Delivers to Colombo$/i)).toBeVisible();

    // A pickup-only offer exists in seed data (origin Galle, no delivery).
    const pickupCard = sellerWorkspace
      .locator('.offer-card-item')
      .filter({ hasText: 'King Coconuts from Galle only' });
    await expect(pickupCard.getByText(/Pickup only/i)).toBeVisible();

    // Visible date is humanized, not raw ISO, while dateTime preserves the machine value.
    const sellerDateMeta = sellerCard
      .locator('.meta-item')
      .filter({ has: page.locator('time[datetime]') })
      .first();
    await expect(sellerDateMeta).toBeVisible();
    const sellerDateText = await sellerDateMeta.textContent();
    expect(sellerDateText).not.toMatch(/\d{4}-\d{2}-\d{2}/);
    expect(sellerDateText).toMatch(/\d{1,2}.*[A-Z][a-z]{2}/);
    await expectMachineReadableDates(sellerCard);
    await expectCardFitsViewport(sellerCard, 320);

    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      320
    );

    // ---------- Buyer ----------
    await page.goto('/');
    await devLogin(page, 'user_buyer');
    const buyerWorkspace = await enterWorkspace(page, 'buyer');

    const buyerCard = buyerWorkspace
      .locator('.offer-card-item')
      .filter({ hasText: 'Need King Coconuts' });
    await expect(buyerCard.getByText(/Collects in Colombo$/i)).toBeVisible();
    const buyerDateMeta = buyerCard
      .locator('.meta-item')
      .filter({ has: page.locator('time[datetime]') })
      .first();
    const buyerDateText = await buyerDateMeta.textContent();
    expect(buyerDateText).not.toMatch(/\d{4}-\d{2}-\d{2}/);
    await expectMachineReadableDates(buyerCard);
    await expectCardFitsViewport(buyerCard, 320);

    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      320
    );

    // ---------- Transporter ----------
    await page.goto('/');
    await devLogin(page, 'user_transporter');
    const transportWorkspace = await enterWorkspace(page, 'transporter');

    const transportCard = transportWorkspace
      .locator('.offer-card-item')
      .filter({ hasText: 'Galle to Colombo route' });
    await expect(transportCard).toBeVisible();

    // Named route keeps the visible word "to" as the source of meaning.
    await expect(transportCard.locator('.meta-item').first()).toContainText(
      /Galle Four Gravets\s+to\s+Colombo/i
    );

    // Redundant count blocks are gone; via count is hidden when zero.
    await expect(transportCard.getByText(/^\d+ locations$/i)).toHaveCount(0);
    await expect(transportCard.getByText(/midpoints/i)).toHaveCount(0);
    await expect(transportCard.getByText(/via point/i)).toHaveCount(0);

    // Schedule retains a machine-readable dateTime and directionality is visible.
    await expectMachineReadableDates(transportCard);
    await expect(transportCard.getByText(/one way/i)).toBeVisible();

    // The product name clamps and the card never overflows at 320px.
    const productNameStyle = await transportCard.locator('.product-name').evaluate((element) => {
      const style = window.getComputedStyle(element);
      return { lineClamp: style.webkitLineClamp, overflow: style.overflow };
    });
    expect(productNameStyle).toEqual({ lineClamp: '2', overflow: 'hidden' });
    await expectCardFitsViewport(transportCard, 320);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      320
    );
  });
});
