import { test, expect, type Locator, type Page } from '@playwright/test';
import { devLogin } from './helpers';

async function expectContentBeforeFixedNav(
  page: Page,
  content: Locator,
  viewport: { width: number; height: number }
) {
  const nav = page.getByRole('navigation', { name: /primary navigation/i });
  const [contentBox, navBox, navPosition, scrollWidth] = await Promise.all([
    content.boundingBox(),
    nav.boundingBox(),
    nav.evaluate((element) => window.getComputedStyle(element).position),
    page.evaluate(() => document.documentElement.scrollWidth),
  ]);
  if (!contentBox || !navBox) throw new Error('Expected dashboard content and mobile navigation');

  expect(contentBox.y).toBeGreaterThanOrEqual(0);
  expect(navBox.y - contentBox.y).toBeGreaterThanOrEqual(40);
  expect(navPosition).toBe('fixed');
  expect(Math.abs(navBox.y + navBox.height - viewport.height)).toBeLessThanOrEqual(1);
  expect(scrollWidth).toBeLessThanOrEqual(viewport.width);
}

test.describe('FreshTrade E2E', () => {
  test('login as buyer, view requests, open matches and see price gap/transport labels', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.locator('h1')).toHaveText('FreshTrade');

    // Dev login as buyer
    await devLogin(page, 'user_buyer');

    // Switch to buyer role
    await page.getByLabel('Workspace', { exact: true }).click();
    await page.getByRole('tab', { name: /buy/i }).click();
    await expect(page.getByRole('heading', { name: /buyer dashboard/i })).toBeVisible();
    const workspace = page.locator('.workspace-view:not([hidden])');

    // View buyer requests (seeded data has requests)
    await expect(workspace.getByText('Need King Coconuts')).toBeVisible();
    await expect(workspace.getByText('Need more King Coconuts')).toBeVisible();

    // Open matches for the Rs. 8 request and see price gap
    const cards = workspace.locator('.card');
    const firstCard = cards.filter({ hasText: 'Need King Coconuts' });
    await firstCard.getByRole('button', { name: /view matches/i }).click();
    await expect(
      page
        .locator('.comp-chip.error')
        .filter({ hasText: /price gap/i })
        .first()
    ).toBeVisible();
    await expect(
      page
        .locator('.comp-chip.success')
        .filter({ hasText: /direct location match/i })
        .first()
    ).toBeVisible();

    // Open matches for the Rs. 11 request and see price match
    const secondCard = cards.filter({ hasText: 'Need more King Coconuts' });
    await secondCard.getByRole('button', { name: /view matches/i }).click();
    await expect(
      page
        .locator('.comp-chip.success')
        .filter({ hasText: /price match/i })
        .first()
    ).toBeVisible();
  });

  test('login as seller, view offers and matches', async ({ page }) => {
    await page.goto('/');

    // Dev login as seller
    await devLogin(page, 'user_seller');

    // Switch to workspace
    await page.getByLabel('Workspace', { exact: true }).click();
    const workspace = page.locator('.workspace-view:not([hidden])');

    // Seller dashboard should show seeded offer
    await expect(workspace.getByText('Fresh King Coconuts')).toBeVisible();

    // View matches for the offer
    const card = workspace.locator('.card').filter({ hasText: 'Fresh King Coconuts' });
    await card.getByRole('button', { name: /view matches/i }).click();
    await expect(
      page
        .locator('.comp-chip.error')
        .filter({ hasText: /price gap/i })
        .first()
    ).toBeVisible();
    await expect(
      page
        .locator('.comp-chip.success')
        .filter({ hasText: /direct location match/i })
        .first()
    ).toBeVisible();
  });

  test('mobile potential matches stay compact without hiding mismatch data', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto('/');

    await devLogin(page, 'user_seller');
    await page.getByRole('button', { name: /seller workspace/i }).click();

    const offer = page.locator('.card').filter({ hasText: 'Fresh King Coconuts' });
    await offer.getByRole('button', { name: /view matches/i }).click();

    const match = offer.getByTestId('match-card').first();
    await expect(match).toBeVisible();
    await expect(match.getByText(/price match/i)).toBeVisible();
    await expect(match.getByText(/full quantity/i)).toBeVisible();
    await expect(match.getByText(/dates overlap/i)).toBeVisible();
    await expect(match.getByText(/location gap/i)).toBeVisible();
    await expect(match.getByText(/no transport found/i)).toBeVisible();
    await expect(match.getByText('1 issue to discuss')).toBeVisible();
    await expect(match.getByText(/strong match/i)).toHaveCount(0);
    await expect(match.locator('.match-signal')).toHaveCount(5);

    const collapsedBox = await match.boundingBox();
    expect(collapsedBox).not.toBeNull();
    // Preserve two-card scanning within a typical 667px mobile viewport.
    expect(collapsedBox!.height).toBeLessThanOrEqual(430);
    const decisionTextMetrics = await match.evaluate((element) => {
      const nodes = Array.from(
        element.querySelectorAll('.comp-chip, .match-signal-detail, .match-readiness span')
      );
      return {
        count: nodes.length,
        smallest: nodes.length
          ? Math.min(...nodes.map((node) => Number.parseFloat(getComputedStyle(node).fontSize)))
          : 0,
      };
    });
    expect(decisionTextMetrics.count).toBeGreaterThan(0);
    expect(decisionTextMetrics.smallest).toBeGreaterThanOrEqual(12);

    const disclosure = match.locator('.match-disclosure-btn');
    await expect(disclosure).toHaveAccessibleName(/view details/i);
    await expect(disclosure).toHaveAttribute('aria-expanded', 'false');
    await disclosure.click();
    await expect(disclosure).toHaveAttribute('aria-expanded', 'true');
    await expect(disclosure).toBeInViewport();
    await expect(match.getByText(/timing & location/i)).toBeVisible();
    await expect(
      match.locator('.match-notes-box').getByText('Notes', { exact: true })
    ).toBeVisible();

    await disclosure.click();
    await page.setViewportSize({ width: 320, height: 568 });
    const narrowOverflow = await page.evaluate(() => ({
      page: document.documentElement.scrollWidth > document.documentElement.clientWidth,
      match: Array.from(document.querySelectorAll('.match-card')).some(
        (element) => element.scrollWidth > element.clientWidth
      ),
      chip: Array.from(document.querySelectorAll('.comp-chip')).some(
        (element) => element.scrollWidth > element.clientWidth
      ),
    }));
    expect(narrowOverflow).toEqual({ page: false, match: false, chip: false });

    const narrowSummaryLayout = await match.evaluate((element) => {
      const header = element.querySelector<HTMLElement>('.match-header')!;
      const title = element.querySelector<HTMLElement>('.buyer-listing-title')!;
      const summary = element.querySelector<HTMLElement>('.match-commercial-summary')!;
      const readiness = element.querySelector<HTMLElement>('.match-readiness')!;
      const headerBox = header.getBoundingClientRect();
      const titleBox = title.getBoundingClientRect();
      const summaryBox = summary.getBoundingClientRect();
      const readinessBox = readiness.getBoundingClientRect();
      const lineCount = (node: HTMLElement, box: DOMRect) => {
        const lineHeight = Number.parseFloat(getComputedStyle(node).lineHeight);
        return Math.round(box.height / lineHeight);
      };

      return {
        readinessBelowSummary: readinessBox.top >= summaryBox.bottom + 4,
        summaryLines: lineCount(summary, summaryBox),
        summaryWidthRatio: summaryBox.width / headerBox.width,
        titleLines: lineCount(title, titleBox),
        titleWidthRatio: titleBox.width / headerBox.width,
      };
    });
    expect(narrowSummaryLayout.readinessBelowSummary).toBe(true);
    expect(narrowSummaryLayout.titleLines).toBeLessThanOrEqual(2);
    expect(narrowSummaryLayout.summaryLines).toBeLessThanOrEqual(2);
    expect(narrowSummaryLayout.titleWidthRatio).toBeGreaterThanOrEqual(0.95);
    expect(narrowSummaryLayout.summaryWidthRatio).toBeGreaterThanOrEqual(0.95);

    await match.getByRole('button', { name: /reveal buyer contact/i }).click();
    const email = match.getByRole('link', { name: /email test buyer/i });
    const call = match.getByRole('link', { name: /call test buyer/i });
    await expect(email).toHaveAttribute('href', 'mailto:buyer@example.com');
    await expect(call).toHaveAttribute('href', 'tel:+94777654321');
    await expect(email).toBeFocused();

    const contactActionBoxes = await match
      .locator('.contact-action')
      .evaluateAll((actions) => actions.map((action) => action.getBoundingClientRect()));
    expect(contactActionBoxes.length).toBeGreaterThan(0);
    expect(contactActionBoxes.every((box) => box.height >= 44 && box.width <= 320)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      320
    );
  });

  test('seller create form is immediately visible on mobile', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');

    await devLogin(page, 'user_seller');

    await page.getByRole('button', { name: /seller workspace/i }).click();
    await page.getByRole('button', { name: /create seller offer/i }).click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('heading', { name: /create seller offer/i })).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Product', exact: true })).toBeVisible();
    await expect(dialog.locator('input[readonly]')).toHaveCount(0);
    await expect(dialog.locator('.quantity-unit-suffix')).toHaveText('piece');
    await expect
      .poll(() =>
        page.evaluate(
          () => document.querySelector('.modal-backdrop')?.parentElement === document.body
        )
      )
      .toBe(true);

    const dialogBox = await page.locator('.modal-panel').boundingBox();
    expect(dialogBox?.y).toBeGreaterThanOrEqual(0);
    expect(dialogBox?.y).toBeLessThanOrEqual(32);

    const publish = dialog.getByRole('button', { name: /publish offer/i });
    const publishBox = await publish.boundingBox();
    expect(publishBox).not.toBeNull();
    expect(publishBox!.y).toBeGreaterThanOrEqual(0);
    expect(publishBox!.y + publishBox!.height).toBeLessThanOrEqual(844);
  });

  test('populated buyer request controls reflow inside a 320px dialog', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto('/');

    await devLogin(page, 'user_buyer');
    await page.getByRole('button', { name: /buyer workspace/i }).click();
    await page
      .getByRole('button', { name: /^edit$/i })
      .first()
      .click();

    const dialog = page.getByRole('dialog', { name: /edit buyer request/i });
    const scrollBody = dialog.locator('.form-modal-scroll');
    await expect(dialog).toBeVisible();

    const layout = await scrollBody.evaluate((body) => {
      const bodyBox = body.getBoundingClientRect();
      const controls = Array.from(
        body.querySelectorAll<HTMLElement>(
          '.form-group input, .form-group select, .form-group textarea, .product-picker-trigger, .ds-selector-trigger, .quantity-unit-suffix'
        )
      ).filter((control) => control.getClientRects().length > 0);

      return {
        clientWidth: body.clientWidth,
        scrollWidth: body.scrollWidth,
        clippedControls: controls
          .filter((control) => {
            const box = control.getBoundingClientRect();
            return box.left < bodyBox.left || box.right > bodyBox.right;
          })
          .map((control) => {
            const box = control.getBoundingClientRect();
            return {
              label: control.id || control.getAttribute('aria-label') || control.className,
              left: box.left,
              right: box.right,
              width: box.width,
            };
          }),
      };
    });

    expect(layout.clippedControls).toEqual([]);
    expect(layout.scrollWidth).toBeLessThanOrEqual(layout.clientWidth);
  });

  test('mobile product drill-down keeps hover and selection visually distinct', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto('/');

    await devLogin(page, 'user_seller');
    await page.getByRole('button', { name: /buyer workspace/i }).click();
    await page
      .getByRole('button', { name: /create (?:buyer request|your first request)/i })
      .click();

    const form = page.getByRole('dialog', { name: /create buyer request/i });
    await form.getByRole('button', { name: 'Product', exact: true }).click();
    let picker = page.getByRole('dialog', { name: /find a product/i });
    await picker.getByRole('button', { name: /fruits 10 items/i }).click();

    let avocado = page.getByRole('button', { name: /^avocado/i });
    const hoveredState = await avocado.evaluate((element) => {
      const style = getComputedStyle(element);
      return {
        background: style.backgroundColor,
        border: style.borderColor,
        boxShadow: style.boxShadow,
        hasCheck: Boolean(element.querySelector('.product-tile-check')),
        hovered: element.matches(':hover'),
      };
    });
    await expect(avocado).toHaveAttribute('aria-pressed', 'false');
    expect(hoveredState.hovered).toBe(true);
    expect(hoveredState.hasCheck).toBe(false);

    await avocado.click();
    await expect(picker).not.toBeVisible();
    await form.getByRole('button', { name: 'Product', exact: true }).click();
    picker = page.getByRole('dialog', { name: /find a product/i });
    await picker.getByRole('button', { name: /fruits 10 items/i }).click();
    avocado = page.getByRole('button', { name: /^avocado/i });

    const selectedState = await avocado.evaluate((element) => {
      const style = getComputedStyle(element);
      return {
        background: style.backgroundColor,
        border: style.borderColor,
        boxShadow: style.boxShadow,
        hasCheck: Boolean(element.querySelector('.product-tile-check')),
      };
    });
    await expect(avocado).toHaveAttribute('aria-pressed', 'true');
    expect(selectedState.hasCheck).toBe(true);
    expect(selectedState.boxShadow).not.toBe('none');
    expect(hoveredState.background).not.toBe(selectedState.background);
    expect(hoveredState.border).not.toBe(selectedState.border);
  });

  test('mobile seller validation recovers from the bottom of the form', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto('/');

    await devLogin(page, 'user_seller');
    await page.getByRole('button', { name: /seller workspace/i }).click();
    await page.getByRole('button', { name: /create seller offer/i }).click();

    const dialog = page.getByRole('dialog', { name: /create seller offer/i });
    const scrollBody = dialog.locator('.form-modal-scroll');
    const notes = dialog.getByLabel(/notes \/ pick-up instructions/i);
    const publish = dialog.getByRole('button', { name: /publish offer/i });
    await notes.fill('Packed in reusable crates');
    await scrollBody.evaluate((element) => {
      element.scrollTop = element.scrollHeight;
    });
    expect(await scrollBody.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);

    await publish.click();

    const summary = dialog.getByRole('alert', { name: /there is a problem/i });
    await expect(summary).toBeVisible();
    await expect(summary).toBeFocused();
    await expect(summary).toBeInViewport();
    await expect(notes).toHaveValue('Packed in reusable crates');

    const location = dialog.getByRole('button', { name: /select seller offer location/i });
    await expect(location).toHaveAttribute('aria-invalid', 'true');
    await expect(location).toHaveAttribute('aria-describedby', /seller-origin-error/);

    await summary.getByRole('link', { name: /please select a specific variety/i }).click();
    await expect(dialog.getByRole('button', { name: 'Product', exact: true })).toBeFocused();
    await summary.getByRole('link', { name: /origin ds division is required/i }).click();
    await expect(location).toBeFocused();

    await scrollBody.evaluate((element) => {
      element.scrollTop = element.scrollHeight;
    });
    await publish.click();
    await expect(summary).toBeFocused();

    const overflow = await page.evaluate(() => {
      const panel = document.querySelector<HTMLElement>('.modal-panel');
      const errorSummary = document.querySelector<HTMLElement>('.form-error-summary');
      return {
        page: document.documentElement.scrollWidth > document.documentElement.clientWidth,
        panel: panel ? panel.scrollWidth > panel.clientWidth : true,
        summary: errorSummary ? errorSummary.scrollWidth > errorSummary.clientWidth : true,
      };
    });
    expect(overflow).toEqual({ page: false, panel: false, summary: false });

    const publishBox = await publish.boundingBox();
    expect(publishBox).not.toBeNull();
    expect(publishBox!.height).toBeGreaterThanOrEqual(44);
    expect(publishBox!.y + publishBox!.height).toBeLessThanOrEqual(568);
  });

  test('seller create form has desktop top breathing room', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/');

    await devLogin(page, 'user_seller');

    await page.getByLabel('Workspace', { exact: true }).click();
    await page.getByRole('button', { name: /create seller offer/i }).click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    const dialogBox = await page.locator('.modal-panel').boundingBox();
    expect(dialogBox?.y).toBeGreaterThanOrEqual(32);
    expect(dialogBox?.y).toBeLessThanOrEqual(96);
  });

  test('login as transporter, view services', async ({ page }) => {
    await page.goto('/');

    // Dev login as transporter
    await devLogin(page, 'user_transporter');

    // Switch to workspace and transporter role
    await page.getByLabel('Workspace', { exact: true }).click();
    await page.getByRole('tab', { name: /transport/i }).click();
    await expect(page.getByRole('heading', { name: /transporter dashboard/i })).toBeVisible();
    const workspace = page.locator('.workspace-view:not([hidden])');

    // Seeded transport service should be visible
    await expect(workspace.getByText('Galle to Colombo route')).toBeVisible();
  });

  test('ds selector polygon map renders and clicking a polygon selects it', async ({ page }) => {
    await page.goto('/');

    // Dev login as seller
    await devLogin(page, 'user_seller');

    // Open create offer form and then the DS selector
    await page.getByLabel('Workspace', { exact: true }).click();
    await page.getByRole('button', { name: /create seller offer/i }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    await page.getByRole('button', { name: /select seller offer location/i }).click();
    await expect(page.getByPlaceholder(/search ds divisions/i)).toBeVisible();

    // Verify SVG polygon map is present
    const svgMap = page.locator('.sri-lanka-svg-map');
    await expect(svgMap).toBeVisible();
    const polygons = svgMap.locator('path');
    await expect(polygons.first()).toBeVisible();
    const polygonCount = await polygons.count();
    expect(polygonCount).toBeGreaterThan(0);

    // Click a polygon (Galle maps from ds_galle4gravets geometry to ds_galle app id)
    const gallePolygon = svgMap.locator('[data-testid="map-polygon-ds_galle"]');
    await gallePolygon.click();

    // Verify selection appears in the summary footer
    await expect(page.getByText(/selected:/i)).toBeVisible();
    await expect(
      page.locator('.ds-selected-tag', { hasText: /galle four gravets/i })
    ).toBeVisible();
  });

  test('mobile ds map pans and pinch-zooms without turning gestures into selections', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto('/');
    await devLogin(page, 'user_seller');

    await page.getByRole('button', { name: /seller workspace/i }).click();
    await page.getByRole('button', { name: /create seller offer/i }).click();
    await page.getByRole('button', { name: /select seller offer location/i }).click();

    const map = page.locator('.sri-lanka-svg-map');
    const polygon = map.locator('[data-testid="map-polygon-ds_galle"]');
    await expect(map).toBeVisible();
    await expect(map).toHaveCSS('touch-action', 'none');
    const contentBox = await page.locator('.selector-content-body').boundingBox();
    const mapViewportBox = await page.locator('.map-view-container').boundingBox();
    expect(contentBox).not.toBeNull();
    expect(mapViewportBox).not.toBeNull();
    const visibleMapHeight = Math.max(
      0,
      Math.min(contentBox!.y + contentBox!.height, mapViewportBox!.y + mapViewportBox!.height) -
        Math.max(contentBox!.y, mapViewportBox!.y)
    );
    expect(visibleMapHeight).toBeGreaterThanOrEqual(110);
    const svgBox = await map.boundingBox();
    expect(svgBox).not.toBeNull();
    expect(svgBox!.y + svgBox!.height).toBeLessThanOrEqual(contentBox!.y + contentBox!.height + 1);
    for (const name of [/zoom in/i, /reset zoom/i, /zoom out/i]) {
      const controlBox = await page.getByRole('button', { name }).boundingBox();
      expect(controlBox).not.toBeNull();
      expect(controlBox!.y).toBeGreaterThanOrEqual(mapViewportBox!.y);
      expect(controlBox!.y + controlBox!.height).toBeLessThanOrEqual(
        contentBox!.y + contentBox!.height + 1
      );
    }
    const initialViewBox = await map.getAttribute('viewBox');
    const initialWidth = Number(initialViewBox?.split(' ')[2]);
    await page.getByRole('button', { name: /zoom in/i }).click();
    await expect.poll(() => map.getAttribute('viewBox')).not.toBe(initialViewBox);
    const zoomedViewBox = await map.getAttribute('viewBox');
    const box = await map.boundingBox();
    expect(box).not.toBeNull();
    const startX = box!.x + box!.width * 0.45;
    const startY = box!.y + box!.height * 0.5;

    await map.dispatchEvent('pointerdown', {
      pointerId: 1,
      pointerType: 'touch',
      isPrimary: true,
      button: 0,
      buttons: 1,
      clientX: startX,
      clientY: startY,
    });
    await map.dispatchEvent('pointermove', {
      pointerId: 1,
      pointerType: 'touch',
      isPrimary: true,
      buttons: 1,
      clientX: startX + 36,
      clientY: startY + 18,
    });
    await map.dispatchEvent('pointerup', {
      pointerId: 1,
      pointerType: 'touch',
      isPrimary: true,
      button: 0,
      clientX: startX + 36,
      clientY: startY + 18,
    });
    await polygon.dispatchEvent('click');

    await expect.poll(() => map.getAttribute('viewBox')).not.toBe(zoomedViewBox);
    await expect(page.getByText(/selected: 0 ds divisions/i)).toBeVisible();

    await page.getByRole('button', { name: /reset zoom/i }).click();
    await expect
      .poll(async () => Number((await map.getAttribute('viewBox'))?.split(' ')[2]))
      .toBe(initialWidth);
    const resetWidth = Number((await map.getAttribute('viewBox'))?.split(' ')[2]);
    await map.dispatchEvent('pointerdown', {
      pointerId: 2,
      pointerType: 'touch',
      isPrimary: true,
      button: 0,
      buttons: 1,
      clientX: startX - 30,
      clientY: startY,
    });
    await map.dispatchEvent('pointerdown', {
      pointerId: 3,
      pointerType: 'touch',
      isPrimary: false,
      button: 0,
      buttons: 1,
      clientX: startX + 30,
      clientY: startY,
    });
    await map.dispatchEvent('pointermove', {
      pointerId: 3,
      pointerType: 'touch',
      isPrimary: false,
      buttons: 1,
      clientX: startX + 75,
      clientY: startY,
    });

    await expect
      .poll(async () => Number((await map.getAttribute('viewBox'))?.split(' ')[2]))
      .toBeLessThan(resetWidth);
    await map.dispatchEvent('pointerup', {
      pointerId: 3,
      pointerType: 'touch',
      isPrimary: false,
      button: 0,
      clientX: startX + 75,
      clientY: startY,
    });
    await map.dispatchEvent('pointerup', {
      pointerId: 2,
      pointerType: 'touch',
      isPrimary: true,
      button: 0,
      clientX: startX - 30,
      clientY: startY,
    });

    await polygon.dispatchEvent('pointerdown', {
      pointerId: 4,
      pointerType: 'touch',
      isPrimary: true,
      button: 0,
      buttons: 1,
      clientX: startX,
      clientY: startY,
    });
    await polygon.dispatchEvent('pointerup', {
      pointerId: 4,
      pointerType: 'touch',
      isPrimary: true,
      button: 0,
      clientX: startX,
      clientY: startY,
    });
    await polygon.dispatchEvent('click');
    await expect(page.getByText(/selected: 1 ds division/i)).toBeVisible();
  });

  test('ds selector confirm action stays reachable with many mobile selections', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto('/');

    await devLogin(page, 'user_transporter');

    await page.getByRole('button', { name: /transporter workspace/i }).click();
    await page.getByRole('button', { name: /create transport service/i }).click();
    await page.getByRole('button', { name: /select pickup locations/i }).click();

    // Switch to District tab where list view is available
    await page.getByRole('button', { name: /^district$/i }).click();
    await page.locator('button.sub-view-btn', { hasText: 'List' }).click();

    // Wait for district cards to load and click first 5
    await page.locator('.area-card').first().waitFor();
    const cards = page.locator('.area-card');
    for (let i = 0; i < 5; i++) {
      await cards.nth(i).click();
    }

    // Verify selections were made (districts contain multiple DS divisions)
    await expect(page.getByText(/selected:/i)).toBeVisible();

    const confirm = page.getByRole('button', { name: /confirm selection/i });
    await expect(confirm).toBeVisible();

    const box = await confirm.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.y).toBeGreaterThanOrEqual(0);
    expect(box!.y + box!.height).toBeLessThanOrEqual(568);
  });

  test('mobile persona dashboards keep the first offer/empty-state peeking above the fixed nav', async ({
    page,
  }) => {
    for (const viewport of [
      { width: 375, height: 667 },
      { width: 320, height: 568 },
    ]) {
      await page.setViewportSize(viewport);
      await page.goto('/');

      await devLogin(page, 'user_seller');
      await page.getByRole('button', { name: /seller workspace/i }).click();
      const workspace = page.locator('.workspace-view:not([hidden])');
      const navigation = page.getByRole('navigation', { name: /primary navigation/i });

      const sellerBand = workspace.getByTestId('metric-band');
      await expect(sellerBand).toBeVisible();
      expect((await sellerBand.evaluate((el) => el.tagName)).toLowerCase()).toBe('dl');
      await expect(sellerBand).toHaveAttribute('aria-label', 'Seller activity summary');
      await expect(workspace.getByRole('heading', { name: /^your offers$/i })).toBeVisible();
      await expect(sellerBand.getByText('Active Offers')).toBeVisible();
      await expect(sellerBand.locator('dt')).toHaveCount(4);
      await expect(sellerBand.locator('dd')).toHaveCount(4);
      await expectContentBeforeFixedNav(
        page,
        workspace.locator('.offer-card-item').first(),
        viewport
      );

      await navigation.getByRole('button', { name: /buyer workspace/i }).click();
      await expect(page.getByRole('heading', { name: /^buyer dashboard/i })).toBeVisible();
      await expect(workspace.getByTestId('metric-band')).toHaveCount(0);
      await expect(
        workspace.getByRole('heading', { name: /^no buyer requests yet$/i })
      ).toBeVisible();
      const buyerCreateActions = workspace.getByRole('button', { name: /create.*request/i });
      const buyerEmptyAction = workspace.getByRole('button', {
        name: /^create your first request$/i,
      });
      await expect(buyerCreateActions).toHaveCount(1);
      await expectContentBeforeFixedNav(page, buyerEmptyAction, viewport);
      await expectContentBeforeFixedNav(page, workspace.locator('.empty-state-card'), viewport);

      await navigation.getByRole('button', { name: /transporter workspace/i }).click();
      await expect(page.getByRole('heading', { name: /^transporter dashboard/i })).toBeVisible();
      await expect(workspace.getByTestId('metric-band')).toHaveCount(0);
      await expect(
        workspace.getByRole('heading', { name: /^no transport services yet$/i })
      ).toBeVisible();
      const transportCreateActions = workspace.getByRole('button', { name: /create.*service/i });
      const transportEmptyAction = workspace.getByRole('button', {
        name: /^create your first service$/i,
      });
      await expect(transportCreateActions).toHaveCount(1);
      await expectContentBeforeFixedNav(page, transportEmptyAction, viewport);
      await expectContentBeforeFixedNav(page, workspace.locator('.empty-state-card'), viewport);

      await page.context().clearCookies();
    }
  });

  test('transporter form segmented controls stay accessible and inline at 320x568', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto('/');

    await devLogin(page, 'user_transporter');
    await page.getByRole('button', { name: /transporter workspace/i }).click();
    await expect(page.getByRole('heading', { name: /transporter dashboard/i })).toBeVisible();
    await page.getByRole('button', { name: /create transport service/i }).click();

    const dialog = page.getByRole('dialog');

    await expect(dialog.getByRole('radiogroup', { name: /trip direction/i })).toBeVisible();
    await expect(dialog.getByRole('radiogroup', { name: /schedule/i })).toBeVisible();
    await expect(dialog.getByRole('radio', { name: /one way/i })).toBeVisible();
    await expect(dialog.getByRole('radio', { name: /round trip/i })).toBeVisible();
    await expect(dialog.getByRole('radio', { name: /one-off/i })).toBeVisible();
    await expect(dialog.getByRole('radio', { name: /weekly/i })).toBeVisible();

    // No horizontal overflow at 320px
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      320
    );

    // Each option is at least 44px tall
    const oneWayHeight = await dialog
      .getByRole('radio', { name: /one way/i })
      .evaluate((el) => el.closest('label')?.getBoundingClientRect().height ?? 0);
    expect(oneWayHeight).toBeGreaterThanOrEqual(44);

    // Native arrow-key behaviour: focus One way, ArrowRight selects Round trip
    await dialog.getByRole('radio', { name: /one way/i }).focus();
    await page.keyboard.press('ArrowRight');
    await expect(dialog.getByRole('radio', { name: /round trip/i })).toBeChecked();

    // Weekly reveals weekday controls
    await dialog.getByRole('radio', { name: /weekly/i }).click();
    await expect(dialog.getByRole('button', { name: /^mon$/i })).toBeVisible();
    const monBox = await dialog.getByRole('button', { name: /^mon$/i }).boundingBox();
    expect(monBox?.height ?? 0).toBeGreaterThanOrEqual(44);

    // Route via trigger is reachable
    const viaTrigger = dialog.getByRole('button', { name: /select via locations/i });
    await viaTrigger.scrollIntoViewIfNeeded();
    await expect(viaTrigger).toBeInViewport();

    // Sticky Publish service action stays within the viewport
    const publish = dialog.getByRole('button', { name: /publish service/i });
    await expect(publish).toBeInViewport();
  });
});
