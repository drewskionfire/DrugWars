const { test, expect } = require('@playwright/test');

test.beforeEach(async ({ page }) => {
  page._errors = [];
  page.on('pageerror', error => page._errors.push(`pageerror: ${error.message}`));
  page.on('console', message => {
    if (message.type() === 'error') page._errors.push(`console: ${message.text()}`);
  });
  await page.route('https://fonts.googleapis.com/**', route => route.fulfill({
    status: 200,
    contentType: 'text/css',
    body: '',
  }));
  await page.addInitScript(() => {
    Math.random = () => 0.99;
    try {
      localStorage.setItem('drugWarsHowToSeen', '1');
    } catch {}
  });
  await page.goto('/');
  await page.evaluate(() => enterMiami());
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
});

test.afterEach(async ({ page }) => {
  expect(page._errors, 'browser errors').toEqual([]);
});

async function openMarket(page) {
  await page.locator('#nav-market').click();
  await expect(page.locator('#street-market-modal')).toBeVisible();
}

test('city stock limits how much of a drug can be bought', async ({ page }) => {
  await page.evaluate(() => {
    state.cityInventory[state.location].weed = 1;
  });

  await openMarket(page);
  const weedCard = page.locator('#market-list > div').filter({ hasText: 'WEED' });
  await weedCard.getByRole('button', { name: 'BUY', exact: true }).click();
  await expect(page.locator('#trade-modal')).toBeVisible();
  await expect(page.locator('#slider-max-label')).toHaveText('Max: 1');

  await page.locator('#trade-qty').fill('1');
  await page.locator('#modal-action-btn').click();
  await expect(page.locator('#trade-modal')).toBeHidden();

  const afterBuy = await page.evaluate(() => ({
    stock: state.cityInventory[state.location].weed,
    purchased: state.purchasedInventory.weed,
    owned: state.inventory.weed,
  }));
  expect(afterBuy).toEqual({ stock: 0, purchased: 1, owned: 1 });

  await weedCard.getByRole('button', { name: 'BUY', exact: true }).click();
  await expect(page.locator('#trade-modal')).toBeVisible();
  await expect(page.locator('#slider-max-label')).toHaveText('Max: 0');
});

test('selling gifted units keeps the purchased count tied to purchased units left', async ({ page }) => {
  await page.evaluate(() => {
    state.purchasedInventory.weed = 200;
    state.inventory.weed = 1200; // 200 purchased units plus 1,000 gifted units.
  });

  await openMarket(page);
  const weedCard = page.locator('#market-list > div').filter({ hasText: 'WEED' });
  await weedCard.getByRole('button', { name: 'SELL', exact: true }).click();
  await expect(page.locator('#trade-modal')).toBeVisible();
  await page.locator('#trade-qty').fill('1000');
  await page.locator('#modal-action-btn').click();
  await expect(page.locator('#trade-modal')).toBeHidden();

  const afterGiftSale = await page.evaluate(() => ({
    purchased: state.purchasedInventory.weed,
    owned: state.inventory.weed,
  }));
  expect(afterGiftSale).toEqual({ purchased: 200, owned: 200 });

  await weedCard.getByRole('button', { name: 'SELL', exact: true }).click();
  await expect(page.locator('#trade-modal')).toBeVisible();
  await page.locator('#trade-qty').fill('200');
  await page.locator('#modal-action-btn').click();
  await expect(page.locator('#trade-modal')).toBeHidden();

  const afterPurchasedSale = await page.evaluate(() => ({
    purchased: state.purchasedInventory.weed,
    owned: state.inventory.weed,
  }));
  expect(afterPurchasedSale).toEqual({ purchased: 0, owned: 0 });
});

test('purchased inventory cap limits repeat buys even when city stock remains', async ({ page }) => {
  await page.evaluate(() => {
    state.purchasedInventory.weed = 199;
    state.cityInventory[state.location].weed = 10;
  });

  await openMarket(page);
  const weedCard = page.locator('#market-list > div').filter({ hasText: 'WEED' });
  await weedCard.getByRole('button', { name: 'BUY', exact: true }).click();
  await expect(page.locator('#trade-modal')).toBeVisible();
  await expect(page.locator('#slider-max-label')).toHaveText('Max: 1');

  await page.locator('#trade-qty').fill('1');
  await page.locator('#modal-action-btn').click();
  await expect(page.locator('#trade-modal')).toBeHidden();

  const afterBuy = await page.evaluate(() => ({
    purchased: state.purchasedInventory.weed,
    owned: state.inventory.weed,
  }));
  expect(afterBuy).toEqual({ purchased: 200, owned: 1 });

  await weedCard.getByRole('button', { name: 'BUY', exact: true }).click();
  await expect(page.locator('#trade-modal')).toBeVisible();
  await expect(page.locator('#slider-max-label')).toHaveText('Max: 0');
});
