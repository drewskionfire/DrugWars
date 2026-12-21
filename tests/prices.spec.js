const { test, expect } = require('@playwright/test');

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
    Math.random = () => 0.5;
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

test('every city has a starting price for each drug', async ({ page }) => {
  const info = await page.evaluate(() => ({
    cities: LOCATION_NAMES,
    tableCities: Object.keys(CITY_START_PRICES),
    valid: LOCATION_NAMES.every(loc => DRUG_DATA.every(d => Number.isInteger(getStartingPrice(loc, d.id)) && getStartingPrice(loc, d.id) > 0)),
    starts: Object.fromEntries(LOCATION_NAMES.map(loc => [loc, Object.fromEntries(DRUG_DATA.map(d => [d.id, getStartingPrice(loc, d.id)]))])),
  }));
  expect(info.tableCities.sort()).toEqual([...info.cities].sort());
  expect(info.valid).toBe(true);
  expect(info.starts.MIAMI).toEqual({
    cocaine: 20000, heroin: 9000, acid: 2000, weed: 550, speed: 160, ludes: 35, pcp: 525, peyote: 800,
  });

  // Every Florida city has its own starting prices.
  const florida = info.cities.slice(0, 10);
  const variants = new Set(florida.map(loc => JSON.stringify(info.starts[loc])));
  expect(variants.size).toBe(florida.length);
});

test('day 1 prices sit at each city starting price, and the trade sheet shows the start and swing', async ({ page }) => {
  const day1 = await page.evaluate(() => ({
    prices: { ...state.prices },
    event: state.currentEvent,
    swing: getPriceSwing(),
    starts: Object.fromEntries(DRUG_DATA.map(d => [d.id, getStartingPrice('MIAMI', d.id)])),
  }));
  expect(day1.event).toBeNull();
  expect(day1.swing).toBeCloseTo(0.10, 5);
  // At roll 0.5 there is no event and the price equals the starting price.
  expect(day1.prices).toEqual({ ...day1.starts, flake: 32000 });

  await page.locator('#nav-market').click();
  await expect(page.locator('#street-market-modal')).toBeVisible();
  const weedCard = page.locator('#market-list > div').filter({ hasText: 'WEED' });
  await weedCard.getByRole('button', { name: 'BUY', exact: true }).click();
  await expect(page.locator('#modal-price')).toHaveText('$550');
  await expect(page.locator('#modal-start-price')).toHaveText('$550');
  await expect(page.locator('#modal-swing-note')).toHaveText('• ±10% daily swing');
  await page.locator('#trade-modal [aria-label="Close Trade Sheet"]').click();
  await expect(page.locator('#trade-modal')).toBeHidden();

  // A faction exclusive drug has a fixed price, so the start price line is hidden.
  await page.evaluate(() => { state.cash = 50000; updateUI(); });
  const flakeCard = page.locator('#market-list > div').filter({ hasText: 'PURE FLAKE' });
  await flakeCard.getByRole('button', { name: 'BUY', exact: true }).click();
  await expect(page.locator('#modal-start-line')).toBeHidden();
  await page.locator('#trade-modal [aria-label="Close Trade Sheet"]').click();

  // At KINGPIN the trade sheet shows the wider swing.
  await page.evaluate(() => { state.respect = 600; updateUI(); });
  await weedCard.getByRole('button', { name: 'BUY', exact: true }).click();
  await expect(page.locator('#modal-start-price')).toHaveText('$550');
  await expect(page.locator('#modal-swing-note')).toHaveText('• ±30% daily swing');
  await page.locator('#trade-modal [aria-label="Close Trade Sheet"]').click();
  await page.locator('#street-market-modal [aria-label="Close Street Market"]').click();
  await expect(page.locator('#street-market-modal')).toBeHidden();
});

test('the price swing grows with respect rank', async ({ page }) => {
  const rows = await page.evaluate(() => {
    const out = [];
    for (const rank of RESPECT_RANKS) {
      state.respect = rank.threshold;
      Math.random = () => 0;
      generatePrices();
      const low = state.locationPrices.MIAMI.weed;
      Math.random = () => 0.999;
      generatePrices();
      const high = state.locationPrices.MIAMI.weed;
      out.push({ name: rank.name, swing: Math.round(getPriceSwing() * 100), low, high });
    }
    Math.random = () => 0.5;
    generatePrices();
    return out;
  });
  // WEED starts at $550. At roll 0 the low is 550 * (1 - swing); at roll 0.999 the high is 550 * (1 + 0.998 * swing).
  expect(rows).toEqual([
    { name: 'NOBODY', swing: 10, low: 495, high: 605 },
    { name: 'SMALL TIME', swing: 14, low: 473, high: 627 },
    { name: 'HUSTLER', swing: 18, low: 451, high: 649 },
    { name: 'CONNECT', swing: 22, low: 429, high: 671 },
    { name: 'HEAVY HITTER', swing: 26, low: 407, high: 693 },
    { name: 'KINGPIN', swing: 30, low: 385, high: 715 },
  ]);
});

