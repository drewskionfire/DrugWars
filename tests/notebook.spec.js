const { test, expect } = require('@playwright/test');

const SAVE_KEY = 'drugWarsSave';

function money(amount) {
  const value = Math.round(amount);
  return `${value < 0 ? '-' : ''}$${Math.abs(value).toLocaleString('en-US')}`;
}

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

async function readNotebook(page) {
  return page.evaluate(() => JSON.parse(JSON.stringify(state.priceNotebook)));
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

async function openCompare(page) {
  await page.getByRole('button', { name: 'Compare Prices' }).click();
  await expect(page.locator('#price-compare-modal')).toBeVisible();
}

async function closeCompare(page) {
  await page.locator('#price-compare-modal [aria-label="Close Price Comparison"]').click();
  await expect(page.locator('#price-compare-modal')).toBeHidden();
}

function drugCard(page, drugIndex) {
  return page.locator('#price-comparison-list > div').nth(drugIndex);
}

function cityRow(card, locationIndex) {
  return card.locator('.grid.grid-cols-2 > div').nth(locationIndex);
}

// DRUG_DATA order: cocaine 0, heroin 1, acid 2, weed 3.
// LOCATION_NAMES order: MIAMI 0, FT. LAUDERDALE 1, HOUSTON 13.
const WEED = 3;
const MIAMI = 0;
const FT_LAUDERDALE = 1;
const HOUSTON = 13;

test('price notebook keeps visited city prices while Compare Prices shows all city prices', async ({ page }) => {
  const initial = await readNotebook(page);
  expect(Object.keys(initial)).toEqual(['MIAMI']);
  expect(initial.MIAMI.day).toBe(1);
  expect(await page.evaluate(() => DRUG_DATA
    .filter(d => isDrugAvailableInLocation(d.id, 'MIAMI'))
    .every(d => state.priceNotebook.MIAMI.prices[d.id] === getBuyPrice(state.prices[d.id], d.id, 'MIAMI'))
  )).toBe(true);

  const day1MiamiWeed = initial.MIAMI.prices.weed;
  const day1 = await page.evaluate(() => Object.fromEntries(
    ['MIAMI', 'FT. LAUDERDALE', 'HOUSTON'].map(loc => [loc, getBuyPrice(state.locationPrices[loc].weed, 'weed', loc)])
  ));
  expect(day1.MIAMI).toBe(day1MiamiWeed);

  await openCompare(page);
  await expect(page.locator('#compare-modal-subtitle')).toHaveText('All 30 cities in 5 states • Day 1 prices');
  await expect(page.locator('#price-comparison-list > div')).toHaveCount(11);
  const startCard = drugCard(page, WEED);
  await expect(startCard).not.toContainText('No price yet');
  await expect(startCard).not.toContainText('Not sold here');
  await expect(cityRow(startCard, MIAMI)).toContainText('MIAMI');
  await expect(cityRow(startCard, MIAMI)).toContainText(money(day1.MIAMI));
  await expect(cityRow(startCard, MIAMI)).not.toContainText('DAY');
  await expect(cityRow(startCard, FT_LAUDERDALE)).toContainText(money(day1['FT. LAUDERDALE']));
  const ftlTitle = day1['FT. LAUDERDALE'] > day1.MIAMI ? 'Higher than MIAMI' : 'Lower than MIAMI';
  await expect(cityRow(startCard, FT_LAUDERDALE).locator(`[title="${ftlTitle}"]`)).toHaveCount(1);
  await expect(cityRow(startCard, HOUSTON)).toContainText(money(day1.HOUSTON));
  await closeCompare(page);

  // Traveling to a new city moves the market on, but the notebook keeps the old Miami price.
  await travelTo(page, 'FT. LAUDERDALE', 0.2);
  await expect(page.locator('#day-text')).toHaveText('DAY 2 / 30');
  const afterTravel = await readNotebook(page);
  expect(Object.keys(afterTravel).sort()).toEqual(['FT. LAUDERDALE', 'MIAMI']);
  expect(afterTravel.MIAMI.day).toBe(1);
  expect(afterTravel.MIAMI.prices.weed).toBe(day1MiamiWeed);
  expect(afterTravel['FT. LAUDERDALE'].day).toBe(2);

  const day2 = await page.evaluate(() => ({
    miami: getBuyPrice(state.locationPrices.MIAMI.weed, 'weed', 'MIAMI'),
    ftl: getBuyPrice(state.locationPrices['FT. LAUDERDALE'].weed, 'weed', 'FT. LAUDERDALE'),
    houston: getBuyPrice(state.locationPrices.HOUSTON.weed, 'weed', 'HOUSTON'),
    seenFtlWeed: state.priceNotebook['FT. LAUDERDALE'].prices.weed,
  }));
  expect(day2.miami).not.toBe(day1.MIAMI);
  expect(day2.seenFtlWeed).toBe(day2.ftl);

  await openCompare(page);
  await expect(page.locator('#compare-modal-subtitle')).toHaveText('All 30 cities in 5 states • Day 2 prices');
  const day2Card = drugCard(page, WEED);
  await expect(cityRow(day2Card, MIAMI)).toContainText(money(day2.miami));
  await expect(cityRow(day2Card, MIAMI)).not.toContainText(money(day1.MIAMI));
  const miamiTitle = day2.miami > day2.ftl ? 'Higher than FT. LAUDERDALE' : 'Lower than FT. LAUDERDALE';
  await expect(cityRow(day2Card, MIAMI).locator(`span[title="${miamiTitle}"]`)).toHaveCount(1);
  await expect(cityRow(day2Card, FT_LAUDERDALE)).toContainText(money(day2.ftl));
  await expect(cityRow(day2Card, HOUSTON)).toContainText(money(day2.houston));
  await closeCompare(page);

  // Returning to Miami refreshes Miami only in the notebook. Compare Prices shows day 3 prices for every city.
  await travelTo(page, 'MIAMI', 0.8);
  await expect(page.locator('#day-text')).toHaveText('DAY 3 / 30');
  const returned = await readNotebook(page);
  expect(Object.keys(returned).sort()).toEqual(['FT. LAUDERDALE', 'MIAMI']);
  expect(returned.MIAMI.day).toBe(3);
  expect(returned.MIAMI.prices.weed).not.toBe(day1MiamiWeed);
  expect(returned['FT. LAUDERDALE']).toEqual(afterTravel['FT. LAUDERDALE']);
  const day3MiamiWeed = returned.MIAMI.prices.weed;
  const day3 = await page.evaluate(() => ({
    miami: getBuyPrice(state.locationPrices.MIAMI.weed, 'weed', 'MIAMI'),
    ftl: getBuyPrice(state.locationPrices['FT. LAUDERDALE'].weed, 'weed', 'FT. LAUDERDALE'),
    houston: getBuyPrice(state.locationPrices.HOUSTON.weed, 'weed', 'HOUSTON'),
  }));
  expect(day3MiamiWeed).toBe(day3.miami);
  expect(day3.ftl).not.toBe(day2.ftl);

  await openCompare(page);
  await expect(page.locator('#compare-modal-subtitle')).toHaveText('All 30 cities in 5 states • Day 3 prices');
  const day3Card = drugCard(page, WEED);
  await expect(cityRow(day3Card, MIAMI)).toContainText(money(day3.miami));
  await expect(cityRow(day3Card, MIAMI)).not.toContainText('DAY');
  await expect(cityRow(day3Card, FT_LAUDERDALE)).toContainText(money(day3.ftl));
  await expect(cityRow(day3Card, FT_LAUDERDALE)).not.toContainText(money(day2.ftl));
  await expect(cityRow(day3Card, HOUSTON)).toContainText(money(day3.houston));
  await closeCompare(page);
});

test('price notebook saves and reloads, and older saves start with only the current city', async ({ page }) => {
  await travelTo(page, 'FT. LAUDERDALE', 0.5);
  const before = await readNotebook(page);
  expect(Object.keys(before).sort()).toEqual(['FT. LAUDERDALE', 'MIAMI']);
  const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), SAVE_KEY);
  expect(saved.version).toBe(3);
  expect(saved.priceNotebook).toEqual(before);

  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 2 / 30');
  await expect(page.locator('#current-location')).toHaveText('FT. LAUDERDALE');
  expect(await readNotebook(page)).toEqual(before);

  const reloadedLive = await page.evaluate(() => ({
    miami: getBuyPrice(state.locationPrices.MIAMI.weed, 'weed', 'MIAMI'),
    ftl: getBuyPrice(state.locationPrices['FT. LAUDERDALE'].weed, 'weed', 'FT. LAUDERDALE'),
  }));
  await openCompare(page);
  await expect(page.locator('#compare-modal-subtitle')).toHaveText('All 30 cities in 5 states • Day 2 prices');
  const reloadedCard = drugCard(page, WEED);
  await expect(reloadedCard).not.toContainText('No price yet');
  await expect(cityRow(reloadedCard, MIAMI)).toContainText(money(reloadedLive.miami));
  await expect(cityRow(reloadedCard, MIAMI)).not.toContainText('DAY');
  await expect(cityRow(reloadedCard, FT_LAUDERDALE)).toContainText(money(reloadedLive.ftl));
  await closeCompare(page);

  // An older version 3 save without a notebook resumes with only the current city remembered.
  await page.evaluate(key => {
    const raw = JSON.parse(localStorage.getItem(key));
    delete raw.priceNotebook;
    localStorage.setItem(key, JSON.stringify(raw));
  }, SAVE_KEY);
  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 2 / 30');
  await expect(page.locator('#current-location')).toHaveText('FT. LAUDERDALE');
  const legacy = await readNotebook(page);
  expect(Object.keys(legacy)).toEqual(['FT. LAUDERDALE']);
  expect(legacy['FT. LAUDERDALE'].day).toBe(2);
  expect(await page.evaluate(() => DRUG_DATA
    .filter(d => isDrugAvailableInLocation(d.id, 'FT. LAUDERDALE'))
    .every(d => state.priceNotebook['FT. LAUDERDALE'].prices[d.id] === getBuyPrice(state.prices[d.id], d.id, 'FT. LAUDERDALE'))
  )).toBe(true);

  await openCompare(page);
  await expect(page.locator('#compare-modal-subtitle')).toHaveText('All 30 cities in 5 states • Day 2 prices');
  await expect(cityRow(drugCard(page, WEED), MIAMI)).toContainText('$');
  await expect(cityRow(drugCard(page, WEED), MIAMI)).not.toContainText('No price yet');
  await closeCompare(page);

  // A broken notebook is rejected and a fresh run starts.
  await page.evaluate(key => {
    const raw = JSON.parse(localStorage.getItem(key));
    raw.priceNotebook = { MIAMI: { day: 0, prices: {} } };
    localStorage.setItem(key, JSON.stringify(raw));
  }, SAVE_KEY);
  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
  await expect(page.locator('#current-location')).toHaveText('MIAMI');
  expect(Object.keys(await readNotebook(page))).toEqual(['MIAMI']);
});

