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

test('restart starts a fresh run and replaces the old save', async ({ page }) => {
  await page.goto('/');
  await buyLudes(page);
  await travelTo(page, 'FT. LAUDERDALE');
  await expect(page.locator('#day-text')).toHaveText('DAY 2 / 30');

  await page.locator('button[aria-label="Restart Game"]').click();
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
  await expect(page.locator('#current-location')).toHaveText('MIAMI');
  await expect(page.locator('#stat-cash')).toHaveText('$2,000');
  await expect(page.locator('#stat-coat')).toHaveText('0 / 100');

  await page.reload();
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
  await expect(page.locator('#current-location')).toHaveText('MIAMI');
  await expect(page.locator('#stat-cash')).toHaveText('$2,000');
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
