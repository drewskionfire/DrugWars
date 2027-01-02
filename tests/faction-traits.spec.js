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

test('each faction has a perk and a cost that change its state', async ({ page }) => {
  const info = await page.evaluate(() => {
    const mods = getHighModifiers();
    const rules = loc => getFactionTraitRules(getFactionForLocation(loc));
    return {
      flRules: rules('MIAMI'),
      gaRules: rules('ATLANTA'),
      txRules: rules('DALLAS'),
      alRules: rules('HUNTSVILLE'),
      utRules: rules('SALT LAKE CITY'),
      fl: {
        courier: getShippingSuccessChance('courier', 'MIAMI'),
        boat: getShippingSuccessChance('boat', 'MIAMI'),
        courierFee: getShippingFee('courier', 'MIAMI'),
        stealthFee: getShippingFee('stealth', 'MIAMI'),
      },
      ga: {
        courier: getShippingSuccessChance('courier', 'ATLANTA'),
        courierFee: getShippingFee('courier', 'ATLANTA'),
        cocaineBuy: getBuyPrice(1000, 'cocaine', 'ATLANTA', mods),
        cocaineSell: applySellBonuses(1000, 'ATLANTA', mods, 'cocaine'),
        fine: getFineMultiplier(mods, 'ATLANTA'),
        dangerRaid: getPoliceRaidChance('ATLANTA', mods),
      },
      tx: {
        fine: getFineMultiplier(mods, 'DALLAS'),
        dangerRaid: getPoliceRaidChance('DALLAS', mods),
        safeRaid: getPoliceRaidChance('AUSTIN', mods),
        buy: getBuyPrice(1000, 'weed', 'DALLAS', mods),
        sell: applySellBonuses(1000, 'DALLAS', mods, 'weed'),
      },
      al: {
        speedBuy: getBuyPrice(1000, 'speed', 'HUNTSVILLE', mods),
        weedSell: applySellBonuses(1000, 'HUNTSVILLE', mods, 'weed'),
        fine: getFineMultiplier(mods, 'HUNTSVILLE'),
      },
      ut: {
        buy: getBuyPrice(1000, 'weed', 'SALT LAKE CITY', mods),
        sell: applySellBonuses(1000, 'SALT LAKE CITY', mods, 'weed'),
      },
    };
  });

  // Florida Cartel: reliable shipping from Florida, higher shipping fees.
  expect(info.fl.courier).toBeCloseTo(0.70, 5);
  expect(info.fl.boat).toBeCloseTo(0.85, 5);
  expect(info.fl.courierFee).toBe(240);
  expect(info.fl.stealthFee).toBe(600);
  expect(info.flRules.perks.join(' ')).toContain('Shipments sent from this state arrive safely 10% more often (courier 70%, boat 85%).');
  expect(info.flRules.costs).toEqual(['Shipping fees from this state are 20% higher.']);

  // Georgia: cocaine is cheap and raids are rare, but fines are higher.
  expect(info.ga.courier).toBeCloseTo(0.60, 5);
  expect(info.ga.courierFee).toBe(200);
  expect(info.ga.cocaineBuy).toBe(800);
  expect(info.ga.cocaineSell).toBe(800);
  expect(info.ga.dangerRaid).toBeCloseTo(0.30, 5);
  expect(info.ga.fine).toBeCloseTo(1.20, 5);
  expect(info.gaRules.costs).toEqual(['Fines are 20% higher here.']);

  // Texas: fines are lower, but raids are more likely.
  expect(info.tx.fine).toBeCloseTo(0.75, 5);
  expect(info.tx.dangerRaid).toBeCloseTo(0.50, 5);
  expect(info.tx.safeRaid).toBeCloseTo(0.35, 5);
  expect(info.tx.buy).toBe(1000);
  expect(info.tx.sell).toBe(1000);
  expect(info.txRules.perks).toEqual(['Fines are 25% lower here.']);
  expect(info.txRules.costs).toEqual(['Police raids are 10% more likely here.']);

  // Alabama: speed is cheap and raids are rare, but sales pay less.
  expect(info.al.speedBuy).toBe(850);
  expect(info.al.weedSell).toBe(920);
  expect(info.al.fine).toBeCloseTo(1, 5);
  expect(info.alRules.costs).toEqual(['Sales pay 8% less here.']);

  // Utah: regular goods are cheaper to buy, but sales pay less.
  expect(info.ut.buy).toBe(920);
  expect(info.ut.sell).toBe(900);
  expect(info.utRules.perks).toEqual(['Regular goods cost 8% less to buy here.']);
  expect(info.utRules.costs).toEqual(['Sales pay 10% less here.']);

  // Every faction has at least one perk rule and at least one cost rule.
  for (const rules of [info.flRules, info.gaRules, info.txRules, info.alRules, info.utRules]) {
    expect(rules.perks.length).toBeGreaterThan(0);
    expect(rules.costs.length).toBeGreaterThan(0);
  }
});

