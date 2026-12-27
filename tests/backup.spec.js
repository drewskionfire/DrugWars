const { test, expect } = require('@playwright/test');

const SAVE_KEY = 'drugWarsSave';
const CAREER_KEY = 'drugWarsCareer';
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
});

test.afterEach(async ({ page }) => {
  expect(page._dialogs, 'unexpected browser dialog').toEqual([]);
  expect(page._errors, 'browser errors').toEqual([]);
});

async function openGame(page, { howToSeen = true, random = 0.99 } = {}) {
  await page.addInitScript(({ seen, roll }) => {
    Math.random = () => roll;
    try {
      sessionStorage.setItem('drugWarsBootSkipped', '1');
      if (seen) localStorage.setItem('drugWarsHowToSeen', '1');
    } catch {}
  }, { seen: howToSeen, roll: random });
  await page.goto('/');
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
}

async function travelTo(page, destination) {
  await page.locator('#nav-travel').click();
  await expect(page.locator('#travel-modal')).toBeVisible();
  await page.locator('#travel-list > div')
    .filter({ hasText: destination })
    .getByRole('button', { name: 'TRAVEL', exact: true })
    .click();
  await expect(page.locator('#travel-modal')).toBeHidden();
}

async function openBackup(page) {
  await page.locator('#trap-house-btn').click();
  await expect(page.locator('#trap-house-modal')).toBeVisible();
  await page.locator('#open-backup-btn').click();
  await expect(page.locator('#backup-modal')).toBeVisible();
  await expect(page.locator('#trap-house-modal')).toBeHidden();
}

async function readRunState(page) {
  return page.evaluate(() => ({
    mode: state.mode,
    day: state.day,
    location: state.location,
    cash: state.cash,
    debt: state.debt,
    bank: state.bank,
    health: state.health,
    maxHealth: state.maxHealth,
    respect: state.respect,
    weapon: state.weapon,
    coatMax: state.coatMax,
    hasArmor: state.hasArmor,
    inventory: { ...state.inventory },
  }));
}

function readStored(page, key) {
  return page.evaluate(storageKey => localStorage.getItem(storageKey), key);
}

