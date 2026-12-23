import { test, expect } from '@playwright/test';

test('úvodní stránka se načte', async ({ page }) => {
  await page.goto('');
  await expect(page.locator('main > section#uvod')).toHaveCount(1);
});
