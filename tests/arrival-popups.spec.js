const { test, expect } = require('@playwright/test');

const SAVE_KEY = 'drugWarsSave';

function watchPage(page) {
  const diagnostics = { dialogs: [], errors: [] };
  page.on('dialog', async dialog => {
    diagnostics.dialogs.push(dialog.message());
    await dialog.accept();
  });
  page.on('pageerror', error => diagnostics.errors.push(`pageerror: ${error.message}`));
  page.on('console', message => {
    if (message.type() === 'error') diagnostics.errors.push(`console: ${message.text()}`);
  });
  return diagnostics;
}

function expectClean(diagnostics) {
  expect(diagnostics.dialogs, 'unexpected browser dialog').toEqual([]);
  expect(diagnostics.errors, 'browser errors').toEqual([]);
}

test.beforeEach(async ({ page }) => {
  page._diagnostics = watchPage(page);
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
  expectClean(page._diagnostics);
});

// generatePrices uses one roll per city and drug, plus 1 event roll (2 when
// an event is chosen). The next call is the arrival raid check in performTravel.
async function setTravelRandom(page, priceRoll, raidRoll = 0.99) {
  await page.evaluate(({ priceRoll: prices, raidRoll: raid }) => {
    let remaining = LOCATIONS.length * DRUG_DATA.length + (prices < 0.4 ? 2 : 1);
    Math.random = () => (remaining-- > 0 ? prices : raid);
  }, { priceRoll, raidRoll });
}

async function travelFromMiami(page, destination) {
  await page.locator('#nav-travel').click();
  await expect(page.locator('#travel-modal')).toBeVisible();
  await page.locator('#travel-list > div')
    .filter({ hasText: destination })
    .getByRole('button', { name: 'TRAVEL', exact: true })
    .click();
  await expect(page.locator('#travel-modal')).toBeHidden();
}

function readSavedArrival(page) {
  return page.evaluate(key => {
    const saved = JSON.parse(localStorage.getItem(key));
    return { day: saved.day, location: saved.location, pendingArrival: saved.pendingArrival };
  }, SAVE_KEY);
}

test('a police raid on arrival saves with the run and reopens after a reload', async ({ page }) => {
  await page.evaluate(() => {
    state.cash = 5000;
    state.inventory.cocaine = 1;
    state.costBasis.cocaine = 0;
    updateUI();
    saveGame();
  });
  await setTravelRandom(page, 0.5, 0.1);
  await travelFromMiami(page, 'FT. LAUDERDALE');
  await expect(page.locator('#police-modal')).toBeVisible();
  expect(await readSavedArrival(page)).toEqual({
    day: 2, location: 'FT. LAUDERDALE', pendingArrival: { type: 'police' },
  });

  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#police-modal')).toBeVisible();
  await expect(page.locator('#day-text')).toHaveText('DAY 2 / 30');
  await expect(page.locator('#current-location')).toHaveText('FT. LAUDERDALE');

  // A clean escape ends the saved popup and clears it from the run save.
  await page.evaluate(() => { Math.random = () => 0; });
  await page.locator('#police-run-btn').click();
  await expect(page.locator('#police-modal')).toBeHidden();
  expect(await readSavedArrival(page)).toEqual({ day: 2, location: 'FT. LAUDERDALE', pendingArrival: null });
});

test('a hostile faction ambush on arrival saves with the run and reopens after a reload', async ({ page }) => {
  await page.evaluate(() => {
    state.cash = 5000;
    state.reputation.FL = FACTION_MIN_REPUTATION;
    state.inventory.weed = 1;
    state.costBasis.weed = 0;
    updateUI();
    saveGame();
  });
  await setTravelRandom(page, 0.5, 0.99);
  await travelFromMiami(page, 'FT. LAUDERDALE');
  await expect(page.locator('#faction-attack-modal')).toBeVisible();
  await expect(page.locator('#faction-attack-title')).toHaveText('FLORIDA CARTEL AMBUSH!');
  expect(await readSavedArrival(page)).toEqual({
    day: 2, location: 'FT. LAUDERDALE', pendingArrival: { type: 'faction' },
  });

  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#faction-attack-modal')).toBeVisible();
  await expect(page.locator('#faction-attack-title')).toHaveText('FLORIDA CARTEL AMBUSH!');
  await expect(page.locator('#faction-pay-btn')).toHaveText('PAY FINE ($2,000)');

  await page.locator('#faction-pay-btn').click();
  await expect(page.locator('#faction-attack-modal')).toBeHidden();
  await expect(page.locator('#stat-cash')).toHaveText('$3,000');
  expect(await readSavedArrival(page)).toEqual({ day: 2, location: 'FT. LAUDERDALE', pendingArrival: null });
});

