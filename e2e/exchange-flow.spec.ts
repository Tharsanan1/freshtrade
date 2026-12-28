import { test, expect, type Page } from '@playwright/test';

async function devLogin(page: Page, userId: string) {
  await page.evaluate(async (id) => {
    const res = await fetch('/api/dev/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ user_id: id }),
    });
    if (!res.ok) throw new Error(`dev login failed: ${res.status}`);
  }, userId);
  await page.reload();
}

async function openWorkspace(page: Page, roleTab: 'Sell' | 'Buy' | 'Transport') {
  const workspaceBtn = page.getByRole('button', { name: /^workspace$/i });
  if (await workspaceBtn.isVisible()) {
    await workspaceBtn.click();
  }
  await page
    .getByRole('tablist', { name: /role switcher/i })
    .getByRole('tab', { name: new RegExp(`^${roleTab}$`, 'i') })
    .click();
}

test('desktop Area Price Board shows live district asks/bids and filters listings', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');

  const toggle = page.getByRole('button', { name: /area prices/i });
  await expect(toggle).toBeVisible();
  await toggle.click();

  const board = page.getByTestId('market-price-board');
  await expect(board).toBeVisible();
  await expect(board.getByText('Galle')).toBeVisible();
  await expect(board.getByText('Colombo')).toBeVisible();
  await expect(board.getByText('Jaffna')).toBeVisible();

  await board.getByRole('button', { name: /galle/i }).click();
  await expect(page.getByText(/location:/i)).toBeVisible();
  await expect(page.locator('.marketplace-list-item').first()).toBeVisible();
});

test('full 3-way trade deal lifecycle completes and moves into Past trades', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');

  // 1. Seller proposes 5 King Coconuts from Galle-only offer with Galle->Colombo transport split 50/50
  await devLogin(page, 'user_seller');
  await openWorkspace(page, 'Sell');
  const offerCard = page.locator('.card').filter({ hasText: 'King Coconuts from Galle only' });
  await offerCard.getByRole('button', { name: /view matches/i }).click();

  const matchCard = offerCard.getByTestId('match-card').filter({ hasText: 'Need King Coconuts' });
  await matchCard.locator('.match-disclosure-btn').click();
  await matchCard.getByRole('button', { name: /propose trade deal/i }).click();

  const dialog = page.getByRole('dialog', { name: /propose trade deal/i });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel(/quantity/i).fill('5');
  await dialog.getByLabel(/agreed unit price/i).fill('100');
  await dialog.getByLabel(/transport option/i).selectOption('transport_galle_colombo');
  await dialog.getByLabel(/delivery fee/i).fill('20');
  await dialog.getByRole('button', { name: '50 / 50 Split' }).click();
  await expect(dialog.getByTestId('settlement-preview')).toContainText('Rs. 490');
  await expect(dialog.getByTestId('settlement-preview')).toContainText('Rs. 510');

  await dialog.getByRole('button', { name: /send proposal/i }).click();
  await expect(page.getByTestId('active-deals-section')).toBeVisible();
  await expect(page.getByTestId('active-deals-section')).toContainText('Awaiting Confirmation');

  // 2. Buyer confirms the deal
  await devLogin(page, 'user_buyer');
  await openWorkspace(page, 'Buy');
  const buyerDeals = page.getByTestId('active-deals-section');
  await expect(buyerDeals).toBeVisible();
  await buyerDeals.getByRole('button', { name: /confirm deal/i }).click();

  // 3. Transporter confirms -> confirmed
  await devLogin(page, 'user_transporter');
  await openWorkspace(page, 'Transport');
  const transDeals = page.getByTestId('active-deals-section');
  await expect(transDeals).toBeVisible();
  await transDeals.getByRole('button', { name: /confirm deal/i }).click();
  await expect(transDeals).toContainText('Confirmed · Ready for Pickup');

  // 4. Seller sees 4-digit pickup code and confirms pickup handover
  await devLogin(page, 'user_seller');
  await openWorkspace(page, 'Sell');
  const sellerDeals = page.getByTestId('active-deals-section');
  await expect(sellerDeals.getByLabel('Pickup verification code')).toBeVisible();
  await sellerDeals.getByRole('button', { name: /confirm pickup handover/i }).click();
  await expect(sellerDeals).toContainText('In Transit');

  // 5. Buyer sees 4-digit delivery code and confirms delivery
  await devLogin(page, 'user_buyer');
  await openWorkspace(page, 'Buy');
  const buyerInTransit = page.getByTestId('active-deals-section');
  await expect(buyerInTransit.getByLabel('Delivery verification code')).toBeVisible();
  await buyerInTransit.getByRole('button', { name: /confirm delivery/i }).click();

  // Deal moves to Past trades; active deals section disappears so other E2E tests stay clean!
  await expect(page.getByTestId('active-deals-section')).toHaveCount(0);
  const pastDeals = page.getByTestId('past-deals-section');
  await expect(pastDeals).toBeVisible();
  await pastDeals.locator('summary').click();
  await expect(pastDeals).toContainText('Delivered & Settled');
});
