const { test, expect } = require('@playwright/test');

const SAVE_KEY = 'drugWarsSave';
const HISTORY_KEY = 'drugWarsRunHistory';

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
});

test.afterEach(async ({ page }) => {
  expect(page._dialogs, 'unexpected browser dialog').toEqual([]);
  expect(page._errors, 'browser errors').toEqual([]);
});

async function readState(page) {
  return page.evaluate(() => ({
    day: state.day,
    location: state.location,
    cash: state.cash,
    debt: state.debt,
    bank: state.bank,
    health: state.health,
    weapon: state.weapon,
    inventory: { ...state.inventory },
    prices: { ...state.prices },
  }));
}

async function buyLudes(page) {
  await page.locator('#nav-market').click();
  await expect(page.locator('#street-market-modal')).toBeVisible();
  await page.locator('#market-list > div').filter({ hasText: 'LUDES' }).getByRole('button', { name: 'BUY', exact: true }).click();
  await page.locator('#trade-modal button').filter({ hasText: /^MAX$/ }).click();
  await page.locator('#modal-action-btn').click();
  await expect(page.locator('#trade-modal')).toBeHidden();
  await page.locator('#street-market-modal [aria-label="Close Street Market"]').click();
  await expect(page.locator('#street-market-modal')).toBeHidden();
}

async function travelTo(page, destination) {
  await page.locator('#nav-travel').click();
  await expect(page.locator('#travel-modal')).toBeVisible();
  await page.locator('#travel-list > div').filter({ hasText: destination }).getByRole('button', { name: 'TRAVEL', exact: true }).click();
  await expect(page.locator('#travel-modal')).toBeHidden();
  await expect(page.locator('#police-modal')).toBeHidden();
}

test('auto-saves a trade and travel, then resumes the run after reload', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');

  await buyLudes(page);
  await travelTo(page, 'FT. LAUDERDALE');
  await expect(page.locator('#day-text')).toHaveText('DAY 2 / 30');

  const before = await readState(page);
  expect(before.location).toBe('FT. LAUDERDALE');
  expect(before.inventory.ludes).toBeGreaterThan(0);
  const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), SAVE_KEY);
  expect(saved.version).toBe(3);
  expect(saved.day).toBe(2);
  expect(saved.respect).toBe(0);

  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 2 / 30');
  await expect(page.locator('#current-location')).toHaveText('FT. LAUDERDALE');
  expect(await readState(page)).toEqual(before);
  await expect(page.locator('#ticker-text')).toContainText('Run restored');
});

test('restart asks first, then starts a fresh run and replaces the old save', async ({ page }) => {
  await page.goto('/');
  await buyLudes(page);
  await travelTo(page, 'FT. LAUDERDALE');
  await expect(page.locator('#day-text')).toHaveText('DAY 2 / 30');

  await page.locator('button[aria-label="Restart Game"]').click();
  await expect(page.locator('#restart-confirm-modal')).toBeVisible();
  await page.locator('#restart-confirm-btn').click();
  await expect(page.locator('#restart-confirm-modal')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
  await expect(page.locator('#current-location')).toHaveText('MIAMI');
  await expect(page.locator('#stat-cash')).toHaveText('$2,000');
  await expect(page.locator('#stat-coat')).toHaveText('0 / 100');

  await page.reload();
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
  await expect(page.locator('#current-location')).toHaveText('MIAMI');
  await expect(page.locator('#stat-cash')).toHaveText('$2,000');
});

test('restart confirmation: opening or cancelling keeps the run and its save, and Cancel has focus', async ({ page }) => {
  await page.goto('/');
  await buyLudes(page);
  await travelTo(page, 'FT. LAUDERDALE');
  await expect(page.locator('#day-text')).toHaveText('DAY 2 / 30');
  const before = await readState(page);

  const dialog = page.locator('#restart-confirm-modal');
  await expect(dialog).toBeHidden();
  await page.locator('button[aria-label="Restart Game"]').click();
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('Your current run and its saved progress will be deleted.');
  await expect(page.locator('#restart-cancel-btn')).toBeFocused();

  // The run and its save stay intact while the dialog is open.
  await expect(page.locator('#day-text')).toHaveText('DAY 2 / 30');
  expect(await readState(page)).toEqual(before);
  const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), SAVE_KEY);
  expect(saved).toMatchObject({ day: 2, location: 'FT. LAUDERDALE' });
  expect(saved.inventory.ludes).toBe(before.inventory.ludes);

  // Cancel closes the dialog and changes nothing.
  await page.locator('#restart-cancel-btn').click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('button[aria-label="Restart Game"]')).toBeFocused();
  expect(await readState(page)).toEqual(before);
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)), SAVE_KEY)).toMatchObject({
    day: 2, location: 'FT. LAUDERDALE', inventory: { ludes: before.inventory.ludes },
  });

  // Reload resumes the kept run.
  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 2 / 30');
  await expect(page.locator('#current-location')).toHaveText('FT. LAUDERDALE');
  await expect(page.locator('#ticker-text')).toContainText('Run restored');
  expect(await readState(page)).toEqual(before);
});