test('a saved street encounter card stays when an addiction reminder is due after reload', async ({ page }) => {
  await page.evaluate(() => {
    state.day = 2;
    state.location = 'PANAMA CITY';
    state.inventory.heroin = 1;
    state.addiction = { drugId: 'heroin', lastReminderAt: Date.now() - ADDICTION_REMINDER_MS - 1000, outOfStockSince: null };
    state.pendingArrival = { type: 'street-encounter', cardId: 'flat-tire' };
    updateUI();
    saveGame();
  });

  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#street-encounter-modal')).toBeVisible();
  await expect(page.locator('#addiction-reminder-modal')).toBeHidden();
  expect(await readSavedArrival(page)).toEqual({
    day: 2, location: 'PANAMA CITY', pendingArrival: { type: 'street-encounter', cardId: 'flat-tire' },
  });

  // The reminder shows after the card is answered, so it is not lost either.
  await page.locator('#street-encounter-choice-0').click();
  await expect(page.locator('#street-encounter-modal')).toBeHidden();
  await page.evaluate(() => checkAddictionTimers());
  await expect(page.locator('#addiction-reminder-modal')).toBeVisible();
});

test('a saved police raid stays when the out-of-stock warning is due after reload', async ({ page }) => {
  await page.evaluate(() => {
    state.day = 2;
    state.location = 'FT. LAUDERDALE';
    state.cash = 5000;
    state.addiction = { drugId: 'heroin', lastReminderAt: Date.now(), outOfStockSince: null };
    state.pendingArrival = { type: 'police' };
    updateUI();
    saveGame();
  });

  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#police-modal')).toBeVisible();
  await expect(page.locator('#addiction-warning-modal')).toBeHidden();
  let saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), SAVE_KEY);
  expect(saved.pendingArrival).toEqual({ type: 'police' });
  expect(typeof saved.addiction.outOfStockSince).toBe('number');

  // A second reload keeps the raid too, while the warning is still waiting.
  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#police-modal')).toBeVisible();
  await expect(page.locator('#addiction-warning-modal')).toBeHidden();
  expect(await readSavedArrival(page)).toEqual({
    day: 2, location: 'FT. LAUDERDALE', pendingArrival: { type: 'police' },
  });

  // The warning shows after the raid is answered.
  await page.evaluate(() => { Math.random = () => 0; });
  await page.locator('#police-run-btn').click();
  await expect(page.locator('#police-modal')).toBeHidden();
  await page.evaluate(() => checkAddictionTimers());
  await expect(page.locator('#addiction-warning-modal')).toBeVisible();
});

test('a due addiction reminder or warning waits for an open travel arrival popup and shows after it is answered', async ({ page }) => {
  await page.evaluate(() => {
    state.cash = 5000;
    state.inventory.cocaine = 1;
    state.costBasis.cocaine = 0;
    state.inventory.heroin = 1;
    state.addiction = { drugId: 'heroin', lastReminderAt: Date.now(), outOfStockSince: null };
    updateUI();
    saveGame();
  });

  // A normal travel arrival raid is open when the reminder becomes due.
  await setTravelRandom(page, 0.5, 0.1);
  await travelFromMiami(page, 'FT. LAUDERDALE');
  await expect(page.locator('#police-modal')).toBeVisible();
  await page.evaluate(() => {
    state.addiction.lastReminderAt = Date.now() - ADDICTION_REMINDER_MS - 1000;
    updateUI();
    checkAddictionTimers();
  });
  await expect(page.locator('#police-modal')).toBeVisible();
  await expect(page.locator('#addiction-reminder-modal')).toBeHidden();
  expect(await readSavedArrival(page)).toEqual({
    day: 2, location: 'FT. LAUDERDALE', pendingArrival: { type: 'police' },
  });

  // The reminder shows after the raid is answered.
  await page.evaluate(() => { Math.random = () => 0; });
  await page.locator('#police-run-btn').click();
  await expect(page.locator('#police-modal')).toBeHidden();
  await page.evaluate(() => checkAddictionTimers());
  await expect(page.locator('#addiction-reminder-modal')).toBeVisible();
  await page.locator('#addiction-reminder-later-btn').click();
  await expect(page.locator('#addiction-reminder-modal')).toBeHidden();

  // A second normal travel arrival raid is open when the heroin stock runs out.
  await setTravelRandom(page, 0.5, 0.1);
  await travelFromMiami(page, 'MIAMI');
  await expect(page.locator('#police-modal')).toBeVisible();
  await page.evaluate(() => {
    state.inventory.heroin = 0;
    state.addiction.outOfStockSince = null;
    updateUI();
    checkAddictionTimers();
  });
  await expect(page.locator('#police-modal')).toBeVisible();
  await expect(page.locator('#addiction-warning-modal')).toBeHidden();
  const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), SAVE_KEY);
  expect(saved.pendingArrival).toEqual({ type: 'police' });
  expect(typeof saved.addiction.outOfStockSince).toBe('number');

  // The warning shows after the raid is answered.
  await page.evaluate(() => { Math.random = () => 0; });
  await page.locator('#police-run-btn').click();
  await expect(page.locator('#police-modal')).toBeHidden();
  await page.evaluate(() => checkAddictionTimers());
  await expect(page.locator('#addiction-warning-modal')).toBeVisible();
});