test('a backup code restores the run, career stats, and run history in a fresh browser', async ({ page, browserName }) => {
  await openGame(page);

  // Run 1: finish at day 30 so the backup has run history and a badge.
  await page.evaluate(() => { state.day = 30; updateUI(); });
  await travelTo(page, 'KEY LARGO');
  await expect(page.locator('#gameover-modal')).toBeVisible();
  await page.locator('#play-again-btn').click();
  await expect(page.locator('#gameover-modal')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');

  // Run 2: buy 2 WEED in MIAMI, travel to FT. LAUDERDALE, and sell for a profit.
  await page.locator('#nav-market').click();
  await expect(page.locator('#street-market-modal')).toBeVisible();
  await page.locator('#market-list > div').filter({ hasText: 'WEED' }).getByRole('button', { name: 'BUY', exact: true }).click();
  await expect(page.locator('#trade-modal')).toBeVisible();
  await page.locator('#trade-qty').fill('2');
  await page.locator('#modal-action-btn').click();
  await expect(page.locator('#trade-modal')).toBeHidden();
  await page.locator('#street-market-modal [aria-label="Close Street Market"]').click();
  await expect(page.locator('#street-market-modal')).toBeHidden();

  await travelTo(page, 'FT. LAUDERDALE');
  await expect(page.locator('#day-text')).toHaveText('DAY 2 / 30');
  await expect(page.locator('#police-modal')).toBeHidden();
  await page.locator('#nav-market').click();
  await expect(page.locator('#street-market-modal')).toBeVisible();
  await page.locator('#market-list > div').filter({ hasText: 'WEED' }).getByRole('button', { name: 'SELL', exact: true }).click();
  await expect(page.locator('#trade-modal')).toBeVisible();
  await page.locator('#trade-qty').fill('2');
  await page.locator('#modal-action-btn').click();
  await expect(page.locator('#trade-modal')).toBeHidden();
  await page.locator('#street-market-modal [aria-label="Close Street Market"]').click();
  await expect(page.locator('#street-market-modal')).toBeHidden();

  const expectedState = await readRunState(page);
  const expectedCareer = JSON.parse(await readStored(page, CAREER_KEY));
  const expectedHistory = JSON.parse(await readStored(page, HISTORY_KEY));
  expect(expectedCareer.stats.runsPlayed).toBe(1);
  expect(expectedCareer.stats.totalProfit).toBeGreaterThan(0);
  expect(expectedHistory.runs).toHaveLength(1);
  expect(expectedCareer.badges).toEqual({ first_run: true });

  // The trap house backup card shows what the code holds.
  await openBackup(page);
  await expect(page.locator('#backup-summary')).toContainText('Active run: CLASSIC, Day 2 of 30, FT. LAUDERDALE');
  await expect(page.locator('#backup-summary')).toContainText('career stats (1 / 14 badges)');
  await expect(page.locator('#backup-summary')).toContainText('run history (1 run)');
  const code = await page.locator('#backup-code-output').inputValue();
  expect(code.startsWith('DWB1.')).toBe(true);

  // Chromium can check the clipboard directly. WebKit skips this part.
  if (browserName === 'chromium') {
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.locator('#copy-backup-btn').click();
    await expect(page.locator('#copy-backup-btn')).toHaveText('COPIED!');
    await expect(page.locator('#backup-status')).toHaveText('Backup code copied to clipboard.');
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(code);
  }

  // A fresh browser has no save, no career progress, and no run history.
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
  expect(JSON.parse(await readStored(page, CAREER_KEY)).stats).toMatchObject({ runsPlayed: 0, totalProfit: 0 });
  expect(JSON.parse(await readStored(page, CAREER_KEY)).badges).toEqual({});
  expect(await readStored(page, HISTORY_KEY)).toBeNull();

  // Paste the code with line breaks, like a wrapped copy, and import it.
  await openBackup(page);
  await page.locator('#backup-code-input').fill(code.replace(/(.{100})/g, '$1\n'));
  await page.locator('#import-backup-btn').click();
  await expect(page.locator('#backup-modal')).toBeHidden();
  await expect(page.locator('#game-message-text')).toHaveText('Backup restored — Day 2 in FT. LAUDERDALE.');
  await expect(page.locator('#ticker-text')).toContainText('Run restored — Day 2 of 30 in FT. LAUDERDALE');
  expect(await readRunState(page)).toEqual(expectedState);
  expect(JSON.parse(await readStored(page, CAREER_KEY))).toEqual(expectedCareer);
  expect(JSON.parse(await readStored(page, HISTORY_KEY))).toEqual(expectedHistory);

  // The restored run and career data stay after a reload.
  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 2 / 30');
  await expect(page.locator('#current-location')).toHaveText('FT. LAUDERDALE');
  expect(await readRunState(page)).toEqual(expectedState);
  expect(JSON.parse(await readStored(page, CAREER_KEY))).toEqual(expectedCareer);
});

test('bad backup codes are rejected and leave the run and saved data unchanged', async ({ page }) => {
  await openGame(page);
  await travelTo(page, 'FT. LAUDERDALE');
  await expect(page.locator('#day-text')).toHaveText('DAY 2 / 30');
  await openBackup(page);

  const stateBefore = await readRunState(page);
  const saveBefore = await readStored(page, SAVE_KEY);
  const careerBefore = await readStored(page, CAREER_KEY);
  const historyBefore = await readStored(page, HISTORY_KEY);

  // Empty input.
  await page.locator('#import-backup-btn').click();
  await expect(page.locator('#backup-status')).toHaveText('Paste a backup code first.');

  // Plain text and broken base64.
  for (const bad of ['hello world', 'DWB1.', 'DWB1.not-base64!!', 'DWB1.e30=']) {
    await page.locator('#backup-code-input').fill(bad);
    await page.locator('#import-backup-btn').click();
    await expect(page.locator('#backup-status')).toHaveText('That backup code is not valid.');
  }

  // Correctly encoded codes with the wrong app, version, or data.
  const wrongCodes = await page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem('drugWarsSave'));
    const career = JSON.parse(localStorage.getItem('drugWarsCareer'));
    return [
      encodeBackupCode({ app: 'other-app', version: 1, save: null, history: null, career }),
      encodeBackupCode({ app: 'drugwars-backup', version: 2, save: null, history: null, career }),
      encodeBackupCode({ app: 'drugwars-backup', version: 1, save: null, history: null, career: null }),
      encodeBackupCode({ app: 'drugwars-backup', version: 1, save: { ...saved, cash: -5 }, history: null, career: null }),
      encodeBackupCode({ app: 'drugwars-backup', version: 1, save: null, history: { version: 99, runs: [] }, career: null }),
      encodeBackupCode({ app: 'drugwars-backup', version: 1, save: null, history: null, career: { ...career, version: 99 } }),
    ];
  });
  for (const badCode of wrongCodes) {
    await page.locator('#backup-code-input').fill(badCode);
    await page.locator('#import-backup-btn').click();
    await expect(page.locator('#backup-status')).toHaveText('That backup code is not valid.');
  }

  // A completed Daily Challenge run cannot be restored.
  const dailyCode = await page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem('drugWarsSave'));
    recordDailyResult('2026-12-23', {
      score: 100,
      day: 1,
      respect: 0,
      result: 'police',
      location: 'MIAMI',
      playedAt: Date.now(),
    });
    return encodeBackupCode({
      app: 'drugwars-backup',
      version: 1,
      save: { ...saved, mode: 'daily', dailyDate: '2026-12-23', dailyRngState: 12345, maxDays: 30 },
      history: null,
      career: null,
    });
  });
  await page.locator('#backup-code-input').fill(dailyCode);
  await page.locator('#import-backup-btn').click();
  await expect(page.locator('#backup-status')).toHaveText('This backup is a completed Daily Challenge run. It cannot be restored.');

  // Nothing changed: the run, the modal, and every stored key stay as they were.
  await expect(page.locator('#backup-modal')).toBeVisible();
  await expect(page.locator('#day-text')).toHaveText('DAY 2 / 30');
  expect(await readRunState(page)).toEqual(stateBefore);
  expect(await readStored(page, SAVE_KEY)).toBe(saveBefore);
  expect(await readStored(page, CAREER_KEY)).toBe(careerBefore);
  expect(await readStored(page, HISTORY_KEY)).toBe(historyBefore);
});

