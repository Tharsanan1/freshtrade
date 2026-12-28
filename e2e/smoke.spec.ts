import { test, expect } from '@playwright/test';
import { devLogin } from './helpers';

test('homepage has title and marketplace CTAs', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('h1')).toHaveText('FreshTrade');
  await expect(page.getByRole('button', { name: /start selling/i })).toBeVisible();
  await expect(page.getByRole('button', { name: /post a request/i })).toBeVisible();
  await expect(page.getByRole('button', { name: /offer transport/i })).toBeVisible();
});

test('mobile local sign-in is a single-row 44px control', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/');

  const header = page.locator('.app-header-nav');
  const signIn = header.getByRole('button', { name: /developer sign in/i });
  await expect(signIn).toBeVisible();

  const [headerBox, signInBox, textDisplay, scrollWidth] = await Promise.all([
    header.boundingBox(),
    signIn.boundingBox(),
    signIn.locator('span').evaluate((span) => getComputedStyle(span).display),
    page.evaluate(() => document.documentElement.scrollWidth),
  ]);

  expect(headerBox).not.toBeNull();
  expect(signInBox).not.toBeNull();
  expect(headerBox!.height).toBeLessThanOrEqual(61);
  expect(signInBox!.width).toBe(44);
  expect(signInBox!.height).toBe(44);
  expect(textDisplay).toBe('none');
  expect(scrollWidth).toBeLessThanOrEqual(320);
});

test('mobile production sign-in stays compact, branded, and touch-friendly', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.route('**/api/auth/config', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ data: { google_enabled: true, dev_auth_enabled: false } }),
    });
  });

  await page.goto('/');

  const header = page.locator('.app-header-nav');
  const brand = header.getByRole('heading', { name: 'FreshTrade' });
  const signIn = header.getByRole('link', { name: /sign in with google/i });
  const compactAsset = signIn.locator('source[srcset*="google-signin-icon.png"]');
  await expect(brand).toBeVisible();
  await expect(signIn).toBeVisible();
  await expect(compactAsset).toHaveCount(1);

  const layout = await page.evaluate(() => {
    const header = document.querySelector<HTMLElement>('.app-header-nav');
    const nav = document.querySelector<HTMLElement>('.nav-container');
    const brand = document.querySelector<HTMLElement>('.logo-section');
    const signIn = document.querySelector<HTMLElement>('.google-signin-link-header');
    const asset = signIn?.querySelector<HTMLImageElement>('img');
    const box = (element?: HTMLElement | null) => {
      if (!element) return null;
      const rect = element.getBoundingClientRect();
      return {
        left: rect.left,
        right: rect.right,
        top: rect.top,
        bottom: rect.bottom,
        width: rect.width,
        height: rect.height,
        scrollWidth: element.scrollWidth,
        clientWidth: element.clientWidth,
      };
    };

    return {
      header: box(header),
      nav: box(nav),
      brand: box(brand),
      signIn: box(signIn),
      asset: box(asset),
      pageScrollWidth: document.documentElement.scrollWidth,
    };
  });

  expect(layout.header).not.toBeNull();
  expect(layout.nav).not.toBeNull();
  expect(layout.brand).not.toBeNull();
  expect(layout.signIn).not.toBeNull();
  expect(layout.asset).not.toBeNull();
  expect(layout.header!.height).toBeLessThanOrEqual(61);
  expect(layout.signIn!.width).toBeGreaterThanOrEqual(44);
  expect(layout.signIn!.height).toBeGreaterThanOrEqual(44);
  expect(layout.signIn!.right).toBeLessThanOrEqual(320);
  expect(layout.brand!.right).toBeLessThanOrEqual(layout.signIn!.left);
  expect(layout.signIn!.scrollWidth).toBeLessThanOrEqual(layout.signIn!.clientWidth);
  expect(layout.asset!.width).toBe(40);
  expect(layout.asset!.height).toBe(40);
  expect(layout.pageScrollWidth).toBeLessThanOrEqual(320);
});

test('signed-out creation handoff fits above mobile navigation and preserves desktop hierarchy', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.route('**/api/auth/config', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ data: { google_enabled: true, dev_auth_enabled: true } }),
    });
  });

  await page.goto('/');
  const navigation = page.getByRole('navigation', { name: /primary navigation/i });
  await navigation.getByRole('button', { name: /seller workspace/i }).click();

  const authPanel = page.locator('.auth-required-panel');
  const authCard = authPanel.locator('.auth-card');
  const title = authPanel.getByRole('heading', { name: /sign in to start selling/i });
  const icon = authPanel.locator('.auth-card-icon');
  const loginActions = authPanel.locator('.auth-quick-login');
  const googleSignIn = authPanel.getByRole('link', { name: /sign in with google/i });
  const developerSignIn = authPanel.getByRole('button', { name: /developer sign in/i });

  await expect(title).toBeVisible();
  await expect(title).toBeFocused();

  const mobileLayout = await page.evaluate(() => {
    const box = (selector: string) => {
      const element = document.querySelector<HTMLElement>(selector);
      if (!element) return null;
      const rect = element.getBoundingClientRect();
      return {
        top: rect.top,
        right: rect.right,
        bottom: rect.bottom,
        left: rect.left,
        width: rect.width,
        height: rect.height,
      };
    };
    const style = (selector: string) => {
      const element = document.querySelector<HTMLElement>(selector);
      if (!element) return null;
      const computed = getComputedStyle(element);
      return {
        backgroundColor: computed.backgroundColor,
        borderTopWidth: computed.borderTopWidth,
        boxShadow: computed.boxShadow,
        display: computed.display,
        lineHeight: Number.parseFloat(computed.lineHeight),
      };
    };

    return {
      header: box('.app-header-nav'),
      card: box('.auth-card'),
      title: box('.auth-title'),
      navigation: box('.mobile-primary-nav'),
      cardStyle: style('.auth-card'),
      titleStyle: style('.auth-title'),
      iconStyle: style('.auth-card-icon'),
      loginStyle: style('.auth-quick-login'),
      footerDisplay: getComputedStyle(document.querySelector<HTMLElement>('.app-footer-bar')!)
        .display,
      scrollHeight: document.documentElement.scrollHeight,
      scrollWidth: document.documentElement.scrollWidth,
    };
  });

  expect(mobileLayout.header).not.toBeNull();
  expect(mobileLayout.card).not.toBeNull();
  expect(mobileLayout.title).not.toBeNull();
  expect(mobileLayout.navigation).not.toBeNull();
  expect(mobileLayout.cardStyle).not.toBeNull();
  expect(mobileLayout.titleStyle).not.toBeNull();
  expect(mobileLayout.iconStyle).not.toBeNull();
  expect(mobileLayout.loginStyle).not.toBeNull();
  expect(mobileLayout.card!.top).toBeGreaterThanOrEqual(mobileLayout.header!.bottom);
  expect(mobileLayout.card!.bottom).toBeLessThanOrEqual(mobileLayout.navigation!.top - 8);
  expect(mobileLayout.title!.height).toBeLessThanOrEqual(
    mobileLayout.titleStyle!.lineHeight * 2 + 1
  );
  expect(mobileLayout.cardStyle).toMatchObject({
    backgroundColor: 'rgba(0, 0, 0, 0)',
    borderTopWidth: '0px',
    boxShadow: 'none',
  });
  expect(mobileLayout.iconStyle!.display).toBe('none');
  expect(mobileLayout.loginStyle).toMatchObject({
    backgroundColor: 'rgba(0, 0, 0, 0)',
    borderTopWidth: '0px',
  });
  expect(mobileLayout.footerDisplay).toBe('none');
  expect(mobileLayout.scrollHeight).toBeLessThanOrEqual(568);
  expect(mobileLayout.scrollWidth).toBeLessThanOrEqual(320);

  await googleSignIn.hover();
  await page.mouse.down();
  const pressedGoogleSignInBox = await googleSignIn.boundingBox();
  await page.mouse.move(0, 0);
  await page.mouse.up();
  expect(pressedGoogleSignInBox).not.toBeNull();
  expect(pressedGoogleSignInBox!.width).toBeGreaterThanOrEqual(44);
  expect(pressedGoogleSignInBox!.height).toBeGreaterThanOrEqual(44);

  await developerSignIn.hover();
  await page.mouse.down();
  const pressedSignInBox = await developerSignIn.boundingBox();
  await page.mouse.move(0, 0);
  await page.mouse.up();
  expect(pressedSignInBox).not.toBeNull();
  expect(pressedSignInBox!.width).toBeGreaterThanOrEqual(44);
  expect(pressedSignInBox!.height).toBeGreaterThanOrEqual(44);

  await page.setViewportSize({ width: 1024, height: 768 });
  await expect(icon).toBeVisible();
  const [desktopStyles, desktopCardBox] = await Promise.all([
    Promise.all([
      authCard.evaluate((element) => {
        const style = getComputedStyle(element);
        return {
          backgroundColor: style.backgroundColor,
          borderTopWidth: style.borderTopWidth,
          boxShadow: style.boxShadow,
        };
      }),
      loginActions.evaluate((element) => {
        const style = getComputedStyle(element);
        return {
          backgroundColor: style.backgroundColor,
          borderTopWidth: style.borderTopWidth,
        };
      }),
    ]),
    authCard.boundingBox(),
  ]);
  expect(desktopCardBox).not.toBeNull();
  expect(desktopCardBox!.x + desktopCardBox!.width / 2).toBeCloseTo(1024 / 2, 0);
  expect(desktopStyles[0].backgroundColor).not.toBe('rgba(0, 0, 0, 0)');
  expect(desktopStyles[0].borderTopWidth).toBe('1px');
  expect(desktopStyles[0].boxShadow).not.toBe('none');
  expect(desktopStyles[1]).toEqual({
    backgroundColor: 'rgba(0, 0, 0, 0)',
    borderTopWidth: '0px',
  });
});

