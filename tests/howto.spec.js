const { test, expect } = require('@playwright/test');

const HOW_TO_KEY = 'drugWarsHowToSeen';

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
    } catch {}
  });
});

test.afterEach(async ({ page }) => {
  expect(page._dialogs, 'unexpected browser dialog').toEqual([]);
  expect(page._errors, 'browser errors').toEqual([]);
});

test('first run shows the how-to-play panel once and Start Playing opens the game', async ({ page }) => {
  await page.goto('/');

  const modal = page.locator('#howto-modal');
  await expect(modal).toBeVisible();
  await expect(page.locator('#howto-title')).toHaveText('HOW TO PLAY');
  await expect(modal).toContainText('Your score is cash + bank - debt');
  await expect(modal).toContainText('$5,500 in debt');
  await expect(modal).toContainText('Debt grows 10% each day');
  await expect(modal).toContainText("Moe's loan limit starts at $25,000");
  await expect(modal).toContainText('It rises 4x when cash + bank passes $100,000');
  await expect(modal).toContainText('It rises 4x again at $1,000,000, then 4x for each extra $2,000,000');
  await expect(modal).toContainText('The limit never drops');
  await expect(modal).toContainText('You can borrow up to the limit minus your debt');
  await expect(modal).toContainText('Tap HP to visit the Street Clinic');
  await expect(modal).toContainText('$1,500 and 1 day');
  await expect(modal).toContainText('On day 30, travel and a checkup both spend the last day and end the run.');
  await expect(modal).toContainText('SMALL TIME (25 respect)');
  await expect(modal).toContainText('CONNECT (150 respect): +10% chance to run from police and factions.');
  await expect(modal).toContainText('KINGPIN (600 respect)');
  await expect(modal).toContainText('The FLORIDA CARTEL runs Florida, SUNSHINE HARVEST MINISTRIES runs Georgia, and the TEXAS OUTLAWS run Texas.');
  await expect(modal).toContainText('Each state has one faction and one exclusive drug.');
  await expect(modal).toContainText('Sunshine Harvest Ministries is a religious cult with South American drug sources and members on the police force.');
  await expect(modal).toContainText('In Georgia, cocaine costs 20% less to buy and sells for 20% less, and police raids are 10% less likely.');
  await expect(modal).toContainText('Pay $1,000 tribute (+20 rep) or defy them (-20 rep)');
  await expect(modal).toContainText('At +30 rep they become Friendly');
  await expect(modal).toContainText('regular goods cost 50% less to buy and sell in their cities');
  await expect(modal).toContainText('local sales pay the same low price as local buys');
  await expect(modal).toContainText('Sell goods in other states for full price.');
  await expect(modal).toContainText('At -30 rep they become Hostile: you cannot buy their exclusive drug, and they ambush you on every arrival in their state while you carry drugs.');
  await expect(modal).toContainText('City starting prices are close together, so the daily swing can change the best buy and sell cities.');
  await expect(modal).toContainText('The Street Market sells only the drugs in stock in your city.');
  await expect(modal).toContainText('PAINKILLERS: FLORIDA (MIAMI, FT. LAUDERDALE, WEST PALM BEACH, TALLAHASSEE, JACKSONVILLE, GAINESVILLE), GEORGIA (ATLANTA, SAVANNAH), and TEXAS (DALLAS, HOUSTON, AUSTIN).');
  await expect(modal).toContainText('MORPHINE: FLORIDA (MIAMI, FT. LAUDERDALE, JACKSONVILLE), GEORGIA (ATLANTA), and TEXAS (DALLAS, HOUSTON, AUSTIN).');
  await expect(modal).toContainText('CRYSTAL METH: FLORIDA (PALM BAY, LAKE CITY, GAINESVILLE, PANAMA CITY), GEORGIA (SAVANNAH), and TEXAS (AUSTIN).');
  await expect(modal).toContainText('Compare Prices shows Not sold here for cities that do not sell that drug, and No price yet for cities where you have not checked the price.');
  await expect(modal).toContainText('Sale-price highs pay in other cities, not in the city where the high started.');
  await expect(modal).toContainText('Buy-price highs cut buy prices in every city, so local sales also pay the local buy price while they last.');
  await expect(modal).toContainText('The danger bonus does not apply to a local sale that pays the local buy price.');
  await expect(modal).toContainText('Traveling with no drugs has no checks and no negative encounters.');
  await expect(modal).toContainText('In a Hostile state, the faction ambushes you on every arrival while you carry drugs.');
  await expect(modal).toContainText('Friendly states have no arrival checks: no police raids and no faction ambushes.');

  // A reload before Start Playing does not save the run, so the panel returns.
  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(modal).toBeVisible();
  expect(await page.evaluate(key => localStorage.getItem(key), HOW_TO_KEY)).toBeNull();

  await page.locator('#howto-start-btn').click();
  await expect(modal).toBeHidden();
  expect(await page.evaluate(key => localStorage.getItem(key), HOW_TO_KEY)).toBe('1');

  // Reloading resumes the saved run and does not show the panel again.
  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
  await expect(modal).toBeHidden();

  // A new run after the first one also keeps the panel closed.
  await page.locator('button[aria-label="Restart Game"]').click();
  await expect(page.locator('#restart-confirm-modal')).toBeVisible();
  await page.locator('#restart-confirm-btn').click();
  await expect(page.locator('#restart-confirm-modal')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
  await expect(modal).toBeHidden();
});

test('a resumed save never shows the panel, even without the seen flag', async ({ page }) => {
  await page.goto('/');
  const modal = page.locator('#howto-modal');
  await expect(modal).toBeVisible();

  await page.locator('#howto-start-btn').click();
  await expect(modal).toBeHidden();

  // Save a run, then clear the how-to flag. A resumed run is not a first run.
  await page.locator('#nav-travel').click();
  await expect(page.locator('#travel-modal')).toBeVisible();
  await page.locator('#travel-list > div').filter({ hasText: 'FT. LAUDERDALE' }).getByRole('button', { name: 'TRAVEL', exact: true }).click();
  await expect(page.locator('#day-text')).toHaveText('DAY 2 / 30');
  await page.evaluate(key => localStorage.removeItem(key), HOW_TO_KEY);

  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#current-location')).toHaveText('FT. LAUDERDALE');
  await expect(modal).toBeHidden();
});

test('Help button reopens How to Play during a run and keeps the run as it is', async ({ page }) => {
  await page.goto('/');
  const modal = page.locator('#howto-modal');
  await expect(modal).toBeVisible();
  await page.locator('#howto-start-btn').click();
  await expect(modal).toBeHidden();

  // Advance the run so a restart would be easy to see.
  await page.locator('#nav-travel').click();
  await expect(page.locator('#travel-modal')).toBeVisible();
  await page.locator('#travel-list > div').filter({ hasText: 'FT. LAUDERDALE' }).getByRole('button', { name: 'TRAVEL', exact: true }).click();
  await expect(page.locator('#day-text')).toHaveText('DAY 2 / 30');
  await expect(page.locator('#current-location')).toHaveText('FT. LAUDERDALE');
  const before = await page.evaluate(() => ({
    day: state.day,
    location: state.location,
    cash: state.cash,
    debt: state.debt,
    mode: state.mode,
    inventory: { ...state.inventory },
  }));

  const helpBtn = page.locator('button[aria-label="How to Play"]');
  await helpBtn.click();
  await expect(modal).toBeVisible();
  await expect(page.locator('#howto-title')).toHaveText('HOW TO PLAY');
  await expect(page.locator('#howto-subtitle')).toHaveText('The basics of trading on the streets of Miami.');
  await expect(modal).toContainText('Your score is cash + bank - debt');
  await expect(modal).toContainText('KINGPIN (600 respect)');
  await expect(page.locator('#howto-run-mode-section')).toBeHidden();
  await expect(page.locator('#howto-start-btn')).toHaveText('BACK TO GAME');
  await expect(page.locator('#howto-start-btn')).toBeFocused();
  expect(await page.evaluate(() => document.getElementById('main-play-space').inert)).toBe(true);

  await page.locator('#howto-start-btn').click();
  await expect(modal).toBeHidden();
  await expect(helpBtn).toBeFocused();
  expect(await page.evaluate(() => document.getElementById('main-play-space').inert)).toBe(false);
  await expect(page.locator('#day-text')).toHaveText('DAY 2 / 30');
  await expect(page.locator('#current-location')).toHaveText('FT. LAUDERDALE');
  const after = await page.evaluate(() => ({
    day: state.day,
    location: state.location,
    cash: state.cash,
    debt: state.debt,
    mode: state.mode,
    inventory: { ...state.inventory },
  }));
  expect(after).toEqual(before);

  // The run still resumes from the save, and help opens again on the resumed run.
  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(modal).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 2 / 30');
  await expect(page.locator('#current-location')).toHaveText('FT. LAUDERDALE');

  await helpBtn.click();
  await expect(modal).toBeVisible();
  await expect(page.locator('#howto-start-btn')).toHaveText('BACK TO GAME');
  await page.locator('#howto-start-btn').click();
  await expect(modal).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 2 / 30');
  await expect(page.locator('#current-location')).toHaveText('FT. LAUDERDALE');
});