test('a backup with no active run restores career stats and history and keeps the current run', async ({ page }) => {
  await openGame(page);
  await travelTo(page, 'FT. LAUDERDALE');
  await expect(page.locator('#day-text')).toHaveText('DAY 2 / 30');
  const stateBefore = await readRunState(page);

  const code = await page.evaluate(() => encodeBackupCode({
    app: 'drugwars-backup',
    version: 1,
    exportedAt: Date.now(),
    save: null,
    history: {
      version: 2,
      bestScores: { classic: 15000, hard: null, daily: null, freeplay: null },
      runs: [{ score: 15000, mode: 'classic', day: 30, respect: 60, result: 'survived', location: 'MIAMI', playedAt: 1766400000000 }],
    },
    career: {
      version: 1,
      stats: { runsPlayed: 3, totalProfit: 42000, bestSale: 26000, biggestFine: 5200, citiesVisited: ['MIAMI', 'DALLAS'] },
      badges: { first_run: true, corner_boss: true, big_payday: true, deep_pockets: true },
    },
  }));

  await openBackup(page);
  await page.locator('#backup-code-input').fill(code);
  await page.locator('#import-backup-btn').click();

  // The modal stays open and reports the result.
  await expect(page.locator('#backup-modal')).toBeVisible();
  await expect(page.locator('#backup-status')).toHaveText('Backup restored: career stats and run history. This backup had no active run.');
  await expect(page.locator('#backup-summary')).toContainText('Active run: CLASSIC, Day 2 of 30, FT. LAUDERDALE');
  await expect(page.locator('#backup-summary')).toContainText('career stats (4 / 14 badges)');
  await expect(page.locator('#backup-summary')).toContainText('run history (1 run)');
  await expect(page.locator('#backup-code-input')).toHaveValue('');

  // The current run is untouched.
  expect(await readRunState(page)).toEqual(stateBefore);

  // Career and history match the backup.
  expect(JSON.parse(await readStored(page, CAREER_KEY))).toEqual({
    version: 1,
    stats: { runsPlayed: 3, totalProfit: 42000, bestSale: 26000, biggestFine: 5200, citiesVisited: ['MIAMI', 'DALLAS'] },
    badges: { first_run: true, corner_boss: true, big_payday: true, deep_pockets: true },
  });
  expect(JSON.parse(await readStored(page, HISTORY_KEY))).toEqual({
    version: 2,
    bestScores: { classic: 15000, hard: null, daily: null, freeplay: null },
    runs: [{ score: 15000, mode: 'classic', day: 30, respect: 60, result: 'survived', location: 'MIAMI', playedAt: 1766400000000 }],
  });

  // Closing the backup modal returns to the Trap House with the new career totals.
  await page.locator('#backup-modal [aria-label="Close Backup"]').click();
  await expect(page.locator('#backup-modal')).toBeHidden();
  await expect(page.locator('#trap-house-modal')).toBeVisible();
  await expect(page.locator('#trap-career-badges')).toHaveText('4 / 14 BADGES');
  await expect(page.locator('#trap-career-summary')).toHaveText('Runs: 3 • Total profit: $42,000 • Cities: 2 / 25');
  await page.locator('#trap-house-modal [aria-label="Close Trap House"]').click();
  await expect(page.locator('#trap-house-modal')).toBeHidden();

  // The current run and the imported career and history stay after a reload.
  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 2 / 30');
  await expect(page.locator('#current-location')).toHaveText('FT. LAUDERDALE');
  const afterReload = await page.evaluate(() => ({
    history: loadRunHistory(),
    career: loadCareerData().stats,
  }));
  expect(afterReload.history.bestScores.classic).toBe(15000);
  expect(afterReload.history.runs).toHaveLength(1);
  expect(afterReload.career).toMatchObject({ runsPlayed: 3, totalProfit: 42000 });
});