test('marketplace creation intent survives sign-in and opens the requested form once', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: /start selling/i }).click();

  const authPanel = page.locator('.auth-required-panel');
  await expect(authPanel.getByRole('heading', { name: /sign in to start selling/i })).toBeVisible();
  await authPanel.getByRole('button', { name: /developer sign in/i }).click();

  const createDialog = page.getByRole('dialog', { name: /create seller offer/i });
  await expect(createDialog).toBeVisible();
  await createDialog.getByRole('button', { name: /close create seller offer/i }).click();
  await expect(createDialog).toBeHidden();

  await page.getByRole('button', { name: /^marketplace$/i }).click();
  await page.getByRole('button', { name: /^workspace$/i }).click();
  await expect(page.getByRole('heading', { name: /seller dashboard/i })).toBeVisible();
  await expect(createDialog).toBeHidden();
});

test('mobile changed listing forms protect entered work and keep discard actions reachable', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/');
  await devLogin(page, 'user_seller');
  await page.getByRole('button', { name: /seller workspace/i }).click();

  const createButton = page.getByRole('button', { name: /create seller offer/i });
  await createButton.click();
  const formDialog = page.getByRole('dialog', { name: /create seller offer/i });
  const notes = formDialog.getByRole('textbox', { name: /notes \/ pick-up instructions/i });
  await notes.fill('Packed in reusable crates');
  await notes.focus();
  await formDialog.getByRole('button', { name: /^cancel$/i }).click();

  const warning = page.getByRole('alertdialog', { name: /unsaved changes/i });
  const keepEditing = warning.getByRole('button', { name: /keep editing/i });
  const discard = warning.getByRole('button', { name: /discard changes/i });
  await expect(warning).toBeVisible();
  await expect(warning).toContainText('You entered data for this offer. Leave without saving?');
  await expect(keepEditing).toBeFocused();

  const actionBoxes = await warning
    .getByRole('button')
    .evaluateAll((buttons) => buttons.map((button) => button.getBoundingClientRect()));
  expect(actionBoxes.every((box) => box.height >= 44 && box.bottom <= 568)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);

  await keepEditing.click();
  await expect(warning).toBeHidden();
  await expect(notes).toBeFocused();
  await expect(notes).toHaveValue('Packed in reusable crates');

  await formDialog.getByRole('button', { name: /^cancel$/i }).click();
  await discard.click();
  await expect(formDialog).toBeHidden();
  await expect(createButton).toBeFocused();
});

test('mobile seller can renew an expired offer without hidden actions or page overflow', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  let renewBody: Record<string, string> | null = null;
  let matchRequests = 0;
  const offer = {
    id: 'offer_mobile_expired',
    seller_user_id: 'user_seller',
    product_id: 'prod_coconut',
    title: 'Expired mobile coconuts',
    quantity_available: 100,
    quantity_unit: 'piece',
    min_price_lkr_cents: 1000,
    available_from: '2000-01-01',
    available_to: '2000-01-31',
    origin_ds_id: 'ds_galle4gravets',
    delivery_ds_ids: ['ds_colombo'],
    notes: null,
    status: 'published',
    created_at: '2000-01-01T00:00:00.000Z',
    updated_at: '2000-01-01T00:00:00.000Z',
    published_at: '2000-01-01T00:00:00.000Z',
  };

  await page.route(/\/api\/seller\/offers(?:[/?].*)?$/, async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path.endsWith('/matches')) {
      matchRequests += 1;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ data: [], meta: {} }),
      });
      return;
    }
    if (path === '/api/seller/offers/offer_mobile_expired/renew') {
      renewBody = request.postDataJSON() as Record<string, string>;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ data: { ...offer, ...renewBody, status: 'published' } }),
      });
      return;
    }
    if (path === '/api/seller/offers' && request.method() === 'GET') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ data: [offer], meta: {} }),
      });
      return;
    }
    await route.fallback();
  });

  await page.goto('/');
  await devLogin(page, 'user_seller');
  await page.getByRole('button', { name: /seller workspace/i }).click();

  const card = page.locator('.offer-card-item').filter({ hasText: offer.title });
  await expect(card.getByText('Expired', { exact: true })).toBeVisible();
  await expect(card.getByRole('button', { name: /^pause$/i })).toHaveCount(0);
  await expect(card.getByRole('button', { name: /view matches/i })).toHaveCount(0);
  expect(matchRequests).toBe(0);

  const renew = card.getByRole('button', { name: /^renew offer$/i });
  await renew.click();
  const dialog = page.getByRole('dialog', { name: /^renew offer$/i });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('heading', { name: /^renew offer$/i })).toBeFocused();

  const dates = dialog.locator('input[type="date"]');
  await expect(dates).toHaveCount(2);
  const values = await dates.evaluateAll((inputs) =>
    inputs.map((input) => ({
      min: (input as HTMLInputElement).min,
      value: (input as HTMLInputElement).value,
    }))
  );
  expect(values[0].value).toBe(values[0].min);
  expect(values[1].min).toBe(values[0].value);

  const actionBoxes = await dialog
    .getByTestId('form-modal-actions')
    .getByRole('button')
    .evaluateAll((buttons) => buttons.map((button) => button.getBoundingClientRect()));
  expect(actionBoxes).toHaveLength(2);
  expect(actionBoxes.every((box) => box.height >= 44 && box.bottom <= 568)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);

  await dialog.getByRole('button', { name: /^renew offer$/i }).click();
  await expect(dialog).toBeHidden();
  await expect(card.getByText('Active', { exact: true })).toBeVisible();
  await expect(page.getByRole('status')).toHaveText('Seller offer renewed.');
  await expect(page.getByRole('heading', { name: /seller dashboard/i })).toBeFocused();
  expect(Object.keys(renewBody ?? {}).sort()).toEqual(['available_from', 'available_to']);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test('mobile workspace load failure stays recoverable and never becomes a false empty state', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  let listAttempts = 0;
  let failListLoads = true;
  await page.route('**/api/seller/offers*', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === '/api/seller/offers' && request.method() === 'GET') {
      listAttempts += 1;
      if (failListLoads) {
        await route.fulfill({
          status: 503,
          contentType: 'application/json',
          body: JSON.stringify({ error: { message: 'Temporary outage' } }),
        });
        return;
      }
    }
    await route.fallback();
  });

  await page.goto('/');
  await devLogin(page, 'user_seller');
  await page.getByRole('button', { name: /seller workspace/i }).click();
  const alert = page.getByRole('alert', { name: /offers couldn't be loaded/i });
  const retry = alert.getByRole('button', { name: /retry loading offers/i });
  await expect(alert).toBeVisible();
  await expect(page.getByRole('heading', { name: /no active offers/i })).toBeHidden();
  await expect(page.getByRole('button', { name: /create your first offer/i })).toBeHidden();
  failListLoads = false;
  const attemptsBeforeRetry = listAttempts;

  const retryBox = await retry.boundingBox();
  expect(retryBox).not.toBeNull();
  expect(retryBox!.height).toBeGreaterThanOrEqual(44);
  expect(retryBox!.x + retryBox!.width).toBeLessThanOrEqual(320);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);

  await retry.click();
  await expect(page.getByRole('button', { name: 'Delete Fresh King Coconuts' })).toBeVisible();
  await expect(alert).toBeHidden();
  await expect(page.getByRole('heading', { name: /seller dashboard/i })).toBeFocused();
  expect(listAttempts).toBe(attemptsBeforeRetry + 1);
});

test('marketplace listing type selector filters sales and wanted listings', async ({ page }) => {
  await page.goto('/');

  await Promise.all([
    page.waitForResponse(
      (response) =>
        response.url().includes('/api/marketplace/listings') &&
        response.url().includes('mode=sell') &&
        response.ok()
    ),
    page.getByRole('button', { name: /^sales$/i }).click(),
  ]);
  await expect(page.getByRole('heading', { name: /sales listings/i })).toBeVisible();
  await expect(page.locator('.type-badge-sell').first()).toBeVisible();
  await expect(page.locator('.type-badge-buy')).toHaveCount(0);

  await Promise.all([
    page.waitForResponse(
      (response) =>
        response.url().includes('/api/marketplace/listings') &&
        response.url().includes('mode=buy') &&
        response.ok()
    ),
    page.getByRole('button', { name: /^wanted$/i }).click(),
  ]);
  await expect(page.getByRole('heading', { name: /wanted listings/i })).toBeVisible();
  await expect(page.locator('.type-badge-buy').first()).toBeVisible();
  await expect(page.locator('.type-badge-sell')).toHaveCount(0);
});

