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

test('coat deals shows the best sell city and profit per unit for owned drugs', async ({ page }) => {
  await openCompare(page);
  await expect(page.locator('#coat-deals-count')).toHaveText('0 ITEMS');
  await expect(page.locator('#coat-deals-list')).toContainText('Your coat is empty. Buy goods to see the best sell city and profit per unit.');
  await expect(page.locator('#coat-deals-list [data-deal-drug]')).toHaveCount(0);
  await closeCompare(page);

  // Day 1 low prices: LUDES starts at $35 in Miami. Roll 0.2 is -6%: $33. Two units cost $66.
  await startRunWithRoll(page, 0.2);
  await buyInMarket(page, 'LUDES', 2);
  expect(await page.evaluate(() => ({
    ludes: state.inventory.ludes,
    basis: state.costBasis.ludes,
    price: state.prices.ludes,
    seenSell: state.priceNotebook.MIAMI.sellPrices.ludes,
  }))).toEqual({ ludes: 2, basis: 66, price: 33, seenSell: 37 });

  // Roll 0.2 gives ATLANTA a base LUDES price of $35. The danger bonus pays $40 per unit. Profit is $7 per unit.
  await openCompare(page);
  await expect(page.locator('#coat-deals-count')).toHaveText('1 ITEM');
  let deal = page.locator('#coat-deals-list [data-deal-drug="ludes"]');
  await expect(deal).toContainText('LUDES ×2');
  await expect(deal).toContainText('Best sell: ATLANTA $40/unit');
  await expect(deal).toContainText('PROFIT +$7/UNIT');
  await closeCompare(page);

  // Roll 0.99 gives ATLANTA a base LUDES price of $41. The danger bonus pays $47 per unit. Profit is $14 per unit.
  await travelTo(page, 'WEST PALM BEACH', 0.99);
  await expect(page.locator('#day-text')).toHaveText('DAY 2 / 30');
  await openCompare(page);
  deal = page.locator('#coat-deals-list [data-deal-drug="ludes"]');
  await expect(deal).toContainText('Best sell: ATLANTA $47/unit');
  await expect(deal).toContainText('PROFIT +$14/UNIT');
});

