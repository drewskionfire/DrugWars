const { test, expect, advanceClock } = require('./helpers/clock');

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

  // Fixed 0.5 gives every drug its middle price and no price event.
  await page.addInitScript(() => {
    Math.random = () => 0.5;
    try {
      sessionStorage.setItem('drugWarsBootSkipped', '1');
      localStorage.setItem('drugWarsHowToSeen', '1');
    } catch {}
  });

  await page.goto('/');
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
});

test.afterEach(async ({ page }) => {
  expect(page._errors, 'browser errors').toEqual([]);
});

async function readState(page) {
  return page.evaluate(() => ({
    day: state.day,
    location: state.location,
    cash: state.cash,
    health: state.health,
    respect: state.respect,
    high: state.high ? { ...state.high } : null,
    comeDown: state.comeDown,
    inventory: { ...state.inventory },
    costBasis: { ...state.costBasis },
  }));
}

async function setRandom(page, value) {
  await page.evaluate(roll => { Math.random = () => roll; }, value);
}

async function openMarket(page) {
  await page.locator('#nav-market').click();
  await expect(page.locator('#street-market-modal')).toBeVisible();
}

async function closeMarket(page) {
  const dismiss = page.locator('#game-message-close');
  if (await dismiss.isVisible()) await dismiss.click();
  await page.locator('#street-market-modal [aria-label="Close Street Market"]').click();
  await expect(page.locator('#street-market-modal')).toBeHidden();
}

async function openTrapHouse(page) {
  await page.locator('#trap-house-btn').click();
  await expect(page.locator('#trap-house-modal')).toBeVisible();
}

async function closeTrapHouse(page) {
  const dismiss = page.locator('#game-message-close');
  if (await dismiss.isVisible()) await dismiss.click();
  await page.locator('#trap-house-modal [aria-label="Close Trap House"]').click();
  await expect(page.locator('#trap-house-modal')).toBeHidden();
}

async function tradeInMarket(page, drugName, mode, qty) {
  const card = page.locator('#market-list > div').filter({ hasText: drugName });
  await card.getByRole('button', { name: mode, exact: true }).click();
  await expect(page.locator('#trade-modal')).toBeVisible();
  await expect(page.locator('#modal-title')).toHaveText(`${mode} ${drugName}`);
  if (qty === 'MAX') {
    await page.locator('#trade-modal button').filter({ hasText: /^MAX$/ }).click();
  } else {
    await page.locator('#trade-qty').fill(String(qty));
  }
  await page.locator('#modal-action-btn').click();
  await expect(page.locator('#trade-modal')).toBeHidden();
}

async function openClinic(page) {
  const dismiss = page.locator('#game-message-close');
  if (await dismiss.isVisible()) await dismiss.click();
  await page.locator('#nav-clinic').click();
  await expect(page.locator('#clinic-modal')).toBeVisible();
}

async function closeClinic(page) {
  const dismiss = page.locator('#game-message-close');
  if (await dismiss.isVisible()) await dismiss.click();
  await page.locator('#clinic-modal [aria-label="Close Clinic"]').click();
  await expect(page.locator('#clinic-modal')).toBeHidden();
}

async function openRehab(page) {
  await openClinic(page);
  await page.locator('#clinic-rehab-btn').click();
  await expect(page.locator('#rehab-modal')).toBeVisible();
}

async function confirmRehab(page) {
  await expect(page.locator('#rehab-confirm')).toBeVisible();
  await page.locator('#rehab-confirm-yes').click();
}

// Uses HEROIN on 3 days in a row to become addicted. Leaves 1 HEROIN in the
// stash, so the out-of-stock warning does not open.
async function becomeAddictedToHeroin(page) {
  await page.evaluate(() => { state.cash = 200000; updateUI(); });
  await buyDrug(page, 'HEROIN', 4);
  await useStashDrug(page, 'HEROIN');
  await travelWithoutRaid(page, 'FT. LAUDERDALE');
  await useStashDrug(page, 'HEROIN');
  await travelWithoutRaid(page, 'KEY LARGO');
  await useStashDrug(page, 'HEROIN');
  await expect(page.locator('#addiction-status-row')).toBeVisible();
}

async function travelWithoutRaid(page, destination) {
  await setRandom(page, 0.99);
  await page.locator('#nav-travel').click();
  await expect(page.locator('#travel-modal')).toBeVisible();
  await page.locator('#travel-list > div').filter({ has: page.locator(`span.font-bold.text-sm:text-is("${destination}")`) }).getByRole('button', { name: 'TRAVEL', exact: true }).click();
  await expect(page.locator('#travel-modal')).toBeHidden();
  await expect(page.locator('#police-modal')).toBeHidden();
}

async function setTravelRandom(page, priceRoll, raidRoll = 0.99) {
  await page.evaluate(({ priceRoll: prices, raidRoll: raid }) => {
    let remaining = LOCATIONS.length * DRUG_DATA.length + (prices < 0.4 ? 2 : 1);
    Math.random = () => (remaining-- > 0 ? prices : raid);
  }, { priceRoll, raidRoll });
}

async function travelWithRaid(page, destination, raidRoll) {
  await setTravelRandom(page, 0.5, raidRoll);
  await page.locator('#nav-travel').click();
  await expect(page.locator('#travel-modal')).toBeVisible();
  await page.locator('#travel-list > div').filter({ has: page.locator(`span.font-bold.text-sm:text-is("${destination}")`) }).getByRole('button', { name: 'TRAVEL', exact: true }).click();
  await expect(page.locator('#travel-modal')).toBeHidden();
}

async function buyDrug(page, drugName, qty = 1) {
  await openMarket(page);
  await tradeInMarket(page, drugName, 'BUY', qty);
  await closeMarket(page);
}

async function useStashDrug(page, drugName) {
  if (await page.locator('#trap-house-modal').isHidden()) await openTrapHouse(page);
  await page.locator('#test-stash-btn').click();
  await expect(page.locator('#stash-tester')).toBeVisible();
  const row = page.locator('#stash-tester [data-stash-drug]').filter({ hasText: drugName });
  await expect(row, `${drugName} row in TEST YOUR STASH`).toHaveCount(1);
  await row.locator('[data-use-drug]').click();
  await expect(page.locator('#stash-tester')).toBeHidden();
  await closeTrapHouse(page);
}

test('every drug has a high with a duration, a bonus, a downside, and active effects', async ({ page }) => {
  const drugs = await page.evaluate(() => getAllDrugs().map(drug => ({
    id: drug.id,
    name: drug.name,
    classification: drug.classification,
    high: drug.high,
  })));

  expect(drugs.map(drug => drug.id)).toEqual([
    'cocaine', 'heroin', 'acid', 'weed', 'speed', 'ludes', 'pcp', 'peyote',
    'painkillers', 'morphine', 'crystal-meth', 'flake', 'syrup', 'redrock', 'moonshine',
    'sacrament', 'restart',
  ]);

  for (const drug of drugs) {
    expect(drug.high, `${drug.id} high`).toBeTruthy();
    expect(Number.isInteger(drug.high.days), `${drug.id} days`).toBe(true);
    expect(drug.high.days).toBeGreaterThanOrEqual(2);
    expect(drug.high.days).toBeLessThanOrEqual(4);
    expect(['low', 'medium', 'high'], `${drug.id} classification`).toContain(drug.classification);
    expect(Number.isInteger(drug.high.comeDownDays), `${drug.id} come-down days`).toBe(true);
    expect(drug.high.comeDownDays, `${drug.id} default come-down`).toBe(1);
    expect(typeof drug.high.bonus).toBe('string');
    expect(drug.high.bonus.length).toBeGreaterThan(0);
    expect(typeof drug.high.downside).toBe('string');
    expect(drug.high.downside.length).toBeGreaterThan(0);
    expect(drug.high.effects, `${drug.id} effects`).toBeTruthy();
    const changed = Object.entries(drug.high.effects).filter(([key, value]) => {
      const neutral = { sellMult: 1, buyMult: 1, escapeBonus: 0, fightBonus: 0, raidDelta: 0, fineMult: 1, respectMult: 1, healthPerDay: 0 }[key];
      return value !== neutral;
    });
    expect(changed.length, `${drug.id} has active effects`).toBeGreaterThan(0);
  }
});

test('buying does not start a high; TEST YOUR STASH uses 1 unit, starts the high, and turns both avatars stoned', async ({ page }) => {
  await page.evaluate(() => { state.cash = 50000; updateUI(); });
  await buyDrug(page, 'WEED', 2);

  let s = await readState(page);
  expect(s.cash).toBe(48900);
  expect(s.inventory.weed).toBe(2);
  expect(s.costBasis.weed).toBe(1100);
  expect(s.high).toBeNull();
  await expect(page.locator('#player-avatar')).toHaveAttribute('alt', 'Player avatar: neutral');
  await expect(page.locator('#high-status-row')).toBeHidden();
  await expect(page.locator('#high-chip')).toBeHidden();

  await openTrapHouse(page);
  await expect(page.locator('#trap-high')).toHaveText('None');
  await expect(page.locator('#trap-high-effects')).toHaveText('Use TEST YOUR STASH to take a drug. Each high gives a bonus and a downside.');
  await expect(page.locator('#trap-avatar')).toHaveAttribute('alt', 'Player avatar: neutral');
  await expect(page.locator('#test-stash-btn')).toHaveText('TEST YOUR STASH');
  await expect(page.locator('#test-stash-btn')).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('#stash-tester')).toBeHidden();

  await page.locator('#test-stash-btn').click();
  await expect(page.locator('#stash-tester')).toBeVisible();
  await expect(page.locator('#test-stash-btn')).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('#stash-tester-note')).toHaveText('Using 1 unit starts its high. Each travel or checkup day uses 1 high day.');
  await expect(page.locator('#stash-tester [data-stash-drug]')).toHaveCount(1);
  const weedRow = page.locator('#stash-tester [data-stash-drug="weed"]');
  await expect(weedRow).toContainText('WEED');
  await expect(weedRow).toContainText('x2');
  await expect(weedRow).toContainText('2 DAYS • Bonus: +20% fight odds');
  await expect(weedRow).toContainText('Downside: +5% police raid chance');
  await expect(weedRow).toContainText('Come-down: 1 DAY');
  await expect(weedRow).not.toContainText('HIGHLY ADDICTIVE');
  await expect(weedRow.getByRole('button', { name: 'USE 1 WEED' })).toBeVisible();
  await weedRow.getByRole('button', { name: 'USE 1 WEED' }).click();
  await expect(page.locator('#stash-tester')).toBeHidden();
  await expect(page.locator('#game-message-text')).toHaveText('Used 1 WEED. High active for 2 days.');

  s = await readState(page);
  expect(s.day).toBe(1);
  expect(s.cash).toBe(48900);
  expect(s.respect).toBe(0);
  expect(s.inventory.weed).toBe(1);
  expect(s.costBasis.weed).toBe(550);
  expect(s.high).toEqual({ drugId: 'weed', remaining: 2, dose: 1, city: 'MIAMI' });
  await expect(page.locator('#trap-high')).toHaveText('WEED — 2 days left');
  await expect(page.locator('#trap-high-effects')).toHaveText('Bonus: +20% fight odds. Downside: +5% police raid chance.');
  await expect(page.locator('#trap-avatar')).toHaveAttribute('alt', 'Player avatar: stoned');
  await expect(page.locator('#trap-avatar')).toHaveAttribute('src', './assets/avatars/avatar-stoned-128.png');
  await expect(page.locator('#trap-status')).toHaveText('STONED');

  await page.locator('#test-stash-btn').click();
  await expect(page.locator('#stash-tester [data-stash-drug="weed"]')).toContainText('x1');
  await page.locator('#stash-tester-close').click();
  await expect(page.locator('#stash-tester')).toBeHidden();
  await expect(page.locator('#test-stash-btn')).toHaveAttribute('aria-expanded', 'false');
  await closeTrapHouse(page);

  const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), SAVE_KEY);
  expect(saved.high).toEqual({ drugId: 'weed', remaining: 2, dose: 1, city: 'MIAMI' });
  expect(saved.inventory.weed).toBe(1);
  expect(saved.costBasis.weed).toBe(550);

  await expect(page.locator('#player-avatar')).toHaveAttribute('alt', 'Player avatar: stoned');
  await expect(page.locator('#player-avatar')).toHaveAttribute('src', './assets/avatars/avatar-stoned-128.png');
  await expect(page.locator('#stat-high-drug')).toHaveText('WEED');
  await expect(page.locator('#stat-high-days')).toHaveText('2 DAYS LEFT');
  await expect(page.locator('#stat-high-effects')).toHaveText('Bonus: +20% fight odds. Downside: +5% police raid chance.');
  await expect(page.locator('#high-chip')).toBeVisible();
  await expect(page.locator('#high-chip-drug')).toHaveText('WEED');
  await expect(page.locator('#high-chip-days')).toHaveText('2 DAYS LEFT');

  await openMarket(page);
  await expect(page.locator('#market-list > div').filter({ hasText: 'WEED' })).toContainText('HIGH • 2D');
  await closeMarket(page);

  // The stoned face is tied to the high, not to a short reaction timer.
  await page.waitForTimeout(2300);
  await expect(page.locator('#player-avatar')).toHaveAttribute('alt', 'Player avatar: stoned');

  await travelWithoutRaid(page, 'FT. LAUDERDALE');
  s = await readState(page);
  expect(s.high).toEqual({ drugId: 'weed', remaining: 1, dose: 1, city: 'MIAMI' });
  await expect(page.locator('#stat-high-days')).toHaveText('1 DAY LEFT');
  await expect(page.locator('#high-chip-days')).toHaveText('1 DAY LEFT');
  await expect(page.locator('#player-avatar')).toHaveAttribute('alt', 'Player avatar: stoned');

  await travelWithoutRaid(page, 'KEY LARGO');
  s = await readState(page);
  expect(s.high).toBeNull();
  expect(s.comeDown).toBe(1);
  await expect(page.locator('#player-avatar')).toHaveAttribute('alt', 'Player avatar: sick');
  await expect(page.locator('#high-status-row')).toBeHidden();
  await expect(page.locator('#come-down-row')).toBeVisible();
  await expect(page.locator('#stat-come-down-days')).toHaveText('1 DAY LEFT');
  await expect(page.locator('#high-chip')).toBeVisible();
  await expect(page.locator('#high-chip-drug')).toHaveText('COME-DOWN');
  await expect(page.locator('#high-chip-days')).toHaveText('1 DAY LEFT');

  await travelWithoutRaid(page, 'PALM BAY');
  s = await readState(page);
  expect(s.comeDown).toBe(0);
  await expect(page.locator('#come-down-row')).toBeHidden();
  await expect(page.locator('#high-chip')).toBeHidden();
});

test('TEST YOUR STASH lists only carried drugs, handles an empty stash, and replaces the high with a different drug', async ({ page }) => {
  await openTrapHouse(page);
  await page.locator('#test-stash-btn').click();
  await expect(page.locator('#stash-tester')).toBeVisible();
  await expect(page.locator('#stash-empty')).toHaveText('No drugs in your stash.');
  await expect(page.locator('#stash-tester [data-stash-drug]')).toHaveCount(0);
  await closeTrapHouse(page);

  await page.evaluate(() => { state.cash = 50000; updateUI(); });
  await buyDrug(page, 'WEED', 1);
  await buyDrug(page, 'COCAINE', 1);
  await openTrapHouse(page);
  await page.locator('#test-stash-btn').click();
  await expect(page.locator('#stash-tester [data-stash-drug]')).toHaveCount(2);
  await expect(page.locator('#stash-tester [data-stash-drug="weed"]')).toContainText('WEED');
  await expect(page.locator('#stash-tester [data-stash-drug="cocaine"]')).toContainText('COCAINE');
  await expect(page.locator('#stash-tester [data-stash-drug="ludes"]')).toHaveCount(0);

  await page.locator('#stash-tester [data-stash-drug="weed"] [data-use-drug]').click();
  let s = await readState(page);
  expect(s.day).toBe(1);
  expect(s.high).toEqual({ drugId: 'weed', remaining: 2, dose: 1, city: 'MIAMI' });
  expect(s.inventory).toMatchObject({ weed: 0, cocaine: 1 });
  expect(s.cash).toBe(29450);
  await expect(page.locator('#stash-tester')).toBeHidden();

  await page.locator('#test-stash-btn').click();
  await expect(page.locator('#stash-tester [data-stash-drug]')).toHaveCount(1);
  await expect(page.locator('#stash-tester [data-stash-drug="cocaine"]')).toBeVisible();
  await expect(page.locator('#stash-tester-note')).toHaveText('Using the same drug raises tolerance. A different drug replaces your active high.');
  await page.locator('#stash-tester [data-stash-drug="cocaine"] [data-use-drug]').click();
  s = await readState(page);
  expect(s.day).toBe(1);
  expect(s.cash).toBe(29450);
  expect(s.respect).toBe(0);
  expect(s.high).toEqual({ drugId: 'cocaine', remaining: 3, dose: 1, city: 'MIAMI' });
  expect(s.inventory.weed + s.inventory.cocaine).toBe(0);
  await expect(page.locator('#trap-high')).toHaveText('COCAINE — 3 days left');

  await page.locator('#test-stash-btn').click();
  await expect(page.locator('#stash-empty')).toHaveText('No drugs in your stash.');
  await expect(page.locator('#stash-tester [data-stash-drug]')).toHaveCount(0);
  await closeTrapHouse(page);
});

test('high chip stays inside the viewport on short phones and while scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.evaluate(() => { state.cash = 50000; updateUI(); });
  await expect(page.locator('#high-chip')).toBeHidden();
  await buyDrug(page, 'WEED', 1);
  await expect(page.locator('#high-chip')).toBeHidden();
  await useStashDrug(page, 'WEED');

  const inView = async () => page.evaluate(() => {
    const chip = document.getElementById('high-chip');
    const rect = chip.getBoundingClientRect();
    return { visible: !chip.classList.contains('hidden'), top: Math.round(rect.top), bottom: Math.round(rect.bottom), vh: innerHeight, scrollW: document.documentElement.scrollWidth, vw: innerWidth };
  });
  let box = await inView();
  expect(box.visible).toBe(true);
  expect(box.top).toBeGreaterThanOrEqual(0);
  expect(box.bottom).toBeLessThanOrEqual(box.vh);
  expect(box.scrollW).toBeLessThanOrEqual(box.vw);

  // Scroll the play area down: the sticky chip stays at the top of the screen.
  await page.evaluate(() => { document.getElementById('main-play-space').scrollTop = 400; });
  box = await inView();
  expect(box.top).toBeGreaterThanOrEqual(0);
  expect(box.bottom).toBeLessThanOrEqual(box.vh);
  await expect(page.locator('#high-chip')).toBeVisible();
});

