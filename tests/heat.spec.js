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

async function readHeat(page) {
  return page.evaluate(() => JSON.parse(JSON.stringify(state.heat)));
}

async function readSaved(page) {
  return page.evaluate(key => JSON.parse(localStorage.getItem(key)), SAVE_KEY);
}

async function setRandom(page, value) {
  await page.evaluate(roll => { Math.random = () => roll; }, value);
}

// generatePrices uses one roll per city and drug, plus 1 event roll (2 when
// an event is chosen). The next call is the raid check in travelTo.
async function setTravelRandom(page, priceRoll, raidRoll = 0.99) {
  await page.evaluate(({ priceRoll: prices, raidRoll: raid }) => {
    let remaining = LOCATIONS.length * DRUG_DATA.length + (prices < 0.4 ? 2 : 1);
    Math.random = () => (remaining-- > 0 ? prices : raid);
  }, { priceRoll, raidRoll });
}

async function openTravel(page) {
  await page.locator('#nav-travel').click();
  await expect(page.locator('#travel-modal')).toBeVisible();
}

async function finishPostcardIfShown(page) {
  const postcard = page.locator('#travel-postcard-modal');
  try {
    await postcard.waitFor({ state: 'visible', timeout: 500 });
  } catch {
    return;
  }
  await postcard.locator('.tl-done-btn').click();
  await expect(postcard).toBeHidden();
}

async function clickTravel(page, destination) {
  await page.locator('#travel-list > div')
    .filter({ hasText: destination })
    .getByRole('button', { name: 'TRAVEL', exact: true })
    .click();
  await expect(page.locator('#travel-modal')).toBeHidden();
  await finishPostcardIfShown(page);
}

async function travelTo(page, destination, priceRoll = 0.5, raidRoll = 0.99) {
  await setTravelRandom(page, priceRoll, raidRoll);
  await openTravel(page);
  await clickTravel(page, destination);
  await expect(page.locator('#police-modal')).toBeHidden();
}

async function triggerRaid(page, destination) {
  // Travel checks need at least one drug in the inventory.
  await page.evaluate(() => {
    if (getTotalDrugUnits() === 0) {
      state.inventory.cocaine = 1;
      state.costBasis.cocaine = 0;
      updateUI();
    }
  });
  await setRandom(page, 0);
  await openTravel(page);
  await clickTravel(page, destination);
  await expect(page.locator('#police-modal')).toBeVisible();
}

async function clickPolice(page, actionText) {
  await page.locator('#police-modal button').filter({ hasText: actionText }).click();
  await expect(page.locator('#police-modal')).toBeHidden();
}

test('police heat rises when caught or when you win a police fight, and raises the raid chance there', async ({ page }) => {
  await page.evaluate(() => { state.cash = 10000; updateUI(); });
  expect(await readHeat(page)).toEqual({ FL: 0, GA: 0, TX: 0, AL: 0, UT: 0 });
  await expect(page.locator('#stat-heat-state')).toHaveText('FLORIDA');
  await expect(page.locator('#stat-heat-level')).toHaveText('0 / 5');
  await expect(page.locator('#stat-heat-effects')).toHaveText('No extra police raid chance here. Crimes in this state raise heat.');
  expect(await page.evaluate(() => getPoliceRaidChance('MIAMI'))).toBeCloseTo(0.40, 5);
  expect(await page.evaluate(() => getPoliceRaidChance('FT. LAUDERDALE'))).toBeCloseTo(0.25, 5);

  // Caught by a failed run in a safe Florida city: FL heat rises to 1.
  await triggerRaid(page, 'FT. LAUDERDALE');
  await expect(page.locator('#police-heat')).toHaveText('FLORIDA 0 / 5');
  await setRandom(page, 0.999);
  await clickPolice(page, 'TRY TO RUN');
  expect(await readHeat(page)).toEqual({ FL: 1, GA: 0, TX: 0, AL: 0, UT: 0 });
  expect(await page.evaluate(() => getPoliceRaidChance('FT. LAUDERDALE'))).toBeCloseTo(0.30, 5);
  expect(await page.evaluate(() => getPoliceRaidChance('MIAMI'))).toBeCloseTo(0.45, 5);
  await expect(page.locator('#stat-heat-level')).toHaveText('1 / 5');
  await expect(page.locator('#stat-heat-effects')).toHaveText('+5% police raid chance here. Travel to another state to cool it.');
  expect((await readSaved(page)).heat).toEqual({ FL: 1, GA: 0, TX: 0, AL: 0, UT: 0 });

  // Winning a fight against police in Florida raises FL heat to 2.
  await triggerRaid(page, 'WEST PALM BEACH');
  await expect(page.locator('#police-heat')).toHaveText('FLORIDA 1 / 5 (+5% raid)');
  await setRandom(page, 0.1);
  await clickPolice(page, 'FIGHT BACK');
  expect(await readHeat(page)).toEqual({ FL: 2, GA: 0, TX: 0, AL: 0, UT: 0 });
  expect(await page.evaluate(() => getPoliceRaidChance('MIAMI'))).toBeCloseTo(0.50, 5);
  await expect(page.locator('#stat-heat-level')).toHaveText('2 / 5');
  await expect(page.locator('#stat-heat-effects')).toHaveText('+10% police raid chance here. Travel to another state to cool it.');

  // A bribe and a clean escape do not raise heat.
  await triggerRaid(page, 'KEY LARGO');
  await expect(page.locator('#police-heat')).toHaveText('FLORIDA 2 / 5 (+10% raid)');
  await setRandom(page, 0.5);
  await clickPolice(page, 'BRIBE COPS');
  expect(await readHeat(page)).toEqual({ FL: 2, GA: 0, TX: 0, AL: 0, UT: 0 });

  await triggerRaid(page, 'FT. LAUDERDALE');
  await setRandom(page, 0.1);
  await clickPolice(page, 'TRY TO RUN');
  expect(await readHeat(page)).toEqual({ FL: 2, GA: 0, TX: 0, AL: 0, UT: 0 });

  // Heat stops at 5, which adds 25% to the raid chance.
  expect(await page.evaluate(() => {
    state.heat.FL = 5;
    addCrimeHeat('MIAMI');
    updateUI();
    return { heat: state.heat.FL, miami: getPoliceRaidChance('MIAMI'), ftl: getPoliceRaidChance('FT. LAUDERDALE') };
  })).toEqual({ heat: 5, miami: 0.65, ftl: 0.5 });
});

