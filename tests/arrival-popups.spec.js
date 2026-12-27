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
  await expect(page.locator('#day-text')).toHaveText('DAY 2 / 30');
  await expect(page.locator('#current-location')).toHaveText('FT. LAUDERDALE');
  expect(await readSavedArrival(page)).toEqual({
    day: 2, location: 'FT. LAUDERDALE', pendingArrival: { type: 'police' },
  });

  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#police-modal')).toBeVisible();
  await expect(page.locator('#faction-attack-modal')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 2 / 30');
  await expect(page.locator('#current-location')).toHaveText('FT. LAUDERDALE');
  expect(await page.evaluate(() => ({
    hp: document.getElementById('police-hp').textContent,
    cash: document.getElementById('police-cash').textContent,
    pending: state.pendingArrival,
  }))).toEqual({ hp: '100/100', cash: '$5,000', pending: { type: 'police' } });

  // A clean escape ends the saved popup and clears it from the run save.
  await page.evaluate(() => { Math.random = () => 0; });
  await page.locator('#police-run-btn').click();
  await expect(page.locator('#police-modal')).toBeHidden();
  expect(await page.evaluate(() => ({ day: state.day, location: state.location, pending: state.pendingArrival }))).toEqual({
    day: 2, location: 'FT. LAUDERDALE', pending: null,
  });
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
  await expect(page.locator('#police-modal')).toBeHidden();
  await expect(page.locator('#faction-attack-title')).toHaveText('FLORIDA CARTEL AMBUSH!');
  expect(await readSavedArrival(page)).toEqual({
    day: 2, location: 'FT. LAUDERDALE', pendingArrival: { type: 'faction' },
  });

  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#faction-attack-modal')).toBeVisible();
  await expect(page.locator('#police-modal')).toBeHidden();
  await expect(page.locator('#faction-attack-title')).toHaveText('FLORIDA CARTEL AMBUSH!');
  await expect(page.locator('#faction-pay-btn')).toHaveText('PAY FINE ($2,000)');
  await expect(page.locator('#faction-pay-btn')).toBeEnabled();
  await expect(page.locator('#day-text')).toHaveText('DAY 2 / 30');
  await expect(page.locator('#current-location')).toHaveText('FT. LAUDERDALE');

  await page.locator('#faction-pay-btn').click();
  await expect(page.locator('#faction-attack-modal')).toBeHidden();
  expect(await page.evaluate(() => ({ day: state.day, location: state.location, cash: state.cash, pending: state.pendingArrival }))).toEqual({
    day: 2, location: 'FT. LAUDERDALE', cash: 3000, pending: null,
  });
  expect(await readSavedArrival(page)).toEqual({ day: 2, location: 'FT. LAUDERDALE', pendingArrival: null });
});

test('older saves have no pending arrival, and a broken pending arrival is rejected', async ({ page }) => {
  await page.evaluate(() => {
    state.day = 2;
    state.location = 'FT. LAUDERDALE';
    updateUI();
    saveGame();
  });

  await page.evaluate(key => {
    const saved = JSON.parse(localStorage.getItem(key));
    delete saved.pendingArrival;
    localStorage.setItem(key, JSON.stringify(saved));
  }, SAVE_KEY);
  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 2 / 30');
  await expect(page.locator('#current-location')).toHaveText('FT. LAUDERDALE');
  await expect(page.locator('#police-modal')).toBeHidden();
  await expect(page.locator('#faction-attack-modal')).toBeHidden();
  await expect(page.locator('#street-encounter-modal')).toBeHidden();
  expect(await page.evaluate(() => state.pendingArrival)).toBeNull();

  await page.evaluate(key => {
    const saved = JSON.parse(localStorage.getItem(key));
    saved.pendingArrival = { type: 'street-encounter', cardId: 'not-a-card' };
    localStorage.setItem(key, JSON.stringify(saved));
  }, SAVE_KEY);
  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
  await expect(page.locator('#current-location')).toHaveText('MIAMI');
  await expect(page.locator('#street-encounter-modal')).toBeHidden();
  expect(await page.evaluate(() => state.pendingArrival)).toBeNull();
});