test('trade sheet shows the high duration, bonus, and downside before you buy', async ({ page }) => {
  await openMarket(page);
  const card = page.locator('#market-list > div').filter({ hasText: 'COCAINE' });
  await card.getByRole('button', { name: 'BUY', exact: true }).click();
  await expect(page.locator('#trade-modal')).toBeVisible();
  await expect(page.locator('#modal-high-title')).toHaveText('HIGH — 3 DAYS (USE IN TRAP HOUSE)');
  await expect(page.locator('#modal-high-range')).toHaveText('ACTIVE DAYS 1–3 • ENDS ON DAY 4');
  await expect(page.locator('#modal-high-come-down')).toHaveText('COME-DOWN — 1 DAY');
  await expect(page.locator('#modal-high-addiction')).toBeVisible();
  await expect(page.locator('#modal-high-addiction')).toHaveText('HIGHLY ADDICTIVE — 3 DAYS IN A ROW CAN CAUSE ADDICTION');
  await expect(page.locator('#modal-high-tolerance')).toBeHidden();
  await expect(page.locator('#modal-high-bonus')).toHaveText('Bonus: +25% sale prices in other cities');
  await expect(page.locator('#modal-high-downside')).toHaveText('Downside: -8 health each day');
  await expect(page.locator('#modal-high-replace-warning')).toHaveCount(0);
  // The cocaine high pays in other cities, not in the city where the high starts.
  const cocaineRows = page.locator('#modal-high-numbers p');
  await expect(cocaineRows).toHaveCount(2);
  await expect(cocaineRows.nth(0)).toContainText('Sale prices in other cities');
  await expect(cocaineRows.nth(0)).toContainText('×1 → ×1.25');
  await expect(cocaineRows.nth(1)).toContainText('Health each day');
  await expect(cocaineRows.nth(1)).toContainText('0 → -8');
  await page.locator('#trade-modal [aria-label="Close Trade Sheet"]').click();
  await expect(page.locator('#trade-modal')).toBeHidden();

  const weedCard = page.locator('#market-list > div').filter({ hasText: 'WEED' });
  await weedCard.getByRole('button', { name: 'BUY', exact: true }).click();
  await expect(page.locator('#modal-high-title')).toHaveText('HIGH — 2 DAYS (USE IN TRAP HOUSE)');
  await expect(page.locator('#modal-high-range')).toHaveText('ACTIVE DAYS 1–2 • ENDS ON DAY 3');
  await expect(page.locator('#modal-high-come-down')).toHaveText('COME-DOWN — 1 DAY');
  await expect(page.locator('#modal-high-addiction')).toBeHidden();
  await expect(page.locator('#modal-high-bonus')).toHaveText('Bonus: +20% fight odds');
  await expect(page.locator('#modal-high-downside')).toHaveText('Downside: +5% police raid chance');
  // MIAMI: fight odds 15% + 20% = 35%; raid chance 40% + 5% = 45%.
  const weedRows = page.locator('#modal-high-numbers p');
  await expect(weedRows).toHaveCount(2);
  await expect(weedRows.nth(0)).toContainText('Police fight odds');
  await expect(weedRows.nth(0)).toContainText('15% → 35%');
  await expect(weedRows.nth(1)).toContainText('Raid chance (MIAMI)');
  await expect(weedRows.nth(1)).toContainText('40% → 45%');
  await page.locator('#trade-modal [aria-label="Close Trade Sheet"]').click();
  await closeMarket(page);
});

test('trade sheet high numbers show the day range and update while an active high is replaced', async ({ page }) => {
  await page.evaluate(() => { state.cash = 60000; updateUI(); });
  await buyDrug(page, 'WEED', 1);
  await useStashDrug(page, 'WEED');

  // Day 2 with WEED active: now values include WEED, and the new high shows its own range.
  await travelWithoutRaid(page, 'FT. LAUDERDALE');
  await openMarket(page);
  const cocaineCard = page.locator('#market-list > div').filter({ hasText: 'COCAINE' });
  await cocaineCard.getByRole('button', { name: 'BUY', exact: true }).click();
  await expect(page.locator('#modal-high-title')).toHaveText('HIGH — 3 DAYS (USE IN TRAP HOUSE)');
  await expect(page.locator('#modal-high-range')).toHaveText('ACTIVE DAYS 2–4 • ENDS ON DAY 5');
  await expect(page.locator('#modal-high-tolerance')).toBeHidden();
  // WEED has no sale bonus. The cocaine high adds 25% to sale prices in other cities.
  const cocaineRows = page.locator('#modal-high-numbers p');
  await expect(cocaineRows).toHaveCount(2);
  await expect(cocaineRows.nth(0)).toContainText('Sale prices in other cities');
  await expect(cocaineRows.nth(0)).toContainText('×1 → ×1.25');
  await expect(cocaineRows.nth(1)).toContainText('0 → -8');
  await page.locator('#trade-modal [aria-label="Close Trade Sheet"]').click();

  const weedCard = page.locator('#market-list > div').filter({ hasText: 'WEED' });
  await weedCard.getByRole('button', { name: 'BUY', exact: true }).click();
  // A repeat dose has tolerance: 50% effect. Now (full WEED): fight 35%, safe raid 30%.
  // Next dose: fight 15% + 10% = 25%; safe raid 25% + 2.5% = 27.5%.
  await expect(page.locator('#modal-high-tolerance')).toHaveText('TOLERANCE — REPEAT DOSE GIVES 50% EFFECT');
  const weedRows = page.locator('#modal-high-numbers p');
  await expect(weedRows).toHaveCount(2);
  await expect(weedRows.nth(0)).toContainText('35% → 25%');
  await expect(weedRows.nth(1)).toContainText('Raid chance (FT. LAUDERDALE)');
  await expect(weedRows.nth(1)).toContainText('30% → 27.5%');
  await page.locator('#trade-modal [aria-label="Close Trade Sheet"]').click();
  await closeMarket(page);

  // A high that outlasts the run says the run ends first.
  await page.evaluate(() => { state.day = 30; updateUI(); });
  await openMarket(page);
  await cocaineCard.getByRole('button', { name: 'BUY', exact: true }).click();
  await expect(page.locator('#modal-high-range')).toHaveText('ACTIVE DAY 30 • RUN ENDS FIRST');
  await page.locator('#trade-modal [aria-label="Close Trade Sheet"]').click();
  await closeMarket(page);
});

test('buying a drug does not end or replace an active high', async ({ page }) => {
  await page.evaluate(() => { state.cash = 60000; updateUI(); });
  await buyDrug(page, 'WEED', 1);
  await useStashDrug(page, 'WEED');
  expect((await readState(page)).high).toEqual({ drugId: 'weed', remaining: 2, dose: 1, city: 'MIAMI' });

  await buyDrug(page, 'COCAINE', 1);
  const s = await readState(page);
  expect(s.high).toEqual({ drugId: 'weed', remaining: 2, dose: 1, city: 'MIAMI' });
  expect(s.inventory).toMatchObject({ weed: 0, cocaine: 1 });
  await expect(page.locator('#stat-high-drug')).toHaveText('WEED');
  await expect(page.locator('#player-avatar')).toHaveAttribute('alt', 'Player avatar: stoned');

  await openMarket(page);
  await page.locator('#market-list > div').filter({ hasText: 'COCAINE' }).getByRole('button', { name: 'BUY', exact: true }).click();
  await expect(page.locator('#modal-high-title')).toHaveText('HIGH — 3 DAYS (USE IN TRAP HOUSE)');
  await expect(page.locator('#modal-high-replace-warning')).toHaveCount(0);
  await expect(page.locator('#trade-modal')).not.toContainText('will end');
  await page.locator('#trade-modal [aria-label="Close Trade Sheet"]').click();
  await closeMarket(page);
});

test('highs: high details and TEST YOUR STASH fit a 320px phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.evaluate(() => { state.cash = 200000; updateUI(); });
  await openMarket(page);

  const marketLayout = await page.evaluate(() => {
    const xOverflow = el => {
      const cs = getComputedStyle(el);
      const borders = (parseFloat(cs.borderLeftWidth) || 0) + (parseFloat(cs.borderRightWidth) || 0);
      const scrollbar = Math.max(0, el.offsetWidth - el.clientWidth - borders);
      return el.scrollWidth > el.clientWidth + scrollbar;
    };
    const list = document.getElementById('market-list');
    return {
      listOverflow: xOverflow(list),
      cards: [...list.children].map(card => ({
        name: card.querySelector('.font-bold.text-xs')?.textContent,
        overflowX: xOverflow(card),
      })),
    };
  });
  expect(marketLayout.listOverflow).toBe(false);
  expect(marketLayout.cards).toHaveLength(12);
  for (const card of marketLayout.cards) {
    expect(card.overflowX, `${card.name} market card overflow`).toBe(false);
  }

  for (const name of marketLayout.cards.map(card => card.name)) {
    const card = page.locator('#market-list > div').filter({ hasText: name }).first();
    await card.getByRole('button', { name: 'BUY', exact: true }).click();
    await expect(page.locator('#trade-modal')).toBeVisible();
    await expect(page.locator('#modal-action-btn')).toBeInViewport({ ratio: 1 });

    const layout = await page.evaluate(() => {
      const xOverflow = el => {
        const cs = getComputedStyle(el);
        const borders = (parseFloat(cs.borderLeftWidth) || 0) + (parseFloat(cs.borderRightWidth) || 0);
        const scrollbar = Math.max(0, el.offsetWidth - el.clientWidth - borders);
        return el.scrollWidth > el.clientWidth + scrollbar;
      };
      const modal = document.getElementById('trade-modal');
      const info = document.getElementById('modal-high-info');
      return {
        modalOverflowX: xOverflow(modal),
        infoOverflowX: xOverflow(info),
        clippedLines: [...info.children]
          .filter(el => el.getClientRects().length && el.scrollWidth > el.clientWidth + 1)
          .map(el => el.id || el.textContent.trim()),
      };
    });
    expect(layout.modalOverflowX, `${name} trade sheet overflow`).toBe(false);
    expect(layout.infoOverflowX, `${name} high info overflow`).toBe(false);
    expect(layout.clippedLines, `${name} high info clipped lines`).toEqual([]);

    await page.locator('#trade-modal [aria-label="Close Trade Sheet"]').click();
    await expect(page.locator('#trade-modal')).toBeHidden();
  }

  await tradeInMarket(page, 'WEED', 'BUY', 1);
  await closeMarket(page);

  // The Trap House stash tester fits too, and USE 1 stays on screen.
  await openTrapHouse(page);
  await page.locator('#test-stash-btn').click();
  await expect(page.locator('#stash-tester')).toBeVisible();
  const stashLayout = await page.evaluate(() => {
    const xOverflow = el => {
      const cs = getComputedStyle(el);
      const borders = (parseFloat(cs.borderLeftWidth) || 0) + (parseFloat(cs.borderRightWidth) || 0);
      const scrollbar = Math.max(0, el.offsetWidth - el.clientWidth - borders);
      return el.scrollWidth > el.clientWidth + scrollbar;
    };
    const modal = document.getElementById('trap-house-modal');
    const tester = document.getElementById('stash-tester');
    const row = document.querySelector('#stash-tester [data-stash-drug]');
    const useBtn = row ? row.querySelector('[data-use-drug]') : null;
    if (useBtn) useBtn.scrollIntoView({ block: 'center' });
    const rect = useBtn ? useBtn.getBoundingClientRect() : null;
    return {
      modalOverflowX: xOverflow(modal),
      testerOverflowX: xOverflow(tester),
      rowOverflowX: row ? xOverflow(row) : true,
      buttonInViewport: rect ? rect.left >= 0 && rect.right <= innerWidth && rect.top >= 0 && rect.bottom <= innerHeight : false,
    };
  });
  expect(stashLayout.modalOverflowX).toBe(false);
  expect(stashLayout.testerOverflowX).toBe(false);
  expect(stashLayout.rowOverflowX).toBe(false);
  expect(stashLayout.buttonInViewport).toBe(true);
  await page.locator('#stash-tester [data-stash-drug="weed"] [data-use-drug]').click();
  await expect(page.locator('#stash-tester')).toBeHidden();
  await closeTrapHouse(page);

  await expect(page.locator('#high-status-row')).toBeVisible();
  const row = await page.evaluate(() => {
    const el = document.getElementById('high-status-row');
    el.scrollIntoView({ block: 'center' });
    const cs = getComputedStyle(el);
    const borders = (parseFloat(cs.borderLeftWidth) || 0) + (parseFloat(cs.borderRightWidth) || 0);
    const scrollbar = Math.max(0, el.offsetWidth - el.clientWidth - borders);
    return { overflowX: el.scrollWidth > el.clientWidth + scrollbar, text: el.innerText.replace(/\s+/g, ' ') };
  });
  expect(row.overflowX).toBe(false);
  expect(row.text).toContain('HIGH: WEED');
  expect(row.text).toContain('2 DAYS LEFT');
});

test('cocaine high raises sale prices 25% in other cities and costs 8 health each day', async ({ page }) => {
  await page.evaluate(() => { state.cash = 80000; updateUI(); });
  await buyDrug(page, 'COCAINE', 3);
  await useStashDrug(page, 'COCAINE');
  let s = await readState(page);
  expect(s.cash).toBe(20000);
  expect(s.inventory.cocaine).toBe(2);
  expect(s.high).toEqual({ drugId: 'cocaine', remaining: 3, dose: 1, city: 'MIAMI' });

  // MIAMI started the high, so a same-city sale pays the local buy price, not the high bonus.
  await openMarket(page);
  const card = page.locator('#market-list > div').filter({ hasText: 'COCAINE' });
  await card.getByRole('button', { name: 'SELL', exact: true }).click();
  await expect(page.locator('#modal-price')).toHaveText('$20,000');
  await page.locator('#trade-qty').fill('1');
  await page.locator('#modal-action-btn').click();
  await expect(page.locator('#trade-modal')).toBeHidden();
  await closeMarket(page);
  s = await readState(page);
  expect(s.cash).toBe(40000);
  expect(s.inventory.cocaine).toBe(1);

  await travelWithoutRaid(page, 'FT. LAUDERDALE');
  s = await readState(page);
  expect(s.health).toBe(92);
  expect(s.high).toEqual({ drugId: 'cocaine', remaining: 2, dose: 1, city: 'MIAMI' });

  // The high still lifts sale prices in other cities. FT. LAUDERDALE is safe:
  // round(20400 * 1.098) = 22399, then +25% = 27998.
  await openMarket(page);
  const ftlCard = page.locator('#market-list > div').filter({ hasText: 'COCAINE' });
  await ftlCard.getByRole('button', { name: 'SELL', exact: true }).click();
  await expect(page.locator('#modal-price')).toHaveText('$27,998');
  await page.locator('#trade-qty').fill('1');
  await page.locator('#modal-action-btn').click();
  await expect(page.locator('#trade-modal')).toBeHidden();
  await closeMarket(page);
  s = await readState(page);
  expect(s.cash).toBe(67998);
  expect(s.inventory.cocaine).toBe(0);

  await travelWithoutRaid(page, 'KEY LARGO');
  s = await readState(page);
  expect(s.health).toBe(84);
  expect(s.high).toEqual({ drugId: 'cocaine', remaining: 1, dose: 1, city: 'MIAMI' });

  await travelWithoutRaid(page, 'PALM BAY');
  s = await readState(page);
  expect(s.health).toBe(76);
  expect(s.high).toBeNull();

  await travelWithoutRaid(page, 'TALLAHASSEE');
  s = await readState(page);
  expect(s.health).toBe(76);
});

test('cocaine high cannot make a same-city resale loop in another city', async ({ page }) => {
  await page.evaluate(() => { state.cash = 80000; updateUI(); });
  await buyDrug(page, 'COCAINE', 2);
  await useStashDrug(page, 'COCAINE');
  await travelWithoutRaid(page, 'FT. LAUDERDALE');

  // The high started in MIAMI. Goods bought there still get +25% in other cities.
  await openMarket(page);
  const card = page.locator('#market-list > div').filter({ hasText: 'COCAINE' });
  await card.getByRole('button', { name: 'SELL', exact: true }).click();
  await expect(page.locator('#modal-price')).toHaveText('$27,998');
  await page.locator('#trade-modal [aria-label="Close Trade Sheet"]').click();

  // Buy in FT. LAUDERDALE during the high. Local sales there now pay the local buy price.
  await card.getByRole('button', { name: 'BUY', exact: true }).click();
  await expect(page.locator('#modal-price')).toHaveText('$22,399');
  await page.locator('#trade-qty').fill('1');
  await page.locator('#modal-action-btn').click();
  await expect(page.locator('#trade-modal')).toBeHidden();
  let s = await readState(page);
  expect(s.cash).toBe(17601);
  expect(s.inventory.cocaine).toBe(2);

  await card.getByRole('button', { name: 'SELL', exact: true }).click();
  await expect(page.locator('#modal-price')).toHaveText('$22,399');
  await expect(page.locator('#modal-danger-line')).toHaveText('Sale-price high active here: local sales pay the city buy price.');
  await page.locator('#trade-qty').fill('2');
  await page.locator('#modal-action-btn').click();
  await expect(page.locator('#trade-modal')).toBeHidden();
  await closeMarket(page);
  s = await readState(page);
  expect(s.cash).toBe(62399);
  expect(s.inventory.cocaine).toBe(0);

  // A city where the player has not bought during the high still pays +25%.
  expect(await page.evaluate(() => ({
    locked: state.sellHighLockedCities,
    sellKeyLargo: getSellPrice(20900, 'KEY LARGO', getHighModifiers(), 'cocaine'),
  }))).toEqual({ locked: ['FT. LAUDERDALE'], sellKeyLargo: 26125 });
});

test('acid high cuts buy prices 25% and lowers fight odds 20%', async ({ page }) => {
  await page.evaluate(() => { state.cash = 60000; updateUI(); });
  await buyDrug(page, 'ACID (LSD)', 2);
  await useStashDrug(page, 'ACID (LSD)');
  let s = await readState(page);
  expect(s.cash).toBe(56000);
  expect(s.inventory.acid).toBe(1);
  expect(s.high).toEqual({ drugId: 'acid', remaining: 3, dose: 1, city: 'MIAMI' });

  // Middle acid price is $2,000. The acid high cuts the next buy to $1,500.
  await openMarket(page);
  const card = page.locator('#market-list > div').filter({ hasText: 'ACID (LSD)' });
  await card.getByRole('button', { name: 'BUY', exact: true }).click();
  await expect(page.locator('#modal-price')).toHaveText('$1,500');
  await page.locator('#trade-modal [aria-label="Close Trade Sheet"]').click();
  await closeMarket(page);

  const odds = await page.evaluate(() => ({
    police: getPoliceFightOdds(),
    faction: getFactionFightOdds(),
  }));
  // Unarmed 15% - 20% floors at 5%. Faction odds are halved.
  expect(odds.police).toBeCloseTo(0.05, 5);
  expect(odds.faction).toBeCloseTo(0.025, 5);

  // A second use of the same drug is a repeat dose: 50% effect.
  await useStashDrug(page, 'ACID (LSD)');
  s = await readState(page);
  expect(s.high).toEqual({ drugId: 'acid', remaining: 3, dose: 2, city: 'MIAMI' });
  await openMarket(page);
  await card.getByRole('button', { name: 'BUY', exact: true }).click();
  await expect(page.locator('#modal-price')).toHaveText('$1,750');
  await page.locator('#trade-modal [aria-label="Close Trade Sheet"]').click();
  await closeMarket(page);
});