test('mobile pointer actions feel pressed without showing keyboard-only destination outlines', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/');

  const app = page.locator('.app-container');
  const sales = page.getByRole('button', { name: /^sales$/i });
  const salesBox = await sales.boundingBox();
  expect(salesBox).not.toBeNull();
  expect(salesBox!.height).toBeGreaterThanOrEqual(44);

  const restingTransform = await sales.evaluate((element) => getComputedStyle(element).transform);
  const salesResponse = page.waitForResponse(
    (response) =>
      response.url().includes('/api/marketplace/listings') &&
      response.url().includes('mode=sell') &&
      response.ok()
  );
  await page.mouse.move(salesBox!.x + salesBox!.width / 2, salesBox!.y + salesBox!.height / 2);
  await page.mouse.down();
  await expect(app).toHaveAttribute('data-input-modality', 'pointer');
  await page.waitForTimeout(40);
  const pressedTransform = await sales.evaluate((element) => getComputedStyle(element).transform);
  expect(pressedTransform).not.toBe(restingTransform);
  await page.mouse.up();
  await salesResponse;

  const salesHeading = page.getByRole('heading', { name: /sales listings/i });
  await expect(salesHeading).toBeFocused();
  await expect(salesHeading).toHaveCSS('outline-style', 'none');

  const wanted = page.getByRole('button', { name: /^wanted$/i });
  await wanted.focus();
  const wantedResponse = page.waitForResponse(
    (response) =>
      response.url().includes('/api/marketplace/listings') &&
      response.url().includes('mode=buy') &&
      response.ok()
  );
  await wanted.press('Enter');
  await wantedResponse;

  const wantedHeading = page.getByRole('heading', { name: /wanted listings/i });
  await expect(wantedHeading).toBeFocused();
  await expect(app).toHaveAttribute('data-input-modality', 'keyboard');
  await expect(wantedHeading).toHaveCSS('outline-style', 'solid');

  const navigation = page.getByRole('navigation', { name: /primary navigation/i });
  const labelsFit = await navigation
    .locator('.mobile-primary-nav-label')
    .evaluateAll((labels) => labels.map((label) => label.scrollWidth <= label.clientWidth));
  expect(labelsFit).toEqual([true, true, true, true]);

  const sellerWorkspace = navigation.getByRole('button', { name: /seller workspace/i });
  await sellerWorkspace.click();
  await expect(sellerWorkspace).toHaveAttribute('aria-current', 'page');
  const authHeading = page.getByRole('heading', { name: /sign in to start selling/i });
  await expect(authHeading).toBeFocused();
  await expect(app).toHaveAttribute('data-input-modality', 'pointer');
  await expect(authHeading).toHaveCSS('outline-style', 'none');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test('mobile marketplace pagination hides dead controls and returns new pages to the results start', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  let firstSalesPage: unknown[] = [];

  await page.route('**/api/marketplace/listings*', async (route) => {
    const url = new URL(route.request().url());
    const response = await route.fetch();
    const body = (await response.json()) as {
      data: unknown[];
      meta: { page: number; page_size: number; total: number; has_next: boolean };
    };

    if (url.searchParams.get('mode') !== 'sell') {
      await route.fulfill({ response, json: body });
      return;
    }

    const requestedPage = Number(url.searchParams.get('page') ?? '1');
    if (requestedPage === 1) firstSalesPage = body.data;
    await route.fulfill({
      response,
      json: {
        data: firstSalesPage,
        meta: {
          page: requestedPage,
          page_size: 20,
          total: 40,
          has_next: requestedPage < 2,
        },
      },
    });
  });

  await page.goto('/');
  await expect(page.getByRole('button', { name: /previous results page/i })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /next results page/i })).toHaveCount(0);

  await page.getByRole('button', { name: /^sales$/i }).click();
  const pagination = page.getByRole('navigation', { name: /marketplace result pages/i });
  const previous = pagination.getByRole('button', { name: /previous results page/i });
  const next = pagination.getByRole('button', { name: /next results page, page 2/i });
  await expect(pagination).toBeVisible();
  await expect(previous).toBeDisabled();
  await expect(next).toBeEnabled();
  await expect(pagination).toContainText('Page 1 of 2');

  const targetBoxes = await pagination
    .getByRole('button')
    .evaluateAll((buttons) => buttons.map((button) => button.getBoundingClientRect()));
  expect(targetBoxes.every((box) => box.width >= 44 && box.height >= 44)).toBe(true);

  await next.scrollIntoViewIfNeeded();
  const scrollBeforeNext = await page.evaluate(() => window.scrollY);
  await next.click();
  await expect(pagination).toContainText('Page 2 of 2');

  const resultsHeading = page.getByRole('heading', { name: /sales listings/i });
  await expect(resultsHeading).toBeFocused();
  const [headingBox, headerBox, scrollAfterNext] = await Promise.all([
    resultsHeading.boundingBox(),
    page.locator('.app-header-nav').boundingBox(),
    page.evaluate(() => window.scrollY),
  ]);
  expect(headingBox).not.toBeNull();
  expect(headerBox).not.toBeNull();
  expect(headingBox!.y).toBeGreaterThanOrEqual(headerBox!.y + headerBox!.height);
  expect(headingBox!.y).toBeLessThan(160);
  expect(scrollAfterNext).toBeLessThan(scrollBeforeNext);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test('mobile transport filters expose only controls that affect transport results', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/');

  await page.getByRole('button', { name: /^transport$/i }).click();
  await page.getByRole('button', { name: /filter & sort/i }).click();

  const dialog = page.getByRole('dialog', { name: /filters & sort/i });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button', { name: /^product$/i })).toHaveCount(0);
  await expect(dialog.getByRole('spinbutton', { name: /minimum price/i })).toHaveCount(0);
  await expect(dialog.getByRole('spinbutton', { name: /maximum price/i })).toHaveCount(0);
  await expect(dialog.getByRole('combobox', { name: /sort listings by/i })).toHaveCount(0);
  await expect(dialog.getByLabel(/active from/i)).toBeVisible();
  await expect(dialog.getByLabel(/active to/i)).toBeVisible();

  await dialog.getByLabel(/active from/i).fill('2026-08-01');
  await dialog.getByRole('combobox', { name: /sort order/i }).selectOption('asc');

  const responsePromise = page.waitForResponse((response) => {
    if (!response.url().includes('/api/marketplace/listings?')) return false;
    const params = new URL(response.url()).searchParams;
    return (
      params.get('mode') === 'transport' &&
      params.get('available_from') === '2026-08-01' &&
      params.get('sort_by') === 'published_at' &&
      params.get('sort_order') === 'asc' &&
      !params.has('product_id') &&
      !params.has('product_ids') &&
      !params.has('min_price') &&
      !params.has('max_price')
    );
  });
  await dialog.getByRole('button', { name: /show results/i }).click();
  await expect((await responsePromise).ok()).toBe(true);

  await expect(dialog).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test('mobile marketplace cards name buyer collection areas and transport routes', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/');

  await page.getByRole('button', { name: /^wanted$/i }).click();
  const buyerRequest = page
    .locator('.marketplace-list-item')
    .filter({ hasText: 'Need King Coconuts' });
  await expect(buyerRequest.getByText('Colombo', { exact: true })).toBeVisible();
  await expect(buyerRequest).not.toContainText('Collection from 1 area(s)');

  const transportResponsePromise = page.waitForResponse((response) => {
    if (!response.url().includes('/api/marketplace/listings?') || !response.ok()) return false;
    return new URL(response.url()).searchParams.get('mode') === 'transport';
  });
  await page.getByRole('button', { name: /^transport$/i }).click();
  const transportPayload = (await (await transportResponsePromise).json()) as {
    data: Array<{ title: string; date_from: string; date_to: string }>;
  };
  const transportDates = transportPayload.data.find(
    (listing) => listing.title === 'Galle to Colombo route'
  );
  if (!transportDates)
    throw new Error('Seeded Galle to Colombo transport listing was not returned.');

  const transportService = page
    .locator('.marketplace-list-item')
    .filter({ hasText: 'Galle to Colombo route' });
  await expect(
    transportService.getByText('Galle Four Gravets → Colombo', { exact: true })
  ).toBeVisible();
  const displayedDates = transportService.locator('.list-item-facts time');
  await expect(displayedDates).toHaveCount(2);
  await expect(displayedDates.nth(0)).toHaveAttribute('datetime', transportDates.date_from);
  await expect(displayedDates.nth(1)).toHaveAttribute('datetime', transportDates.date_to);
  await expect(transportService).not.toContainText(transportDates.date_from);
  await expect(transportService).not.toContainText(transportDates.date_to);
  await expect(transportService).not.toContainText('Pickup 1 → Drop-off 1');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test('mobile multi-area route summaries wrap without obscuring the transport action', async ({
  page,
}) => {
  const routeSummary =
    'Galle Four Gravets (+4 more) → Colombo (+6 more) via Thimbirigasyaya (+3 more)';

  await page.setViewportSize({ width: 320, height: 568 });
  await page.route('**/api/marketplace/listings*', async (route) => {
    const response = await route.fetch();
    const body = (await response.json()) as {
      data: Array<{ id: string; location_summary: string }>;
      meta: Record<string, unknown>;
    };
    await route.fulfill({
      response,
      json: {
        ...body,
        data: body.data.map((listing) =>
          listing.id === 'transport_galle_colombo'
            ? { ...listing, location_summary: routeSummary }
            : listing
        ),
      },
    });
  });

  await page.goto('/');
  await page.getByRole('button', { name: /^transport$/i }).click();

  const transportService = page
    .locator('.marketplace-list-item')
    .filter({ hasText: 'Galle to Colombo route' });
  const routeValue = transportService.getByText(routeSummary, { exact: true });
  const contactAction = transportService.getByRole('button', {
    name: /view transporter contact/i,
  });
  await expect(routeValue).toBeVisible();
  await expect(contactAction).toBeVisible();

  const [cardOverflows, routeOverflows, actionBox, pageOverflows] = await Promise.all([
    transportService.evaluate((element) => element.scrollWidth > element.clientWidth),
    routeValue.evaluate((element) => element.scrollWidth > element.clientWidth),
    contactAction.boundingBox(),
    page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth),
  ]);
  expect(cardOverflows).toBe(false);
  expect(routeOverflows).toBe(false);
  expect(actionBox).not.toBeNull();
  expect(actionBox!.x).toBeGreaterThanOrEqual(0);
  expect(actionBox!.x + actionBox!.width).toBeLessThanOrEqual(320);
  expect(pageOverflows).toBe(false);
});

test('mobile empty sales results lead directly into a buyer request journey', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });

  await page.route(/\/api\/marketplace\/listings(?:\?.*)?$/, async (route) => {
    const url = new URL(route.request().url());
    if (url.searchParams.get('mode') !== 'sell') {
      await route.fallback();
      return;
    }

    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [],
        meta: { page: 1, page_size: 20, total: 0, has_next: false },
      }),
    });
  });

  await page.goto('/');
  await page.getByRole('button', { name: /^sales$/i }).click();

  const emptyState = page.locator('.empty-state-card').filter({ hasText: 'No offers found' });
  await expect(emptyState).toBeVisible();
  await expect(emptyState).toContainText('post what you need so sellers can find you');
  const postRequest = emptyState.getByRole('button', { name: /^post a request$/i });
  const clearFilters = emptyState.getByRole('button', { name: /^clear filters$/i });
  await expect(postRequest).toBeVisible();
  await expect(clearFilters).toBeVisible();

  const actionBoxes = await emptyState
    .locator('.marketplace-empty-actions .btn')
    .evaluateAll((buttons) => buttons.map((button) => button.getBoundingClientRect()));
  expect(actionBoxes).toHaveLength(2);
  expect(
    actionBoxes.every(
      (box) => box.height >= 44 && box.left >= 0 && box.right <= 320 && box.width > 0
    )
  ).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);

  await postRequest.click();
  const authPanel = page.locator('.auth-required-panel');
  const authHeading = authPanel.getByRole('heading', { name: /sign in to post a request/i });
  await expect(authHeading).toBeVisible();
  await expect(authHeading).toBeFocused();

  await authPanel.getByRole('button', { name: /developer sign in/i }).click();
  const createDialog = page.getByRole('dialog', { name: /create buyer request/i });
  await expect(createDialog).toBeVisible();
  await expect(createDialog.getByRole('heading', { name: /create buyer request/i })).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test('mobile marketplace refresh failure preserves trusted results and retries the intended query', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  let failWantedSearch = true;
  let wantedAttempts = 0;

  await page.route('**/api/marketplace/listings*', async (route) => {
    const url = new URL(route.request().url());
    if (url.searchParams.get('mode') === 'buy') {
      wantedAttempts += 1;
      if (failWantedSearch) {
        await new Promise((resolve) => setTimeout(resolve, 250));
        await route.fulfill({
          status: 503,
          contentType: 'application/json',
          body: JSON.stringify({ error: { message: 'Mobile connection dropped' } }),
        });
        return;
      }
    }
    await route.fallback();
  });

  await page.goto('/');
  const knownCard = page
    .locator('article[data-mode="sell"]')
    .filter({ hasText: 'Fresh King Coconuts' });
  await expect(knownCard).toBeVisible();

  await page.getByRole('button', { name: /^wanted$/i }).click();
  const results = page.locator('.marketplace-results');
  await expect(results).toHaveAttribute('aria-busy', 'true');
  await expect(page.getByRole('status')).toContainText('Loading Wanted Listings');
  await expect(knownCard).toBeVisible();

  const alert = page.getByRole('alert', { name: /wanted listings couldn't be loaded/i });
  const retry = alert.getByRole('button', { name: /retry loading wanted listings/i });
  await expect(alert).toBeVisible();
  await expect(alert).toContainText('Your previous results are still available');
  await expect(page.getByRole('heading', { name: /^all listings$/i })).toBeVisible();
  await expect(page.getByRole('button', { name: /^all$/i })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  await expect(knownCard).toBeVisible();
  await expect(retry).toBeFocused();

  const retryBox = await retry.boundingBox();
  expect(retryBox).not.toBeNull();
  expect(retryBox!.height).toBeGreaterThanOrEqual(44);
  expect(retryBox!.x + retryBox!.width).toBeLessThanOrEqual(320);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.screenshot({
    path: 'e2e/screenshots/marketplace-recovery-mobile.png',
    fullPage: false,
  });

  failWantedSearch = false;
  const attemptsBeforeRetry = wantedAttempts;
  await retry.click();
  await expect(page.getByRole('heading', { name: /need king coconuts/i }).first()).toBeVisible();
  await expect(alert).toBeHidden();
  await expect(page.getByRole('heading', { name: /^wanted listings$/i })).toBeFocused();
  expect(wantedAttempts).toBe(attemptsBeforeRetry + 1);
});

test('mobile marketplace infrastructure failures stay human-readable and recoverable', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  let infrastructureFailure = true;

  await page.route('**/api/marketplace/listings*', async (route) => {
    if (infrastructureFailure) {
      await route.fulfill({
        status: 500,
        contentType: 'text/html',
        body: '<h1>upstream gateway failure</h1>',
      });
      return;
    }
    await route.fallback();
  });

  await page.goto('/');

  const alert = page.getByRole('alert', { name: /all listings couldn't be loaded/i });
  await expect(alert).toBeVisible();
  await expect(alert).toContainText('FreshTrade is temporarily unavailable. Try again.');
  await expect(alert.locator('.workspace-notice-message')).toHaveText(
    'FreshTrade is temporarily unavailable. Try again.'
  );
  await expect(alert).not.toContainText(/HTTP|500|upstream gateway/i);
  await expect(page.getByText(/0 result\(s\)/i)).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);

  infrastructureFailure = false;
  await alert.getByRole('button', { name: /retry loading all listings/i }).click();
  await expect(page.getByRole('heading', { name: /fresh king coconuts/i })).toBeVisible();
  await expect(alert).toBeHidden();
});

test('mobile contact intent signs in, reveals direct actions, and restores listing focus', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/');

  const card = page.locator('article[data-mode="sell"]').filter({ hasText: 'Fresh King Coconuts' });
  const trigger = card.getByRole('button', { name: /view seller contact/i });
  await expect(trigger).toBeVisible();
  await trigger.focus();
  await trigger.click();

  const dialog = page.getByRole('dialog', { name: /^contact seller$/i });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('heading', { name: /^contact seller$/i })).toBeFocused();
  await expect(dialog).toContainText('Fresh King Coconuts');
  await expect(dialog).toContainText('Test Seller');

  await Promise.all([
    page.waitForResponse(
      (response) =>
        response.url().endsWith('/api/contact-reveals') &&
        response.request().method() === 'POST' &&
        response.status() === 200
    ),
    dialog.getByRole('button', { name: /developer sign in/i }).click(),
  ]);

  const email = dialog.getByRole('link', { name: /email test seller/i });
  const call = dialog.getByRole('link', { name: /call test seller/i });
  await expect(email).toHaveAttribute('href', 'mailto:seller@example.com');
  await expect(call).toHaveAttribute('href', 'tel:+94771234567');

  const actionHeights = await dialog
    .getByRole('link')
    .evaluateAll((links) => links.map((link) => link.getBoundingClientRect().height));
  expect(actionHeights.every((height) => height >= 44)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);

  await dialog.getByRole('button', { name: /close contact seller/i }).click();
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
});

