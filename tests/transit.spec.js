const { test, expect } = require('@playwright/test');

test.beforeEach(async ({ page }) => {
  page._dialogs = [];
  page._errors = [];
  page.on('dialog', async dialog => { page._dialogs.push(dialog.message()); await dialog.accept(); });
  page.on('pageerror', error => page._errors.push(`pageerror: ${error.message}`));
  page.on('console', message => { if (message.type() === 'error') page._errors.push(`console: ${message.text()}`); });
  await page.route('https://fonts.googleapis.com/**', route => route.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await page.addInitScript(() => { Math.random = () => 0.99; try { localStorage.setItem('drugWarsHowToSeen', '1'); } catch {} });
  await page.goto('/');
  await page.evaluate(() => enterMiami());
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
});

test.afterEach(async ({ page }) => {
  expect(page._dialogs, 'unexpected browser dialog').toEqual([]);
  expect(page._errors, 'browser errors').toEqual([]);
});

test('transit modal opens on cross-state travel with drugs', async ({ page }) => {
  await page.evaluate(() => {
    state.inventory.cocaine = 5;
    state.costBasis.cocaine = 1000;
    updateUI();
  });
  await page.locator('#nav-travel').click();
  await expect(page.locator('#travel-modal')).toBeVisible();
  await page.locator('#travel-list > div').filter({ hasText: 'ATLANTA' }).getByRole('button', { name: 'TRAVEL', exact: true }).click();
  await expect(page.locator('#travel-modal')).toBeHidden();
  await expect(page.locator('#transit-modal')).toBeVisible();
});

test('stealth delivery preserves inventory', async ({ page }) => {
  await page.evaluate(() => {
    state.inventory.cocaine = 5;
    state.costBasis.cocaine = 1000;
    updateUI();
  });
  await page.locator('#nav-travel').click();
  await page.locator('#travel-list > div').filter({ hasText: 'ATLANTA' }).getByRole('button', { name: 'TRAVEL', exact: true }).click();
  await expect(page.locator('#transit-modal')).toBeVisible();
  await page.getByRole('button', { name: 'STEALTH DELIVERY', exact: true }).click();
  await expect(page.locator('#transit-modal')).toBeHidden();
  const inventory = await page.evaluate(() => state.inventory.cocaine);
  expect(inventory).toBe(5);
});

test('scent spray can be bought in the gun shop', async ({ page }) => {
  await page.evaluate(() => { state.cash = 5000; updateUI(); });
  await page.locator('#nav-guns').click();
  await expect(page.locator('#gun-modal')).toBeVisible();
  await page.locator('#scent-spray-btn').click();
  const spray = await page.evaluate(() => state.scentSpray);
  expect(spray).toBe(1);
});