test('acid high cannot make a same-city resale loop in safe or dangerous cities', async ({ page }) => {
  await page.evaluate(() => { state.cash = 60000; updateUI(); });
  // Buy 2 acid at full price and use 1 in MIAMI: buys now cost 25% less.
  await buyDrug(page, 'ACID (LSD)', 2);
  await useStashDrug(page, 'ACID (LSD)');
  let s = await readState(page);
  expect(s.cash).toBe(56000);
  expect(s.inventory.acid).toBe(1);
  expect(s.high).toEqual({ drugId: 'acid', remaining: 3, dose: 1, city: 'MIAMI' });

  // MIAMI is dangerous and the danger bonus is ready. The local acid buy is
  // $1,500, so the local sale also pays $1,500. It does not pay the danger price.
  await openMarket(page);
  const card = page.locator('#market-list > div').filter({ hasText: 'ACID (LSD)' });
  await card.getByRole('button', { name: 'BUY', exact: true }).click();
  await expect(page.locator('#modal-price')).toHaveText('$1,500');
  await page.locator('#trade-qty').fill('1');
  await page.locator('#modal-action-btn').click();
  await expect(page.locator('#trade-modal')).toBeHidden();

  await card.getByRole('button', { name: 'SELL', exact: true }).click();
  await expect(page.locator('#modal-title')).toHaveText('SELL ACID (LSD)');
  await expect(page.locator('#modal-price')).toHaveText('$1,500');
  await expect(page.locator('#modal-danger-line')).toHaveText('Buy-price high active: local sales pay the city buy price.');
  await page.locator('#trade-qty').fill('1');
  await page.locator('#modal-action-btn').click();
  await expect(page.locator('#trade-modal')).toBeHidden();
  await closeMarket(page);
  s = await readState(page);
  expect(s.cash).toBe(56000);
  expect(s.inventory.acid).toBe(1);

  // Travel to another dangerous city. The acid high still cuts local buys by 25%.
  await setTravelRandom(page, 0.5, 0.99);
  await page.locator('#nav-travel').click();
  await expect(page.locator('#travel-modal')).toBeVisible();
  await page.locator('#travel-list > div').filter({ hasText: 'WEST PALM BEACH' }).getByRole('button', { name: 'TRAVEL', exact: true }).click();
  await expect(page.locator('#travel-modal')).toBeHidden();
  await expect(page.locator('#police-modal')).toBeHidden();
  s = await readState(page);
  expect(s.day).toBe(2);
  expect(s.high).toEqual({ drugId: 'acid', remaining: 2, dose: 1, city: 'MIAMI' });

  // WEST PALM BEACH acid starts at $1,950, so the buy is $1,462.
  await openMarket(page);
  const wpbCard = page.locator('#market-list > div').filter({ hasText: 'ACID (LSD)' });
  await wpbCard.getByRole('button', { name: 'BUY', exact: true }).click();
  await expect(page.locator('#modal-price')).toHaveText('$1,462');
  await page.locator('#trade-qty').fill('1');
  await page.locator('#modal-action-btn').click();
  await expect(page.locator('#trade-modal')).toBeHidden();
  await closeMarket(page);
  s = await readState(page);
  expect(s.cash).toBe(54538);
  expect(s.inventory.acid).toBe(2);

  // Using another acid in WEST PALM BEACH starts the high here at dose 2:
  // buys cost 12.5% less, so floor($1,950 * 0.875) = $1,706.
  await useStashDrug(page, 'ACID (LSD)');
  s = await readState(page);
  expect(s.inventory.acid).toBe(1);
  expect(s.high).toEqual({ drugId: 'acid', remaining: 3, dose: 2, city: 'WEST PALM BEACH' });

  await openMarket(page);
  await wpbCard.getByRole('button', { name: 'BUY', exact: true }).click();
  await expect(page.locator('#modal-price')).toHaveText('$1,706');
  await page.locator('#tab-sell').click();
  await expect(page.locator('#modal-title')).toHaveText('SELL ACID (LSD)');
  await expect(page.locator('#modal-price')).toHaveText('$1,706');
  await expect(page.locator('#modal-danger-line')).toHaveText('Buy-price high active: local sales pay the city buy price.');
  await page.locator('#trade-qty').fill('1');
  await page.locator('#modal-action-btn').click();
  await expect(page.locator('#trade-modal')).toBeHidden();
  await closeMarket(page);
  s = await readState(page);
  expect(s.cash).toBe(56244);
  expect(s.inventory.acid).toBe(0);
});

test('weed high raises fight odds 20% and police raid chance 5%', async ({ page }) => {
  await page.evaluate(() => { state.cash = 20000; updateUI(); });
  // Keep 1 unit in the coat so the arrival raid check runs.
  await buyDrug(page, 'WEED', 2);
  await useStashDrug(page, 'WEED');

  const odds = await page.evaluate(() => ({
    fight: getPoliceFightOdds(),
    safeRaid: getPoliceRaidChance('FT. LAUDERDALE'),
    dangerRaid: getPoliceRaidChance('MIAMI'),
  }));
  expect(odds.fight).toBeCloseTo(0.35, 5);
  expect(odds.safeRaid).toBeCloseTo(0.30, 5);
  expect(odds.dangerRaid).toBeCloseTo(0.45, 5);

  // Safe city base raid chance is 25%. A 0.28 roll raids only while the weed high is active.
  await travelWithRaid(page, 'FT. LAUDERDALE', 0.28);
  await expect(page.locator('#police-modal')).toBeVisible();
  await setRandom(page, 0.5);
  await page.locator('#police-run-btn').click();
  await expect(page.locator('#police-modal')).toBeHidden();
});

test('ludes high lowers police raid chance 10% and escape chance 15%', async ({ page }) => {
  await page.evaluate(() => { state.cash = 20000; updateUI(); });
  // Keep 1 unit in the coat so the arrival raid check runs.
  await buyDrug(page, 'LUDES', 2);
  await useStashDrug(page, 'LUDES');
  let s = await readState(page);
  expect(s.cash).toBe(19930);
  expect(s.high).toEqual({ drugId: 'ludes', remaining: 2, dose: 1, city: 'MIAMI' });

  const odds = await page.evaluate(() => ({
    fine: getFineMultiplier(),
    safeEscape: getPoliceEscapeChance('FT. LAUDERDALE'),
    dangerEscape: getPoliceEscapeChance('MIAMI'),
    safeRaid: getPoliceRaidChance('FT. LAUDERDALE'),
    dangerRaid: getPoliceRaidChance('MIAMI'),
  }));
  expect(odds.fine).toBeCloseTo(1, 5);
  expect(odds.safeEscape).toBeCloseTo(0.45, 5);
  expect(odds.dangerEscape).toBeCloseTo(0.30, 5);
  expect(odds.safeRaid).toBeCloseTo(0.15, 5);
  expect(odds.dangerRaid).toBeCloseTo(0.30, 5);

  await travelWithRaid(page, 'FT. LAUDERDALE', 0);
  await expect(page.locator('#police-modal')).toBeVisible();
  await expect(page.locator('#police-run-btn')).toHaveText('TRY TO RUN (45% Success)');
  await setRandom(page, 0.999);
  await page.locator('#police-run-btn').click();
  await expect(page.locator('#police-modal')).toBeHidden();
  s = await readState(page);
  // Caught: 44 damage, fine = floor(19930 * 0.5) = $9,965.
  expect(s.health).toBe(56);
  expect(s.cash).toBe(19930 - 9965);
});

test('speed high raises escape chance 25% and costs 4 health each day', async ({ page }) => {
  await page.evaluate(() => { state.cash = 20000; updateUI(); });
  // Keep 1 unit in the coat so the arrival raid check runs.
  await buyDrug(page, 'SPEED', 2);
  await useStashDrug(page, 'SPEED');
  let s = await readState(page);
  expect(s.cash).toBe(19680);
  expect(s.high).toEqual({ drugId: 'speed', remaining: 2, dose: 1, city: 'MIAMI' });

  const odds = await page.evaluate(() => ({
    safeEscape: getPoliceEscapeChance('FT. LAUDERDALE'),
    dangerEscape: getPoliceEscapeChance('MIAMI'),
  }));
  expect(odds.safeEscape).toBeCloseTo(0.85, 5);
  expect(odds.dangerEscape).toBeCloseTo(0.70, 5);

  await travelWithRaid(page, 'FT. LAUDERDALE', 0);
  await expect(page.locator('#police-modal')).toBeVisible();
  await expect(page.locator('#police-run-btn')).toHaveText('TRY TO RUN (85% Success)');
  await setRandom(page, 0.6);
  await page.locator('#police-run-btn').click();
  await expect(page.locator('#police-modal')).toBeHidden();
  s = await readState(page);
  expect(s.health).toBe(96);
  expect(s.high).toEqual({ drugId: 'speed', remaining: 1, dose: 1, city: 'MIAMI' });

  await travelWithoutRaid(page, 'KEY LARGO');
  s = await readState(page);
  expect(s.health).toBe(92);
  expect(s.high).toBeNull();
});

test('heroin high lowers fines 35% and costs 6 health each day over 4 days', async ({ page }) => {
  await page.evaluate(() => { state.cash = 20000; updateUI(); });
  await buyDrug(page, 'HEROIN', 1);
  await useStashDrug(page, 'HEROIN');
  let s = await readState(page);
  expect(s.cash).toBe(11000);
  expect(s.high).toEqual({ drugId: 'heroin', remaining: 4, dose: 1, city: 'MIAMI' });
  expect(await page.evaluate(() => getFineMultiplier())).toBeCloseTo(0.65, 5);

  const stops = [
    { destination: 'FT. LAUDERDALE', remaining: 3, health: 94 },
    { destination: 'KEY LARGO', remaining: 2, health: 88 },
    { destination: 'PALM BAY', remaining: 1, health: 82 },
    { destination: 'TALLAHASSEE', remaining: null, health: 76 },
  ];
  for (const stop of stops) {
    await travelWithoutRaid(page, stop.destination);
    s = await readState(page);
    expect(s.health).toBe(stop.health);
    expect(s.high ? s.high.remaining : null).toBe(stop.remaining);
  }
});

test('pcp high raises fight odds 30% and lowers escape chance 20%', async ({ page }) => {
  await page.evaluate(() => { state.cash = 20000; updateUI(); });
  await buyDrug(page, 'PCP', 1);
  await useStashDrug(page, 'PCP');
  const odds = await page.evaluate(() => ({
    fight: getPoliceFightOdds(),
    factionFight: getFactionFightOdds(),
    safeEscape: getPoliceEscapeChance('FT. LAUDERDALE'),
    dangerEscape: getPoliceEscapeChance('MIAMI'),
  }));
  expect(odds.fight).toBeCloseTo(0.45, 5);
  expect(odds.factionFight).toBeCloseTo(0.225, 5);
  expect(odds.safeEscape).toBeCloseTo(0.40, 5);
  expect(odds.dangerEscape).toBeCloseTo(0.25, 5);
});

test('peyote high adds 30% respect from sales and raises police raid chance 10%', async ({ page }) => {
  await page.evaluate(() => { state.cash = 60000; updateUI(); });
  await openMarket(page);
  await tradeInMarket(page, 'WEED', 'BUY', 50);
  await closeMarket(page);
  await buyDrug(page, 'PEYOTE', 1);
  await useStashDrug(page, 'PEYOTE');
  let s = await readState(page);
  expect(s.high).toEqual({ drugId: 'peyote', remaining: 3, dose: 1, city: 'MIAMI' });

  await openMarket(page);
  await tradeInMarket(page, 'WEED', 'SELL', 50);
  await closeMarket(page);
  s = await readState(page);
  // Profit $4,100: base respect 4100 / 500 = 8.2. Peyote high adds 30%: floor(10.66) = 10.
  expect(s.respect).toBe(10);

  const raid = await page.evaluate(() => ({
    safe: getPoliceRaidChance('FT. LAUDERDALE'),
    danger: getPoliceRaidChance('MIAMI'),
  }));
  expect(raid.safe).toBeCloseTo(0.35, 5);
  expect(raid.danger).toBeCloseTo(0.50, 5);
});

test('pure flake high raises fight odds 30%, adds raid chance 15%, and raises fines 25%', async ({ page }) => {
  await page.evaluate(() => { state.cash = 82000; updateUI(); });
  // Keep 1 unit in the coat so the arrival raid check runs.
  await buyDrug(page, 'PURE FLAKE', 2);
  await useStashDrug(page, 'PURE FLAKE');
  let s = await readState(page);
  expect(s.cash).toBe(18000);
  expect(s.high).toEqual({ drugId: 'flake', remaining: 3, dose: 1, city: 'MIAMI' });

  const odds = await page.evaluate(() => ({
    fight: getPoliceFightOdds(),
    fine: getFineMultiplier(),
    safeRaid: getPoliceRaidChance('FT. LAUDERDALE'),
    dangerRaid: getPoliceRaidChance('MIAMI'),
  }));
  expect(odds.fight).toBeCloseTo(0.45, 5);
  expect(odds.fine).toBeCloseTo(1.25, 5);
  expect(odds.safeRaid).toBeCloseTo(0.40, 5);
  expect(odds.dangerRaid).toBeCloseTo(0.55, 5);

  await travelWithRaid(page, 'FT. LAUDERDALE', 0);
  await expect(page.locator('#police-modal')).toBeVisible();
  await setRandom(page, 0.999);
  await page.locator('#police-run-btn').click();
  await expect(page.locator('#police-modal')).toBeHidden();
  s = await readState(page);
  // Caught: 44 damage, fine = floor(18000 * 0.5 * 1.25) = $11,250.
  expect(s.health).toBe(56);
  expect(s.cash).toBe(18000 - 11250);
});

test('sacrament high adds 20% respect from sales, lowers fines 30%, and cuts escape chance 10%', async ({ page }) => {
  await page.evaluate(() => {
    state.location = 'SALT LAKE CITY';
    state.cash = 60000;
    generatePrices();
    state.prices = { ...state.locationPrices['SALT LAKE CITY'] };
    state.inventory.sacrament = 2;
    state.costBasis.sacrament = 28000;
    updateUI();
  });
  const cashBeforeBuy = (await readState(page)).cash;
  await openMarket(page);
  await tradeInMarket(page, 'WEED', 'BUY', 50);
  await closeMarket(page);
  await useStashDrug(page, 'SACRAMENT');
  let s = await readState(page);
  expect(s.high).toEqual({ drugId: 'sacrament', remaining: 3, dose: 1, city: 'SALT LAKE CITY' });

  const odds = await page.evaluate(() => ({
    fine: getFineMultiplier(),
    safeEscape: getPoliceEscapeChance('FT. LAUDERDALE'),
    dangerEscape: getPoliceEscapeChance('MIAMI'),
    safeRaid: getPoliceRaidChance('FT. LAUDERDALE'),
    dangerRaid: getPoliceRaidChance('MIAMI'),
  }));
  expect(odds.fine).toBeCloseTo(0.70, 5);
  // Safe escape is 60% and danger escape is 45%, minus 10%.
  expect(odds.safeEscape).toBeCloseTo(0.50, 5);
  expect(odds.dangerEscape).toBeCloseTo(0.35, 5);
  // SACRAMENT has no raid change.
  expect(odds.safeRaid).toBeCloseTo(0.25, 5);
  expect(odds.dangerRaid).toBeCloseTo(0.40, 5);

  await openMarket(page);
  await tradeInMarket(page, 'WEED', 'SELL', 50);
  await closeMarket(page);
  s = await readState(page);
  // Cash only changed for the WEED buy, the WEED sale, and no-sale SACRAMENT use.
  const profit = s.cash - cashBeforeBuy;
  expect(profit).toBeGreaterThan(0);
  expect(s.respect).toBe(Math.floor((profit / 500) * 1.20));
});

test('health loss from a high never drops below 1, and worried overrides stoned at low health', async ({ page }) => {
  await page.evaluate(() => { state.cash = 60000; state.health = 15; updateUI(); });
  await buyDrug(page, 'COCAINE', 1);
  await useStashDrug(page, 'COCAINE');
  // Low health keeps the worried face even while high.
  await expect(page.locator('#player-avatar')).toHaveAttribute('alt', 'Player avatar: worried');
  await expect(page.locator('#high-status-row')).toBeVisible();
  await expect(page.locator('#high-chip')).toBeVisible();

  await travelWithoutRaid(page, 'FT. LAUDERDALE');
  let s = await readState(page);
  expect(s.health).toBe(7);
  await travelWithoutRaid(page, 'KEY LARGO');
  s = await readState(page);
  expect(s.health).toBe(1);
  await travelWithoutRaid(page, 'PALM BAY');
  s = await readState(page);
  expect(s.health).toBe(1);
  expect(s.high).toBeNull();
});

test('a new drug replaces the old high, the high survives a reload, and Play Again clears it', async ({ page }) => {
  await page.evaluate(() => { state.cash = 60000; updateUI(); });
  await buyDrug(page, 'WEED', 1);
  await buyDrug(page, 'PEYOTE', 1);
  await useStashDrug(page, 'WEED');
  await useStashDrug(page, 'PEYOTE');
  let s = await readState(page);
  expect(s.high).toEqual({ drugId: 'peyote', remaining: 3, dose: 1, city: 'MIAMI' });

  await travelWithoutRaid(page, 'FT. LAUDERDALE');
  s = await readState(page);
  expect(s.high).toEqual({ drugId: 'peyote', remaining: 2, dose: 1, city: 'MIAMI' });

  const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), SAVE_KEY);
  expect(saved.version).toBe(3);
  expect(saved.high).toEqual({ drugId: 'peyote', remaining: 2, dose: 1, city: 'MIAMI' });

  await page.reload();
  await expect(page.locator('#day-text')).toHaveText('DAY 2 / 30');
  s = await readState(page);
  expect(s.high).toEqual({ drugId: 'peyote', remaining: 2, dose: 1, city: 'MIAMI' });
  await expect(page.locator('#player-avatar')).toHaveAttribute('alt', 'Player avatar: stoned');
  await expect(page.locator('#stat-high-drug')).toHaveText('PEYOTE');
  await expect(page.locator('#stat-high-days')).toHaveText('2 DAYS LEFT');

  await page.locator('button[aria-label="Restart Game"]').click();
  await expect(page.locator('#restart-confirm-modal')).toBeVisible();
  await page.locator('#restart-confirm-btn').click();
  await expect(page.locator('#restart-confirm-modal')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
  s = await readState(page);
  expect(s.high).toBeNull();
  await expect(page.locator('#player-avatar')).toHaveAttribute('alt', 'Player avatar: neutral');
  await expect(page.locator('#high-status-row')).toBeHidden();
  await expect(page.locator('#high-chip')).toBeHidden();
});