test('cross-state travel lowers heat in every state, and same-state travel does not', async ({ page }) => {
  await page.evaluate(() => {
    state.heat = { FL: 2, GA: 1, TX: 0, AL: 0, UT: 0 };
    updateUI();
  });
  await expect(page.locator('#stat-heat-state')).toHaveText('FLORIDA');
  await expect(page.locator('#stat-heat-level')).toHaveText('2 / 5');
  await expect(page.locator('#stat-heat-effects')).toHaveText('+10% police raid chance here. Travel to another state to cool it.');

  // The travel list marks cities in states with heat.
  await openTravel(page);
  const rows = page.locator('#travel-list > div');
  await expect(rows.nth(0).locator('p')).toHaveText('FLORIDA • Current Location');
  await expect(rows.nth(0).locator('[data-travel-heat]')).toHaveText('HEAT 2/5');
  await expect(rows.nth(10).locator('p')).toHaveText('GEORGIA • Highway drive');
  await expect(rows.nth(10).locator('[data-travel-heat]')).toHaveText('HEAT 1/5');
  await expect(rows.nth(12).locator('p')).toHaveText('TEXAS • Highway drive');
  await expect(rows.nth(12).locator('[data-travel-heat]')).toHaveCount(0);
  await page.locator('#travel-modal [aria-label="Close Travel Menu"]').click();
  await expect(page.locator('#travel-modal')).toBeHidden();

  // Travel inside Florida does not cool heat.
  await travelTo(page, 'FT. LAUDERDALE');
  expect(await readHeat(page)).toEqual({ FL: 2, GA: 1, TX: 0, AL: 0, UT: 0 });
  await expect(page.locator('#stat-heat-state')).toHaveText('FLORIDA');
  await expect(page.locator('#stat-heat-level')).toHaveText('2 / 5');

  // Crossing into Georgia lowers every state by 1.
  await travelTo(page, 'ATLANTA');
  expect(await readHeat(page)).toEqual({ FL: 1, GA: 0, TX: 0, AL: 0, UT: 0 });
  await expect(page.locator('#stat-heat-state')).toHaveText('GEORGIA');
  await expect(page.locator('#stat-heat-level')).toHaveText('0 / 5');
  await expect(page.locator('#stat-heat-effects')).toHaveText('No extra police raid chance here. Crimes in this state raise heat.');

  // Travel inside Georgia does not cool Florida again.
  await travelTo(page, 'SAVANNAH');
  expect(await readHeat(page)).toEqual({ FL: 1, GA: 0, TX: 0, AL: 0, UT: 0 });

  // Crossing into Texas lowers Florida to 0.
  await travelTo(page, 'DALLAS');
  expect(await readHeat(page)).toEqual({ FL: 0, GA: 0, TX: 0, AL: 0, UT: 0 });
  await expect(page.locator('#stat-heat-state')).toHaveText('TEXAS');
  await expect(page.locator('#stat-heat-level')).toHaveText('0 / 5');
});

