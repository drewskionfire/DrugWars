const { test, expect } = require('@playwright/test');

const SAVE_KEY = 'drugWarsSave';

test.beforeEach(async ({ page }) => {
  page._dialogs = [];
  page._errors = [];

  page.on('dialog', async dialog => {
    page._dialogs.push(dialog.message());
    await dialog.accept();
  });
  page.on('pageerror', error => page._errors.push(`pageerror: ${error.message}`));
  page.on('console', message => {
    if (message.type() === 'error') page._errors.push(`console: ${message.text()}`);
  });

  await page.addInitScript(() => {
    Math.random = () => 0.99;
    try {
      sessionStorage.setItem('drugWarsBootSkipped', '1');
      localStorage.setItem('drugWarsHowToSeen', '1');
    } catch {}
  });

  await page.goto('/');
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
});

test.afterEach(async ({ page }) => {
  expect(page._dialogs, 'unexpected browser dialog').toEqual([]);
  expect(page._errors, 'browser errors').toEqual([]);
});

async function startRunWithRoll(page, roll) {
  await page.evaluate(value => {
    Math.random = () => value;
    initGame('classic');
  }, roll);
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
}

async function setTravelRandom(page, priceRoll, raidRoll = 0.99) {
  await page.evaluate(({ priceRoll: prices, raidRoll: raid }) => {
    let remaining = LOCATIONS.length * DRUG_DATA.length + (prices < 0.4 ? 2 : 1);
    Math.random = () => (remaining-- > 0 ? prices : raid);
  }, { priceRoll, raidRoll });
}

async function travelTo(page, destination, priceRoll) {
  await setTravelRandom(page, priceRoll);
  await page.locator('#nav-travel').click();
  await expect(page.locator('#travel-modal')).toBeVisible();
  await page.locator('#travel-list > div')
    .filter({ hasText: destination })
    .getByRole('button', { name: 'TRAVEL', exact: true })
    .click();
  await expect(page.locator('#travel-modal')).toBeHidden();
  await expect(page.locator('#police-modal')).toBeHidden();
}

async function buyInMarket(page, drugName, qty) {
  await page.locator('#nav-market').click();
  await expect(page.locator('#street-market-modal')).toBeVisible();
  await page.locator('#market-list > div').filter({ hasText: drugName }).getByRole('button', { name: 'BUY', exact: true }).click();
  await expect(page.locator('#trade-modal')).toBeVisible();
  if (qty === 'MAX') {
    await page.locator('#trade-modal button').filter({ hasText: /^MAX$/ }).click();
  } else {
    await page.locator('#trade-qty').fill(String(qty));
  }
  await page.locator('#modal-action-btn').click();
  await expect(page.locator('#trade-modal')).toBeHidden();
  await page.locator('#street-market-modal [aria-label="Close Street Market"]').click();
  await expect(page.locator('#street-market-modal')).toBeHidden();
}

async function openCompare(page) {
  await page.getByRole('button', { name: 'Compare Prices' }).click();
  await expect(page.locator('#price-compare-modal')).toBeVisible();
}

async function closeCompare(page) {
  await page.locator('#price-compare-modal [aria-label="Close Price Comparison"]').click();
  await expect(page.locator('#price-compare-modal')).toBeHidden();
}

test('coat deals shows the best known sell city and profit per unit for owned drugs', async ({ page }) => {
  await openCompare(page);
  await expect(page.locator('#coat-deals-count')).toHaveText('0 ITEMS');
  await expect(page.locator('#coat-deals-list')).toContainText('Your coat is empty. Buy goods to see the best known sell city and profit per unit.');
  await expect(page.locator('#coat-deals-list [data-deal-drug]')).toHaveCount(0);
  await closeCompare(page);

  // Day 1 low prices: LUDES costs $20 in Miami. Two units cost $40 ($20 each).
  await startRunWithRoll(page, 0.2);
  await buyInMarket(page, 'LUDES', 2);
  expect(await page.evaluate(() => ({
    ludes: state.inventory.ludes,
    basis: state.costBasis.ludes,
    price: state.prices.ludes,
    seenSell: state.priceNotebook.MIAMI.sellPrices.ludes,
  }))).toEqual({ ludes: 2, basis: 40, price: 20, seenSell: 23 });

  // Miami is dangerous: $20 + 15% = $23. Profit is $3 per unit.
  await openCompare(page);
  await expect(page.locator('#coat-deals-count')).toHaveText('1 ITEM');
  let deal = page.locator('#coat-deals-list [data-deal-drug="ludes"]');
  await expect(deal).toContainText('LUDES ×2');
  await expect(deal).toContainText('Best sell: MIAMI $23/unit');
  await expect(deal).toContainText('PROFIT +$3/UNIT');
  await closeCompare(page);

  // A dangerous city with high prices pays $59 + 15% = $67 per unit.
  await travelTo(page, 'WEST PALM BEACH', 0.99);
  await expect(page.locator('#day-text')).toHaveText('DAY 2 / 30');
  await openCompare(page);
  deal = page.locator('#coat-deals-list [data-deal-drug="ludes"]');
  await expect(deal).toContainText('Best sell: WEST PALM BEACH $67/unit');
  await expect(deal).toContainText('PROFIT +$47/UNIT');
});