test('repeat doses of the same drug have tolerance, and a different drug resets it', async ({ page }) => {
  await page.evaluate(() => { state.cash = 60000; updateUI(); });
  await buyDrug(page, 'WEED', 4);
  await buyDrug(page, 'PEYOTE', 1);

  await useStashDrug(page, 'WEED');
  let s = await readState(page);
  expect(s.high).toEqual({ drugId: 'weed', remaining: 2, dose: 1, city: 'MIAMI' });
  expect(await page.evaluate(() => getPoliceFightOdds())).toBeCloseTo(0.35, 5);
  expect(await page.evaluate(() => getPoliceRaidChance('MIAMI'))).toBeCloseTo(0.45, 5);

  // Second dose: half effect. Fight 15% + 10% = 25%; raid 40% + 2.5% = 42.5%.
  await useStashDrug(page, 'WEED');
  s = await readState(page);
  expect(s.high).toEqual({ drugId: 'weed', remaining: 2, dose: 2, city: 'MIAMI' });
  expect(await page.evaluate(() => getPoliceFightOdds())).toBeCloseTo(0.25, 5);
  expect(await page.evaluate(() => getPoliceRaidChance('MIAMI'))).toBeCloseTo(0.425, 5);
  await expect(page.locator('#stat-high-effects')).toHaveText('Tolerance: 50% effect. Bonus: +20% fight odds. Downside: +5% police raid chance.');

  // Third and later doses: quarter effect. Fight 15% + 5% = 20%; raid 40% + 1.25% = 41.25%.
  await useStashDrug(page, 'WEED');
  await useStashDrug(page, 'WEED');
  s = await readState(page);
  expect(s.high).toEqual({ drugId: 'weed', remaining: 2, dose: 3, city: 'MIAMI' });
  expect(await page.evaluate(() => getPoliceFightOdds())).toBeCloseTo(0.20, 5);
  expect(await page.evaluate(() => getPoliceRaidChance('MIAMI'))).toBeCloseTo(0.4125, 5);
  await expect(page.locator('#stat-high-effects')).toHaveText('Tolerance: 25% effect. Bonus: +20% fight odds. Downside: +5% police raid chance.');

  // A different drug starts again at dose 1 with full effect. Peyote: raid +10% => 50%.
  await useStashDrug(page, 'PEYOTE');
  s = await readState(page);
  expect(s.high).toEqual({ drugId: 'peyote', remaining: 3, dose: 1, city: 'MIAMI' });
  expect(await page.evaluate(() => getPoliceRaidChance('MIAMI'))).toBeCloseTo(0.50, 5);
  expect(await page.evaluate(() => getPoliceFightOdds())).toBeCloseTo(0.15, 5);
});

test('a high ending starts a one-day come-down that lowers fight and run odds, and a new high clears it', async ({ page }) => {
  await page.evaluate(() => { state.cash = 100000; updateUI(); });
  await buyDrug(page, 'WEED', 1);
  await useStashDrug(page, 'WEED');
  await travelWithoutRaid(page, 'FT. LAUDERDALE');
  await travelWithoutRaid(page, 'KEY LARGO');
  let s = await readState(page);
  expect(s.high).toBeNull();
  expect(s.comeDown).toBe(1);
  const odds = await page.evaluate(() => ({
    fight: getPoliceFightOdds(),
    safeEscape: getPoliceEscapeChance('FT. LAUDERDALE'),
    dangerEscape: getPoliceEscapeChance('MIAMI'),
    safeRaid: getPoliceRaidChance('FT. LAUDERDALE'),
    dangerRaid: getPoliceRaidChance('MIAMI'),
    factionFight: getFactionFightOdds(),
  }));
  // Unarmed 15% - 10% = 5% (floor). Safe run 60% - 10% = 50%; danger run 45% - 10% = 35%.
  expect(odds.fight).toBeCloseTo(0.05, 5);
  expect(odds.safeEscape).toBeCloseTo(0.50, 5);
  expect(odds.dangerEscape).toBeCloseTo(0.35, 5);
  expect(odds.safeRaid).toBeCloseTo(0.25, 5);
  expect(odds.dangerRaid).toBeCloseTo(0.40, 5);
  expect(odds.factionFight).toBeCloseTo(0.025, 5);
  await expect(page.locator('#come-down-row')).toBeVisible();
  await expect(page.locator('#stat-come-down-days')).toHaveText('1 DAY LEFT');
  await expect(page.locator('#high-chip')).toBeVisible();
  await expect(page.locator('#high-chip-drug')).toHaveText('COME-DOWN');
  await expect(page.locator('#high-chip-days')).toHaveText('1 DAY LEFT');
  await expect(page.locator('#high-status-row')).toBeHidden();

  // A trade sheet during come-down shows the penalty as the "now" value.
  await openMarket(page);
  await page.locator('#market-list > div').filter({ hasText: 'WEED' }).getByRole('button', { name: 'BUY', exact: true }).click();
  const rows = page.locator('#modal-high-numbers p');
  await expect(rows.nth(0)).toContainText('5% → 35%');
  await expect(rows.nth(1)).toContainText('Raid chance (KEY LARGO)');
  await expect(rows.nth(1)).toContainText('25% → 30%');
  await expect(page.locator('#modal-high-tolerance')).toBeHidden();
  await page.locator('#trade-modal [aria-label="Close Trade Sheet"]').click();
  await closeMarket(page);

  // One more travel ends the come-down.
  await travelWithoutRaid(page, 'PALM BAY');
  s = await readState(page);
  expect(s.comeDown).toBe(0);
  expect(await page.evaluate(() => getPoliceFightOdds())).toBeCloseTo(0.15, 5);
  expect(await page.evaluate(() => getPoliceEscapeChance('FT. LAUDERDALE'))).toBeCloseTo(0.60, 5);
  await expect(page.locator('#come-down-row')).toBeHidden();
  await expect(page.locator('#high-chip')).toBeHidden();

  // Use WEED again, let the high end, then use COCAINE during the come-down: it clears.
  await buyDrug(page, 'WEED', 1);
  await useStashDrug(page, 'WEED');
  await travelWithoutRaid(page, 'TALLAHASSEE');
  await travelWithoutRaid(page, 'JACKSONVILLE');
  s = await readState(page);
  expect(s.high).toBeNull();
  expect(s.comeDown).toBe(1);
  await buyDrug(page, 'COCAINE', 1);
  await useStashDrug(page, 'COCAINE');
  s = await readState(page);
  expect(s.comeDown).toBe(0);
  expect(s.high).toEqual({ drugId: 'cocaine', remaining: 3, dose: 1, city: 'JACKSONVILLE' });
  expect(await page.evaluate(() => getPoliceFightOdds())).toBeCloseTo(0.15, 5);
  await expect(page.locator('#come-down-row')).toBeHidden();
});

test('painkillers heal 6 health over 3 days and cut fight odds 10%', async ({ page }) => {
  await page.evaluate(() => { state.cash = 5000; state.health = 80; updateUI(); });
  await buyDrug(page, 'PAINKILLERS', 1);
  await useStashDrug(page, 'PAINKILLERS');
  let s = await readState(page);
  expect(s.cash).toBe(4740);
  expect(s.high).toEqual({ drugId: 'painkillers', remaining: 3, dose: 1, city: 'MIAMI' });
  const odds = await page.evaluate(() => ({
    fight: getPoliceFightOdds(),
    factionFight: getFactionFightOdds(),
    safeEscape: getPoliceEscapeChance('FT. LAUDERDALE'),
    dangerEscape: getPoliceEscapeChance('MIAMI'),
    healthPerDay: getHighModifiers().healthPerDay,
  }));
  expect(odds.fight).toBeCloseTo(0.05, 5);
  expect(odds.factionFight).toBeCloseTo(0.025, 5);
  expect(odds.safeEscape).toBeCloseTo(0.60, 5);
  expect(odds.dangerEscape).toBeCloseTo(0.45, 5);
  expect(odds.healthPerDay).toBe(6);

  const stops = [
    { destination: 'FT. LAUDERDALE', remaining: 2, health: 86 },
    { destination: 'KEY LARGO', remaining: 1, health: 92 },
    { destination: 'TALLAHASSEE', remaining: null, health: 98 },
  ];
  for (const stop of stops) {
    await travelWithoutRaid(page, stop.destination);
    s = await readState(page);
    expect(s.health).toBe(stop.health);
    expect(s.high ? s.high.remaining : null).toBe(stop.remaining);
  }
});

test('morphine heals 10 health each day and cuts escape odds 25%', async ({ page }) => {
  await page.evaluate(() => { state.cash = 6000; updateUI(); });
  await buyDrug(page, 'MORPHINE', 1);
  await useStashDrug(page, 'MORPHINE');
  const s = await readState(page);
  expect(s.cash).toBe(1800);
  expect(s.high).toEqual({ drugId: 'morphine', remaining: 3, dose: 1, city: 'MIAMI' });
  const odds = await page.evaluate(() => ({
    safeEscape: getPoliceEscapeChance('FT. LAUDERDALE'),
    dangerEscape: getPoliceEscapeChance('MIAMI'),
    healthPerDay: getHighModifiers().healthPerDay,
  }));
  expect(odds.safeEscape).toBeCloseTo(0.35, 5);
  expect(odds.dangerEscape).toBeCloseTo(0.20, 5);
  expect(odds.healthPerDay).toBe(10);
});

test('crystal meth raises escape 20% and fight odds 15% and costs 8 health each day', async ({ page }) => {
  await page.evaluate(() => { state.cash = 5000; state.health = 80; updateUI(); });
  await travelWithoutRaid(page, 'LAKE CITY');
  await buyDrug(page, 'CRYSTAL METH', 1);
  await useStashDrug(page, 'CRYSTAL METH');
  let s = await readState(page);
  expect(s.high).toEqual({ drugId: 'crystal-meth', remaining: 3, dose: 1, city: 'LAKE CITY' });
  const odds = await page.evaluate(() => ({
    fight: getPoliceFightOdds(),
    safeEscape: getPoliceEscapeChance('FT. LAUDERDALE'),
    dangerEscape: getPoliceEscapeChance('MIAMI'),
  }));
  expect(odds.fight).toBeCloseTo(0.30, 5);
  expect(odds.safeEscape).toBeCloseTo(0.80, 5);
  expect(odds.dangerEscape).toBeCloseTo(0.65, 5);

  await travelWithoutRaid(page, 'GAINESVILLE');
  s = await readState(page);
  expect(s.health).toBe(72);
  expect(s.high).toEqual({ drugId: 'crystal-meth', remaining: 2, dose: 1, city: 'LAKE CITY' });
});

test('clinic cure: an active high is removed for cash only, with no day pass, no health heal, and no come-down', async ({ page }) => {
  await page.evaluate(() => { state.cash = 50000; state.health = 20; updateUI(); });
  await buyDrug(page, 'WEED', 1);
  await useStashDrug(page, 'WEED');
  let s = await readState(page);
  expect(s.cash).toBe(49450);
  expect(s.day).toBe(1);
  expect(s.high).toEqual({ drugId: 'weed', remaining: 2, dose: 1, city: 'MIAMI' });

  await openClinic(page);
  await expect(page.locator('#clinic-cure-high')).toHaveText('WEED — 2 days left');
  await expect(page.locator('#clinic-cure-level')).toHaveText('LEVEL 1 • NOBODY');
  await expect(page.locator('#clinic-cure-cost')).toHaveText('$400');
  await expect(page.locator('#clinic-cure-cash-after')).toHaveText('$49,050');
  await expect(page.locator('#clinic-cure-note')).toHaveText('No day passes. The cure removes your active high at once.');
  await expect(page.locator('#clinic-cure-label')).toHaveText('CURE HIGH — $400');
  await expect(page.locator('#clinic-cure-btn')).toBeEnabled();

  await page.locator('#clinic-cure-btn').click();
  await expect(page.locator('#clinic-modal')).toBeHidden();
  await expect(page.locator('#game-message-text')).toHaveText('Cured your WEED high for $400. No day passes.');

  s = await readState(page);
  expect(s).toMatchObject({
    day: 1,
    cash: 49050,
    health: 20,
    respect: 0,
    high: null,
    comeDown: 0,
    inventory: { weed: 0 },
  });
  await expect(page.locator('#player-avatar')).toHaveAttribute('alt', 'Player avatar: worried');
  await expect(page.locator('#high-status-row')).toBeHidden();
  await expect(page.locator('#high-chip')).toBeHidden();
  await expect(page.locator('#come-down-row')).toBeHidden();
  await expect(page.locator('#stat-health')).toHaveText('20/100');

  const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), SAVE_KEY);
  expect(saved).toMatchObject({ version: 3, day: 1, cash: 49050, health: 20, high: null, comeDown: 0 });

  // With no active high, the cure is blocked and a come-down is not a high.
  await openClinic(page);
  await expect(page.locator('#clinic-cure-high')).toHaveText('None');
  await expect(page.locator('#clinic-cure-cost')).toHaveText('—');
  await expect(page.locator('#clinic-cure-cash-after')).toHaveText('—');
  await expect(page.locator('#clinic-cure-note')).toHaveText('No active high to cure.');
  await expect(page.locator('#clinic-cure-label')).toHaveText('NO ACTIVE HIGH');
  await expect(page.locator('#clinic-cure-btn')).toBeDisabled();
  // The fee list shows every drug's cure fee even with no active high.
  await expect(page.locator('#clinic-cure-fees')).toBeVisible();
  await expect(page.locator('#clinic-cure-fee-list > div')).toHaveCount(17);
  await expect(page.locator('#clinic-cure-fee-list [data-drug-id="cocaine"]')).toHaveText(/COCAINE\s*\$2,500/);
  await expect(page.locator('#clinic-cure-fee-list [data-drug-id="weed"]')).toHaveText(/WEED\s*\$400/);
  await expect(page.locator('#clinic-cure-fee-list [data-drug-id="moonshine"]')).toHaveText(/MOONSHINE\s*\$4,000/);
  await expect(page.locator('#clinic-cure-fee-list [data-drug-id="sacrament"]')).toHaveText(/SACRAMENT\s*\$4,200/);
  await page.evaluate(() => { state.comeDown = 1; updateUI(); });
  await expect(page.locator('#clinic-cure-label')).toHaveText('NO ACTIVE HIGH');
  await page.evaluate(() => useClinicCure());
  s = await readState(page);
  expect(s).toMatchObject({ day: 1, cash: 49050, high: null, comeDown: 1 });
  await closeClinic(page);
});

test('RESTART clears an active high, come-down, and addiction with no day pass or cash cost', async ({ page }) => {
  await page.evaluate(() => {
    state.cash = 50000;
    state.day = 5;
    state.inventory.restart = 5;
    state.inventory.cocaine = 1;
    state.high = { drugId: 'cocaine', remaining: 2, dose: 1, city: 'MIAMI' };
    state.comeDown = 1;
    state.addiction = { drugId: 'cocaine', lastReminderAt: Date.now(), outOfStockSince: null, lastSeenAt: null, lastAliveAt: Date.now() };
    state.addictiveStreak = { drugId: 'cocaine', day: 5, streak: 3 };
    updateUI();
  });
  await useStashDrug(page, 'RESTART');
  const s = await readState(page);
  expect(s).toMatchObject({
    day: 5,
    cash: 50000,
    health: 100,
    high: null,
    comeDown: 0,
    inventory: { restart: 4 },
  });
  const extra = await page.evaluate(() => ({
    addiction: state.addiction,
    streak: state.addictiveStreak,
    sellHighLockedCities: state.sellHighLockedCities,
  }));
  expect(extra).toEqual({ addiction: null, streak: null, sellHighLockedCities: [] });
  await expect(page.locator('#game-message-text')).toHaveText('Used 1 RESTART. Your high, come-down, and addiction are cleared.');
  await expect(page.locator('#high-chip')).toBeHidden();
  await expect(page.locator('#come-down-row')).toBeHidden();
  const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), SAVE_KEY);
  expect(saved).toMatchObject({ day: 5, cash: 50000, high: null, comeDown: 0, addiction: null });
});