test('police heat raises the raid check when you arrive with drugs', async ({ page }) => {
  await page.evaluate(() => {
    state.cash = 5000;
    state.inventory.cocaine = 1;
    state.costBasis.cocaine = 0;
    updateUI();
  });
  expect(await page.evaluate(() => getPoliceRaidChance('WEST PALM BEACH'))).toBeCloseTo(0.40, 5);

  await page.evaluate(() => { state.heat = { FL: 3, GA: 0, TX: 0, AL: 0, UT: 0 }; updateUI(); });
  expect(await page.evaluate(() => getPoliceRaidChance('WEST PALM BEACH'))).toBeCloseTo(0.55, 5);
  expect(await page.evaluate(() => getPoliceRaidChance('FT. LAUDERDALE'))).toBeCloseTo(0.40, 5);

  // A 0.5 raid roll is above the 40% base chance but below 55% with heat 3.
  await setTravelRandom(page, 0.5, 0.5);
  await openTravel(page);
  await clickTravel(page, 'WEST PALM BEACH');
  await expect(page.locator('#police-modal')).toBeVisible();
  await expect(page.locator('#police-heat')).toHaveText('FLORIDA 3 / 5 (+15% raid)');
  await setRandom(page, 0.1);
  await clickPolice(page, 'TRY TO RUN');
  // A clean escape keeps the heat.
  expect(await readHeat(page)).toEqual({ FL: 3, GA: 0, TX: 0, AL: 0, UT: 0 });

  // The same 0.5 roll does not raid a 40% city with the heated state left behind.
  await page.evaluate(() => { state.location = 'ATLANTA'; state.heat = { FL: 0, GA: 0, TX: 0, AL: 0, UT: 0 }; updateUI(); });
  await setTravelRandom(page, 0.5, 0.5);
  await openTravel(page);
  await clickTravel(page, 'SAVANNAH');
  await expect(page.locator('#police-modal')).toBeHidden();
});

test('police heat saves and reloads, older saves load with no heat, and broken heat is rejected', async ({ page }) => {
  await triggerRaid(page, 'FT. LAUDERDALE');
  await setRandom(page, 0.999);
  await clickPolice(page, 'TRY TO RUN');
  expect((await readSaved(page)).heat).toEqual({ FL: 1, GA: 0, TX: 0, AL: 0, UT: 0 });

  await page.evaluate(() => { state.heat.GA = 2; updateUI(); saveGame(); });
  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 2 / 30');
  await expect(page.locator('#current-location')).toHaveText('FT. LAUDERDALE');
  expect(await readHeat(page)).toEqual({ FL: 1, GA: 2, TX: 0, AL: 0, UT: 0 });
  await expect(page.locator('#stat-heat-level')).toHaveText('1 / 5');

  // An older version 3 save without heat loads with zero heat in every state.
  await page.evaluate(key => {
    const raw = JSON.parse(localStorage.getItem(key));
    delete raw.heat;
    localStorage.setItem(key, JSON.stringify(raw));
  }, SAVE_KEY);
  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 2 / 30');
  expect(await readHeat(page)).toEqual({ FL: 0, GA: 0, TX: 0, AL: 0, UT: 0 });
  await expect(page.locator('#stat-heat-level')).toHaveText('0 / 5');

  // A broken heat value rejects the save and loads the automatic backup.
  await page.evaluate(key => {
    const raw = JSON.parse(localStorage.getItem(key));
    raw.heat = { FL: 9, GA: 0, TX: 0, AL: 0, UT: 0 };
    localStorage.setItem(key, JSON.stringify(raw));
  }, SAVE_KEY);
  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 2 / 30');
  await expect(page.locator('#current-location')).toHaveText('FT. LAUDERDALE');
  expect(await readHeat(page)).toEqual({ FL: 1, GA: 0, TX: 0, AL: 0, UT: 0 });

  // With no automatic backup, a broken heat value starts a fresh run.
  await page.evaluate(key => {
    const raw = JSON.parse(localStorage.getItem(key));
    raw.heat = { FL: 9, GA: 0, TX: 0, AL: 0, UT: 0 };
    localStorage.setItem(key, JSON.stringify(raw));
    localStorage.removeItem('drugWarsSaveBackup');
  }, SAVE_KEY);
  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
  await expect(page.locator('#current-location')).toHaveText('MIAMI');
  expect(await readHeat(page)).toEqual({ FL: 0, GA: 0, TX: 0, AL: 0, UT: 0 });
});
