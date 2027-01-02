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

test('a failed save warns the player, does not spam, and warns again after a good save', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
  await expect(page.locator('#game-message-card')).toBeHidden();

  // Make the main save write fail, like a full or blocked browser storage.
  const stored = await page.evaluate(() => {
    const before = localStorage.getItem('drugWarsSave');
    window._realSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'drugWarsSave') throw new DOMException('QuotaExceededError', 'QuotaExceededError');
      return window._realSetItem.call(this, key, value);
    };
    state.cash += 1000;
    saveGame();
    return { before, after: localStorage.getItem('drugWarsSave') };
  });
  expect(stored.after).toBe(stored.before);
  await expect(page.locator('#game-message-card')).toBeVisible();
  await expect(page.locator('#game-message')).toHaveAttribute('data-type', 'danger');
  await expect(page.locator('#game-message-text')).toContainText('SAVE FAILED');

  // A second failed save in the same streak does not show the warning again.
  await page.locator('#game-message-close').click();
  await expect(page.locator('#game-message-card')).toBeHidden();
  await page.evaluate(() => { state.cash += 1000; saveGame(); });
  await expect(page.locator('#game-message-card')).toBeHidden();

  // When storage works again, the save lands and the warning streak resets.
  await page.evaluate(() => {
    Storage.prototype.setItem = window._realSetItem;
    state.cash += 1000;
    saveGame();
    dismissGameMessage();
  });
  await expect(page.locator('#game-message-card')).toBeHidden();

  // A new failure after a good save warns the player again.
  await page.evaluate(() => {
    Storage.prototype.setItem = function (key, value) {
      if (key === 'drugWarsSave') throw new DOMException('QuotaExceededError', 'QuotaExceededError');
      return window._realSetItem.call(this, key, value);
    };
    state.cash += 1000;
    saveGame();
  });
  await expect(page.locator('#game-message-card')).toBeVisible();
  await expect(page.locator('#game-message-text')).toContainText('SAVE FAILED');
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

test('a corrupt main save and a corrupt automatic backup start a fresh run without errors', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');

  await page.evaluate(() => {
    localStorage.setItem('drugWarsSave', '{"version":3,"day":');
    localStorage.setItem('drugWarsSaveBackup', 'not json at all');
  });
  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
  await expect(page.locator('#current-location')).toHaveText('MIAMI');
  expect(await readState(page)).toEqual({ day: 1, location: 'MIAMI', cash: 2000 });
});

test('a save with valid JSON but invalid values falls back to the automatic backup', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');

  const backupCash = await page.evaluate(() => {
    state.cash += 1000;
    saveGame();
    const first = JSON.parse(localStorage.getItem('drugWarsSave')).cash;
    state.cash += 1000;
    saveGame();
    return first;
  });

  await page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem('drugWarsSave'));
    saved.cash = -5;
    localStorage.setItem('drugWarsSave', JSON.stringify(saved));
  });

  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  expect((await readState(page)).cash).toBe(backupCash);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('drugWarsSave')).cash)).toBe(backupCash);
});

test('a corrupt backup or restore point cannot replace the current run', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');

  const before = await page.evaluate(() => {
    state.cash += 1000;
    saveGame();
    state.cash += 1000;
    saveGame();
    localStorage.setItem('drugWarsSaveBackup', '{broken backup');
    localStorage.setItem('drugWarsSaveRestorePoint', '{"version":99}');
    return { day: state.day, location: state.location, cash: state.cash };
  });

  const results = await page.evaluate(() => ({
    backup: restoreAutomaticSaveBackup(),
    restorePoint: restoreSaveRestorePoint(),
  }));
  expect(results).toEqual({ backup: false, restorePoint: false });
  expect(await readState(page)).toEqual(before);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('drugWarsSave')).cash)).toBe(before.cash);
});