test('clinic cure: price varies by drug and level, and the cure is blocked without enough cash', async ({ page }) => {
  const baseCost = {
    cocaine: 2500, heroin: 1800, acid: 1200, weed: 400, speed: 300, ludes: 200,
    pcp: 900, peyote: 1000, painkillers: 500, morphine: 1500, 'crystal-meth': 1100,
    flake: 5000, syrup: 3500, redrock: 4500, moonshine: 4000, sacrament: 4200,
  };
  const report = await page.evaluate(() => {
    const rows = [];
    for (const respect of [0, 25, 75, 150, 300, 600]) {
      state.respect = respect;
      for (const drug of getAllDrugs()) {
        state.high = { drugId: drug.id, remaining: drug.high.days, dose: 1, city: state.location };
        rows.push({ id: drug.id, level: getRespectRankIndex() + 1, cost: getClinicCureAvailability().cost });
      }
    }
    state.high = null;
    state.respect = 0;
    return rows;
  });
  for (const [id, base] of Object.entries(baseCost)) {
    const rows = report.filter(row => row.id === id).sort((a, b) => a.level - b.level);
    expect(rows.map(row => row.level), `${id} levels`).toEqual([1, 2, 3, 4, 5, 6]);
    rows.forEach((row, index) => {
      expect(row.cost, `${id} level ${row.level} cure cost`).toBe(Math.round(base * (1 - 0.10 * index)));
    });
  }

  // Level 2 HEROIN costs 10% less than the level 1 fee.
  await page.evaluate(() => {
    state.health = 40;
    state.cash = 5009;
    state.respect = 25;
    state.high = { drugId: 'heroin', remaining: 4, dose: 1, city: 'MIAMI' };
    updateUI();
  });
  await openClinic(page);
  await expect(page.locator('#clinic-cure-high')).toHaveText('HEROIN — 4 days left');
  await expect(page.locator('#clinic-cure-level')).toHaveText('LEVEL 2 • SMALL TIME');
  await expect(page.locator('#clinic-cure-cost')).toHaveText('$1,620');
  await expect(page.locator('#clinic-cure-cash-after')).toHaveText('$3,389');
  await expect(page.locator('#clinic-cure-label')).toHaveText('CURE HIGH — $1,620');
  await expect(page.locator('#clinic-cure-btn')).toBeEnabled();
  await expect(page.locator('#clinic-cure-fee-list [data-drug-id="heroin"]')).toHaveText(/HEROIN\s*\$1,620/);

  // Level 6 KINGPIN pays half the level 1 fee.
  await page.evaluate(() => { state.respect = 600; updateUI(); });
  await expect(page.locator('#clinic-cure-level')).toHaveText('LEVEL 6 • KINGPIN');
  await expect(page.locator('#clinic-cure-cost')).toHaveText('$900');
  await expect(page.locator('#clinic-cure-cash-after')).toHaveText('$4,109');
  await expect(page.locator('#clinic-cure-label')).toHaveText('CURE HIGH — $900');
  await expect(page.locator('#clinic-cure-fee-list [data-drug-id="heroin"]')).toHaveText(/HEROIN\s*\$900/);
  await expect(page.locator('#clinic-cure-fee-list [data-drug-id="cocaine"]')).toHaveText(/COCAINE\s*\$1,250/);
  await page.locator('#clinic-cure-btn').click();
  await expect(page.locator('#clinic-modal')).toBeHidden();
  await expect(page.locator('#game-message-text')).toHaveText('Cured your HEROIN high for $900. No day passes.');
  expect(await readState(page)).toMatchObject({ day: 1, cash: 4109, health: 40, respect: 600, high: null, comeDown: 0 });

  // Not enough cash blocks the cure and spends nothing.
  await page.evaluate(() => {
    state.health = 40;
    state.cash = 399;
    state.respect = 0;
    state.high = { drugId: 'weed', remaining: 2, dose: 1, city: 'MIAMI' };
    updateUI();
  });
  await openClinic(page);
  await expect(page.locator('#clinic-cure-high')).toHaveText('WEED — 2 days left');
  await expect(page.locator('#clinic-cure-cost')).toHaveText('$400');
  await expect(page.locator('#clinic-cure-cash-after')).toHaveText('—');
  await expect(page.locator('#clinic-cure-note')).toHaveText('You need $400 in cash to cure your WEED high.');
  await expect(page.locator('#clinic-cure-label')).toHaveText('NOT ENOUGH CASH');
  await expect(page.locator('#clinic-cure-btn')).toBeDisabled();
  await page.evaluate(() => useClinicCure());
  expect(await readState(page)).toMatchObject({
    day: 1,
    cash: 399,
    health: 40,
    high: { drugId: 'weed', remaining: 2, dose: 1, city: 'MIAMI' },
    comeDown: 0,
  });
  await closeClinic(page);
});

test('faction police protection blocks extra police attention from a high, and LUDES still lowers raid chance', async ({ page }) => {
  const rows = await page.evaluate(() => {
    const result = {};
    for (const drug of getAllDrugs()) {
      state.high = { drugId: drug.id, remaining: 2, dose: 1, city: state.location };
      result[drug.id] = {
        raidDelta: drug.high.effects.raidDelta || 0,
        miami: getPoliceRaidChance('MIAMI'),
        ftl: getPoliceRaidChance('FT. LAUDERDALE'),
        tallahassee: getPoliceRaidChance('TALLAHASSEE'),
        atlanta: getPoliceRaidChance('ATLANTA'),
        huntsville: getPoliceRaidChance('HUNTSVILLE'),
      };
    }
    state.high = null;
    return result;
  });

  const base = { miami: 0.40, ftl: 0.25, tallahassee: 0.25, atlanta: 0.40, huntsville: 0.25 };
  for (const [id, row] of Object.entries(rows)) {
    expect(row.miami, `${id} Miami raid`).toBeCloseTo(base.miami + row.raidDelta, 5);
    expect(row.ftl, `${id} FTL raid`).toBeCloseTo(base.ftl + row.raidDelta, 5);
    expect(row.tallahassee, `${id} Tallahassee raid`).toBeCloseTo(base.tallahassee + row.raidDelta, 5);
    // Georgia and Alabama block extra police attention from a high. A raid cut
    // like LUDES still lowers the raid chance there.
    expect(row.atlanta, `${id} Atlanta raid`).toBeCloseTo(base.atlanta - 0.10 + Math.min(0, row.raidDelta), 5);
    expect(row.huntsville, `${id} Huntsville raid`).toBeCloseTo(base.huntsville - 0.10 + Math.min(0, row.raidDelta), 5);
  }
});

test('balance: high downsides, police raid chance, and event factors stay in fair bounds', async ({ page }) => {
  const report = await page.evaluate(() => {
    const drugs = getAllDrugs();
    const highs = drugs.map(drug => {
      state.high = { drugId: drug.id, remaining: drug.high.days, dose: 1 };
      state.comeDown = 0;
      return {
        id: drug.id,
        days: drug.high.days,
        healthCost: -(drug.high.effects.healthPerDay || 0) * drug.high.days,
        safeRaid: getPoliceRaidChance('FT. LAUDERDALE'),
        dangerRaid: getPoliceRaidChance('MIAMI'),
      };
    });
    state.high = null;
    state.comeDown = 0;
    return {
      highs,
      baseSafeRaid: getPoliceRaidChance('FT. LAUDERDALE'),
      baseDangerRaid: getPoliceRaidChance('MIAMI'),
      eventFactors: EVENTS.map(event => event.factor),
    };
  });

  expect(report.baseSafeRaid).toBeCloseTo(0.25, 5);
  expect(report.baseDangerRaid).toBeCloseTo(0.40, 5);
  for (const high of report.highs) {
    // Even the riskiest high keeps danger city raids at 55% or less and safe city raids at 40% or less.
    expect(high.dangerRaid, `${high.id} danger raid`).toBeLessThanOrEqual(0.55);
    expect(high.safeRaid, `${high.id} safe raid`).toBeLessThanOrEqual(0.40);
    // A full high never costs more than 24 health in total.
    expect(high.healthCost, `${high.id} total health cost`).toBeLessThanOrEqual(24);
  }
  for (const factor of report.eventFactors) {
    expect(factor).toBeGreaterThanOrEqual(0.5);
    expect(factor).toBeLessThanOrEqual(2.5);
  }
  // The original extreme event factors are moderated.
  const ludesEvent = await page.evaluate(() => EVENTS.find(event => event.drug === 'ludes').factor);
  const peyoteEvent = await page.evaluate(() => EVENTS.find(event => event.drug === 'peyote').factor);
  expect(ludesEvent).toBe(2.5);
  expect(peyoteEvent).toBe(0.5);
});

test('a version 2 save loads with a full first-dose high and no come-down', async ({ page }) => {
  await page.evaluate(() => { state.cash = 60000; updateUI(); });
  await buyDrug(page, 'WEED', 1);
  await useStashDrug(page, 'WEED');
  await page.evaluate(key => {
    const saved = JSON.parse(localStorage.getItem(key));
    saved.version = 2;
    delete saved.comeDown;
    delete saved.high.dose;
    localStorage.setItem(key, JSON.stringify(saved));
  }, SAVE_KEY);
  await page.reload();
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
  const s = await readState(page);
  expect(s.high).toEqual({ drugId: 'weed', remaining: 2, dose: 1, city: 'MIAMI' });
  expect(s.comeDown).toBe(0);
  expect(await page.evaluate(() => getPoliceFightOdds())).toBeCloseTo(0.35, 5);
});

test('a save with a broken high falls back to a new run', async ({ page }) => {
  await page.evaluate(() => { state.cash = 60000; updateUI(); });
  await buyDrug(page, 'WEED', 1);
  await useStashDrug(page, 'WEED');
  await page.evaluate(key => {
    const saved = JSON.parse(localStorage.getItem(key));
    saved.high = { drugId: 'weed', remaining: 99 };
    localStorage.setItem(key, JSON.stringify(saved));
  }, SAVE_KEY);

  await page.reload();
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
  expect((await readState(page)).high).toBeNull();
});

test('each drug has its own come-down days, and a 3-day come-down lasts 3 travel days', async ({ page }) => {
  const defaults = await page.evaluate(() => getAllDrugs().map(drug => ({
    id: drug.id,
    classification: drug.classification,
    comeDownDays: getComeDownDays(drug),
  })));
  for (const drug of defaults) {
    expect(['low', 'medium', 'high'], `${drug.id} classification`).toContain(drug.classification);
    expect(drug.comeDownDays, `${drug.id} default come-down`).toBe(1);
  }

  // Give WEED a 3-day come-down and check the day count and the status row.
  await page.evaluate(() => {
    findDrug('weed').high.comeDownDays = 3;
    state.cash = 100000;
    updateUI();
  });
  await buyDrug(page, 'WEED', 1);
  await useStashDrug(page, 'WEED');
  await travelWithoutRaid(page, 'FT. LAUDERDALE');
  await travelWithoutRaid(page, 'KEY LARGO');
  let s = await readState(page);
  expect(s.high).toBeNull();
  expect(s.comeDown).toBe(3);
  await expect(page.locator('#come-down-row')).toBeVisible();
  await expect(page.locator('#stat-come-down-days')).toHaveText('3 DAYS LEFT');
  await expect(page.locator('#high-chip-days')).toHaveText('3 DAYS LEFT');
  expect(await page.evaluate(() => getPoliceEscapeChance('FT. LAUDERDALE'))).toBeCloseTo(0.50, 5);

  await travelWithoutRaid(page, 'PALM BAY');
  s = await readState(page);
  expect(s.comeDown).toBe(2);
  await expect(page.locator('#stat-come-down-days')).toHaveText('2 DAYS LEFT');
  await travelWithoutRaid(page, 'TALLAHASSEE');
  s = await readState(page);
  expect(s.comeDown).toBe(1);
  await travelWithoutRaid(page, 'JACKSONVILLE');
  s = await readState(page);
  expect(s.comeDown).toBe(0);
  await expect(page.locator('#come-down-row')).toBeHidden();
});

test('addiction: 3 days in a row of a highly addictive drug adds ADDICTED status; a low-class drug does not', async ({ page }) => {
  await page.evaluate(() => { state.cash = 200000; updateUI(); });

  // WEED is low class: 3 days in a row does not cause addiction.
  await buyDrug(page, 'WEED', 3);
  await useStashDrug(page, 'WEED');
  await travelWithoutRaid(page, 'FT. LAUDERDALE');
  await useStashDrug(page, 'WEED');
  await travelWithoutRaid(page, 'KEY LARGO');
  await useStashDrug(page, 'WEED');
  expect(await page.evaluate(() => ({ addiction: state.addiction, streak: state.addictiveStreak }))).toEqual({ addiction: null, streak: null });
  await expect(page.locator('#addiction-status-row')).toBeHidden();

  // HEROIN is highly addictive: 2 days in a row is not enough.
  await buyDrug(page, 'HEROIN', 4);
  await useStashDrug(page, 'HEROIN');
  await travelWithoutRaid(page, 'PALM BAY');
  await useStashDrug(page, 'HEROIN');
  expect(await page.evaluate(() => state.addiction)).toBeNull();
  expect(await page.evaluate(() => state.addictiveStreak)).toEqual({ drugId: 'heroin', day: 4, streak: 2 });
  await expect(page.locator('#addiction-status-row')).toBeHidden();

  // The third day in a row makes the player Addicted to HEROIN.
  await travelWithoutRaid(page, 'TALLAHASSEE');
  await openTrapHouse(page);
  await page.locator('#test-stash-btn').click();
  await page.locator('#stash-tester [data-stash-drug="heroin"] [data-use-drug]').click();
  await expect(page.locator('#stash-tester')).toBeHidden();
  await expect(page.locator('#game-message-text')).toHaveText('Used 1 HEROIN. You are now ADDICTED to HEROIN!');
  await closeTrapHouse(page);
  const hooked = await page.evaluate(() => ({
    addiction: state.addiction,
    streak: state.addictiveStreak,
    inventory: state.inventory.heroin,
  }));
  expect(hooked.addiction).toMatchObject({ drugId: 'heroin', outOfStockSince: null });
  expect(hooked.streak).toEqual({ drugId: 'heroin', day: 5, streak: 3 });
  expect(hooked.inventory).toBe(1);
  await expect(page.locator('#addiction-status-row')).toBeVisible();
  await expect(page.locator('#stat-addiction-drug')).toHaveText('HEROIN');
  await expect(page.locator('#stat-addiction-timer')).toHaveText(/DOSE IN \d{2}:\d{2}/);
  await expect(page.locator('#addiction-reminder-modal')).toBeHidden();
  await expect(page.locator('#addiction-warning-modal')).toBeHidden();

  // A gap day resets the streak.
  const gap = await page.evaluate(() => {
    state.addiction = null;
    state.addictiveStreak = { drugId: 'heroin', day: 5, streak: 2 };
    state.day = 7;
    trackAddictiveDrugUse(findDrug('heroin'));
    const result = { ...state.addictiveStreak, addiction: state.addiction };
    state.addictiveStreak = null;
    return result;
  });
  expect(gap).toEqual({ drugId: 'heroin', day: 7, streak: 1, addiction: null });
});

test('addiction: a reminder comes every 20 minutes, TAKE 1 uses a unit, and the status saves', async ({ page }) => {
  await page.evaluate(() => { state.cash = 200000; updateUI(); });
  await buyDrug(page, 'HEROIN', 5);
  // Use HEROIN on days 1, 2, and 3 to become addicted, with 2 units left.
  await useStashDrug(page, 'HEROIN');
  await travelWithoutRaid(page, 'FT. LAUDERDALE');
  await useStashDrug(page, 'HEROIN');
  await travelWithoutRaid(page, 'KEY LARGO');
  await useStashDrug(page, 'HEROIN');
  const start = await page.evaluate(() => ({ addiction: { ...state.addiction }, inventory: state.inventory.heroin, reminderMs: ADDICTION_REMINDER_MS }));
  expect(start.addiction.drugId).toBe('heroin');
  expect(start.inventory).toBe(2);
  expect(start.reminderMs).toBe(20 * 60 * 1000);

  // No reminder before 20 minutes.
  await page.evaluate(t => checkAddictionTimers(t), start.addiction.lastReminderAt + start.reminderMs - 1);
  await expect(page.locator('#addiction-reminder-modal')).toBeHidden();

  // At 20 minutes the reminder modal opens.
  await page.evaluate(t => checkAddictionTimers(t), start.addiction.lastReminderAt + start.reminderMs);
  await expect(page.locator('#addiction-reminder-modal')).toBeVisible();
  await expect(page.locator('#addiction-reminder-title')).toHaveText('ADDICTION: HEROIN');
  await expect(page.locator('#addiction-reminder-text')).toHaveText('You are addicted to HEROIN. Take more now to hold off the craving.');
  await expect(page.locator('#addiction-take-btn')).toHaveText('TAKE 1 HEROIN');

  // Move the fixed clock so the new reminder time is later than the old one.
  await advanceClock(page, start.reminderMs);
  await page.locator('#addiction-take-btn').click();
  await expect(page.locator('#addiction-reminder-modal')).toBeHidden();
  const after = await page.evaluate(() => ({
    high: { ...state.high },
    inventory: state.inventory.heroin,
    addiction: { ...state.addiction },
    message: document.getElementById('game-message-text').textContent,
  }));
  expect(after.high).toEqual({ drugId: 'heroin', remaining: 4, dose: 3, city: 'KEY LARGO' });
  expect(after.inventory).toBe(1);
  expect(after.addiction.outOfStockSince).toBeNull();
  expect(after.addiction.lastReminderAt).toBeGreaterThan(start.addiction.lastReminderAt);
  expect(after.message).toBe('Took 1 HEROIN. High active for 4 days.');
  await expect(page.locator('#addiction-warning-modal')).toBeHidden();

  // The addiction and the streak are saved with the run.
  const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), SAVE_KEY);
  expect(saved.addiction).toMatchObject({ drugId: 'heroin', outOfStockSince: null });
  expect(saved.addictiveStreak).toEqual({ drugId: 'heroin', day: 3, streak: 3 });

  // Reload resumes the addiction and shows the status row.
  await page.reload();
  await expect(page.locator('#day-text')).toHaveText('DAY 3 / 30');
  await expect(page.locator('#addiction-status-row')).toBeVisible();
  await expect(page.locator('#stat-addiction-drug')).toHaveText('HEROIN');
  const restored = await page.evaluate(() => ({ drugId: state.addiction.drugId, inventory: state.inventory.heroin }));
  expect(restored).toEqual({ drugId: 'heroin', inventory: 1 });
});