test('a version 1 save still loads, with respect starting at zero', async ({ page }) => {
  await page.goto('/');
  await buyLudes(page);
  const legacy = await page.evaluate(key => {
    const saved = JSON.parse(localStorage.getItem(key));
    saved.version = 1;
    delete saved.respect;
    delete saved.costBasis;
    localStorage.setItem(key, JSON.stringify(saved));
    return saved;
  }, SAVE_KEY);

  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#stat-rank')).toHaveText('NOBODY');
  await expect(page.locator('#stat-respect')).toHaveText('0 / 25');
  const restored = await readState(page);
  expect(restored.inventory.ludes).toBe(legacy.inventory.ludes);
});

test('an older version 3 save without the new states still loads with defaults for them', async ({ page }) => {
  await page.goto('/');
  await buyLudes(page);
  await travelTo(page, 'FT. LAUDERDALE');
  const stripped = await page.evaluate(key => {
    const saved = JSON.parse(localStorage.getItem(key));
    delete saved.reputation.GA;
    delete saved.reputation.TX;
    delete saved.reputation.AL;
    delete saved.reputation.UT;
    delete saved.inventory.syrup;
    delete saved.inventory.redrock;
    delete saved.inventory.moonshine;
    delete saved.inventory.sacrament;
    delete saved.costBasis.syrup;
    delete saved.costBasis.redrock;
    delete saved.costBasis.moonshine;
    delete saved.costBasis.sacrament;
    for (const loc of ['ATLANTA', 'SAVANNAH', 'DALLAS', 'HOUSTON', 'AUSTIN', 'HUNTSVILLE', 'MOBILE', 'BIRMINGHAM', 'MONTGOMERY', 'ANNISTON', 'SELMA', 'TALLADEGA', 'TUSKEGEE', 'FAIRFIELD', 'BESSEMER', 'SALT LAKE CITY', 'OGDEN', 'MURRAY', 'LOGAN', 'WEST VALLEY CITY']) delete saved.locationPrices[loc];
    localStorage.setItem(key, JSON.stringify(saved));
    return saved;
  }, SAVE_KEY);

  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 2 / 30');
  await expect(page.locator('#current-location')).toHaveText('FT. LAUDERDALE');
  const restored = await readState(page);
  expect(restored.inventory.ludes).toBe(stripped.inventory.ludes);
  const extra = await page.evaluate(() => ({
    reputation: { ...state.reputation },
    syrup: state.inventory.syrup,
    redrock: state.inventory.redrock,
    moonshine: state.inventory.moonshine,
    sacrament: state.inventory.sacrament,
    atlanta: state.locationPrices.ATLANTA?.weed,
    austin: state.locationPrices.AUSTIN?.peyote,
    huntsville: state.locationPrices.HUNTSVILLE?.speed,
    saltLake: state.locationPrices['SALT LAKE CITY']?.speed,
  }));
  expect(extra.reputation).toEqual({ FL: 0, GA: 0, TX: 0, AL: 0, UT: 0 });
  expect(extra.syrup).toBe(0);
  expect(extra.redrock).toBe(0);
  expect(extra.moonshine).toBe(0);
  expect(extra.sacrament).toBe(0);
  expect(extra.atlanta).toBeGreaterThanOrEqual(200);
  expect(extra.austin).toBeGreaterThanOrEqual(400);
  expect(extra.huntsville).toBeGreaterThanOrEqual(100);
  expect(extra.saltLake).toBeGreaterThanOrEqual(100);
});