test('mobile contact settings persist owner consent and reveal only approved methods', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/');
  await devLogin(page, 'user_seller');
  const originalSettings = await page.evaluate(async () => {
    const response = await fetch('/api/me/contact-settings');
    if (!response.ok) throw new Error(`Contact settings setup failed: ${response.status}`);
    const body = (await response.json()) as {
      data: {
        email_visible: boolean;
        phone: { value: string; marketplace_visible: boolean } | null;
        whatsapp: { value: string; marketplace_visible: boolean } | null;
      };
    };
    return {
      email_visible: body.data.email_visible,
      phone: body.data.phone,
      whatsapp: body.data.whatsapp,
    };
  });
  let settingsChanged = false;

  try {
    const accountButton = page.getByRole('button', { name: /account menu/i });
    await accountButton.click();
    await page.getByRole('button', { name: /contact settings/i }).click();

    const settingsDialog = page.getByRole('dialog', { name: /contact settings/i });
    await expect(settingsDialog).toBeVisible();
    await expect(settingsDialog.getByRole('heading', { name: /contact settings/i })).toBeFocused();

    const emailToggle = settingsDialog.getByRole('checkbox', {
      name: /show email in marketplace contacts/i,
    });
    const phoneInput = settingsDialog.getByRole('textbox', { name: /^phone number/i });
    const whatsappInput = settingsDialog.getByRole('textbox', { name: /^whatsapp number/i });
    const whatsappToggle = settingsDialog.getByRole('checkbox', {
      name: /show whatsapp in marketplace contacts/i,
    });

    await emailToggle.uncheck();
    await phoneInput.fill('');
    await whatsappInput.fill('077 222 3344');
    await whatsappToggle.check();

    const saveButton = settingsDialog.getByRole('button', { name: /save settings/i });
    const actionBoxes = await settingsDialog
      .locator('[data-testid="form-modal-actions"] .btn')
      .evaluateAll((buttons) => buttons.map((button) => button.getBoundingClientRect()));
    expect(actionBoxes.every((box) => box.height >= 44 && box.bottom <= 568)).toBe(true);
    const toggleHeights = await settingsDialog
      .locator('.contact-settings-toggle-row')
      .evaluateAll((rows) => rows.map((row) => row.getBoundingClientRect().height));
    expect(toggleHeights.every((height) => height >= 44)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      320
    );

    await Promise.all([
      page.waitForResponse(
        (response) =>
          response.url().endsWith('/api/me/contact-settings') &&
          response.request().method() === 'PUT' &&
          response.status() === 200
      ),
      saveButton.click(),
    ]);
    settingsChanged = true;
    await expect(settingsDialog.getByRole('status')).toContainText('Contact settings saved');
    await expect(whatsappInput).toHaveValue('+94772223344');

    await settingsDialog.getByRole('button', { name: /close contact settings/i }).click();
    await expect(accountButton).toBeFocused();
    await accountButton.click();
    await page.getByRole('button', { name: /contact settings/i }).click();
    await expect(
      page
        .getByRole('dialog', { name: /contact settings/i })
        .getByRole('textbox', { name: /^whatsapp number/i })
    ).toHaveValue('+94772223344');
    await page
      .getByRole('dialog', { name: /contact settings/i })
      .getByRole('button', { name: /close contact settings/i })
      .click();

    await page.evaluate(async () => {
      await fetch('/api/auth/logout', { method: 'POST' });
    });
    await devLogin(page, 'user_buyer');

    const sellerCard = page
      .locator('article[data-mode="sell"]')
      .filter({ hasText: 'Fresh King Coconuts' });
    await Promise.all([
      page.waitForResponse(
        (response) =>
          response.url().endsWith('/api/contact-reveals') &&
          response.request().method() === 'POST' &&
          response.status() === 200
      ),
      sellerCard.getByRole('button', { name: /view seller contact/i }).click(),
    ]);

    const contactDialog = page.getByRole('dialog', { name: /^contact seller$/i });
    await expect(
      contactDialog.getByRole('link', { name: /whatsapp test seller/i })
    ).toHaveAttribute('href', 'https://wa.me/94772223344');
    await expect(contactDialog.getByRole('link', { name: /email test seller/i })).toHaveCount(0);
    await expect(contactDialog.getByRole('link', { name: /call test seller/i })).toHaveCount(0);
  } finally {
    if (settingsChanged) {
      await page.evaluate(async () => {
        await fetch('/api/auth/logout', { method: 'POST' });
      });
      await devLogin(page, 'user_seller');
      await page.evaluate(async (settings) => {
        const response = await fetch('/api/me/contact-settings', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(settings),
        });
        if (!response.ok) throw new Error(`Contact settings cleanup failed: ${response.status}`);
      }, originalSettings);
    }
  }
});