test('addiction: running out shows the warning, buying clears it, and 10 minutes without the drug ends the run', async ({ page }) => {
  await page.evaluate(() => { state.cash = 200000; updateUI(); });
  await buyDrug(page, 'HEROIN', 3);
  await useStashDrug(page, 'HEROIN');
  await travelWithoutRaid(page, 'FT. LAUDERDALE');
  await useStashDrug(page, 'HEROIN');
  await travelWithoutRaid(page, 'KEY LARGO');

  // The third day in a row uses the last unit, so the warning modal opens at once.
  await openTrapHouse(page);
  await page.locator('#test-stash-btn').click();
  await page.locator('#stash-tester [data-stash-drug="heroin"] [data-use-drug]').click();
  await expect(page.locator('#addiction-warning-modal')).toBeVisible();
  await expect(page.locator('#trap-house-modal')).toBeHidden();
  await expect(page.locator('#addiction-warning-title')).toHaveText('OUT OF HEROIN');
  await expect(page.locator('#addiction-warning-text')).toHaveText('You are addicted to HEROIN and have none left. Buy more or go to a Rehab Center before the timer ends, or your health drops to 0 and you die.');
  await expect(page.locator('#addiction-warning-timer')).toHaveText('10:00');
  await expect(page.locator('#addiction-rehab-btn')).toBeEnabled();
  await expect(page.locator('#addiction-rehab-btn')).toHaveText('REHAB CENTER');
  const out = await page.evaluate(() => ({ addiction: { ...state.addiction }, health: state.health, deathMs: ADDICTION_DEATH_MS }));
  expect(out.addiction).toMatchObject({ drugId: 'heroin' });
  expect(typeof out.addiction.outOfStockSince).toBe('number');
  expect(out.health).toBeGreaterThan(0);
  expect(out.deathMs).toBe(10 * 60 * 1000);

  // The warning comes back when the player dismisses it and stays on the main screen.
  // Check the dismiss synchronously so the 1-second timer cannot reopen it first.
  const hiddenAfterDismiss = await page.evaluate(() => {
    document.getElementById('addiction-warning-dismiss-btn').click();
    return document.getElementById('addiction-warning-modal').classList.contains('hidden');
  });
  expect(hiddenAfterDismiss).toBe(true);
  await expect(page.locator('#addiction-warning-modal')).toBeVisible({ timeout: 4000 });

  // BUY MORE opens the market. Buying the drug clears the timer.
  await page.locator('#addiction-buy-btn').click();
  await expect(page.locator('#addiction-warning-modal')).toBeHidden();
  await expect(page.locator('#street-market-modal')).toBeVisible();
  await tradeInMarket(page, 'HEROIN', 'BUY', 1);
  await closeMarket(page);
  const bought = await page.evaluate(() => ({ addiction: { ...state.addiction }, inventory: state.inventory.heroin }));
  expect(bought.inventory).toBe(1);
  expect(bought.addiction.outOfStockSince).toBeNull();
  await expect(page.locator('#addiction-status-row')).toBeVisible();
  await expect(page.locator('#stat-addiction-timer')).toHaveText(/DOSE IN \d{2}:\d{2}/);

  // Use the last unit again: the warning returns and starts a new 10-minute timer.
  await openTrapHouse(page);
  await page.locator('#test-stash-btn').click();
  await page.locator('#stash-tester [data-stash-drug="heroin"] [data-use-drug]').click();
  await expect(page.locator('#addiction-warning-modal')).toBeVisible();
  const since = await page.evaluate(() => state.addiction.outOfStockSince);

  // One millisecond before 10 minutes: still alive at the same health.
  await page.evaluate(t => checkAddictionTimers(t), since + out.deathMs - 1);
  await expect(page.locator('#gameover-modal')).toBeHidden();
  expect(await page.evaluate(() => state.health)).toBe(out.health);

  // At 10 minutes: health drops to 0 and the run ends.
  await page.evaluate(t => checkAddictionTimers(t), since + out.deathMs);
  await expect(page.locator('#gameover-modal')).toBeVisible();
  await expect(page.locator('#gameover-title')).toHaveText('WASTED');
  await expect(page.locator('#gameover-subtitle')).toHaveText('Your addiction killed you. Game ended on Day 3');
  await expect(page.locator('#run-recap-outcome')).toHaveText('Died of addiction');
  const dead = await page.evaluate(() => ({
    health: state.health,
    dead: isPlayerDead,
    addiction: state.addiction,
    saved: localStorage.getItem('drugWarsSave'),
    topRun: loadRunHistory().runs[0],
  }));
  expect(dead.health).toBe(0);
  expect(dead.dead).toBe(true);
  expect(dead.addiction).toBeNull();
  expect(dead.saved).toBeNull();
  expect(dead.topRun).toMatchObject({ result: 'addiction', day: 3, mode: 'classic' });
  await expect(page.locator('#player-avatar')).toHaveAttribute('alt', 'Player avatar: dead');
});

test('addiction: an out-of-stock timer that ran out while away ends the run on resume', async ({ page }) => {
  await page.evaluate(() => { state.cash = 200000; updateUI(); });
  await buyDrug(page, 'HEROIN', 3);
  await useStashDrug(page, 'HEROIN');
  await travelWithoutRaid(page, 'FT. LAUDERDALE');
  await useStashDrug(page, 'HEROIN');
  await travelWithoutRaid(page, 'KEY LARGO');
  await openTrapHouse(page);
  await page.locator('#test-stash-btn').click();
  await page.locator('#stash-tester [data-stash-drug="heroin"] [data-use-drug]').click();
  await expect(page.locator('#addiction-warning-modal')).toBeVisible();

  // Reload with the saved out-of-stock time moved to 11 minutes ago and no
  // saved hidden pause, as if the app closed without a hide event. The init
  // script runs before the game loads on the new page, so a save from the
  // old page during reload cannot overwrite the test values.
  await page.addInitScript(key => {
    const saved = JSON.parse(localStorage.getItem(key));
    if (!saved || !saved.addiction) return;
    saved.addiction.outOfStockSince = Date.now() - 11 * 60 * 1000;
    saved.addiction.lastReminderAt = Date.now() - 11 * 60 * 1000;
    saved.addiction.lastSeenAt = null;
    localStorage.setItem(key, JSON.stringify(saved));
  }, SAVE_KEY);
  await page.reload();
  await expect(page.locator('#gameover-modal')).toBeVisible();
  await expect(page.locator('#gameover-title')).toHaveText('WASTED');
  await expect(page.locator('#gameover-subtitle')).toContainText('Your addiction killed you');
  expect(await page.evaluate(() => ({ health: state.health, dead: isPlayerDead }))).toEqual({ health: 0, dead: true });
});

test('addiction: the clinic high cure does not cure addiction; cureAddiction clears it for the Rehab Center', async ({ page }) => {
  await page.evaluate(() => { state.cash = 200000; updateUI(); });
  await buyDrug(page, 'HEROIN', 4);
  await useStashDrug(page, 'HEROIN');
  await travelWithoutRaid(page, 'FT. LAUDERDALE');
  await useStashDrug(page, 'HEROIN');
  await travelWithoutRaid(page, 'KEY LARGO');
  await useStashDrug(page, 'HEROIN');
  const before = await page.evaluate(() => ({ addiction: state.addiction.drugId, high: state.high.drugId }));
  expect(before).toEqual({ addiction: 'heroin', high: 'heroin' });

  await openClinic(page);
  await page.locator('#clinic-cure-btn').click();
  await expect(page.locator('#clinic-modal')).toBeHidden();
  const afterCure = await page.evaluate(() => ({ high: state.high, addiction: state.addiction && state.addiction.drugId }));
  expect(afterCure).toEqual({ high: null, addiction: 'heroin' });
  await expect(page.locator('#addiction-status-row')).toBeVisible();
  await expect(page.locator('#stat-addiction-drug')).toHaveText('HEROIN');

  // The Rehab Center cure hook clears the addiction and the status row.
  expect(await page.evaluate(() => cureAddiction())).toBe(true);
  await expect(page.locator('#addiction-status-row')).toBeHidden();
  await expect(page.locator('#addiction-reminder-modal')).toBeHidden();
  await expect(page.locator('#addiction-warning-modal')).toBeHidden();
  const finalState = await page.evaluate(() => ({
    addiction: state.addiction,
    streak: state.addictiveStreak,
    savedAddiction: JSON.parse(localStorage.getItem('drugWarsSave')).addiction,
  }));
  expect(finalState).toEqual({ addiction: null, streak: null, savedAddiction: null });
});

test('rehab: the clinic has a REHAB CENTER button, and a clean player sees three disabled programs', async ({ page }) => {
  await page.evaluate(() => { state.health = 10; updateUI(); });
  await openClinic(page);
  await expect(page.locator('#clinic-rehab-status')).toHaveText('NOT ADDICTED');
  await expect(page.locator('#clinic-rehab-note')).toContainText('Only a Rehab Center can cure an addiction.');
  await expect(page.locator('#clinic-rehab-btn')).toHaveText('REHAB CENTER');
  await page.locator('#clinic-rehab-btn').click();
  await expect(page.locator('#clinic-modal')).toBeHidden();
  await expect(page.locator('#rehab-modal')).toBeVisible();
  await expect(page.locator('#rehab-title')).toHaveText('REHAB CENTER');
  await expect(page.locator('#rehab-addiction')).toHaveText('None');
  await expect(page.locator('#rehab-health')).toHaveText('10/100');
  await expect(page.locator('#rehab-cash')).toHaveText('$2,000');
  await expect(page.locator('#rehab-note')).toHaveText('You are not addicted. No rehab needed.');
  await expect(page.locator('#rehab-options [data-rehab-option]')).toHaveCount(3);
  // Wait for the three icons to load before reading their size and position.
  await expect.poll(() => page.evaluate(() => Array.from(document.querySelectorAll('#rehab-options [data-rehab-icon]')).every(img => img.complete && img.naturalWidth > 0))).toBe(true);

  const cards = await page.evaluate(() => Array.from(document.querySelectorAll('#rehab-options [data-rehab-option]')).map(card => {
    const icon = card.querySelector('[data-rehab-icon]');
    const desc = card.querySelector('[data-rehab-desc]');
    const iconRect = icon.getBoundingClientRect();
    const descRect = desc.getBoundingClientRect();
    return {
      id: card.dataset.rehabOption,
      tag: card.tagName,
      text: card.textContent,
      desc: desc.textContent,
      iconSrc: icon.getAttribute('src'),
      iconLoaded: icon.complete && icon.naturalWidth > 0,
      iconCount: card.querySelectorAll('[data-rehab-icon]').length,
      statusCount: card.querySelectorAll('[data-rehab-status]').length,
      iconLeftOfDesc: iconRect.right <= descRect.left,
      iconWidth: Math.round(iconRect.width),
      iconHeight: Math.round(iconRect.height),
      days: card.querySelector('[data-rehab-field="days"]').textContent,
      hpAfter: card.querySelector('[data-rehab-field="hp-after"]').textContent,
      cashAfter: card.querySelector('[data-rehab-field="cash-after"]').textContent,
      label: card.querySelector('[data-rehab-status]').textContent,
      disabled: card.disabled,
    };
  }));
  expect(cards.map(card => card.id)).toEqual(['ranch', 'acres', 'island']);
  // Each program is one button that holds its icon, motto, effects, and status.
  expect(cards.map(card => card.tag)).toEqual(['BUTTON', 'BUTTON', 'BUTTON']);
  expect(cards.map(card => card.iconSrc)).toEqual([
    './assets/rehab-icons/ranch.jpg',
    './assets/rehab-icons/acres.jpg',
    './assets/rehab-icons/island.jpg',
  ]);
  expect(cards.map(card => card.desc)).toEqual([
    'They will fix you up but you get what you pay for.',
    'Where your cash equals care!',
    'Where the rich and famous go to dry out.',
  ]);
  for (const card of cards) {
    expect(card.iconLoaded).toBe(true);
    expect(card.iconCount).toBe(1);
    expect(card.statusCount).toBe(1);
    expect(card.iconLeftOfDesc).toBe(true);
    expect(card.iconWidth).toBe(64);
    expect(card.iconHeight).toBe(64);
  }
  expect(cards[0]).toMatchObject({ days: '2 days', hpAfter: '25/100', cashAfter: '—', label: 'NOT ADDICTED', disabled: true });
  expect(cards[1]).toMatchObject({ days: '5 days', hpAfter: '50/100', cashAfter: '—', label: 'NOT ADDICTED', disabled: true });
  expect(cards[2]).toMatchObject({ days: '5 days', hpAfter: '100/100', cashAfter: '—', label: 'NOT ADDICTED', disabled: true });
  expect(cards[0].text).toContain('HALF-ASSED RANCH');
  expect(cards[0].text).toContain('$2,000');
  expect(cards[0].text).toContain('CHEAPEST');
  expect(cards[1].text).toContain('BETTER CHANCE ACRES');
  expect(cards[1].text).toContain('$3,000');
  expect(cards[1].text).toContain('MODERATE');
  expect(cards[2].text).toContain('CELEBRITY HANGOVER ISLAND');
  expect(cards[2].text).toContain('$10,000');
  expect(cards[2].text).toContain('EXPENSIVE');
  expect(cards[2].text).toContain('Awards the one-time badge: Drying out with the rich and famous.');

  await page.locator('#rehab-modal [aria-label="Close Rehab Center"]').click();
  await expect(page.locator('#rehab-modal')).toBeHidden();
  expect(await page.evaluate(() => state.addiction)).toBeNull();
});

test('rehab: a program tap opens a confirm step with cost, days, health after, and an end-of-run warning', async ({ page }) => {
  await becomeAddictedToHeroin(page);
  await page.evaluate(() => { state.cash = 20000; state.health = 10; updateUI(); });
  const before = await page.evaluate(() => ({ day: state.day, cash: state.cash, health: state.health, addiction: state.addiction.drugId }));
  await openRehab(page);

  // A tap on a program opens the confirm step and does not start the cure yet.
  await page.locator('#rehab-options [data-rehab-option="ranch"] [data-rehab-desc]').click();
  await expect(page.locator('#rehab-confirm')).toBeVisible();
  await expect(page.locator('#rehab-options')).toBeHidden();
  await expect(page.locator('#rehab-confirm-title')).toHaveText('HALF-ASSED RANCH');
  await expect(page.locator('#rehab-confirm-motto')).toHaveText('They will fix you up but you get what you pay for.');
  await expect(page.locator('#rehab-confirm-cost')).toHaveText('$2,000');
  await expect(page.locator('#rehab-confirm-days')).toHaveText('2 days');
  await expect(page.locator('#rehab-confirm-hp')).toHaveText('25/100');
  await expect(page.locator('#rehab-confirm-yes')).toHaveText('CONFIRM — $2,000');
  await expect(page.locator('#rehab-confirm-warning')).toBeHidden();
  await expect(page.locator('#rehab-confirm-cancel')).toBeFocused();
  expect(await page.evaluate(() => ({ day: state.day, cash: state.cash, health: state.health, addiction: state.addiction.drugId }))).toEqual(before);

  // Cancel returns to the program list and changes nothing.
  await page.locator('#rehab-confirm-cancel').click();
  await expect(page.locator('#rehab-confirm')).toBeHidden();
  await expect(page.locator('#rehab-options')).toBeVisible();
  await expect(page.locator('#rehab-options [data-rehab-option="ranch"]')).toBeFocused();
  expect(await page.evaluate(() => ({ day: state.day, cash: state.cash, health: state.health, addiction: state.addiction.drugId }))).toEqual(before);

  // On day 29, the confirm step warns that the program ends the run.
  await page.evaluate(() => { state.day = 29; state.health = 10; updateUI(); renderRehabState(); });
  const day29 = await page.evaluate(() => ({ day: state.day, cash: state.cash, health: state.health }));
  await page.locator('#rehab-options [data-rehab-option="acres"]').click();
  await expect(page.locator('#rehab-confirm-cost')).toHaveText('$3,000');
  await expect(page.locator('#rehab-confirm-days')).toHaveText('5 days • ends the run');
  await expect(page.locator('#rehab-confirm-hp')).toHaveText('50/100');
  await expect(page.locator('#rehab-confirm-warning')).toBeVisible();
  await expect(page.locator('#rehab-confirm-warning')).toHaveText('Warning: this program passes day 30 and ends the run.');
  expect(await page.evaluate(() => ({ day: state.day, cash: state.cash, health: state.health }))).toEqual(day29);

  // Closing the Rehab Center also cancels the pending program.
  await page.locator('#rehab-modal [aria-label="Close Rehab Center"]').click();
  await expect(page.locator('#rehab-modal')).toBeHidden();
  expect(await page.evaluate(() => ({ day: state.day, cash: state.cash, health: state.health }))).toEqual(day29);
  await openRehab(page);
  await expect(page.locator('#rehab-confirm')).toBeHidden();
  await expect(page.locator('#rehab-options')).toBeVisible();
  expect(await page.evaluate(() => ({ day: state.day, cash: state.cash, health: state.health }))).toEqual(day29);
});

test('addiction: Half-Assed Ranch costs $2,000, passes 2 days, heals to a quarter of max health, and cures the addiction', async ({ page }) => {
  await becomeAddictedToHeroin(page);
  await page.evaluate(() => { state.cash = 200000; state.high = null; state.comeDown = 0; state.health = 10; state.job = { title: 'NONE', giver: 'MOE', favor: false, deadlineDay: state.day + 100, type: 'pay', amount: 1, progress: 0, rewardCash: 0, rewardRespect: 0, quantity: 0, drugId: null, destination: null, days: 1, id: 'none', index: 0 }; updateUI(); });
  const before = await page.evaluate(() => ({ day: state.day, cash: state.cash, debt: state.debt }));
  expect(before.day).toBe(3);

  await openClinic(page);
  await expect(page.locator('#clinic-rehab-status')).toHaveText('ADDICTED TO HEROIN');
  await page.locator('#clinic-rehab-btn').click();
  await expect(page.locator('#rehab-modal')).toBeVisible();
  await expect(page.locator('#rehab-addiction')).toHaveText('HEROIN');
  await expect(page.locator('#rehab-health')).toHaveText('10/100');
  await expect(page.locator('#rehab-cash')).toHaveText('$200,000');
  await expect(page.locator('#rehab-note')).toHaveText('Tap a program button to see its cost, days, and health after. Confirm to cure your addiction. Each program charges cash, passes its days, and returns you to the main screen. Health never drops from a rehab program.');
  await expect(page.locator('#rehab-options [data-rehab-option="ranch"] [data-rehab-field="days"]')).toHaveText('2 days');
  await expect(page.locator('#rehab-options [data-rehab-option="ranch"] [data-rehab-field="hp-after"]')).toHaveText('25/100');
  await expect(page.locator('#rehab-options [data-rehab-option="ranch"] [data-rehab-field="cash-after"]')).toHaveText('$198,000');
  await expect(page.locator('#rehab-options [data-rehab-option="ranch"] [data-rehab-status]')).toHaveText('CURE ADDICTION — $2,000');
  // Tapping the motto inside the program button opens the confirm step.
  await page.locator('#rehab-options [data-rehab-option="ranch"] [data-rehab-desc]').click();
  await confirmRehab(page);
  await expect(page.locator('#rehab-modal')).toBeHidden();
  await expect(page.locator('#clinic-modal')).toBeHidden();
  await expect(page.locator('#addiction-status-row')).toBeHidden();
  await expect(page.locator('#game-message-text')).toHaveText('Completed HALF-ASSED RANCH. 2 days passed. Your HEROIN addiction is cured.');

  const after = await page.evaluate(() => ({
    day: state.day,
    cash: state.cash,
    health: state.health,
    debt: state.debt,
    addiction: state.addiction,
    streak: state.addictiveStreak,
    high: state.high,
    saved: JSON.parse(localStorage.getItem('drugWarsSave')),
    badges: loadCareerData().badges,
    navMarketActive: document.getElementById('nav-market').classList.contains('text-accentCyan'),
    anyModalOpen: isAnyModalOpen(),
  }));
  expect(after.day).toBe(before.day + 2);
  expect(after.cash).toBe(before.cash - 2000);
  expect(after.health).toBe(25);
  expect(after.debt).toBe(Math.floor(Math.floor(before.debt * 1.1) * 1.1));
  expect(after.addiction).toBeNull();
  expect(after.streak).toBeNull();
  expect(after.high).toBeNull();
  expect(after.badges.rehab_rich_famous).toBeUndefined();
  expect(after.saved).toMatchObject({ day: before.day + 2, cash: before.cash - 2000, health: 25, addiction: null });
  expect(after.navMarketActive).toBe(true);
  expect(after.anyModalOpen).toBe(false);

  // A player above the quarter mark keeps the higher health.
  await page.evaluate(() => { becomeAddicted(findDrug('heroin')); state.health = 60; updateUI(); });
  await openRehab(page);
  await expect(page.locator('#rehab-options [data-rehab-option="ranch"] [data-rehab-field="hp-after"]')).toHaveText('60/100');
  await page.locator('#rehab-options [data-rehab-option="ranch"]').click();
  await confirmRehab(page);
  await expect(page.locator('#rehab-modal')).toBeHidden();
  expect(await page.evaluate(() => ({ health: state.health, addiction: state.addiction }))).toEqual({ health: 60, addiction: null });
});

