import { expect, test } from '@playwright/test';

const breakpoints = [
  { name: 'iphone-se', width: 375, height: 667 },
  { name: 'iphone-12', width: 390, height: 844 },
  { name: 'iphone-14-pro-max', width: 430, height: 932 },
  { name: 'galaxy-s8', width: 360, height: 740 },
  { name: 'ipad', width: 768, height: 1024 },
  { name: 'desktop-sm', width: 1024, height: 768 },
  { name: 'desktop-md', width: 1280, height: 800 },
  { name: 'desktop-lg', width: 1440, height: 900 },
];

for (const bp of breakpoints) {
  test(`screenshot marketplace filters at ${bp.name}`, async ({ page }) => {
    const isMobile = bp.width <= 640;
    await page.setViewportSize({ width: bp.width, height: bp.height });
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await page.addStyleTag({ content: '.app-header-nav { position: static !important; }' });
    await page.waitForTimeout(500);

    // Screenshot the filter summary bar (collapsed state — always visible)
    const summaryBar = page.locator('.filter-summary-bar');
    if (await summaryBar.isVisible().catch(() => false)) {
      await summaryBar.screenshot({ path: `e2e/screenshots/marketplace-summary-${bp.name}.png` });
    }

    // Click to expand filters
    const toggleBtn = page.locator('.filter-toggle-trigger');
    if (await toggleBtn.isVisible().catch(() => false)) {
      await toggleBtn.click();
      await page.waitForTimeout(300);
    }

    // Screenshot the expanded marketplace filters section
    const filterSection = page.locator('.marketplace-filters');
    if (await filterSection.isVisible().catch(() => false)) {
      if (isMobile) {
        await page.screenshot({ path: `e2e/screenshots/marketplace-filters-${bp.name}.png` });
        await page.getByRole('button', { name: /close filters & sort/i }).click();
      } else {
        await page.evaluate(() => {
          document.querySelector('.marketplace-filters')?.scrollIntoView({ block: 'center' });
        });
        await filterSection.screenshot({
          path: `e2e/screenshots/marketplace-filters-${bp.name}.png`,
        });
      }
    }

    // Also screenshot the hero section
    const heroSection = page.locator('.marketplace-hero');
    if (await heroSection.isVisible().catch(() => false)) {
      await heroSection.screenshot({ path: `e2e/screenshots/marketplace-hero-${bp.name}.png` });
    }
  });
}

const filterStateBreakpoints = [
  { name: 'mobile', width: 375, height: 667 },
  { name: 'desktop', width: 1440, height: 900 },
];

for (const bp of filterStateBreakpoints) {
  test(`screenshot marketplace filter states at ${bp.name}`, async ({ page }) => {
    const isMobile = bp.width <= 640;
    await page.setViewportSize({ width: bp.width, height: bp.height });
    await page.goto('/');
    await page.waitForLoadState('load');
    await page.addStyleTag({ content: '.app-header-nav { position: static !important; }' });

    const summaryBar = page.locator('.filter-summary-bar');
    await summaryBar.screenshot({
      path: `e2e/screenshots/marketplace-filter-state-collapsed-${bp.name}.png`,
    });

    await page.getByRole('button', { name: /^wanted$/i }).click();
    await summaryBar.screenshot({
      path: `e2e/screenshots/marketplace-filter-state-type-${bp.name}.png`,
    });

    await page.locator('.filter-toggle-trigger').click();
    await page.waitForTimeout(250);
    if (isMobile) {
      await page.screenshot({
        path: `e2e/screenshots/marketplace-filter-state-expanded-${bp.name}.png`,
      });
    } else {
      await page.evaluate(() => {
        document.querySelector('.marketplace-filters')?.scrollIntoView({ block: 'center' });
      });
      await page.locator('.marketplace-filters').screenshot({
        path: `e2e/screenshots/marketplace-filter-state-expanded-${bp.name}.png`,
      });
    }

    const filterSurface = isMobile
      ? page.getByRole('dialog', { name: /filters & sort/i })
      : page.locator('.marketplace-filters');
    await filterSurface.getByRole('spinbutton', { name: /minimum price/i }).fill('500');
    await filterSurface.getByRole('spinbutton', { name: /maximum price/i }).fill('1000');
    await filterSurface.getByRole('combobox', { name: /sort listings by/i }).selectOption('price');
    await filterSurface.getByRole('combobox', { name: /sort order/i }).selectOption('asc');

    if (isMobile) {
      await filterSurface.getByRole('button', { name: /show results/i }).click();
      await expect(filterSurface).toBeHidden();
    } else {
      await page.locator('.filter-btn-search').click();
      await expect(page.locator('.filter-collapsible-wrapper')).toHaveClass(/is-collapsed/);
    }
    await summaryBar.screenshot({
      path: `e2e/screenshots/marketplace-filter-state-multiple-${bp.name}.png`,
    });
  });
}

test('screenshot mobile primary journeys', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/');
  await page.waitForLoadState('load');
  await expect(page.getByRole('navigation', { name: /primary navigation/i })).toBeVisible();

  await page.screenshot({
    path: 'e2e/screenshots/mobile-marketplace-navigation.png',
  });

  await page.getByRole('button', { name: /developer sign in/i }).click();
  await page.getByRole('button', { name: /seller workspace/i }).click();
  await expect(page.getByRole('heading', { name: /seller dashboard/i })).toBeVisible();
  await expect(page.locator('#count-active')).toHaveText('3');
  const firstOffer = page.locator('.card').filter({ hasText: 'Fresh King Coconuts' });
  await expect(firstOffer).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await page.waitForTimeout(300);
  await page.screenshot({
    path: 'e2e/screenshots/mobile-seller-overview.png',
  });

  await firstOffer.getByRole('button', { name: /view matches/i }).click();
  const firstMatch = firstOffer.getByTestId('match-card').first();
  await expect(firstMatch).toBeVisible();
  await page.waitForTimeout(500);
  await page.addStyleTag({ content: '.mobile-primary-nav { display: none !important; }' });
  await firstMatch.screenshot({
    path: 'e2e/screenshots/mobile-seller-matches.png',
  });
});