test('the faction panel lists the perk and the cost for the local faction', async ({ page }) => {
  const lines = await page.evaluate(() => {
    const out = {};
    const cities = { FL: 'MIAMI', GA: 'ATLANTA', TX: 'DALLAS', AL: 'HUNTSVILLE', UT: 'SALT LAKE CITY' };
    for (const [stateCode, loc] of Object.entries(cities)) {
      state.location = loc;
      renderFactionState();
      const perk = document.querySelector('#faction-effects li[data-faction-rule="perk"]');
      const cost = document.querySelector('#faction-effects li[data-faction-rule="cost"]');
      out[stateCode] = { perk: perk ? perk.textContent : '', cost: cost ? cost.textContent : '' };
    }
    state.location = 'MIAMI';
    updateUI();
    return out;
  });
  expect(lines.FL).toEqual({
    perk: 'Perk: Shipments sent from this state arrive safely 10% more often (courier 70%, boat 85%).',
    cost: 'Cost: Shipping fees from this state are 20% higher.',
  });
  expect(lines.TX).toEqual({
    perk: 'Perk: Fines are 25% lower here.',
    cost: 'Cost: Police raids are 10% more likely here.',
  });
  expect(lines.UT).toEqual({
    perk: 'Perk: Regular goods cost 8% less to buy here.',
    cost: 'Cost: Sales pay 10% less here.',
  });
  expect(lines.GA.cost).toBe('Cost: Fines are 20% higher here.');
  expect(lines.AL.cost).toBe('Cost: Sales pay 8% less here.');
});

test('Florida shipping shows the higher fee and success chance, and a courier arrives on a 0.65 roll', async ({ page }) => {
  await page.evaluate(() => {
    state.inventory.cocaine = 5;
    state.costBasis.cocaine = 1000;
    updateUI();
  });
  // A 0.65 roll fails the normal 60% courier chance. In Florida it succeeds at 70%.
  await page.evaluate(() => {
    const sequence = [0.65];
    Math.random = () => (sequence.length ? sequence.shift() : 0.99);
  });
  await page.locator('#nav-travel').click();
  await expect(page.locator('#travel-modal')).toBeVisible();
  await page.locator('#travel-list > div').filter({ hasText: 'ATLANTA' }).getByRole('button', { name: 'TRAVEL', exact: true }).click();
  await expect(page.locator('#transit-modal')).toBeVisible();
  const courierBtn = page.getByRole('button', { name: 'COURIER', exact: true });
  await expect(courierBtn).toHaveAttribute('title', '$240, 70% success');
  await expect(page.locator('#transit-shipping-options')).toContainText('Shipping fee: $240');
  await expect(page.locator('#transit-shipping-options')).toContainText('Shipping fee: $600');
  await courierBtn.click();
  const postcard = page.locator('#travel-postcard-modal');
  await expect(postcard).toBeVisible();
  await postcard.locator('.tl-done-btn').click();
  await expect(postcard).toBeHidden();
  await expect(page.locator('#game-message-text')).toHaveText('Your shipment arrived safely.');
  const s = await page.evaluate(() => ({ location: state.location, cash: state.cash, cocaine: state.inventory.cocaine }));
  expect(s).toEqual({ location: 'ATLANTA', cash: 1760, cocaine: 5 });
});