test('price notebook updates the current city after a clinic day', async ({ page }) => {
  const day1 = await readNotebook(page);
  await page.evaluate(() => {
    state.health = 40;
    updateUI();
    Math.random = () => 0.5;
  });

  await page.locator('#nav-clinic').click();
  await expect(page.locator('#clinic-modal')).toBeVisible();
  await page.locator('#clinic-heal-btn').click();
  await expect(page.locator('#clinic-modal')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 2 / 30');

  const after = await readNotebook(page);
  expect(Object.keys(after)).toEqual(['MIAMI']);
  expect(after.MIAMI.day).toBe(2);
  expect(after.MIAMI.prices.weed).not.toBe(day1.MIAMI.prices.weed);
  expect(await page.evaluate(() => DRUG_DATA
    .filter(d => isDrugAvailableInLocation(d.id, 'MIAMI'))
    .every(d => state.priceNotebook.MIAMI.prices[d.id] === getBuyPrice(state.prices[d.id], d.id, 'MIAMI'))
  )).toBe(true);

  await openCompare(page);
  await expect(cityRow(drugCard(page, WEED), MIAMI)).toContainText(money(after.MIAMI.prices.weed));
  await expect(cityRow(drugCard(page, WEED), MIAMI)).not.toContainText('DAY');
  await closeCompare(page);
});

test('price watch: set a target, update it, save and reload, remove it, and older saves load with no watches', async ({ page }) => {
  await openCompare(page);
  const weedCard = drugCard(page, WEED);
  const citySelect = page.locator('#watch-city-weed');
  const targetInput = page.locator('#watch-target-weed');
  const watchBtn = weedCard.getByRole('button', { name: 'WATCH', exact: true });

  await expect(citySelect).toHaveValue('MIAMI');
  expect(await citySelect.locator('option').allTextContents()).toEqual(await page.evaluate(() => LOCATION_NAMES.filter(loc => isDrugAvailableInLocation('weed', loc))));

  // A watch needs a target price.
  await watchBtn.click();
  await expect(page.locator('#game-message-text')).toHaveText('Enter a target sell price first.');
  expect(await page.evaluate(() => state.priceWatch.length)).toBe(0);

  const liveFtlSell = await page.evaluate(() => getKnownSellPrice('FT. LAUDERDALE', 'weed'));
  expect(liveFtlSell).toBeGreaterThan(0);

  // Set a watch in an unvisited city. The chip shows today's live sell price.
  await citySelect.selectOption('FT. LAUDERDALE');
  await targetInput.fill('600');
  await watchBtn.click();
  const ftlChip = weedCard.locator('[data-watch-chip="FT. LAUDERDALE"]');
  await expect(ftlChip).toContainText('FT. LAUDERDALE');
  await expect(ftlChip).toContainText('≥ $600');
  await expect(ftlChip).toContainText(`now ${money(liveFtlSell)}`);
  await expect(ftlChip).not.toContainText('visit to check');
  await expect(ftlChip).toHaveAttribute('data-watch-met', 'false');
  await expect(targetInput).toHaveValue('');
  expect(await page.evaluate(() => JSON.parse(JSON.stringify(state.priceWatch)))).toEqual([
    { drugId: 'weed', city: 'FT. LAUDERDALE', target: 600, metDay: null }
  ]);

  // Setting the same drug and city again replaces the target.
  await citySelect.selectOption('FT. LAUDERDALE');
  await targetInput.fill('700');
  await watchBtn.click();
  await expect(ftlChip).toContainText('≥ $700');
  expect(await page.evaluate(() => state.priceWatch.length)).toBe(1);

  // A watch in the current city is met when the live sell price reaches it.
  await citySelect.selectOption('MIAMI');
  await targetInput.fill('1');
  await watchBtn.click();
  const miamiChip = weedCard.locator('[data-watch-chip="MIAMI"]');
  await expect(miamiChip).toHaveAttribute('data-watch-met', 'true');
  await expect(miamiChip).toContainText('MET');
  await expect(page.locator('#ticker-text')).toContainText('Price watch — Day 1');
  await expect(page.locator('#ticker-text [data-watch-alert="weed:MIAMI"]')).toContainText('Price watch: WEED sells for');
  await expect(page.locator('#ticker-text [data-watch-alert="weed:MIAMI"]')).toContainText('in MIAMI — your $1 target is met.');
  expect(await page.evaluate(() => state.priceWatch)).toEqual([
    { drugId: 'weed', city: 'FT. LAUDERDALE', target: 700, metDay: null },
    { drugId: 'weed', city: 'MIAMI', target: 1, metDay: 1 }
  ]);
  await closeCompare(page);

  // Watches save with the run and load again.
  const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), SAVE_KEY);
  expect(saved.priceWatch).toEqual([
    { drugId: 'weed', city: 'FT. LAUDERDALE', target: 700, metDay: null },
    { drugId: 'weed', city: 'MIAMI', target: 1, metDay: 1 }
  ]);
  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
  expect(await page.evaluate(() => state.priceWatch.length)).toBe(2);
  await expect(page.locator('#ticker-text [data-watch-alert="weed:MIAMI"]')).toHaveCount(1);
  await openCompare(page);
  await expect(weedCard.locator('[data-watch-chip="FT. LAUDERDALE"]')).toContainText('≥ $700');
  await expect(weedCard.locator('[data-watch-chip="MIAMI"]')).toHaveAttribute('data-watch-met', 'true');

  // The remove button clears one watch.
  await weedCard.locator('[data-watch-chip="MIAMI"] button').click();
  await expect(weedCard.locator('[data-watch-chip="MIAMI"]')).toHaveCount(0);
  await expect(weedCard.locator('[data-watch-chip="FT. LAUDERDALE"]')).toHaveCount(1);
  expect(await page.evaluate(() => JSON.parse(JSON.stringify(state.priceWatch)))).toEqual([
    { drugId: 'weed', city: 'FT. LAUDERDALE', target: 700, metDay: null }
  ]);
  await closeCompare(page);

  // An older version 3 save without price watches loads with none.
  await page.evaluate(key => {
    const raw = JSON.parse(localStorage.getItem(key));
    delete raw.priceWatch;
    localStorage.setItem(key, JSON.stringify(raw));
  }, SAVE_KEY);
  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
  expect(await page.evaluate(() => state.priceWatch)).toEqual([]);
  await openCompare(page);
  await expect(weedCard.locator('[data-watch-chip]')).toHaveCount(0);
  await closeCompare(page);

  // A broken price watch is rejected and the automatic backup loads instead.
  await page.evaluate(key => {
    const raw = JSON.parse(localStorage.getItem(key));
    raw.priceWatch = [{ drugId: 'weed', city: 'MIAMI', target: -5 }];
    localStorage.setItem(key, JSON.stringify(raw));
  }, SAVE_KEY);
  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
  expect(await page.evaluate(() => state.priceWatch)).toEqual([
    { drugId: 'weed', city: 'FT. LAUDERDALE', target: 700, metDay: null },
    { drugId: 'weed', city: 'MIAMI', target: 1, metDay: 1 }
  ]);

  // With no automatic backup, a broken price watch starts a fresh run.
  await page.evaluate(key => {
    const raw = JSON.parse(localStorage.getItem(key));
    raw.priceWatch = [{ drugId: 'weed', city: 'MIAMI', target: -5 }];
    localStorage.setItem(key, JSON.stringify(raw));
    localStorage.removeItem('drugWarsSaveBackup');
  }, SAVE_KEY);
  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
  expect(await page.evaluate(() => state.priceWatch)).toEqual([]);
});