test('mobile owners with private contact settings can act on or dismiss the live-listing reminder', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/');
  await devLogin(page, 'user_seller');

  const originalSettings = await page.evaluate(async () => {
    const response = await fetch('/api/me/contact-settings');
    if (!response.ok) throw new Error(`Contact settings setup failed: ${response.status}`);
    const body = (await response.json()) as {
      data: {
        email_visible: boolean;
        phone: { value: string; marketplace_visible: boolean } | null;
        whatsapp: { value: string; marketplace_visible: boolean } | null;
      };
    };
    return {
      email_visible: body.data.email_visible,
      phone: body.data.phone,
      whatsapp: body.data.whatsapp,
    };
  });
  let settingsChanged = false;

  try {
    await page.evaluate(async (settings) => {
      const response = await fetch('/api/me/contact-settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email_visible: false,
          phone: settings.phone ? { ...settings.phone, marketplace_visible: false } : null,
          whatsapp: settings.whatsapp ? { ...settings.whatsapp, marketplace_visible: false } : null,
        }),
      });
      if (!response.ok) throw new Error(`Contact settings setup failed: ${response.status}`);
    }, originalSettings);
    settingsChanged = true;

    await page.reload();
    await page.getByRole('button', { name: /seller workspace/i }).click();

    const reminder = page.getByRole('status', { name: /let buyers reach you/i });
    await expect(reminder).toBeVisible();
    await expect(reminder).toContainText(
      'Your offers are live, but every contact method is private.'
    );

    const chooseButton = reminder.getByRole('button', { name: /choose contact method/i });
    const dismissButton = reminder.getByRole('button', { name: /dismiss contact reminder/i });
    const controlHeights = await Promise.all([
      chooseButton.evaluate((button) => button.getBoundingClientRect().height),
      dismissButton.evaluate((button) => button.getBoundingClientRect().height),
    ]);
    expect(controlHeights.every((height) => height >= 44)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      320
    );

    await chooseButton.click();
    const settingsDialog = page.getByRole('dialog', { name: /contact settings/i });
    await expect(settingsDialog).toBeVisible();
    await settingsDialog.getByRole('button', { name: /close contact settings/i }).click();
    await expect(chooseButton).toBeFocused();

    await dismissButton.click();
    await expect(reminder).toBeHidden();
    await expect(page.getByRole('heading', { name: /seller dashboard/i })).toBeFocused();
  } finally {
    if (settingsChanged) {
      await page.evaluate(async (settings) => {
        const response = await fetch('/api/me/contact-settings', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(settings),
        });
        if (!response.ok) throw new Error(`Contact settings cleanup failed: ${response.status}`);
      }, originalSettings);
    }
  }
});

test('mobile hero search finds every listing under a broad product', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto('/');

  await page.getByRole('button', { name: /^transport$/i }).click();
  await expect(page.getByRole('button', { name: /^transport$/i })).toHaveAttribute(
    'aria-pressed',
    'true'
  );

  await page.getByRole('button', { name: /search products and varieties/i }).click();

  const dialog = page.getByRole('dialog', { name: /find a product/i });
  await expect(dialog).toBeVisible();

  const search = dialog.getByRole('searchbox', { name: /search products/i });
  await expect(search).toBeFocused();
  await search.fill('coconut');

  const responsePromise = page.waitForResponse((response) => {
    if (!response.url().includes('/api/marketplace/listings?') || !response.ok()) return false;
    const params = new URL(response.url()).searchParams;
    const productIds = params.get('product_ids')?.split(',') ?? [];
    return productIds.includes('prod_coconut_thambili') && !params.has('product_id');
  });
  await dialog.getByRole('button', { name: /coconut.*all varieties/i }).click();
  await responsePromise;

  await expect(dialog).toBeHidden();
  await expect(page.getByRole('button', { name: /^all$/i })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  await expect(page.locator('.results-count')).toHaveText('5 result(s)');
  await expect(page.locator('.marketplace-list-item')).toHaveCount(5);
  await expect(
    page.locator('.marketplace-list-item').filter({ hasText: 'King Coconut (Thambili)' }).first()
  ).toBeVisible();
  await expect(page.locator('.filter-chip').filter({ hasText: 'Coconut' })).toBeVisible();
  await expect(
    page.evaluate(() => document.documentElement.scrollWidth)
  ).resolves.toBeLessThanOrEqual(375);
});

test('mobile primary navigation keeps marketplace and persona workspaces within reach', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto('/');

  const navigation = page.getByRole('navigation', { name: /primary navigation/i });
  const browse = navigation.getByRole('button', { name: /browse marketplace/i });
  const sell = navigation.getByRole('button', { name: /seller workspace/i });
  const buy = navigation.getByRole('button', { name: /buyer workspace/i });

  await expect(navigation).toBeVisible();
  await expect(browse).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('.hero-cta-row')).toBeHidden();

  const targetHeights = await navigation
    .locator('button')
    .evaluateAll((buttons) => buttons.map((button) => button.getBoundingClientRect().height));
  expect(targetHeights.every((height) => height >= 44)).toBe(true);

  const firstListing = page.locator('.marketplace-list-item').first();
  await expect(firstListing).toBeVisible();
  const firstListingBox = await firstListing.boundingBox();
  const navigationBox = await navigation.boundingBox();
  expect(firstListingBox).not.toBeNull();
  expect(navigationBox).not.toBeNull();
  expect(firstListingBox!.y).toBeLessThan(navigationBox!.y);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true
  );

  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const footerBox = await page.locator('.app-footer-bar').boundingBox();
  const navigationBoxAtPageEnd = await navigation.boundingBox();
  expect(footerBox).not.toBeNull();
  expect(navigationBoxAtPageEnd).not.toBeNull();
  expect(footerBox!.y + footerBox!.height).toBeLessThanOrEqual(navigationBoxAtPageEnd!.y + 2);

  await page.getByRole('button', { name: /developer sign in/i }).click();
  await sell.click();
  await expect(page.getByRole('heading', { name: /seller dashboard/i })).toBeVisible();
  await expect(sell).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('.workspace-subnav')).toBeHidden();

  await buy.click();
  await expect(page.getByRole('heading', { name: /buyer dashboard/i })).toBeVisible();
  await expect(buy).toHaveAttribute('aria-current', 'page');

  await browse.click();
  await expect(
    page.getByRole('heading', { name: /direct farm-to-buyer trade & transport across sri lanka/i })
  ).toBeVisible();
  await expect(browse).toHaveAttribute('aria-current', 'page');
});