test('coat deals uses the average cost and prefers the current city on a price tie', async ({ page }) => {
  await startRunWithRoll(page, 0.2);
  await buyInMarket(page, 'LUDES', 1); // $20 in Miami.
  await travelTo(page, 'WEST PALM BEACH', 0.5); // Day 2: LUDES $35, dangerous sell $40.
  await buyInMarket(page, 'LUDES', 1); // $35 in West Palm Beach.
  // Total cost $55 for 2 units: average $27.50. Best sell $40. Profit $12.50 -> $13.
  await openCompare(page);
  let deal = page.locator('#coat-deals-list [data-deal-drug="ludes"]');
  await expect(deal).toContainText('LUDES ×2');
  await expect(deal).toContainText('Best sell: WEST PALM BEACH $40/unit');
  await expect(deal).toContainText('PROFIT +$13/UNIT');
  await closeCompare(page);

  // Same sell price in Miami and West Palm Beach on day 1-2. The current city wins.
  await startRunWithRoll(page, 0.2);
  await buyInMarket(page, 'LUDES', 1);
  await travelTo(page, 'WEST PALM BEACH', 0.2); // Day 2: LUDES $20, dangerous sell $23.
  await openCompare(page);
  deal = page.locator('#coat-deals-list [data-deal-drug="ludes"]');
  await expect(deal).toContainText('Best sell: WEST PALM BEACH $23/unit');
  await expect(deal).toContainText('PROFIT +$3/UNIT');
});

test('coat deals covers faction exclusive drugs in the coat', async ({ page }) => {
  await page.evaluate(() => {
    state.cash = 50000;
    updateUI();
  });
  await buyInMarket(page, 'PURE FLAKE', 1);
  expect(await page.evaluate(() => ({
    flake: state.inventory.flake,
    basis: state.costBasis.flake,
    seenSell: state.priceNotebook.MIAMI.sellPrices.flake,
  }))).toEqual({ flake: 1, basis: 32000, seenSell: 36800 });

  await openCompare(page);
  const deal = page.locator('#coat-deals-list [data-deal-drug="flake"]');
  await expect(deal).toContainText('PURE FLAKE ×1');
  await expect(deal).toContainText('Best sell: MIAMI $36,800/unit');
  await expect(deal).toContainText('PROFIT +$4,800/UNIT');
});

test('coat deals works with notebook saves made before sell prices were stored', async ({ page }) => {
  await startRunWithRoll(page, 0.2);
  await buyInMarket(page, 'LUDES', 2); // $20 each, $40 total.
  await travelTo(page, 'FT. LAUDERDALE', 0.99); // Day 2: LUDES $59, safe sell $59.
  const stripped = await page.evaluate(key => {
    const raw = JSON.parse(localStorage.getItem(key));
    for (const entry of Object.values(raw.priceNotebook)) delete entry.sellPrices;
    localStorage.setItem(key, JSON.stringify(raw));
    return raw;
  }, SAVE_KEY);
  expect(stripped.priceNotebook.MIAMI.sellPrices).toBeUndefined();

  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 2 / 30');
  await expect(page.locator('#current-location')).toHaveText('FT. LAUDERDALE');

  await openCompare(page);
  const deal = page.locator('#coat-deals-list [data-deal-drug="ludes"]');
  await expect(deal).toContainText('Best sell: FT. LAUDERDALE $59/unit');
  await expect(deal).toContainText('PROFIT +$39/UNIT');
});