test('addiction: Better Chance Acres costs $3,000, passes 5 days, heals to half of max health, and cures the addiction', async ({ page }) => {
  await becomeAddictedToHeroin(page);
  await page.evaluate(() => { state.cash = 200000; state.high = null; state.comeDown = 0; state.health = 10; state.job = { title: 'NONE', giver: 'MOE', favor: false, deadlineDay: state.day + 100, type: 'pay', amount: 1, progress: 0, rewardCash: 0, rewardRespect: 0, quantity: 0, drugId: null, destination: null, days: 1, id: 'none', index: 0 }; updateUI(); });
  const before = await page.evaluate(() => ({ day: state.day, cash: state.cash }));

  await openRehab(page);
  await expect(page.locator('#rehab-options [data-rehab-option="acres"] [data-rehab-field="days"]')).toHaveText('5 days');
  await expect(page.locator('#rehab-options [data-rehab-option="acres"] [data-rehab-field="hp-after"]')).toHaveText('50/100');
  await expect(page.locator('#rehab-options [data-rehab-option="acres"] [data-rehab-field="cash-after"]')).toHaveText('$197,000');
  await expect(page.locator('#rehab-options [data-rehab-option="acres"] [data-rehab-status]')).toHaveText('CURE ADDICTION — $3,000');
  await page.locator('#rehab-options [data-rehab-option="acres"]').click();
  await confirmRehab(page);
  await expect(page.locator('#rehab-modal')).toBeHidden();
  await expect(page.locator('#clinic-modal')).toBeHidden();
  await expect(page.locator('#game-message-text')).toHaveText('Completed BETTER CHANCE ACRES. 5 days passed. Your HEROIN addiction is cured.');
  const after = await page.evaluate(() => ({
    day: state.day,
    cash: state.cash,
    health: state.health,
    addiction: state.addiction,
    streak: state.addictiveStreak,
    badges: loadCareerData().badges,
  }));
  expect(after).toEqual({ day: before.day + 5, cash: before.cash - 3000, health: 50, addiction: null, streak: null, badges: {} });
  await expect(page.locator('#addiction-status-row')).toBeHidden();
});

test('addiction: Celebrity Hangover Island costs $10,000, passes 5 days, heals to max health, and awards the badge once', async ({ page }) => {
  await becomeAddictedToHeroin(page);
  await page.evaluate(() => { state.cash = 200000; state.high = null; state.comeDown = 0; state.health = 10; state.job = { title: 'NONE', giver: 'MOE', favor: false, deadlineDay: state.day + 100, type: 'pay', amount: 1, progress: 0, rewardCash: 0, rewardRespect: 0, quantity: 0, drugId: null, destination: null, days: 1, id: 'none', index: 0 }; updateUI(); });
  const before = await page.evaluate(() => ({ day: state.day, cash: state.cash }));

  await openRehab(page);
  await expect(page.locator('#rehab-options [data-rehab-option="island"] [data-rehab-field="days"]')).toHaveText('5 days');
  await expect(page.locator('#rehab-options [data-rehab-option="island"] [data-rehab-field="hp-after"]')).toHaveText('100/100');
  await expect(page.locator('#rehab-options [data-rehab-option="island"] [data-rehab-status]')).toHaveText('CURE ADDICTION — $10,000');
  await page.locator('#rehab-options [data-rehab-option="island"]').click();
  await confirmRehab(page);
  await expect(page.locator('#rehab-modal')).toBeHidden();
  await expect(page.locator('#clinic-modal')).toBeHidden();
  await expect(page.locator('#game-message-text')).toHaveText('Completed CELEBRITY HANGOVER ISLAND. 5 days passed. Your HEROIN addiction is cured. Badge earned: Drying out with the rich and famous.');
  let after = await page.evaluate(() => ({
    day: state.day,
    cash: state.cash,
    health: state.health,
    addiction: state.addiction,
    streak: state.addictiveStreak,
    badges: loadCareerData().badges,
    saved: JSON.parse(localStorage.getItem('drugWarsSave')),
  }));
  expect(after.day).toBe(before.day + 5);
  expect(after.cash).toBe(before.cash - 10000);
  expect(after.health).toBe(100);
  expect(after.addiction).toBeNull();
  expect(after.streak).toBeNull();
  expect(after.badges).toEqual({ rehab_rich_famous: true });
  expect(after.saved.addiction).toBeNull();

  // The new badge shows in the Career & Badges panel with its title.
  const dismiss = page.locator('#game-message-close');
  if (await dismiss.isVisible()) await dismiss.click();
  await page.locator('#trap-house-btn').click();
  await expect(page.locator('#trap-house-modal')).toBeVisible();
  await expect(page.locator('#trap-career-badges')).toHaveText('1 / 15 BADGES');
  await page.locator('#open-career-btn').click();
  const badgeRow = page.locator('#career-badge-list [data-badge="rehab_rich_famous"]');
  await expect(badgeRow).toContainText('UNLOCKED');
  await expect(badgeRow).toContainText('Drying out with the rich and famous');
  await expect(badgeRow).toContainText('Complete Celebrity Hangover Island at the Rehab Center.');
  await page.locator('#career-modal [aria-label="Close Career"]').click();
  await page.locator('#trap-house-modal [aria-label="Close Trap House"]').click();

  // A second trip cures the addiction again but does not award the badge twice.
  await page.evaluate(() => { state.cash = 200000; becomeAddicted(findDrug('heroin')); state.health = 40; updateUI(); });
  await openRehab(page);
  await page.locator('#rehab-options [data-rehab-option="island"]').click();
  await confirmRehab(page);
  await expect(page.locator('#rehab-modal')).toBeHidden();
  await expect(page.locator('#game-message-text')).toHaveText('Completed CELEBRITY HANGOVER ISLAND. 5 days passed. Your HEROIN addiction is cured.');
  after = await page.evaluate(() => ({ health: state.health, addiction: state.addiction, badges: loadCareerData().badges }));
  expect(after).toEqual({ health: 100, addiction: null, badges: { rehab_rich_famous: true } });

  // A player at full health stays at full health in every program.
  const fullHealth = await page.evaluate(() => REHAB_OPTIONS.map(option => getRehabHealthAfter(option, 100, 100)));
  expect(fullHealth).toEqual([100, 100, 100]);
  // With armor (150 max health), the Quarter and Half targets scale by max health.
  const armored = await page.evaluate(() => [
    getRehabHealthAfter(getRehabOption('ranch'), 10, 150),
    getRehabHealthAfter(getRehabOption('acres'), 10, 150),
    getRehabHealthAfter(getRehabOption('island'), 10, 150),
  ]);
  expect(armored).toEqual([38, 75, 150]);
});

test('rehab: a program the player cannot afford is disabled', async ({ page }) => {
  await becomeAddictedToHeroin(page);
  await page.evaluate(() => { state.cash = 2500; updateUI(); });
  await openRehab(page);
  await expect(page.locator('#rehab-cash')).toHaveText('$2,500');
  await expect(page.locator('#rehab-options [data-rehab-option="ranch"] [data-rehab-status]')).toHaveText('CURE ADDICTION — $2,000');
  await expect(page.locator('#rehab-options [data-rehab-option="ranch"]')).toBeEnabled();
  await expect(page.locator('#rehab-options [data-rehab-option="ranch"] [data-rehab-field="cash-after"]')).toHaveText('$500');
  await expect(page.locator('#rehab-options [data-rehab-option="acres"] [data-rehab-status]')).toHaveText('NOT ENOUGH CASH');
  await expect(page.locator('#rehab-options [data-rehab-option="acres"]')).toBeDisabled();
  await expect(page.locator('#rehab-options [data-rehab-option="acres"] [data-rehab-field="cash-after"]')).toHaveText('—');
  await expect(page.locator('#rehab-options [data-rehab-option="island"] [data-rehab-status]')).toHaveText('NOT ENOUGH CASH');
  await expect(page.locator('#rehab-options [data-rehab-option="island"]')).toBeDisabled();

  // A disabled program does nothing if called.
  await page.evaluate(() => chooseRehabOption('acres'));
  const after = await page.evaluate(() => ({ addiction: state.addiction && state.addiction.drugId, day: state.day, cash: state.cash }));
  expect(after).toEqual({ addiction: 'heroin', day: 3, cash: 2500 });
  await expect(page.locator('#rehab-modal')).toBeVisible();
});

test('rehab: rehab days past day 30 end the run', async ({ page }) => {
  await becomeAddictedToHeroin(page);
  await page.evaluate(() => { state.day = 29; state.cash = 200000; state.high = null; state.comeDown = 0; state.health = 10; updateUI(); });
  await openRehab(page);
  await expect(page.locator('#rehab-options [data-rehab-option="ranch"] [data-rehab-field="days"]')).toHaveText('2 days • ends the run');
  await expect(page.locator('#rehab-options [data-rehab-option="acres"] [data-rehab-field="days"]')).toHaveText('5 days • ends the run');
  await expect(page.locator('#rehab-options [data-rehab-option="island"] [data-rehab-field="days"]')).toHaveText('5 days • ends the run');
  await page.locator('#rehab-options [data-rehab-option="ranch"]').click();
  await expect(page.locator('#rehab-confirm')).toBeVisible();
  await expect(page.locator('#rehab-confirm-days')).toHaveText('2 days • ends the run');
  await expect(page.locator('#rehab-confirm-warning')).toBeVisible();
  await expect(page.locator('#rehab-confirm-warning')).toHaveText('Warning: this program passes day 30 and ends the run.');
  await confirmRehab(page);
  await expect(page.locator('#rehab-modal')).toBeHidden();
  await expect(page.locator('#gameover-modal')).toBeVisible();
  await expect(page.locator('#gameover-title')).toHaveText('30 DAYS COMPLETED!');
  const after = await page.evaluate(() => ({
    day: state.day,
    cash: state.cash,
    health: state.health,
    addiction: state.addiction,
    dead: isPlayerDead,
    badges: loadCareerData().badges,
  }));
  expect(after).toMatchObject({ day: 31, cash: 198000, health: 25, addiction: null, dead: false });
  expect(after.badges.first_run).toBe(true);
  expect(after.badges.rehab_rich_famous).toBeUndefined();
});

test('rehab: the Health after preview includes health lost to an active high during the program days', async ({ page }) => {
  await becomeAddictedToHeroin(page);
  await page.evaluate(() => {
    state.cash = 200000;
    state.health = 100;
    state.high = { drugId: 'cocaine', remaining: 3, dose: 1, city: state.location };
    state.comeDown = 0;
    updateUI();
  });
  const before = await page.evaluate(() => ({ day: state.day, cash: state.cash }));

  await openRehab(page);
  // COCAINE costs 8 health each day. Ranch passes 2 days: 100 - 16 = 84.
  await expect(page.locator('#rehab-options [data-rehab-option="ranch"] [data-rehab-field="hp-after"]')).toHaveText('84/100');
  // Acres passes 5 days, but COCAINE only lasts 3 more days: 100 - 24 = 76.
  await expect(page.locator('#rehab-options [data-rehab-option="acres"] [data-rehab-field="hp-after"]')).toHaveText('76/100');
  // Island heals to max health after the 3 high days: max(76, 100) = 100.
  await expect(page.locator('#rehab-options [data-rehab-option="island"] [data-rehab-field="hp-after"]')).toHaveText('100/100');

  await page.locator('#rehab-options [data-rehab-option="ranch"]').click();
  await expect(page.locator('#rehab-confirm-hp')).toHaveText('84/100');
  await confirmRehab(page);
  await expect(page.locator('#rehab-modal')).toBeHidden();

  const after = await page.evaluate(() => ({
    day: state.day,
    cash: state.cash,
    health: state.health,
    high: state.high,
    comeDown: state.comeDown,
    addiction: state.addiction,
  }));
  expect(after).toMatchObject({
    day: before.day + 2,
    cash: before.cash - 2000,
    health: 84,
    high: { drugId: 'cocaine', remaining: 1, dose: 1 },
    comeDown: 0,
    addiction: null,
  });
});

test('rehab: confirm warns and the missed job notice stays visible when rehab passes a job deadline', async ({ page }) => {
  await becomeAddictedToHeroin(page);
  await page.evaluate(() => {
    state.cash = 200000;
    state.health = 100;
    state.high = null;
    state.comeDown = 0;
    state.job = { title: 'TEST JOB', giver: 'MOE', favor: false, deadlineDay: state.day + 1, type: 'pay', amount: 100, progress: 0, rewardCash: 1000, rewardRespect: 1 };
    updateUI();
  });

  await openRehab(page);
  await page.locator('#rehab-options [data-rehab-option="ranch"]').click();
  await expect(page.locator('#rehab-confirm')).toBeVisible();
  await expect(page.locator('#rehab-confirm-warning')).toBeVisible();
  await expect(page.locator('#rehab-confirm-warning')).toContainText('miss');

  const before = await page.evaluate(() => ({ day: state.day }));
  await confirmRehab(page);
  await expect(page.locator('#rehab-modal')).toBeHidden();
  await expect(page.locator('#game-message-text')).toContainText('Job missed: TEST JOB. MOE found someone else.');

  const after = await page.evaluate(() => ({
    day: state.day,
    job: state.job,
    addiction: state.addiction,
  }));
  expect(after.day).toBe(before.day + 2);
  expect(after.addiction).toBeNull();
});

test('addiction: the warning modal REHAB CENTER button opens the Rehab Center, and curing clears the out-of-stock timer', async ({ page }) => {
  await page.evaluate(() => { state.cash = 200000; updateUI(); });
  await buyDrug(page, 'HEROIN', 3);
  await useStashDrug(page, 'HEROIN');
  await travelWithoutRaid(page, 'FT. LAUDERDALE');
  await useStashDrug(page, 'HEROIN');
  await travelWithoutRaid(page, 'KEY LARGO');
  await openTrapHouse(page);
  await page.locator('#test-stash-btn').click();
  await page.locator('#stash-tester [data-stash-drug="heroin"] [data-use-drug]').click();
  await expect(page.locator('#addiction-warning-modal')).toBeVisible();
  await expect(page.locator('#addiction-rehab-btn')).toBeEnabled();
  await expect(page.locator('#addiction-rehab-btn')).toHaveText('REHAB CENTER');

  await page.locator('#addiction-rehab-btn').click();
  await expect(page.locator('#addiction-warning-modal')).toBeHidden();
  await expect(page.locator('#rehab-modal')).toBeVisible();
  await expect(page.locator('#rehab-addiction')).toHaveText('HEROIN');

  // The warning does not come back over the Rehab Center while the timer runs.
  await page.evaluate(t => checkAddictionTimers(t), Date.now() + 2 * 60 * 1000);
  await expect(page.locator('#addiction-warning-modal')).toBeHidden();
  await expect(page.locator('#rehab-modal')).toBeVisible();

  await page.evaluate(() => { state.health = 20; state.high = null; updateUI(); renderRehabState(); });
  await expect(page.locator('#rehab-options [data-rehab-option="ranch"] [data-rehab-field="hp-after"]')).toHaveText('25/100');
  await page.locator('#rehab-options [data-rehab-option="ranch"]').click();
  await confirmRehab(page);
  await expect(page.locator('#rehab-modal')).toBeHidden();
  await expect(page.locator('#addiction-warning-modal')).toBeHidden();
  await expect(page.locator('#addiction-status-row')).toBeHidden();
  const after = await page.evaluate(() => ({
    addiction: state.addiction,
    health: state.health,
    day: state.day,
    warningHidden: document.getElementById('addiction-warning-modal').classList.contains('hidden'),
  }));
  expect(after).toEqual({ addiction: null, health: 25, day: 5, warningHidden: true });

  // The old out-of-stock timer no longer kills the player.
  await page.evaluate(t => checkAddictionTimers(t), Date.now() + 30 * 60 * 1000);
  const final = await page.evaluate(() => ({
    health: state.health,
    dead: isPlayerDead,
    gameoverHidden: document.getElementById('gameover-modal').classList.contains('hidden'),
  }));
  expect(final).toEqual({ health: 25, dead: false, gameoverHidden: true });
});

test('rehab: the Rehab Center confirm step pauses the reminder timer, and closing resumes it', async ({ page }) => {
  await becomeAddictedToHeroin(page);
  await page.evaluate(() => { state.addiction.lastReminderAt = Date.now() - ADDICTION_REMINDER_MS + 30000; updateUI(); });
  const before = await page.evaluate(() => ({ day: state.day, cash: state.cash, health: state.health, addiction: state.addiction.drugId }));
  await openRehab(page);
  await page.locator('#rehab-options [data-rehab-option="ranch"]').click();
  await expect(page.locator('#rehab-confirm')).toBeVisible();

  // Far past the deadline, the reminder stays hidden and does not close the modal.
  await page.evaluate(() => checkAddictionTimers(Date.now() + 60 * 60 * 1000));
  await expect(page.locator('#addiction-reminder-modal')).toBeHidden();
  await expect(page.locator('#rehab-modal')).toBeVisible();
  await expect(page.locator('#rehab-confirm')).toBeVisible();
  await expect(page.locator('#rehab-options')).toBeHidden();
  expect(await page.evaluate(() => ({ day: state.day, cash: state.cash, health: state.health, addiction: state.addiction.drugId }))).toEqual(before);

  // Closing the Rehab Center resumes the timer with its 30 seconds still left.
  await page.locator('#rehab-modal [aria-label="Close Rehab Center"]').click();
  await expect(page.locator('#rehab-modal')).toBeHidden();
  await expect(page.locator('#addiction-reminder-modal')).toBeHidden();
  const resumed = await page.evaluate(() => ({ lastReminderAt: state.addiction.lastReminderAt, now: Date.now(), reminderMs: ADDICTION_REMINDER_MS }));
  expect(resumed.lastReminderAt + resumed.reminderMs - resumed.now).toBeGreaterThan(20000);

  await page.evaluate(t => checkAddictionTimers(t), resumed.now + 31000);
  await expect(page.locator('#addiction-reminder-modal')).toBeVisible();
  await expect(page.locator('#addiction-reminder-title')).toHaveText('ADDICTION: HEROIN');
});