test('coat deals uses the average cost and prefers the current city on a price tie', async ({ page }) => {
  await startRunWithRoll(page, 0.2);
  await buyInMarket(page, 'LUDES', 1); // $33 in Miami.
  await travelTo(page, 'WEST PALM BEACH', 0.5); // Day 2 prices equal the city start prices.
  await buyInMarket(page, 'LUDES', 1); // $35 in West Palm Beach.
  // Total cost $68 for 2 units: average $34. Best sell in dangerous ATLANTA is $42. Profit $8.
  await openCompare(page);
  let deal = page.locator('#coat-deals-list [data-deal-drug="ludes"]');
  await expect(deal).toContainText('LUDES ×2');
  await expect(deal).toContainText('Best sell: ATLANTA $42/unit');
  await expect(deal).toContainText('PROFIT +$8/UNIT');
  await closeCompare(page);

  // With every city at the same LUDES price, all dangerous cities tie at $37. The current city wins.
  await startRunWithRoll(page, 0.2);
  await buyInMarket(page, 'LUDES', 1);
  await travelTo(page, 'WEST PALM BEACH', 0.2); // Day 2.
  await page.evaluate(() => {
    LOCATION_NAMES.forEach(loc => { state.locationPrices[loc].ludes = 33; });
    updateUI();
  });
  await openCompare(page);
  deal = page.locator('#coat-deals-list [data-deal-drug="ludes"]');
  await expect(deal).toContainText('Best sell: WEST PALM BEACH $37/unit');
  await expect(deal).toContainText('PROFIT +$4/UNIT');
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

test('coat deals uses live prices when a notebook save has no sell prices', async ({ page }) => {
  await startRunWithRoll(page, 0.2);
  await buyInMarket(page, 'LUDES', 2); // $33 each, $66 total.
  await travelTo(page, 'FT. LAUDERDALE', 0.99); // Day 2 roll 0.99 gives ATLANTA a base of $41 and a dangerous sell of $47.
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
  await expect(deal).toContainText('Best sell: ATLANTA $47/unit');
  await expect(deal).toContainText('PROFIT +$14/UNIT');
});

test('coat deals drops the cocaine high sell bonus after the high ends', async ({ page }) => {
  await page.evaluate(() => {
    state.cash = 80000;
    updateUI();
  });
  await buyInMarket(page, 'COCAINE', 2);
  // Use 1 unit in the Trap House: the high starts in MIAMI, and 1 unit stays in the coat.
  await page.locator('#trap-house-btn').click();
  await expect(page.locator('#trap-house-modal')).toBeVisible();
  await page.locator('#test-stash-btn').click();
  await expect(page.locator('#stash-tester')).toBeVisible();
  await page.locator('#stash-tester [data-use-drug="cocaine"]').click();
  await expect(page.locator('#trap-high')).toHaveText('COCAINE — 3 days left');
  await page.locator('#trap-house-modal [aria-label="Close Trap House"]').click();
  await expect(page.locator('#trap-house-modal')).toBeHidden();
  expect(await page.evaluate(() => ({
    price: state.prices.cocaine,
    high: state.high && state.high.drugId,
    remaining: state.high && state.high.remaining,
    highCity: state.high && state.high.city,
    seenSell: state.priceNotebook.MIAMI.sellPrices.cocaine,
    seenBase: state.priceNotebook.MIAMI.sellPricesBase,
    liveSell: getSellPrice(state.prices.cocaine, 'MIAMI'),
  }))).toEqual({
    price: 21960,
    high: 'cocaine',
    remaining: 3,
    highCity: 'MIAMI',
    seenSell: 25253,
    seenBase: true,
    liveSell: 21960,
  });

  // The high started in MIAMI, so local sales pay the buy price: no same-city loop.
  // Other cities get +25%, so dangerous HOUSTON pays $34,092 per unit.
  await openCompare(page);
  let deal = page.locator('#coat-deals-list [data-deal-drug="cocaine"]');
  await expect(deal).toContainText('Best sell: HOUSTON $34,092/unit');
  await expect(deal).toContainText('PROFIT +$12,132/UNIT');
  await closeCompare(page);

  // In another city the high still adds +25%. HOUSTON starts COCAINE at $21,600: base sell $24,839, then $31,048 with the high.
  await travelTo(page, 'FT. LAUDERDALE', 0.5);
  await expect(page.locator('#day-text')).toHaveText('DAY 2 / 30');
  await openCompare(page);
  deal = page.locator('#coat-deals-list [data-deal-drug="cocaine"]');
  await expect(deal).toContainText('Best sell: HOUSTON $31,048/unit');
  await expect(deal).toContainText('PROFIT +$9,088/UNIT');
  await closeCompare(page);

  // Two more travel days end the cocaine high. The old +25% bonus must be gone.
  await travelTo(page, 'KEY LARGO', 0.5);
  await expect(page.locator('#day-text')).toHaveText('DAY 3 / 30');
  await travelTo(page, 'PALM BAY', 0.5);
  await expect(page.locator('#day-text')).toHaveText('DAY 4 / 30');
  expect(await page.evaluate(() => ({
    high: state.high,
    seenMiami: state.priceNotebook.MIAMI.sellPrices.cocaine,
    seenFtl: state.priceNotebook['FT. LAUDERDALE'].sellPrices.cocaine,
  }))).toEqual({ high: null, seenMiami: 25253, seenFtl: 20400 });

  await openCompare(page);
  deal = page.locator('#coat-deals-list [data-deal-drug="cocaine"]');
  await expect(deal).toContainText('Best sell: HOUSTON $24,839/unit');
  await expect(deal).toContainText('PROFIT +$2,879/UNIT');
  await expect(deal).not.toContainText('31,048');
});

test('coat deals and live sell prices apply the current faction status instead of an old friendly bonus', async ({ page }) => {
  await startRunWithRoll(page, 0.2);
  await page.evaluate(() => {
    state.cash = 5000;
    adjustFactionReputation('MIAMI', 40);
    updateUI();
  });
  expect(await page.evaluate(() => getFactionStatusForLocation('MIAMI'))).toBe('Friendly');
  await buyInMarket(page, 'LUDES', 1); // Friendly buy price: floor(33 * 0.5) = $16.
  expect(await page.evaluate(() => ({
    price: state.priceNotebook.MIAMI.prices.ludes,
    seenSell: state.priceNotebook.MIAMI.sellPrices.ludes,
    basis: state.costBasis.ludes,
    miamiSell: getKnownSellPrice('MIAMI', 'ludes'),
  }))).toEqual({ price: 16, seenSell: 37, basis: 16, miamiSell: 18 });

  // Friendly FL halves Miami to $18, but neutral dangerous ATLANTA pays $40. Profit is $40 - $16 = $24.
  await openCompare(page);
  let deal = page.locator('#coat-deals-list [data-deal-drug="ludes"]');
  await expect(deal).toContainText('Best sell: ATLANTA $40/unit');
  await expect(deal).toContainText('PROFIT +$24/UNIT');
  await closeCompare(page);

  // Drop to neutral (0) and travel away. The old friendly bonus must not remain.
  await page.evaluate(() => {
    adjustFactionReputation('MIAMI', -40);
    updateUI();
  });
  expect(await page.evaluate(() => ({
    status: getFactionStatusForLocation('MIAMI'),
    miamiSell: getKnownSellPrice('MIAMI', 'ludes'),
  }))).toEqual({ status: 'Neutral', miamiSell: 37 });
  await travelTo(page, 'FT. LAUDERDALE', 0.99);
  await expect(page.locator('#day-text')).toHaveText('DAY 2 / 30');
  await openCompare(page);
  deal = page.locator('#coat-deals-list [data-deal-drug="ludes"]');
  await expect(deal).toContainText('Best sell: ATLANTA $47/unit');
  await expect(deal).toContainText('PROFIT +$31/UNIT');
  await expect(deal).not.toContainText('$18');
  await closeCompare(page);

  // Friendly again: the current discount applies to every live city price.
  await page.evaluate(() => {
    adjustFactionReputation('FT. LAUDERDALE', 40);
    updateUI();
  });
  expect(await page.evaluate(() => getFactionStatusForLocation('FT. LAUDERDALE'))).toBe('Friendly');
  expect(await page.evaluate(() => ({
    notebookBase: state.priceNotebook['FT. LAUDERDALE'].sellPrices.ludes,
    ftlSell: getKnownSellPrice('FT. LAUDERDALE', 'ludes'),
    miamiSell: getKnownSellPrice('MIAMI', 'ludes'),
  }))).toEqual({ notebookBase: 41, ftlSell: 20, miamiSell: 21 });
  // Friendly FL halves local sells. Neutral dangerous ATLANTA still pays $47. Profit is $47 - $16 = $31.
  await openCompare(page);
  deal = page.locator('#coat-deals-list [data-deal-drug="ludes"]');
  await expect(deal).toContainText('Best sell: ATLANTA $47/unit');
  await expect(deal).toContainText('PROFIT +$31/UNIT');
});

test('coat deals ignores old boosted sell prices from earlier saves', async ({ page }) => {
  await startRunWithRoll(page, 0.2);
  await buyInMarket(page, 'LUDES', 2); // $33 each, $66 total.
  await travelTo(page, 'FT. LAUDERDALE', 0.99); // Day 2: LUDES start $37, roll 0.99 gives $41, safe sell $41.
  await page.evaluate(key => {
    const raw = JSON.parse(localStorage.getItem(key));
    raw.priceNotebook.MIAMI.sellPrices.ludes = 575; // Old boosted value with no base flag.
    for (const entry of Object.values(raw.priceNotebook)) delete entry.sellPricesBase;
    localStorage.setItem(key, JSON.stringify(raw));
  }, SAVE_KEY);

  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 2 / 30');
  await expect(page.locator('#current-location')).toHaveText('FT. LAUDERDALE');

  await openCompare(page);
  const deal = page.locator('#coat-deals-list [data-deal-drug="ludes"]');
  await expect(deal).toContainText('Best sell: ATLANTA $47/unit');
  await expect(deal).toContainText('PROFIT +$14/UNIT');
  await expect(deal).not.toContainText('575');
});
