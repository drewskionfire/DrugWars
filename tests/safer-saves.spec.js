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
  return page.evaluate(() => ({ day: state.day, location: state.location, cash: state.cash }));
}

test('an automatic backup keeps the previous save and can restore it', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');

  await page.locator('#nav-market').click();
  await expect(page.locator('#street-market-modal')).toBeVisible();
  await page.locator('#street-market-modal [aria-label="Close Street Market"]').click();

  const before = await readState(page);
  await page.evaluate(() => { state.cash += 1000; saveGame(); });

  const changed = await readState(page);
  expect(changed.cash).toBe(before.cash + 1000);

  const restored = await page.evaluate(() => restoreAutomaticSaveBackup());
  expect(restored).toBe(true);
  expect(await readState(page)).toEqual(before);
});

test('a corrupt main save at boot loads the automatic backup and keeps it', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');

  // Save twice so the automatic backup holds the first save and the main save
  // holds the second.
  const backupCash = await page.evaluate(() => {
    state.cash += 1000;
    saveGame();
    const first = JSON.parse(localStorage.getItem('drugWarsSave')).cash;
    state.cash += 1000;
    saveGame();
    return first;
  });
  expect((await readState(page)).cash).toBe(backupCash + 1000);

  const backupRaw = await page.evaluate(() => {
    const raw = localStorage.getItem('drugWarsSaveBackup');
    localStorage.setItem('drugWarsSave', '{not a save');
    return raw;
  });

  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  expect((await readState(page)).cash).toBe(backupCash);
  const stored = await page.evaluate(() => ({
    backup: localStorage.getItem('drugWarsSaveBackup'),
    main: JSON.parse(localStorage.getItem('drugWarsSave')).cash,
  }));
  expect(stored.backup).toBe(backupRaw);
  expect(stored.main).toBe(backupCash);
});

test('an unreadable save is not copied into the automatic backup', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');

  const result = await page.evaluate(() => {
    state.cash += 1000;
    saveGame();
    state.cash += 1000;
    saveGame();
    const backup = localStorage.getItem('drugWarsSaveBackup');
    localStorage.setItem('drugWarsSave', '{not a save');
    state.cash += 1000;
    saveGame();
    return {
      backup,
      backupCash: JSON.parse(backup).cash,
      mainCash: JSON.parse(localStorage.getItem('drugWarsSave')).cash,
      backupAfter: localStorage.getItem('drugWarsSaveBackup'),
    };
  });
  expect(result.backupAfter).toBe(result.backup);
  expect(result.mainCash).toBe(result.backupCash + 2000);
});

test('a restore point keeps an older save format and can restore it', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');

  // Make the stored save look like an older format.
  await page.evaluate(key => {
    const saved = JSON.parse(localStorage.getItem(key));
    saved.version = 2;
    localStorage.setItem(key, JSON.stringify(saved));
  }, SAVE_KEY);

  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  const before = await readState(page);

  await page.evaluate(() => { state.cash += 1000; saveGame(); });
  const changed = await readState(page);
  expect(changed.cash).toBe(before.cash + 1000);

  const restored = await page.evaluate(() => restoreSaveRestorePoint());
  expect(restored).toBe(true);
  expect(await readState(page)).toEqual(before);
});