test('mobile Back, Forward, and reload restore the FreshTrade destination', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/');
  await page.getByRole('button', { name: /developer sign in/i }).click();

  const navigation = page.getByRole('navigation', { name: /primary navigation/i });
  const browse = navigation.getByRole('button', { name: /browse marketplace/i });
  const sell = navigation.getByRole('button', { name: /seller workspace/i });
  const buy = navigation.getByRole('button', { name: /buyer workspace/i });

  await page.getByRole('button', { name: /^wanted$/i }).click();
  await expect(page.getByRole('heading', { name: /wanted listings/i })).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 320));
  const browseScroll = await page.evaluate(() => window.scrollY);
  expect(browseScroll).toBeGreaterThan(0);

  await sell.click();
  await expect(page).toHaveURL(/\?type=wanted&view=seller$/);
  await expect(page.getByRole('heading', { name: /seller dashboard/i })).toBeVisible();

  await buy.click();
  await expect(page).toHaveURL(/\?type=wanted&view=buyer$/);
  await expect(page.getByRole('heading', { name: /buyer dashboard/i })).toBeVisible();

  await page.goBack();
  await expect(page).toHaveURL(/\?type=wanted&view=seller$/);
  await expect(page.getByRole('heading', { name: /seller dashboard/i })).toBeVisible();
  await expect(sell).toHaveAttribute('aria-current', 'page');

  await page.goBack();
  await expect(page).toHaveURL(/\?type=wanted$/);
  await expect(page.getByRole('heading', { name: /wanted listings/i })).toBeVisible();
  await expect(page.getByRole('button', { name: /^wanted$/i })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  await expect(browse).toHaveAttribute('aria-current', 'page');
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(browseScroll);

  await page.goForward();
  await expect(page).toHaveURL(/\?type=wanted&view=seller$/);
  await expect(page.getByRole('heading', { name: /seller dashboard/i })).toBeVisible();

  await page.goForward();
  await expect(page).toHaveURL(/\?type=wanted&view=buyer$/);
  await page.reload();
  await expect(page.getByRole('heading', { name: /buyer dashboard/i })).toBeVisible();
  await expect(buy).toHaveAttribute('aria-current', 'page');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test('mobile marketplace search URL restores the exact query after reload', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const shareablePath =
    '/?type=wanted&product=prod_coconut&min-price=8&max-price=11&sort=price&order=asc';

  const matchingSearch = (url: string) => {
    const params = new URL(url).searchParams;
    const productIds = params.get('product_ids')?.split(',') ?? [];
    return (
      params.get('mode') === 'buy' &&
      productIds.includes('prod_coconut_thambili') &&
      params.get('min_price') === '800' &&
      params.get('max_price') === '1100' &&
      params.get('sort_by') === 'price' &&
      params.get('sort_order') === 'asc'
    );
  };

  const initialSearch = page.waitForResponse(
    (response) =>
      response.url().includes('/api/marketplace/listings?') &&
      response.ok() &&
      matchingSearch(response.url())
  );
  await page.goto(shareablePath);
  await initialSearch;

  const wanted = page.getByRole('button', { name: /^wanted$/i });
  await expect(page).toHaveURL(new RegExp(`${shareablePath.replace(/[?]/g, '\\?')}$`));
  await expect(wanted).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('heading', { name: /^wanted listings$/i })).toBeVisible();
  await expect(page.locator('.results-count')).toHaveText('2 result(s)');
  await expect(page.locator('.marketplace-list-item')).toHaveCount(2);
  await expect(page.locator('.filter-chip').filter({ hasText: 'Coconut' })).toBeVisible();
  await expect(page.locator('.filter-chip').filter({ hasText: 'Budget:' })).toContainText(
    'Rs. 8 - Rs. 11'
  );
  await expect(page.locator('.filter-chip').filter({ hasText: 'Sort:' })).toContainText(
    'Lowest price first'
  );

  const reloadSearch = page.waitForResponse(
    (response) =>
      response.url().includes('/api/marketplace/listings?') &&
      response.ok() &&
      matchingSearch(response.url())
  );
  await page.reload();
  await reloadSearch;

  await expect(wanted).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('heading', { name: /^wanted listings$/i })).toBeVisible();
  await expect(page.locator('.results-count')).toHaveText('2 result(s)');
  await expect(page.locator('.filter-chip')).toHaveCount(3);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test('mobile listing scope and filters remain reachable while browsing deep results', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/?type=wanted&product=prod_coconut');

  const filterBar = page.locator('.filter-summary-bar');
  const productChip = page.locator('.filter-chip').filter({ hasText: 'Coconut' });
  await expect(page.locator('.marketplace-list-item').first()).toBeVisible();
  await expect(productChip).toBeVisible();
  await filterBar.getByRole('button', { name: /^wanted$/i }).focus();
  const documentHeightBeforePinning = await page.evaluate(
    () => document.documentElement.scrollHeight
  );

  await page.evaluate(() => window.scrollTo(0, 700));

  const pinnedFilterBar = page.locator('.mobile-pinned-filter-bar');
  await expect(pinnedFilterBar).toBeVisible();
  await expect(filterBar).toHaveClass(/is-controls-pinned/);
  const pinnedLayout = await page.evaluate(() => {
    const header = document.querySelector<HTMLElement>('.app-header-nav')!.getBoundingClientRect();
    const controls = document
      .querySelector<HTMLElement>('.mobile-pinned-filter-bar')!
      .getBoundingClientRect();
    return {
      headerBottom: header.bottom,
      controlsTop: controls.top,
      controlsBottom: controls.bottom,
      controlsHeight: controls.height,
      documentHeight: document.documentElement.scrollHeight,
    };
  });

  expect(Math.abs(pinnedLayout.controlsTop - pinnedLayout.headerBottom)).toBeLessThanOrEqual(1);
  expect(pinnedLayout.controlsHeight).toBeLessThanOrEqual(64);
  expect(pinnedLayout.documentHeight).toBe(documentHeightBeforePinning);
  await expect(productChip).toBeHidden();
  await expect(pinnedFilterBar.locator('.filter-count-badge')).toHaveText('1');
  await expect(page.getByRole('button', { name: /^wanted$/i })).toHaveCount(1);
  await expect(pinnedFilterBar.getByRole('button', { name: /^wanted$/i })).toBeFocused();

  const salesResponse = page.waitForResponse((response) => {
    if (!response.url().includes('/api/marketplace/listings?') || !response.ok()) return false;
    return new URL(response.url()).searchParams.get('mode') === 'sell';
  });
  await page.getByRole('button', { name: /^sales$/i }).click();
  await salesResponse;

  const resultsHeading = page.getByRole('heading', { name: /^sales listings$/i });
  await expect(resultsHeading).toBeFocused();
  const focusedLayout = await page.evaluate(() => {
    const controls = document
      .querySelector<HTMLElement>('.mobile-pinned-filter-bar')!
      .getBoundingClientRect();
    const heading = document
      .querySelector<HTMLElement>('.marketplace-results .results-title')!
      .getBoundingClientRect();
    return { controlsBottom: controls.bottom, headingTop: heading.top };
  });
  expect(focusedLayout.headingTop).toBeGreaterThanOrEqual(focusedLayout.controlsBottom);

  const pinnedSales = pinnedFilterBar.getByRole('button', { name: /^sales$/i });
  await pinnedSales.focus();
  await expect(pinnedSales).toBeFocused();
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(pinnedFilterBar).toHaveCount(0);
  await expect(filterBar).toBeVisible();
  await expect(productChip).toBeVisible();
  await expect(filterBar.getByRole('button', { name: /^sales$/i })).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test('signed-out mobile persona navigation continues directly into creation', async ({
  context,
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const journeys = [
    {
      authDescription: /publish your offer/i,
      authTitle: /sign in to start selling/i,
      dashboardTitle: /seller dashboard/i,
      dialogTitle: /create seller offer/i,
      navName: /seller workspace/i,
    },
    {
      authDescription: /publish what you need/i,
      authTitle: /sign in to post a request/i,
      dashboardTitle: /buyer dashboard/i,
      dialogTitle: /create buyer request/i,
      navName: /buyer workspace/i,
    },
    {
      authDescription: /publish your pickup and drop-off coverage/i,
      authTitle: /sign in to offer transport/i,
      dashboardTitle: /transporter dashboard/i,
      dialogTitle: /create transport service/i,
      navName: /transporter workspace/i,
    },
  ];

  for (const journey of journeys) {
    await context.clearCookies();
    await page.goto('/');
    await expect(
      page.getByRole('banner').getByRole('button', { name: /developer sign in/i })
    ).toBeVisible();

    const navigation = page.getByRole('navigation', { name: /primary navigation/i });
    await navigation.getByRole('button', { name: journey.navName }).click();

    const authPanel = page.locator('.auth-required-panel');
    await expect(authPanel.getByRole('heading', { name: journey.authTitle })).toBeVisible();
    await expect(authPanel).toContainText(journey.authDescription);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      320
    );

    await authPanel.getByRole('button', { name: /developer sign in/i }).click();

    const createDialog = page.getByRole('dialog', { name: journey.dialogTitle });
    const createTitle = createDialog.getByRole('heading', { name: journey.dialogTitle });
    await expect(createDialog).toBeVisible();
    await expect(createTitle).toBeFocused();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      320
    );

    await createDialog.getByRole('button', { name: /close/i }).click();
    const dashboardTitle = page.getByRole('heading', { name: journey.dashboardTitle });
    await expect(createDialog).toBeHidden();
    await expect(dashboardTitle).toBeVisible();
    await expect(dashboardTitle).toBeFocused();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      320
    );
  }
});

test('mobile primary navigation preserves browse state and restores its own scroll position', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 667 });
  let marketplaceRequestCount = 0;
  page.on('request', (request) => {
    if (request.url().includes('/api/marketplace/listings')) marketplaceRequestCount += 1;
  });

  await page.goto('/');
  await page.getByRole('button', { name: /developer sign in/i }).click();
  await Promise.all([
    page.waitForResponse(
      (response) =>
        response.url().includes('/api/marketplace/listings') &&
        response.url().includes('mode=buy') &&
        response.ok()
    ),
    page.getByRole('button', { name: /^wanted$/i }).click(),
  ]);

  await expect(page.getByRole('heading', { name: /wanted listings/i })).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 420));
  const savedBrowseScroll = await page.evaluate(() => window.scrollY);
  expect(savedBrowseScroll).toBeGreaterThan(0);
  const requestCountBeforeWorkspace = marketplaceRequestCount;

  const navigation = page.getByRole('navigation', { name: /primary navigation/i });
  await navigation.getByRole('button', { name: /seller workspace/i }).click();
  await expect(page.getByRole('heading', { name: /seller dashboard/i })).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);

  await navigation.getByRole('button', { name: /browse marketplace/i }).click();
  await expect(page.getByRole('heading', { name: /wanted listings/i })).toBeVisible();
  await expect(page.getByRole('button', { name: /^wanted$/i })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(savedBrowseScroll);
  expect(marketplaceRequestCount).toBe(requestCountBeforeWorkspace);
});