test('rehab: the Rehab Center confirm step pauses the death timer, and closing resumes it', async ({ page }) => {
  await becomeAddictedToHeroin(page);
  // Open the Rehab Center before stock runs out. If the stock runs out first,
  // the out-of-stock warning can open and block the Clinic tab.
  await openRehab(page);
  await page.evaluate(() => {
    state.inventory.heroin = 0;
    state.addiction.outOfStockSince = Date.now() - ADDICTION_DEATH_MS + 30000;
    updateUI();
  });
  const before = await page.evaluate(() => ({ health: state.health, day: state.day, cash: state.cash }));
  await page.locator('#rehab-options [data-rehab-option="ranch"]').click();
  await expect(page.locator('#rehab-confirm')).toBeVisible();

  // Far past the death deadline, the run stays alive and the confirm step stays open.
  await page.evaluate(() => checkAddictionTimers(Date.now() + 60 * 60 * 1000));
  await expect(page.locator('#gameover-modal')).toBeHidden();
  await expect(page.locator('#addiction-warning-modal')).toBeHidden();
  await expect(page.locator('#rehab-modal')).toBeVisible();
  await expect(page.locator('#rehab-confirm')).toBeVisible();
  expect(await page.evaluate(() => ({ health: state.health, day: state.day, cash: state.cash, dead: isPlayerDead }))).toEqual({ ...before, dead: false });

  // Closing returns to the game with the 30 seconds still left. The warning shows, then the run ends.
  await page.locator('#rehab-modal [aria-label="Close Rehab Center"]').click();
  await expect(page.locator('#rehab-modal')).toBeHidden();
  await expect(page.locator('#addiction-warning-modal')).toBeVisible();
  await expect(page.locator('#gameover-modal')).toBeHidden();
  const remaining = await page.evaluate(() => state.addiction.outOfStockSince + ADDICTION_DEATH_MS - Date.now());
  expect(remaining).toBeGreaterThan(20000);
  await page.evaluate(t => checkAddictionTimers(t), Date.now() + 31000);
  await expect(page.locator('#gameover-modal')).toBeVisible();
  await expect(page.locator('#gameover-title')).toHaveText('WASTED');
});

for (const { kind, modalId } of [
  { kind: 'police', modalId: 'police-modal' },
  { kind: 'faction', modalId: 'faction-attack-modal' },
  { kind: 'street', modalId: 'street-encounter-modal' },
]) {
  test(`addiction: the death timer pauses while the ${kind} arrival popup is open`, async ({ page }) => {
    await becomeAddictedToHeroin(page);
    // Open the arrival popup before stock runs out, so its forced choice is on
    // screen when the out-of-stock deadline passes.
    const start = await page.evaluate(({ kind, modalId }) => {
      if (kind === 'police') triggerPoliceRaid();
      else if (kind === 'faction') triggerFactionAttack();
      else openStreetEncounterModal(STREET_ENCOUNTER_CARDS[0]);
      state.inventory.heroin = 0;
      state.addiction.outOfStockSince = Date.now() - ADDICTION_DEATH_MS + 30000;
      updateUI();
      return {
        now: Date.now(),
        since: state.addiction.outOfStockSince,
        health: state.health,
        pauseStartedAt: addictionPauseStartedAt,
        popupOpen: !document.getElementById(modalId).classList.contains('hidden'),
        paused: isAddictionPaused(),
      };
    }, { kind, modalId });
    expect(start.popupOpen).toBe(true);
    expect(start.paused).toBe(true);

    // An hour past the deadline, the popup stays open and the run stays alive.
    const pastDeadline = start.now + 60 * 60 * 1000;
    await page.evaluate(t => checkAddictionTimers(t), pastDeadline);
    await expect(page.locator(`#${modalId}`)).toBeVisible();
    await expect(page.locator('#gameover-modal')).toBeHidden();
    await expect(page.locator('#addiction-warning-modal')).toBeHidden();
    const waiting = await page.evaluate(() => ({ dead: isPlayerDead, since: state.addiction.outOfStockSince, health: state.health }));
    expect(waiting).toEqual({ dead: false, since: start.since, health: start.health });

    // Close the popup. The deadline moves forward by the pause, so 30 seconds remain.
    const resumeAt = pastDeadline + 1000;
    const resumed = await page.evaluate(({ kind, resumeAt }) => {
      if (kind === 'police') finishPoliceEncounter();
      else if (kind === 'faction') finishFactionEncounter();
      else clearStreetEncounter();
      checkAddictionTimers(resumeAt);
      return {
        dead: isPlayerDead,
        since: state.addiction.outOfStockSince,
        pendingArrival: state.pendingArrival,
        paused: isAddictionPaused(),
        warningVisible: !document.getElementById('addiction-warning-modal').classList.contains('hidden'),
        deathMs: ADDICTION_DEATH_MS,
      };
    }, { kind, resumeAt });
    expect(resumed.dead).toBe(false);
    expect(resumed.pendingArrival).toBeNull();
    expect(resumed.paused).toBe(false);
    expect(resumed.warningVisible).toBe(true);
    await expect(page.locator('#gameover-modal')).toBeHidden();
    expect(resumed.since - start.since).toBe(resumeAt - start.pauseStartedAt);
    const remaining = resumed.since + resumed.deathMs - resumeAt;
    expect(remaining).toBeGreaterThan(20000);
    expect(remaining).toBeLessThan(35000);

    // The shifted deadline still ends the run.
    await page.evaluate(() => checkAddictionTimers(state.addiction.outOfStockSince + ADDICTION_DEATH_MS + 1));
    await expect(page.locator('#gameover-modal')).toBeVisible();
    await expect(page.locator('#gameover-title')).toHaveText('WASTED');
  });
}

test('addiction: the out-of-stock death timer pauses while the app is hidden and resumes with the time left', async ({ page }) => {
  await becomeAddictedToHeroin(page);
  // Put the app in the background before stock runs out. If stock runs out
  // first, the out-of-stock warning can open before the app is hidden.
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  const base = await page.evaluate(() => {
    state.inventory.heroin = 0;
    state.addiction.outOfStockSince = Date.now() - ADDICTION_DEATH_MS + 30000;
    updateUI();
    return { since: state.addiction.outOfStockSince, health: state.health };
  });
  await page.evaluate(() => checkAddictionTimers(Date.now() + 60 * 60 * 1000));
  await expect(page.locator('#addiction-warning-modal')).toBeHidden();
  await expect(page.locator('#gameover-modal')).toBeHidden();
  expect(await page.evaluate(() => ({ health: state.health, dead: isPlayerDead }))).toEqual({ health: base.health, dead: false });

  // Return after 2 minutes. The deadline moves forward, so the 30 seconds still remain.
  const resumed = await page.evaluate(() => {
    const resumedAt = Date.now() + 2 * 60 * 1000;
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
    const shifted = syncAddictionPauseState(resumedAt);
    const since = state.addiction.outOfStockSince;
    checkAddictionTimers(resumedAt + 1000);
    return {
      shifted,
      since,
      resumedAt,
      warningVisible: !document.getElementById('addiction-warning-modal').classList.contains('hidden'),
      dead: isPlayerDead,
    };
  });
  expect(resumed.shifted).toBeGreaterThanOrEqual(2 * 60 * 1000);
  expect(resumed.shifted).toBeLessThan(125000);
  expect(resumed.since - base.since).toBe(resumed.shifted);
  expect(resumed.warningVisible).toBe(true);
  expect(resumed.dead).toBe(false);
  await expect(page.locator('#gameover-modal')).toBeHidden();

  await page.evaluate(() => checkAddictionTimers(state.addiction.outOfStockSince + ADDICTION_DEATH_MS + 1));
  await expect(page.locator('#gameover-modal')).toBeVisible();
  await expect(page.locator('#gameover-title')).toHaveText('WASTED');
});

test('addiction: the reminder timer pauses while the app is hidden and resumes with the time left', async ({ page }) => {
  await becomeAddictedToHeroin(page);
  await page.evaluate(() => { state.addiction.lastReminderAt = Date.now() - ADDICTION_REMINDER_MS + 30000; updateUI(); });
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.evaluate(() => checkAddictionTimers(Date.now() + 60 * 60 * 1000));
  await expect(page.locator('#addiction-reminder-modal')).toBeHidden();

  // Return after 2 minutes. The reminder is still 30 seconds away, then it fires.
  const resumed = await page.evaluate(() => {
    const resumedAt = Date.now() + 2 * 60 * 1000;
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
    const shifted = syncAddictionPauseState(resumedAt);
    checkAddictionTimers(resumedAt + 1000);
    return {
      shifted,
      resumedAt,
      reminderHidden: document.getElementById('addiction-reminder-modal').classList.contains('hidden'),
    };
  });
  expect(resumed.shifted).toBeGreaterThanOrEqual(2 * 60 * 1000);
  expect(resumed.shifted).toBeLessThan(125000);
  expect(resumed.reminderHidden).toBe(true);

  await page.evaluate(t => checkAddictionTimers(t), resumed.resumedAt + 31000);
  await expect(page.locator('#addiction-reminder-modal')).toBeVisible();
  await expect(page.locator('#addiction-reminder-title')).toHaveText('ADDICTION: HEROIN');
});

test('addiction: a throttled resume shifts the death deadline by the time the check receives', async ({ page }) => {
  await becomeAddictedToHeroin(page);
  const start = await page.evaluate(() => {
    state.inventory.heroin = 0;
    state.addiction.outOfStockSince = Date.now() - ADDICTION_DEATH_MS + 30000;
    addictionPauseReasons.clear();
    addictionPauseStartedAt = null;
    updateUI();
    return { t0: Date.now(), since: state.addiction.outOfStockSince };
  });

  // Start the hidden pause with a synthetic time. If syncAddictionPauseState
  // used its own Date.now instead of the check's time, the pause would start
  // at the wrong moment.
  await page.evaluate(t0 => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    checkAddictionTimers(t0);
  }, start.t0);
  expect(await page.evaluate(() => isPlayerDead)).toBe(false);

  // Resume with a synthetic time one hour later. The whole hidden hour must
  // move the death deadline forward, so the 30 seconds still remain.
  const resumed = await page.evaluate(t0 => {
    const resumedAt = t0 + 60 * 60 * 1000;
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
    checkAddictionTimers(resumedAt);
    return {
      resumedAt,
      since: state.addiction.outOfStockSince,
      dead: isPlayerDead,
      gameoverHidden: document.getElementById('gameover-modal').classList.contains('hidden'),
      deathMs: ADDICTION_DEATH_MS,
    };
  }, start.t0);
  expect(resumed.dead).toBe(false);
  expect(resumed.gameoverHidden).toBe(true);
  expect(resumed.since - start.since).toBe(60 * 60 * 1000);
  expect(resumed.since + resumed.deathMs - resumed.resumedAt).toBeGreaterThan(20000);

  // A later check using the real deadline still ends the run.
  await page.evaluate(() => checkAddictionTimers(state.addiction.outOfStockSince + ADDICTION_DEATH_MS + 1));
  await expect(page.locator('#gameover-modal')).toBeVisible();
  await expect(page.locator('#gameover-title')).toHaveText('WASTED');
});

test('addiction: a close with no hide event uses the last-seen save to pause the death timer', async ({ page }) => {
  await becomeAddictedToHeroin(page);
  // The last-seen save ran one hour ago with 30 seconds left on the death
  // timer, then the app closed with no hide event.
  const start = await page.evaluate(() => {
    const closedAt = Date.now() - 60 * 60 * 1000;
    state.inventory.heroin = 0;
    // Keep the old page alive. The init script sets the old deadline on reload.
    state.addiction.outOfStockSince = null;
    state.addiction.lastSeenAt = null;
    updateUI();
    // The heartbeat save must not replace the automatic backup.
    localStorage.setItem('drugWarsSaveBackup', '{"backupMarker":true}');
    saveAddictionLastSeen(closedAt);
    const saved = JSON.parse(localStorage.getItem('drugWarsSave'));
    return {
      closedAt,
      since: closedAt - ADDICTION_DEATH_MS + 30000,
      savedLastAliveAt: saved.addiction.lastAliveAt,
      savedLastSeenAt: saved.addiction.lastSeenAt,
      backup: localStorage.getItem('drugWarsSaveBackup'),
      dead: isPlayerDead,
    };
  });
  expect(start.savedLastAliveAt).toBe(start.closedAt);
  expect(start.savedLastSeenAt).toBeNull();
  expect(start.backup).toBe('{"backupMarker":true}');
  expect(start.dead).toBe(false);

  // Keep the synthetic last-seen save from the old page. The live interval on
  // the old page could otherwise write a newer time before the reload.
  await page.addInitScript(({ key, closedAt, deathMs }) => {
    const saved = JSON.parse(localStorage.getItem(key));
    if (!saved || !saved.addiction) return;
    saved.addiction.outOfStockSince = closedAt - deathMs + 30000;
    saved.addiction.lastSeenAt = null;
    saved.addiction.lastAliveAt = closedAt;
    localStorage.setItem(key, JSON.stringify(saved));
    // The load-time resume save must not replace the automatic backup.
    localStorage.setItem('drugWarsSaveBackup', '{"backupMarker":true}');
  }, { key: SAVE_KEY, closedAt: start.closedAt, deathMs: await page.evaluate(() => ADDICTION_DEATH_MS) });

  // Reload with the app visible, as after a crash. The last-seen save moves
  // the deadline forward by the closed hour, so the run stays alive.
  await page.reload();
  await expect(page.locator('#gameover-modal')).toBeHidden();
  await expect(page.locator('#addiction-warning-modal')).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('drugWarsSaveBackup'))).toBe('{"backupMarker":true}');
  const reloaded = await page.evaluate(() => ({
    since: state.addiction.outOfStockSince,
    lastSeenAt: state.addiction.lastSeenAt,
    lastAliveAt: state.addiction.lastAliveAt,
    savedLastSeenAt: JSON.parse(localStorage.getItem('drugWarsSave')).addiction.lastSeenAt,
    dead: isPlayerDead,
    now: Date.now(),
    deathMs: ADDICTION_DEATH_MS,
  }));
  expect(reloaded.dead).toBe(false);
  expect(reloaded.lastSeenAt).toBeNull();
  expect(reloaded.savedLastSeenAt).toBeNull();
  expect(reloaded.since - start.since).toBeGreaterThanOrEqual(60 * 60 * 1000 - 5000);
  expect(reloaded.since - start.since).toBeLessThanOrEqual(60 * 60 * 1000 + 30000);
  expect(reloaded.since + reloaded.deathMs - reloaded.now).toBeGreaterThan(15000);
  expect(reloaded.since + reloaded.deathMs - reloaded.now).toBeLessThanOrEqual(31000);
  expect(reloaded.lastAliveAt).toBeGreaterThanOrEqual(reloaded.now - 5000);
  expect(reloaded.lastAliveAt).toBeLessThanOrEqual(reloaded.now + 5000);

  // The shifted deadline still ends the run.
  await page.evaluate(() => checkAddictionTimers(state.addiction.outOfStockSince + ADDICTION_DEATH_MS + 1));
  await expect(page.locator('#gameover-modal')).toBeVisible();
  await expect(page.locator('#gameover-title')).toHaveText('WASTED');
});

test('addiction: a hidden pause survives closing or reloading the app', async ({ page }) => {
  await becomeAddictedToHeroin(page);
  // The app went hidden one hour ago with 30 seconds left on the death timer.
  // The pause starts in the same step, so the timer check cannot run between
  // setting the old deadline and hiding the app.
  const start = await page.evaluate(() => {
    const hiddenAt = Date.now() - 60 * 60 * 1000;
    state.inventory.heroin = 0;
    state.addiction.outOfStockSince = hiddenAt - ADDICTION_DEATH_MS + 30000;
    updateUI();
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    checkAddictionTimers(hiddenAt);
    const saved = JSON.parse(localStorage.getItem('drugWarsSave'));
    return {
      since: state.addiction.outOfStockSince,
      hiddenAt,
      savedLastSeenAt: saved.addiction.lastSeenAt,
      savedSince: saved.addiction.outOfStockSince,
      dead: isPlayerDead,
    };
  });
  // The pause start is saved as the last-seen time so it is not lost when the
  // app closes.
  expect(start.savedLastSeenAt).toBe(start.hiddenAt);
  expect(start.savedSince).toBe(start.since);
  expect(start.dead).toBe(false);

  // Reload while the app is still hidden. The saved last-seen time moves the
  // deadline forward by the hidden hour, and the timer stays paused.
  await page.addInitScript(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
  });
  await page.reload();
  await expect(page.locator('#gameover-modal')).toBeHidden();
  await expect(page.locator('#addiction-warning-modal')).toBeHidden();
  const reloaded = await page.evaluate(() => ({
    since: state.addiction.outOfStockSince,
    hidden: document.hidden,
    dead: isPlayerDead,
    savedLastSeenAt: JSON.parse(localStorage.getItem('drugWarsSave')).addiction.lastSeenAt,
    deathMs: ADDICTION_DEATH_MS,
    now: Date.now(),
  }));
  expect(reloaded.hidden).toBe(true);
  expect(reloaded.dead).toBe(false);
  expect(reloaded.since - start.since).toBeGreaterThanOrEqual(60 * 60 * 1000 - 5000);
  expect(reloaded.since - start.since).toBeLessThanOrEqual(60 * 60 * 1000 + 30000);
  expect(typeof reloaded.savedLastSeenAt).toBe('number');
  expect(reloaded.since + reloaded.deathMs - reloaded.now).toBeGreaterThan(20000);

  // Returning to the app resumes the timer with its 30 seconds still left,
  // and the warning shows before the run can end.
  const resumed = await page.evaluate(() => {
    const resumedAt = Date.now();
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
    document.dispatchEvent(new Event('visibilitychange'));
    const saved = JSON.parse(localStorage.getItem('drugWarsSave'));
    return {
      resumedAt,
      since: state.addiction.outOfStockSince,
      dead: isPlayerDead,
      warningVisible: !document.getElementById('addiction-warning-modal').classList.contains('hidden'),
      savedLastSeenAt: saved.addiction.lastSeenAt,
      deathMs: ADDICTION_DEATH_MS,
    };
  });
  expect(resumed.dead).toBe(false);
  expect(resumed.warningVisible).toBe(true);
  expect(resumed.savedLastSeenAt).toBeNull();
  expect(resumed.since + resumed.deathMs - resumed.resumedAt).toBeGreaterThan(15000);
  expect(resumed.since + resumed.deathMs - resumed.resumedAt).toBeLessThanOrEqual(31000);

  // The shifted deadline still ends the run.
  await page.evaluate(() => checkAddictionTimers(state.addiction.outOfStockSince + ADDICTION_DEATH_MS + 1));
  await expect(page.locator('#gameover-modal')).toBeVisible();
  await expect(page.locator('#gameover-title')).toHaveText('WASTED');
});