test('price watch: the notebook and ticker mark a watch MET only when you are in that city', async ({ page }) => {
  await openCompare(page);
  const weedCard = drugCard(page, WEED);
  const watchBtn = weedCard.getByRole('button', { name: 'WATCH', exact: true });

  // Watch weed in FT. LAUDERDALE with a target that is far too high.
  await page.locator('#watch-city-weed').selectOption('FT. LAUDERDALE');
  await page.locator('#watch-target-weed').fill('999999');
  await watchBtn.click();
  await closeCompare(page);

  await travelTo(page, 'FT. LAUDERDALE', 0.2);
  await expect(page.locator('#day-text')).toHaveText('DAY 2 / 30');
  const day2 = await page.evaluate(() => ({
    sell: getKnownSellPrice('FT. LAUDERDALE', 'weed'),
    watch: JSON.parse(JSON.stringify(state.priceWatch[0])),
  }));
  expect(day2.sell).toBeGreaterThan(0);
  expect(day2.watch.metDay).toBeNull();
  await expect(page.locator('#ticker-text [data-watch-block]')).toHaveCount(0);

  await openCompare(page);
  const chip = weedCard.locator('[data-watch-chip="FT. LAUDERDALE"]');
  await expect(chip).toHaveAttribute('data-watch-met', 'false');
  await expect(chip).toContainText(`now ${money(day2.sell)}`);
  await expect(chip).not.toContainText('MET');

  // Lower the target to the price seen today. The watch is met and the ticker notes it.
  const target = Math.floor(day2.sell);
  await page.locator('#watch-city-weed').selectOption('FT. LAUDERDALE');
  await page.locator('#watch-target-weed').fill(String(target));
  await watchBtn.click();
  await expect(chip).toHaveAttribute('data-watch-met', 'true');
  await expect(chip).toContainText('MET');
  await expect(chip).toContainText(`sells for ${money(day2.sell)}`);
  await expect(page.locator('#ticker-text [data-watch-block]')).toContainText('Price watch — Day 2');
  await expect(page.locator('#ticker-text [data-watch-alert="weed:FT. LAUDERDALE"]')).toContainText(
    `Price watch: WEED sells for ${money(day2.sell)} in FT. LAUDERDALE — your ${money(target)} target is met.`
  );
  expect(await page.evaluate(() => state.priceWatch[0].metDay)).toBe(2);
  await closeCompare(page);

  // In another city the watch is not met. The chip shows today's live sell price.
  await travelTo(page, 'MIAMI', 0.8);
  await expect(page.locator('#day-text')).toHaveText('DAY 3 / 30');
  await expect(page.locator('#ticker-text [data-watch-block]')).toHaveCount(0);
  const day3 = await page.evaluate(() => ({
    sell: getKnownSellPrice('FT. LAUDERDALE', 'weed'),
  }));
  expect(day3.sell).not.toBe(day2.sell);
  await openCompare(page);
  await expect(chip).toHaveAttribute('data-watch-met', 'false');
  await expect(chip).toContainText(`now ${money(day3.sell)}`);
  await expect(chip).not.toContainText(`now ${money(day2.sell)}`);
  await expect(chip).not.toContainText('MET');
});