test('mobile workspace authentication changes keep the destination clear of the sticky header', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/');

  const navigation = page.getByRole('navigation', { name: /primary navigation/i });
  await navigation.getByRole('button', { name: /seller workspace/i }).click();
  const authPanel = page.locator('.auth-required-panel');
  await expect(authPanel.getByRole('heading', { name: /sign in to start selling/i })).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);

  await authPanel.getByRole('button', { name: /developer sign in/i }).click();

  const createDialog = page.getByRole('dialog', { name: /create seller offer/i });
  const createDialogTitle = createDialog.getByRole('heading', { name: /create seller offer/i });
  await expect(createDialog).toBeVisible();
  await expect(createDialogTitle).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await createDialog.getByRole('button', { name: /close/i }).click();

  const dashboardTitle = page.getByRole('heading', { name: /seller dashboard/i });
  const createOffer = page.getByRole('button', { name: /create seller offer/i });
  await expect(dashboardTitle).toBeVisible();
  await expect(createOffer).toBeVisible();
  await expect(page.locator('#count-active')).toHaveText('3');
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await expect(dashboardTitle).toBeFocused();

  const header = page.locator('.app-header-nav');
  const [signedInHeaderBox, dashboardTitleBox, createOfferBox] = await Promise.all([
    header.boundingBox(),
    dashboardTitle.boundingBox(),
    createOffer.boundingBox(),
  ]);
  expect(signedInHeaderBox).not.toBeNull();
  expect(dashboardTitleBox).not.toBeNull();
  expect(createOfferBox).not.toBeNull();
  const signedInHeaderBottom = signedInHeaderBox!.y + signedInHeaderBox!.height;
  expect(dashboardTitleBox!.y).toBeGreaterThanOrEqual(signedInHeaderBottom);
  expect(createOfferBox!.y).toBeGreaterThanOrEqual(signedInHeaderBottom);

  await page.screenshot({
    path: 'e2e/screenshots/mobile-workspace-entry.png',
    fullPage: false,
  });

  await page.evaluate(() => window.scrollTo(0, 400));
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  await page.getByRole('button', { name: /account menu for test seller/i }).click();
  await page.getByRole('button', { name: /log out/i }).click();

  const signedOutTitle = authPanel.getByRole('heading', { name: /^seller workspace$/i });
  await expect(signedOutTitle).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await expect(signedOutTitle).toBeFocused();

  const [signedOutHeaderBox, signedOutTitleBox] = await Promise.all([
    header.boundingBox(),
    signedOutTitle.boundingBox(),
  ]);
  expect(signedOutHeaderBox).not.toBeNull();
  expect(signedOutTitleBox).not.toBeNull();
  expect(signedOutTitleBox!.y).toBeGreaterThanOrEqual(
    signedOutHeaderBox!.y + signedOutHeaderBox!.height
  );
  await expect(createOffer).toBeHidden();
});

test('mobile advanced filter summary stays visible after applying filters', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/');

  await page.getByRole('button', { name: /^wanted$/i }).click();
  await page.locator('.filter-toggle-trigger').click();

  const dialog = page.getByRole('dialog', { name: /filters & sort/i });
  const showResults = dialog.getByRole('button', { name: /show results/i });
  await expect(dialog).toBeVisible();
  await expect
    .poll(async () => {
      const box = await showResults.boundingBox();
      return box ? box.y + box.height : Number.POSITIVE_INFINITY;
    })
    .toBeLessThanOrEqual(568);

  // Use future dates relative to today so the filter stays useful over time.
  const pad = (n: number) => String(n).padStart(2, '0');
  const today = new Date();
  const fromStr = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
  const future = new Date(today.getTime() + 30 * 24 * 60 * 60 * 1000);
  const toStr = `${future.getFullYear()}-${pad(future.getMonth() + 1)}-${pad(future.getDate())}`;

  await dialog.getByRole('spinbutton', { name: /minimum price/i }).fill('500');
  await dialog.getByRole('spinbutton', { name: /maximum price/i }).fill('1000');
  await dialog.getByLabel(/needed from/i).fill(fromStr);
  await dialog.getByLabel(/needed to/i).fill(toStr);
  await dialog.getByRole('combobox', { name: /sort listings by/i }).selectOption('price');
  await dialog.getByRole('combobox', { name: /sort order/i }).selectOption('asc');
  await showResults.click();

  await expect(dialog).toBeHidden();
  await expect(page.locator('.filter-chip')).toHaveCount(3);
  await expect(page.getByRole('button', { name: /filter & sort \(3\)/i })).toBeVisible();

  const summaryActions = page.locator('.chip-remove, .filter-quick-clear-btn');
  const actionBoxes = await summaryActions.evaluateAll((controls) =>
    controls.map((control) => {
      const box = control.getBoundingClientRect();
      return { width: box.width, height: box.height };
    })
  );
  expect(actionBoxes).toHaveLength(4);
  expect(actionBoxes.every((box) => box.width >= 44 && box.height >= 44)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);

  await expect
    .poll(async () => {
      const layout = await page.evaluate(() => {
        const header = document.querySelector('.app-header-nav')?.getBoundingClientRect();
        const summary = document.querySelector('.filter-summary-bar')?.getBoundingClientRect();
        return {
          headerBottom: header?.bottom ?? 0,
          summaryTop: summary?.top ?? 0,
        };
      });
      return layout.summaryTop - layout.headerBottom;
    })
    .toBeGreaterThanOrEqual(0);
});

test('mobile location filtering is keyboard reachable inside the filter dialog', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/');

  await page.locator('.filter-toggle-trigger').click();
  const filtersDialog = page.getByRole('dialog', { name: /filters & sort/i });
  const filtersBackdrop = page.locator('.modal-backdrop.open');
  const locationTrigger = filtersDialog.getByRole('button', { name: /filter by location/i });
  await locationTrigger.click();

  const selector = page.getByRole('dialog', { name: /choose locations/i });
  const search = selector.getByRole('searchbox', { name: /search ds divisions/i });
  const mapView = selector.getByRole('button', { name: /^map$/i });
  const listView = selector.getByRole('button', { name: /^list$/i });
  const close = selector.getByRole('button', { name: /close location selector/i });
  const confirm = selector.getByRole('button', { name: /confirm selection/i });

  await expect(selector).toBeVisible();
  await expect(search).toBeFocused();
  await expect(filtersBackdrop).toHaveAttribute('inert', '');
  await expect(filtersBackdrop).toHaveAttribute('aria-hidden', 'true');
  await expect(mapView).toHaveAttribute('aria-pressed', 'true');
  await expect(listView).toHaveAttribute('aria-pressed', 'false');

  await mapView.hover();
  await page.mouse.down();
  const pressedMapBox = await mapView.boundingBox();
  await page.mouse.up();
  expect(pressedMapBox).not.toBeNull();
  expect(pressedMapBox!.width).toBeGreaterThanOrEqual(44);
  expect(pressedMapBox!.height).toBeGreaterThanOrEqual(44);

  await search.fill('Galle');
  await expect(listView).toHaveAttribute('aria-pressed', 'true');
  const galle = selector.getByRole('button', { name: /galle four gravets/i });
  await expect(galle).toBeVisible();

  const touchControls = [
    { name: 'Map view', control: mapView },
    { name: 'List view', control: listView },
    { name: 'Close selector', control: close },
    { name: 'Confirm selection', control: confirm },
    { name: 'Galle Four Gravets', control: galle },
  ];
  const touchTargets = await Promise.all(
    touchControls.map(async ({ name, control }) => ({
      name,
      ...(await control.evaluate((element) => {
        const box = element.getBoundingClientRect();
        return { width: box.width, height: box.height };
      })),
    }))
  );
  for (const target of touchTargets) {
    expect(target.width, `${target.name} width`).toBeGreaterThanOrEqual(44);
    expect(target.height, `${target.name} height`).toBeGreaterThanOrEqual(44);
  }
  await galle.click();
  await selector.getByRole('button', { name: /clear location search/i }).click();
  const unselectedDivisions = selector.locator('.ds-chip[aria-pressed="false"]');
  await expect.poll(() => unselectedDivisions.count()).toBeGreaterThanOrEqual(5);
  for (let index = 0; index < 5; index += 1) {
    await unselectedDivisions.first().click();
  }

  await expect(selector.getByText(/selected: 6 ds divisions/i)).toBeVisible();
  const selectedControls = await Promise.all(
    [
      selector.getByRole('button', { name: /clear all selection/i }),
      selector.locator('.ds-selected-tag button').first(),
    ].map((control) =>
      control.evaluate((element) => {
        const box = element.getBoundingClientRect();
        return { width: box.width, height: box.height };
      })
    )
  );
  expect(selectedControls.every((box) => box.width >= 44 && box.height >= 44)).toBe(true);
  await expect(confirm).toBeVisible();
  const confirmAfterSelections = await confirm.boundingBox();
  expect(confirmAfterSelections).not.toBeNull();
  expect(confirmAfterSelections!.y + confirmAfterSelections!.height).toBeLessThanOrEqual(568);
  await confirm.click();

  await expect(selector).toBeHidden();
  await expect(filtersBackdrop).not.toHaveAttribute('inert', '');
  await expect(filtersBackdrop).not.toHaveAttribute('aria-hidden', 'true');
  await expect(locationTrigger).toBeFocused();
  await expect(filtersDialog).toContainText('Filter: 6 area(s) selected');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test('mobile 320x568 owned seller card offers Manage offer and opens Edit Seller Offer while a non-owned buy card still offers View buyer contact', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/');
  await devLogin(page, 'user_seller');

  const ownSellCard = page
    .locator('article[data-mode="sell"]')
    .filter({ hasText: 'Fresh King Coconuts' });
  await expect(ownSellCard).toBeVisible();
  await expect(ownSellCard.getByText(/seller: you/i)).toBeVisible();
  const manageOffer = ownSellCard.getByRole('button', { name: /manage offer/i });
  await expect(manageOffer).toBeVisible();
  await expect(ownSellCard.getByRole('button', { name: /view seller contact/i })).toHaveCount(0);
  await expect(ownSellCard.getByRole('button', { name: /contact seller/i })).toHaveCount(0);

  const manageBox = await manageOffer.boundingBox();
  expect(manageBox).not.toBeNull();
  expect(manageBox!.height).toBeGreaterThanOrEqual(44);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);

  const otherBuyCard = page
    .locator('article[data-mode="buy"]')
    .filter({ hasText: 'Need King Coconuts' });
  await expect(otherBuyCard).toBeVisible();
  await expect(otherBuyCard.getByRole('button', { name: /view buyer contact/i })).toBeVisible();

  await manageOffer.click();
  const editDialog = page.getByRole('dialog', { name: /edit seller offer/i });
  await expect(editDialog).toBeVisible();
  await expect(editDialog.getByText(/king coconut \(thambili\)/i)).toBeVisible();
});

