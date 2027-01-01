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
    painkillers: 260, morphine: 4200, 'crystal-meth': 1250,
  });

  // Every Florida city has its own starting prices.
  const florida = info.cities.slice(0, 10);
  const variants = new Set(florida.map(loc => JSON.stringify(info.starts[loc])));
  expect(variants.size).toBe(florida.length);
});

test('city starting price gaps stay small enough for daily swings to move the best routes', async ({ page }) => {
  const report = await page.evaluate(() => DRUG_DATA.map(drug => {
    const rows = LOCATION_NAMES.map(loc => ({ loc, price: getStartingPrice(loc, drug.id) }));
    const min = rows.reduce((a, b) => (b.price < a.price ? b : a));
    const max = rows.reduce((a, b) => (b.price > a.price ? b : a));
    return {
      drug: drug.id,
      min: min.price,
      max: max.price,
      lowCity: min.loc,
      highCity: max.loc,
      ratio: max.price / min.price,
    };
  }));
  const maxAllowed = await page.evaluate(() => (1 + PRICE_SWING_BASE) / (1 - PRICE_SWING_BASE));
  expect(report).toHaveLength(11);
  for (const row of report) {
    expect(row.max, `${row.drug} cities still differ`).toBeGreaterThan(row.min);
    expect(row.ratio, `${row.drug} spread ${row.lowCity} ${row.min} to ${row.highCity} ${row.max}`).toBeLessThanOrEqual(maxAllowed);
  }
  // Cocaine no longer starts 48% higher in Houston than in Savannah.
  const cocaine = report.find(row => row.drug === 'cocaine');
  expect({ min: cocaine.min, lowCity: cocaine.lowCity, max: cocaine.max, highCity: cocaine.highCity })
    .toEqual({ min: 18800, lowCity: 'SAVANNAH', max: 21600, highCity: 'HOUSTON' });
});