test('a version 3 save with the old 9mm Pistol weapon name loads as 9mm Handgun', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(key => {
    saveGame();
    const saved = JSON.parse(localStorage.getItem(key));
    saved.weapon = '9mm Pistol';
    localStorage.setItem(key, JSON.stringify(saved));
  }, SAVE_KEY);

  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#stat-weapon')).toHaveText('9mm Handgun');
  const restored = await readState(page);
  expect(restored.weapon).toBe('9mm Handgun');
  expect(await page.evaluate(() => Math.round(getPoliceFightOdds() * 100))).toBe(55);
});

test('a save with the old Shotgun weapon name loads as 12 Gauge Shotgun', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(key => {
    saveGame();
    const saved = JSON.parse(localStorage.getItem(key));
    saved.weapon = 'Shotgun';
    localStorage.setItem(key, JSON.stringify(saved));
  }, SAVE_KEY);

  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#stat-weapon')).toHaveText('12 Gauge Shotgun');
  const restored = await readState(page);
  expect(restored.weapon).toBe('12 Gauge Shotgun');
  expect(await page.evaluate(() => Math.round(getPoliceFightOdds() * 100))).toBe(75);
});

test('a broken save falls back to a new run, and a finished run clears the save', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
  await page.evaluate(key => localStorage.setItem(key, '{not valid json'), SAVE_KEY);
  await page.reload();
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
  await expect(page.locator('#stat-cash')).toHaveText('$2,000');

  await page.evaluate(() => endGame(true));
  await expect(page.locator('#gameover-modal')).toBeVisible();
  expect(await page.evaluate(key => localStorage.getItem(key), SAVE_KEY)).toBeNull();
  await page.reload();
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
  await expect(page.locator('#gameover-modal')).toBeHidden();
});