test('mobile seller can safely cancel and complete an offer deletion', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/');
  await devLogin(page, 'user_seller');

  const title = `E2E removable coconuts ${testInfo.retry + 1}`;
  const created = await page.evaluate(async (offerTitle) => {
    const today = new Date();
    const toIsoDate = (offsetDays: number) => {
      const d = new Date(today.getTime() + offsetDays * 86_400_000);
      return d.toISOString().slice(0, 10);
    };
    const response = await fetch('/api/seller/offers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        product_id: 'prod_coconut_thambili',
        title: offerTitle,
        quantity_available: 17,
        quantity_unit: 'piece',
        min_price_lkr_cents: 123400,
        available_from: toIsoDate(1),
        available_to: toIsoDate(30),
        origin_ds_id: 'ds_galle',
        delivery_ds_ids: ['ds_colombo'],
        notes: 'Created only for the deletion journey.',
        status: 'published',
      }),
    });
    if (!response.ok) throw new Error(`Offer setup failed with HTTP ${response.status}`);
    return (await response.json()) as { data: { id: string } };
  }, title);

  let deletedByUi = false;
  try {
    const navigation = page.getByRole('navigation', { name: /primary navigation/i });
    await navigation.getByRole('button', { name: /seller workspace/i }).click();
    await expect(page.getByRole('heading', { name: /seller dashboard/i })).toBeVisible();

    const card = page.locator('.offer-card-item').filter({ hasText: title });
    const deleteButton = card.getByRole('button', { name: `Delete ${title}` });
    await expect(card).toBeVisible();
    await expect(deleteButton).toBeVisible();

    const activeMetric = page
      .getByTestId('metric-band')
      .locator('.metric-card')
      .filter({ hasText: 'Active Offers' })
      .locator('.metric-value');
    const activeBeforeDelete = Number(await activeMetric.textContent());

    await deleteButton.click();
    const dialog = page.getByRole('alertdialog', { name: /delete seller offer/i });
    const cancel = dialog.getByRole('button', { name: /^cancel$/i });
    const confirm = dialog.getByRole('button', { name: /^delete offer$/i });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText(title, { exact: false })).toBeVisible();
    await expect(cancel).toBeFocused();

    const dialogBox = await dialog.boundingBox();
    const actionHeights = await dialog
      .getByRole('button')
      .evaluateAll((buttons) => buttons.map((button) => button.getBoundingClientRect().height));
    expect(dialogBox).not.toBeNull();
    expect(dialogBox!.x).toBeGreaterThanOrEqual(0);
    expect(dialogBox!.x + dialogBox!.width).toBeLessThanOrEqual(320);
    expect(actionHeights.every((height) => height >= 44)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      320
    );

    await cancel.click();
    await expect(dialog).toBeHidden();
    await expect(deleteButton).toBeFocused();

    await deleteButton.click();
    await expect(dialog).toBeVisible();
    await Promise.all([
      page.waitForResponse(
        (response) =>
          response.url().endsWith(`/api/seller/offers/${created.data.id}`) &&
          response.request().method() === 'DELETE' &&
          response.status() === 204
      ),
      confirm.click(),
    ]);
    deletedByUi = true;

    await expect(dialog).toBeHidden();
    await expect(card).toHaveCount(0);
    await expect(page.getByRole('status')).toHaveText('Seller offer deleted.');
    await expect(activeMetric).toHaveText(String(activeBeforeDelete - 1));
    await expect(page.getByRole('heading', { name: /seller dashboard/i })).toBeFocused();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      320
    );

    const deletedStatus = await page.evaluate(async (offerId) => {
      const response = await fetch(`/api/seller/offers/${offerId}`);
      return response.status;
    }, created.data.id);
    expect(deletedStatus).toBe(404);
  } finally {
    if (!deletedByUi) {
      await page
        .evaluate(async (offerId) => {
          await fetch(`/api/seller/offers/${offerId}`, { method: 'DELETE' });
        }, created.data.id)
        .catch(() => undefined);
    }
  }
});

test('mobile feed shows one complete actionable sell listing above the fixed nav', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto('/');

  await Promise.all([
    page.waitForResponse(
      (response) =>
        response.url().includes('/api/marketplace/listings') &&
        response.url().includes('mode=sell') &&
        response.ok()
    ),
    page.getByRole('button', { name: /^sales$/i }).click(),
  ]);

  await expect(page.getByRole('heading', { name: /sales listings/i })).toBeVisible();
  const firstListing = page.getByRole('article').first();
  await expect(firstListing).toBeVisible();
  const listingText = await firstListing.innerText();

  // Every critical sell fact is preserved and clarified in the card.
  expect(listingText).toMatch(/for sale/i);
  expect(listingText).toMatch(/from rs\. .*\/\s*piece|from rs\. .*\/\s*kg/i);
  expect(listingText).toMatch(/quantity/i);
  expect(listingText).toMatch(/available/i);
  expect(listingText).toMatch(/locations/i);
  expect(listingText).toMatch(/test seller/i);
  expect(listingText).toMatch(/contact seller/i);
  // Product English/local names remain visible (a labelled product line exists).
  await expect(firstListing.locator('.list-product-name')).toBeVisible();

  const contactBtn = firstListing.getByRole('button', { name: /view seller contact/i });
  await expect(contactBtn).toBeVisible();

  // Actionable listing fits above the fixed bottom nav without overflow at 375x667.
  const navBox = await page.getByRole('navigation', { name: /primary navigation/i }).boundingBox();
  const cardBox = await firstListing.boundingBox();
  const contactBox = await contactBtn.boundingBox();
  expect(navBox).not.toBeNull();
  expect(cardBox).not.toBeNull();
  expect(contactBox).not.toBeNull();
  expect(cardBox!.height).toBeLessThanOrEqual(250);
  expect(contactBox!.y + contactBox!.height).toBeLessThanOrEqual(navBox!.y);

  // Tappable targets stay >= 44px; no horizontal page overflow.
  const controlHeights = await page.evaluate(() => {
    const els = Array.from(
      document.querySelectorAll<HTMLElement>(
        '.marketplace-mode-tab, .filter-toggle-trigger, .list-contact-btn'
      )
    );
    return els.map((el) => el.getBoundingClientRect().height);
  });
  expect(controlHeights.length).toBeGreaterThan(0);
  expect(controlHeights.every((h) => h >= 44)).toBe(true);
  const decisionTextSizes = await page.evaluate(() => {
    const els = Array.from(
      document.querySelectorAll<HTMLElement>(
        '.list-type-badge, .list-published, .list-product-name, .list-fact dt, .list-fact dd, .list-item-owner'
      )
    );
    return els.map((el) => Number.parseFloat(getComputedStyle(el).fontSize));
  });
  expect(decisionTextSizes.length).toBeGreaterThan(0);
  expect(decisionTextSizes.every((size) => size >= 12)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);

  // Narrow viewport must not overflow and the contact action stays reachable above nav.
  await page.setViewportSize({ width: 320, height: 568 });
  await page.waitForLoadState('load');
  const overflow = await page.evaluate(() => {
    const cards = Array.from(document.querySelectorAll('.marketplace-list-item'));
    const toolbar = document.querySelector('.filter-summary-bar');
    const modeTabs = document.querySelector('.marketplace-mode-tabs');
    return {
      page: document.documentElement.scrollWidth > document.documentElement.clientWidth,
      card: cards.some((c) => c.scrollWidth > c.clientWidth),
      toolbar: toolbar ? toolbar.scrollWidth > toolbar.clientWidth : false,
      modeTabs: modeTabs ? modeTabs.scrollWidth > modeTabs.clientWidth : false,
    };
  });
  expect(overflow).toEqual({ page: false, card: false, toolbar: false, modeTabs: false });

  const navBoxNarrow = await page
    .getByRole('navigation', { name: /primary navigation/i })
    .boundingBox();
  const contactBoxNarrow = await contactBtn.boundingBox();
  expect(navBoxNarrow).not.toBeNull();
  expect(contactBoxNarrow).not.toBeNull();
  expect(contactBoxNarrow!.y + contactBoxNarrow!.height).toBeLessThanOrEqual(navBoxNarrow!.y);
});