test('daily swings change the best buy and sell city for every drug', async ({ page }) => {
  const report = await page.evaluate(() => {
    const days = 60;
    const ranks = [
      { name: 'NOBODY', respect: 0 },
      { name: 'KINGPIN', respect: RESPECT_RANKS[RESPECT_RANKS.length - 1].threshold },
    ];
    let seed = 0x5eed1234;
    const nextRoll = () => {
      seed = (seed + 0x6D2B79F5) >>> 0;
      let value = seed;
      value = Math.imul(value ^ (value >>> 15), value | 1);
      value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
      return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
    state.mode = 'classic';
    state.high = null;
    state.comeDown = 0;
    state.dangerSaleUsed = false;
    state.currentEvent = null;
    state.reputation = { FL: 0, GA: 0, TX: 0, AL: 0, UT: 0 };
    state.location = 'MIAMI';
    const result = {};
    for (const rank of ranks) {
      state.respect = rank.respect;
      const buyCities = Object.fromEntries(DRUG_DATA.map(drug => [drug.id, new Set()]));
      const sellCities = Object.fromEntries(DRUG_DATA.map(drug => [drug.id, new Set()]));
      const routes = Object.fromEntries(DRUG_DATA.map(drug => [drug.id, new Set()]));
      for (let day = 0; day < days; day += 1) {
        let calls = 0;
        Math.random = () => {
          calls += 1;
          return calls === 1 ? 0.9 : nextRoll();
        };
        generatePrices();
        for (const drug of DRUG_DATA) {
          let bestBuy = null;
          let bestSell = null;
          for (const loc of LOCATION_NAMES) {
            if (!isDrugAvailableInLocation(drug.id, loc)) continue;
            // Use the city market price so faction discounts stay out of the gap check.
            const price = state.locationPrices[loc][drug.id];
            if (!bestBuy || price < bestBuy.price) bestBuy = { loc, price };
            if (!bestSell || price > bestSell.price) bestSell = { loc, price };
          }
          buyCities[drug.id].add(bestBuy.loc);
          sellCities[drug.id].add(bestSell.loc);
          routes[drug.id].add(`${bestBuy.loc}>${bestSell.loc}`);
        }
      }
      result[rank.name] = Object.fromEntries(DRUG_DATA.map(drug => [drug.id, {
        buyCities: buyCities[drug.id].size,
        sellCities: sellCities[drug.id].size,
        routes: routes[drug.id].size,
      }]));
    }
    Math.random = () => 0.5;
    return result;
  });
  for (const [rank, drugs] of Object.entries(report)) {
    for (const [drug, counts] of Object.entries(drugs)) {
      expect(counts.buyCities, `${rank} ${drug} lowest-price city changes`).toBeGreaterThanOrEqual(3);
      expect(counts.sellCities, `${rank} ${drug} highest-price city changes`).toBeGreaterThanOrEqual(3);
      expect(counts.routes, `${rank} ${drug} best market route changes`).toBeGreaterThanOrEqual(3);
    }
  }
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
  await expect(page.locator('#modal-swing-note')).toHaveText('• ±20% daily swing');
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
    { name: 'SMALL TIME', swing: 12, low: 484, high: 616 },
    { name: 'HUSTLER', swing: 14, low: 473, high: 627 },
    { name: 'CONNECT', swing: 16, low: 462, high: 638 },
    { name: 'HEAVY HITTER', swing: 18, low: 451, high: 649 },
    { name: 'KINGPIN', swing: 20, low: 440, high: 660 },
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
          if (!isDrugAvailableInLocation(drug.id, 'MIAMI')) continue;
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

test('the danger bonus pays on the first sale in a dangerous city each day only', async ({ page }) => {
  // Day 1 MIAMI at roll 0.5: WEED costs $550 and sells for $632 with the danger bonus.
  await page.locator('#nav-market').click();
  await expect(page.locator('#street-market-modal')).toBeVisible();
  const weedCard = page.locator('#market-list > div').filter({ hasText: 'WEED' });
  await weedCard.getByRole('button', { name: 'BUY', exact: true }).click();
  await expect(page.locator('#modal-danger-line')).toHaveText('Danger bonus: +15% on your first sale here today.');
  await page.locator('#trade-qty').fill('2');
  await page.locator('#modal-action-btn').click();
  await expect(page.locator('#trade-modal')).toBeHidden();

  // First sale: 1 WEED at $632. The danger bonus is now used for the day.
  await weedCard.getByRole('button', { name: 'SELL', exact: true }).click();
  await expect(page.locator('#modal-price')).toHaveText('$632');
  await page.locator('#trade-qty').fill('1');
  await page.locator('#modal-action-btn').click();
  await expect(page.locator('#trade-modal')).toBeHidden();
  expect(await page.evaluate(() => ({ cash: state.cash, used: state.dangerSaleUsed }))).toEqual({ cash: 1532, used: true });

  // Second sale in the same city and day: the sale pays the city base price of $550.
  await weedCard.getByRole('button', { name: 'SELL', exact: true }).click();
  await expect(page.locator('#modal-price')).toHaveText('$550');
  await expect(page.locator('#modal-danger-line')).toHaveText('Danger bonus used here today. Sales pay the normal city price.');
  await page.locator('#trade-qty').fill('1');
  await page.locator('#modal-action-btn').click();
  await expect(page.locator('#trade-modal')).toBeHidden();

  // The same-day resale loop is gone: buy 59 LUDES at $35 and sell them at $35.
  const ludesCard = page.locator('#market-list > div').filter({ hasText: 'LUDES' });
  await ludesCard.getByRole('button', { name: 'BUY', exact: true }).click();
  await expect(page.locator('#modal-price')).toHaveText('$35');
  await page.locator('#trade-modal button').filter({ hasText: /^MAX$/ }).click();
  await page.locator('#modal-action-btn').click();
  await expect(page.locator('#trade-modal')).toBeHidden();
  expect(await page.evaluate(() => ({ cash: state.cash, ludes: state.inventory.ludes }))).toEqual({ cash: 17, ludes: 59 });
  await ludesCard.getByRole('button', { name: 'SELL', exact: true }).click();
  await expect(page.locator('#modal-price')).toHaveText('$35');
  await page.locator('#trade-modal button').filter({ hasText: /^MAX$/ }).click();
  await page.locator('#modal-action-btn').click();
  await expect(page.locator('#trade-modal')).toBeHidden();
  expect(await page.evaluate(() => ({ cash: state.cash, ludes: state.inventory.ludes }))).toEqual({ cash: 2082, ludes: 0 });
  await page.locator('#street-market-modal [aria-label="Close Street Market"]').click();
  await expect(page.locator('#street-market-modal')).toBeHidden();

  // A reload keeps the bonus used for the day.
  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
  expect(await page.evaluate(() => ({
    used: state.dangerSaleUsed,
    sell: getSellPrice(state.prices.weed, 'MIAMI'),
    saved: JSON.parse(localStorage.getItem('drugWarsSave')).dangerSaleUsed,
  }))).toEqual({ used: true, sell: 550, saved: true });

  // A new day resets the bonus in the next dangerous city.
  await page.evaluate(() => { Math.random = () => 0.99; travelTo('WEST PALM BEACH'); });
  await expect(page.locator('#day-text')).toHaveText('DAY 2 / 30');
  expect(await page.evaluate(() => ({
    used: state.dangerSaleUsed,
    sell: getSellPrice(state.prices.ludes, 'WEST PALM BEACH'),
  }))).toEqual({ used: false, sell: 43 });
});

test('same-city sales are price-safe in every city, drug, faction, high, danger state, and event', async ({ page }) => {
  const report = await page.evaluate(() => {
    const failures = [];
    let failureCount = 0;
    let rows = 0;
    const seen = {
      cities: new Set(),
      drugs: new Set(),
      factions: new Set(),
      highs: new Set(),
      events: new Set(),
      dangerStates: new Set(),
    };
    const fail = (label, message) => {
      failureCount += 1;
      if (failures.length < 20) failures.push(`${label}: ${message}`);
    };
    const statuses = [
      { name: 'Hostile', rep: FACTION_MIN_REPUTATION },
      { name: 'Neutral', rep: 0 },
      { name: 'Friendly', rep: FACTION_MAX_REPUTATION },
    ];
    const highs = [{ id: 'no high', drugId: null }];
    getAllDrugs().filter(d => d.id !== 'restart').forEach(drug => {
      for (let dose = 1; dose <= HIGH_MAX_DOSE; dose += 1) {
        highs.push({ id: `${drug.id} dose ${dose}`, drugId: drug.id, dose, days: drug.high.days });
      }
    });
    const events = [null, ...EVENTS];

    for (const loc of LOCATION_NAMES) {
      const faction = getFactionForLocation(loc);
      const drugs = getAccountedDrugsForLocation(loc);
      const otherCity = loc === 'MIAMI' ? 'FT. LAUDERDALE' : 'MIAMI';
      state.location = loc;
      state.comeDown = 0;
      seen.cities.add(loc);
      for (const status of statuses) {
        state.reputation[faction.state] = status.rep;
        seen.factions.add(status.name);
        for (const event of events) {
          state.currentEvent = event;
          seen.events.add(event ? event.msg : 'no event');
          for (const drug of drugs) {
            seen.drugs.add(drug.id);
            let basePrice = isFactionExclusiveDrug(drug.id)
              ? faction.exclusiveDrug.price
              : getStartingPrice(loc, drug.id);
            if (event && event.drug === drug.id && (!event.targetLoc || event.targetLoc === loc)) {
              basePrice = Math.floor(basePrice * event.factor);
            }
            for (const high of highs) {
              const highCities = high.drugId ? [loc, otherCity] : [loc];
              for (const highCity of highCities) {
                state.high = high.drugId
                  ? { drugId: high.drugId, remaining: high.days, dose: high.dose, city: highCity }
                  : null;
                seen.highs.add(`${high.id}@${highCity === loc ? 'here' : 'other'}`);
                const mods = getHighModifiers();
                const buy = getBuyPrice(basePrice, drug.id, loc, mods);
                const locked = isHighPriceLockedAtLocation(loc, mods);
                const offCitySaleHigh = mods.sellMult > 1 && Boolean(state.high) && state.high.city !== loc;
                const label = `${loc} / ${drug.id} / ${status.name} / ${high.id} / high city ${highCity} / ${event ? event.msg : 'no event'}`;
                for (const dangerUsed of [false, true]) {
                  state.dangerSaleUsed = dangerUsed;
                  seen.dangerStates.add(dangerUsed ? 'used' : 'ready');
                  rows += 1;
                  const rowLabel = `${label} / danger used ${dangerUsed}`;
                  const sell = getSellPrice(basePrice, loc, mods, drug.id);
                  if (locked && buy !== null) {
                    // The danger bonus never lifts a locked local sale above the local buy price.
                    if (sell !== buy) fail(rowLabel, `locked local sale is ${sell}, local buy is ${buy}`);
                    continue;
                  }
                  const expectedBase = getFactionStatusForLocation(loc) === FACTION_STATUS.FRIENDLY
                    ? basePrice
                    : getLocalBaseSellPrice(basePrice, loc);
                  const expectedSell = applySellBonuses(expectedBase, loc, mods, drug.id);
                  if (sell !== expectedSell) fail(rowLabel, `local sale is ${sell}, expected ${expectedSell}`);
                  if (offCitySaleHigh) {
                    // A sale-price high pays in other cities. Using the drug in this city
                    // starts the high here, so local sales then pay the local buy price.
                    const savedHigh = state.high;
                    startDrugHigh(findDrug(high.drugId));
                    const resetMods = getHighModifiers();
                    const resetBuy = getBuyPrice(basePrice, drug.id, loc, resetMods);
                    const resetSell = getSellPrice(basePrice, loc, resetMods, drug.id);
                    if (!isHighPriceLockedAtLocation(loc, resetMods)) fail(rowLabel, 'using a high here did not lock local sales');
                    if (resetBuy !== null && resetSell !== resetBuy) fail(rowLabel, `after using the drug here, local sale is ${resetSell}, local buy is ${resetBuy}`);
                    state.high = savedHigh;
                    continue;
                  }
                  if (buy === null) continue; // Hostile faction exclusive drug: cannot buy it here.
                  if (isDangerBonusAvailable(loc)) {
                    if (sell > Math.ceil(buy * (1 + DANGER_SELL_BONUS))) {
                      fail(rowLabel, `danger local sale ${sell} beats local buy ${buy} by more than the danger bonus`);
                    }
                  } else if (sell > buy) {
                    fail(rowLabel, `local sale ${sell} beats local buy ${buy}`);
                  }
                }
              }
            }
          }
        }
      }
    }

    const checked = {
      cities: seen.cities.size,
      drugs: seen.drugs.size,
      factions: seen.factions.size,
      highs: seen.highs.size,
      events: seen.events.size,
      dangerStates: seen.dangerStates.size,
    };
    const expected = {
      cities: LOCATION_NAMES.length,
      drugs: getAllDrugs().filter(d => d.id !== 'restart').length,
      factions: Object.keys(FACTION_STATUS).length,
      highs: 1 + getAllDrugs().filter(d => d.id !== 'restart').length * HIGH_MAX_DOSE * 2,
      events: EVENTS.length + 1,
      dangerStates: 2,
    };
    state.high = null;
    state.comeDown = 0;
    state.dangerSaleUsed = false;
    state.currentEvent = null;
    state.location = 'MIAMI';
    return { failures, failureCount, rows, checked, expected };
  });

  expect(report.failures).toEqual([]);
  expect(report.failureCount).toBe(0);
  expect(report.checked).toEqual(report.expected);
  expect(report.expected).toEqual({ cities: 30, drugs: 16, factions: 3, highs: 97, events: 14, dangerStates: 2 });
  expect(report.rows).toBeGreaterThan(100000);
});

test('Price Radar and the trade sheet show a short price news reason when a city price is high or low', async ({ page }) => {
  const setup = await page.evaluate(() => {
    const drug = 'weed';
    const cities = LOCATION_NAMES.filter(loc => isDrugAvailableInLocation(drug, loc));
    const highCity = 'MIAMI';
    const lowCity = cities.find(loc => loc !== highCity);
    const evenCity = cities.find(loc => loc !== highCity && loc !== lowCity);
    LOCATION_NAMES.forEach(loc => {
      if (state.locationPrices[loc]) state.locationPrices[loc][drug] = 1000;
    });
    state.locationPrices[highCity][drug] = 1200;
    state.locationPrices[lowCity][drug] = 800;
    state.locationPrices[evenCity][drug] = 1100;
    state.location = highCity;
    state.high = null;
    state.currentEvent = null;
    updateUI();
    return {
      highCity,
      lowCity,
      evenCity,
      high: getPriceNews(drug, highCity),
      highAgain: getPriceNews(drug, highCity),
      low: getPriceNews(drug, lowCity),
      even: getPriceNews(drug, evenCity),
      factionDrug: getPriceNews('flake', highCity),
      highLine: getPriceNewsLine(getPriceNews(drug, highCity)),
      lowLine: getPriceNewsLine(getPriceNews(drug, lowCity)),
    };
  });

  expect(setup.high.direction).toBe('high');
  expect(setup.high.ratio).toBeCloseTo(1.2, 5);
  expect(setup.highAgain).toEqual(setup.high);
  expect(setup.low.direction).toBe('low');
  expect(setup.low.ratio).toBeCloseTo(0.8, 5);
  expect(setup.even).toBeNull();
  expect(setup.factionDrug).toBeNull();
  expect(setup.highLine).toMatch(/^Price news: .+ — about 20% above the typical city price\.$/);
  expect(setup.lowLine).toMatch(/^Price news: .+ — about 20% below the typical city price\.$/);

  // Price Radar shows the tag on the high and low city rows only.
  await page.getByRole('button', { name: 'Compare Prices' }).click();
  await expect(page.locator('#price-compare-modal')).toBeVisible();
  const highRow = page.locator('#price-comparison-list > div')
    .filter({ hasText: 'WEED' })
    .locator('[data-price-news="high"]');
  await expect(highRow).toHaveCount(1);
  await expect(highRow).toHaveAttribute('data-news-reason', setup.high.reason);
  await expect(highRow).toContainText(`▲ ${setup.high.reason}`);
  const lowRow = page.locator('#price-comparison-list > div')
    .filter({ hasText: 'WEED' })
    .locator('[data-price-news="low"]');
  await expect(lowRow).toHaveCount(1);
  await expect(lowRow).toContainText(`▼ ${setup.low.reason}`);
  await expect(page.locator('#price-compare-note')).toContainText('A ▲ or ▼ news tag shows why a city price is high or low today compared with the other cities.');
  await page.locator('#price-compare-modal [aria-label="Close Price Comparison"]').click();
  await expect(page.locator('#price-compare-modal')).toBeHidden();

  // The trade sheet shows the reason for the current city.
  await page.evaluate(() => openTradeModal('weed', 'BUY'));
  await expect(page.locator('#trade-modal')).toBeVisible();
  const newsLine = page.locator('#modal-news-line');
  await expect(newsLine).toBeVisible();
  await expect(newsLine).toHaveAttribute('data-price-news', 'high');
  await expect(newsLine).toHaveText(setup.highLine);
  await page.evaluate(() => closeTradeModal());

  // A city with a normal price hides the reason line.
  await page.evaluate(city => {
    state.location = city;
    updateUI();
    openTradeModal('weed', 'BUY');
  }, setup.evenCity);
  await expect(page.locator('#modal-news-line')).toBeHidden();
});
