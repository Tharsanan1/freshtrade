import type { Page } from '@playwright/test';

export async function devLogin(page: Page, userId: string) {
  const transientStatuses = new Set([502, 503, 504]);

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const status = await page.evaluate(async (id: string) => {
      const res = await fetch('/api/dev/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: id }),
      });
      return res.status;
    }, userId);

    if (status >= 200 && status < 300) break;
    if (!transientStatuses.has(status) || attempt === 2) {
      throw new Error(`Dev login failed with HTTP ${status}`);
    }

    await page.waitForTimeout(100 * 2 ** attempt);
  }

  await page.reload();
  await page.locator('.profile-avatar-btn').waitFor({ state: 'visible' });
}