test('run history saves each finished run, shows recent runs, and keeps the personal best', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');

  // First run: a police death sets the first personal best.
  await page.evaluate(() => {
    state.day = 3;
    state.location = 'FT. LAUDERDALE';
    state.cash = 500;
    state.bank = 2000;
    state.debt = 6000;
    state.respect = 12;
    endGame(true);
  });
  await expect(page.locator('#gameover-modal')).toBeVisible();
  await expect(page.locator('#end-total')).toHaveText('-$3,500');
  await expect(page.locator('#end-best-label')).toHaveText('PERSONAL BEST (CLASSIC):');
  await expect(page.locator('#end-best')).toHaveText('-$3,500');
  await expect(page.locator('#end-new-best')).toBeVisible();
  await expect(page.locator('#run-history-count')).toHaveText('1 RUN');
  let rows = page.locator('#run-history-list > div');
  await expect(rows).toHaveCount(1);
  await expect(rows.nth(0)).toContainText('-$3,500');
  await expect(rows.nth(0)).toContainText('IN DEBT TO THE MOB');
  await expect(rows.nth(0)).toContainText('Day 3');
  await expect(rows.nth(0)).toContainText('Killed by police');
  await expect(rows.nth(0)).toContainText('THIS RUN');
  const first = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), HISTORY_KEY);
  expect(first).toMatchObject({ version: 2, bestScores: { classic: -3500, hard: null, daily: null, freeplay: null } });
  expect(first.runs).toHaveLength(1);
  expect(first.runs[0]).toMatchObject({ score: -3500, day: 3, respect: 12, result: 'police', location: 'FT. LAUDERDALE' });

  // Play Again keeps history. A higher victory becomes the new best.
  await page.locator('#play-again-btn').click();
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
  await page.evaluate(() => {
    state.day = 31;
    state.cash = 1020032;
    state.bank = 0;
    state.debt = 200000;
    state.respect = 500;
    endGame(false);
  });
  await expect(page.locator('#end-total')).toHaveText('$820,032');
  await expect(page.locator('#end-best')).toHaveText('$820,032');
  await expect(page.locator('#end-new-best')).toBeVisible();
  await expect(page.locator('#run-history-count')).toHaveText('2 RUNS');
  rows = page.locator('#run-history-list > div');
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toContainText('$820,032');
  await expect(rows.nth(0)).toContainText('MAJOR DISTRIBUTOR');
  await expect(rows.nth(0)).toContainText('Day 30');
  await expect(rows.nth(0)).toContainText('Survived 30 days');
  await expect(rows.nth(0)).toContainText('THIS RUN');
  await expect(rows.nth(1)).toContainText('-$3,500');
  await expect(rows.nth(1)).not.toContainText('THIS RUN');

  // A lower faction death keeps the personal best and goes to the top of history.
  await page.locator('#play-again-btn').click();
  await page.evaluate(() => {
    state.day = 4;
    state.cash = 100;
    state.bank = 0;
    state.debt = 0;
    endGame(true, 'faction');
  });
  await expect(page.locator('#end-total')).toHaveText('$100');
  await expect(page.locator('#end-best')).toHaveText('$820,032');
  await expect(page.locator('#end-new-best')).toBeHidden();
  rows = page.locator('#run-history-list > div');
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0)).toContainText('$100');
  await expect(rows.nth(0)).toContainText('Day 4');
  await expect(rows.nth(0)).toContainText('Killed by faction');
  await expect(rows.nth(0)).toContainText('THIS RUN');

  // History survives a reload; one more finished run loads and extends it.
  await page.reload();
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
  await page.evaluate(() => {
    state.day = 2;
    state.cash = 300;
    state.bank = 0;
    state.debt = 0;
    endGame(true);
  });
  await expect(page.locator('#gameover-modal')).toBeVisible();
  await expect(page.locator('#end-best')).toHaveText('$820,032');
  await expect(page.locator('#end-new-best')).toBeHidden();
  await expect(page.locator('#run-history-count')).toHaveText('4 RUNS');
  rows = page.locator('#run-history-list > div');
  await expect(rows).toHaveCount(4);
  await expect(rows.nth(0)).toContainText('$300');
  await expect(rows.nth(3)).toContainText('-$3,500');
});

test('run history keeps the five latest runs and starts clean after bad data', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
  expect(await page.evaluate(key => localStorage.getItem(key), HISTORY_KEY)).toBeNull();

  await page.evaluate(key => localStorage.setItem(key, '{bad json'), HISTORY_KEY);
  await page.evaluate(() => {
    for (let i = 1; i <= 6; i += 1) {
      initGame();
      state.day = i === 6 ? 31 : i;
      state.cash = i * 1000;
      state.bank = 0;
      state.debt = 0;
      endGame(i < 6);
    }
  });
  await expect(page.locator('#gameover-modal')).toBeVisible();
  await expect(page.locator('#end-best')).toHaveText('$6,000');
  await expect(page.locator('#end-new-best')).toBeVisible();
  await expect(page.locator('#run-history-count')).toHaveText('5 RUNS');
  const rows = page.locator('#run-history-list > div');
  await expect(rows).toHaveCount(5);
  const scores = ['$6,000', '$5,000', '$4,000', '$3,000', '$2,000'];
  for (let index = 0; index < scores.length; index += 1) {
    await expect(rows.nth(index)).toContainText(scores[index]);
  }
  await expect(rows.nth(0)).toContainText('Day 30');
  await expect(rows.nth(0)).toContainText('Survived 30 days');
  await expect(rows.nth(4)).toContainText('Day 2');
  const stored = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), HISTORY_KEY);
  expect(stored.version).toBe(2);
  expect(stored.bestScores).toEqual({ classic: 6000, hard: null, daily: null, freeplay: null });
  expect(stored.runs.map(run => run.score)).toEqual([6000, 5000, 4000, 3000, 2000]);
  expect(stored.runs[0].day).toBe(30);
});