test('each faction grants one extra benefit only at Friendly status and shows its terms in the panel', async ({ page }) => {
  const info = await page.evaluate(() => {
    const cities = { FL: 'MIAMI', GA: 'ATLANTA', TX: 'DALLAS', AL: 'HUNTSVILLE', UT: 'SALT LAKE CITY' };
    const result = {};
    for (const [stateCode, loc] of Object.entries(cities)) {
      state.reputation[stateCode] = 0;
      const neutral = {
        bribe: stateCode === 'FL' ? getPoliceBribeCost(loc) : null,
        fine: stateCode === 'GA' ? getFineMultiplier(getHighModifiers(), loc) : null,
        escape: stateCode === 'TX' ? getPoliceEscapeChance(loc) : null,
        raid: stateCode === 'AL' ? getPoliceRaidChance(loc) : null,
        shipping: stateCode === 'UT' ? getShippingFee('courier', loc) : null,
      };
      state.reputation[stateCode] = FACTION_FRIENDLY_THRESHOLD;
      const friendly = {
        bribe: stateCode === 'FL' ? getPoliceBribeCost(loc) : null,
        fine: stateCode === 'GA' ? getFineMultiplier(getHighModifiers(), loc) : null,
        escape: stateCode === 'TX' ? getPoliceEscapeChance(loc) : null,
        raid: stateCode === 'AL' ? getPoliceRaidChance(loc) : null,
        shipping: stateCode === 'UT' ? getShippingFee('courier', loc) : null,
      };
      state.location = loc;
      renderFactionState();
      result[stateCode] = {
        neutral,
        friendly,
        text: document.getElementById('faction-benefit-text').textContent,
      };
    }
    state.reputation = {};
    state.location = 'MIAMI';
    updateUI();
    return result;
  });

  // Florida Cartel: police bribes cost 25% less in Florida.
  expect(info.FL.neutral.bribe).toBe(2500);
  expect(info.FL.friendly.bribe).toBe(1875);
  expect(info.FL.text).toBe('Earned: Cartel protection: police bribes cost 25% less here.');

  // Sunshine Harvest Ministries: fines are 25% lower in Georgia.
  expect(info.GA.neutral.fine).toBeCloseTo(1.20, 5);
  expect(info.GA.friendly.fine).toBeCloseTo(0.90, 5);
  expect(info.GA.text).toBe('Earned: Cult sway: fines are 25% lower here.');

  // Texas Outlaws: running from police is 10% more likely in Texas.
  expect(info.TX.neutral.escape).toBeCloseTo(0.45, 5);
  expect(info.TX.friendly.escape).toBeCloseTo(0.55, 5);
  expect(info.TX.text).toBe('Earned: Outlaw backup: running from police succeeds 10% more often here.');

  // Nationalist Patriot Front: police raids are 10% less likely in Alabama.
  expect(info.AL.neutral.raid).toBeCloseTo(0.15, 5);
  expect(info.AL.friendly.raid).toBeCloseTo(0.05, 5);
  expect(info.AL.text).toBe('Earned: Patriot lookouts: police raids are 10% less likely here.');

  // The Ward Clan: shipping fees from Utah are 50% lower.
  expect(info.UT.neutral.shipping).toBe(200);
  expect(info.UT.friendly.shipping).toBe(100);
  expect(info.UT.text).toBe('Earned: Clan routes: shipping fees from this state are 50% lower.');
});

test('friendly benefit text shows the unlock condition before Friendly status', async ({ page }) => {
  const line = await page.evaluate(() => {
    state.reputation = {};
    state.location = 'MIAMI';
    renderFactionState();
    return document.getElementById('faction-benefit-text').textContent;
  });
  expect(line).toBe('Reach Friendly status (+20 rep) to earn: Cartel protection: police bribes cost 25% less here.');
});