test('the custom save generator makes a valid code and importing it restores the chosen values', async ({ page }) => {
  await openGame(page);
  await openBackup(page);

  await page.locator('#custom-save-mode').selectOption('hard');
  await page.locator('#custom-save-city').selectOption('DALLAS');
  await page.locator('#custom-save-day').fill('5');
  await page.locator('#custom-save-cash').fill('50000');
  await page.locator('#custom-save-weapon').selectOption('9mm Handgun');
  await page.locator('#generate-custom-backup-btn').click();

  await expect(page.locator('#backup-status')).toHaveText('Custom backup code generated.');
  const code = await page.locator('#custom-backup-code-output').inputValue();
  expect(code).toMatch(/^DWB1\./);

  // The code holds only the save, and the save passes the game's own validation.
  const decoded = await page.evaluate(decodedCode => decodeBackupCode(decodedCode), code);
  expect(decoded).not.toBeNull();
  expect(decoded.error).toBeUndefined();
  expect(Object.keys(decoded).sort()).toEqual(['career', 'history', 'save']);
  expect(decoded.history).toBeNull();
  expect(decoded.career).toBeNull();
  expect(decoded.save).toMatchObject({
    mode: 'hard',
    day: 5,
    maxDays: 30,
    location: 'DALLAS',
    cash: 50000,
    weapon: '9mm Handgun',
    health: 100,
    maxHealth: 100,
    hasArmor: false,
    coal: false,
  });

  // Importing the code replaces the current run with the chosen values.
  await page.locator('#backup-code-input').fill(code);
  await page.locator('#import-backup-btn').click();
  await expect(page.locator('#backup-modal')).toBeHidden();
  await expect(page.locator('#game-message-text')).toHaveText('Backup restored — Day 5 in DALLAS.');
  await expect(page.locator('#day-text')).toHaveText('DAY 5 / 30');
  await expect(page.locator('#current-location')).toHaveText('DALLAS');
  const restored = await page.evaluate(() => ({
    mode: state.mode,
    day: state.day,
    location: state.location,
    cash: state.cash,
    weapon: state.weapon,
  }));
  expect(restored).toEqual({ mode: 'hard', day: 5, location: 'DALLAS', cash: 50000, weapon: '9mm Handgun' });
});