test('daily runs keep a fixed 10% swing at every respect rank', async ({ page }) => {
  const info = await page.evaluate(() => {
    initGame('daily');
    state.respect = 0;
    state.dailyRngState = 12345;
    generatePrices();
    const lowRank = JSON.stringify(state.locationPrices);
    const lowSwing = getPriceSwing();
    state.respect = 600;
    state.dailyRngState = 12345;
    generatePrices();
    const highRank = JSON.stringify(state.locationPrices);
    return { mode: state.mode, lowSwing, highSwing: getPriceSwing(), same: lowRank === highRank };
  });
  expect(info).toEqual({ mode: 'daily', lowSwing: 0.1, highSwing: 0.1, same: true });
});

test('news events push a drug far below or above its starting price', async ({ page }) => {
  const rows = await page.evaluate(() => {
    const out = [];
    for (let i = 0; i < EVENTS.length; i += 1) {
      const event = EVENTS[i];
      const seq = [0.1, (i + 0.5) / EVENTS.length];
      Math.random = () => (seq.length ? seq.shift() : 0.5);
      generatePrices();
      const loc = event.targetLoc || 'MIAMI';
      const start = getStartingPrice(loc, event.drug);
      out.push({
        msg: event.msg,
        factor: event.factor,
        applied: Boolean(state.currentEvent && state.currentEvent.msg === event.msg),
        start,
        price: state.locationPrices[loc][event.drug],
      });
    }
    Math.random = () => 0.5;
    generatePrices();
    return out;
  });
  expect(rows.length).toBeGreaterThan(0);
  for (const row of rows) {
    expect(row.applied, row.msg).toBe(true);
    expect(row.price, row.msg).toBe(Math.floor(row.start * row.factor));
    if (row.factor < 1) expect(row.price, row.msg).toBeLessThanOrEqual(row.start / 2);
    else expect(row.price, row.msg).toBeGreaterThanOrEqual(Math.floor(row.start * 1.8));
  }
  expect(rows.some(row => row.factor < 1)).toBe(true);
  expect(rows.some(row => row.factor > 1)).toBe(true);
});

test('the start of a run always has an affordable first sale that can earn $50', async ({ page }) => {
  const report = await page.evaluate(() => {
    const failures = [];
    let sample = null;
    const rolls = [0, 0.25, 0.5, 0.75, 0.999];
    for (let eventIndex = -1; eventIndex < EVENTS.length; eventIndex += 1) {
      for (const roll of rolls) {
        const prefix = eventIndex === -1 ? [0.9] : [0.1, (eventIndex + 0.5) / EVENTS.length];
        let calls = 0;
        Math.random = () => (calls < prefix.length ? prefix[calls++] : roll);
        state.respect = 0;
        generatePrices();
        let best = null;
        for (const drug of DRUG_DATA) {
          const base = state.locationPrices.MIAMI[drug.id];
          const buy = getBuyPrice(base, drug.id, 'MIAMI');
          if (buy === null) continue;
          const sell = getSellPrice(base, 'MIAMI');
          const margin = sell - buy;
          if (margin <= 0) continue;
          const cap = Math.min(Math.floor(START_CASH / buy), START_COAT_CAPACITY);
          if (cap <= 0) continue;
          const qty = Math.min(cap, Math.ceil(50 / margin));
          const cost = buy * qty;
          if (qty * margin >= 50 && (!best || cost < best.cost)) {
            best = { drug: drug.id, qty, buy, sell, profit: qty * margin, cost };
          }
        }
        if (!best) failures.push({ eventIndex, roll });
        if (eventIndex === -1 && roll === 0.5) sample = best;
      }
    }
    Math.random = () => 0.5;
    state.respect = 0;
    generatePrices();
    return { failures, sample };
  });
  expect(report.failures).toEqual([]);
  // Default day 1 market: the cheapest way to reach $50 profit is 10 LUDES at $35, sold at $40.
  expect(report.sample).toEqual({ drug: 'ludes', qty: 10, buy: 35, sell: 40, profit: 50, cost: 350 });
});