test('backup lives in the Trap House only, is described in How to Play, and keeps career data out of the v3 save', async ({ page }) => {
  await openGame(page);

  // How to Play lists the backup section.
  await page.locator('button[aria-label="How to Play"]').click();
  await expect(page.locator('#howto-modal')).toBeVisible();
  await expect(page.locator('#howto-scroll')).toContainText('Open Trap House and tap BACKUP & RESTORE to copy a backup code.');
  await expect(page.locator('#howto-scroll')).toContainText('Import replaces the run, career stats, and run history in that browser.');
  await expect(page.locator('#howto-scroll')).toContainText('Backup codes do not include Daily Challenge results.');
  await page.locator('#howto-start-btn').click();
  await expect(page.locator('#howto-modal')).toBeHidden();

  // The Trap House backup card opens the backup modal.
  await openBackup(page);
  await expect(page.locator('#backup-title')).toHaveText('SAVE BACKUP');
  await expect(page.locator('#copy-backup-btn')).toHaveText('COPY CODE');
  await expect(page.locator('#import-backup-btn')).toHaveText('IMPORT SAVE');
  await expect(page.locator('#backup-code-output')).toHaveValue(/^DWB1\./);
  await expect(page.locator('#backup-summary')).toContainText('Active run: CLASSIC, Day 1 of 30, MIAMI');
  await expect(page.locator('#backup-summary')).toContainText('career stats (0 / 14 badges)');
  await expect(page.locator('#backup-summary')).toContainText('run history (0 runs)');

  // The code holds the run, history, and career, and nothing else.
  const decoded = await page.evaluate(() => decodeBackupCode(document.getElementById('backup-code-output').value));
  expect(Object.keys(decoded).sort()).toEqual(['career', 'history', 'save']);
  expect(decoded.save.version).toBe(3);
  expect(decoded.save.day).toBe(1);
  expect(decoded.history).toEqual({ bestScores: { classic: null, hard: null, daily: null, freeplay: null }, runs: [] });
  expect(decoded.career).toEqual({
    version: 1,
    stats: { runsPlayed: 0, totalProfit: 0, bestSale: 0, biggestFine: 0, citiesVisited: ['MIAMI'] },
    badges: {},
  });
  await expect(page.locator('#backup-code-input')).toHaveValue('');

  // Closing the backup modal returns to the Trap House.
  await page.locator('#backup-modal [aria-label="Close Backup"]').click();
  await expect(page.locator('#backup-modal')).toBeHidden();
  await expect(page.locator('#trap-house-modal')).toBeVisible();
  await page.locator('#trap-house-modal [aria-label="Close Trap House"]').click();
  await expect(page.locator('#trap-house-modal')).toBeHidden();

  // The v3 run save stays clean, and no backup key is stored.
  const saved = JSON.parse(await readStored(page, SAVE_KEY));
  expect(saved.version).toBe(3);
  expect(saved.career).toBeUndefined();
  expect(saved.history).toBeUndefined();
  expect(saved.backup).toBeUndefined();
  // The automatic save backup is the one allowed backup key in this browser.
  expect(await page.evaluate(() => Object.keys(localStorage).filter(key => /backup/i.test(key) && key !== 'drugWarsSaveBackup'))).toEqual([]);
});
