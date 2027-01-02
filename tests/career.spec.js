const { test, expect } = require('@playwright/test');

const CAREER_KEY = 'drugWarsCareer';
const SAVE_KEY = 'drugWarsSave';

function money(amount) {
  const value = Math.round(amount);
  return `${value < 0 ? '-' : ''}$${Math.abs(value).toLocaleString('en-US')}`;
}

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

async function readCareer(page) {
  return page.evaluate(key => JSON.parse(localStorage.getItem(key)), CAREER_KEY);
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

async function travelTo(page, destination) {
  await page.locator('#nav-travel').click();
  await expect(page.locator('#travel-modal')).toBeVisible();
  await page.locator('#travel-list > div')
    .filter({ hasText: destination })
    .getByRole('button', { name: 'TRAVEL', exact: true })
    .click();
  await expect(page.locator('#travel-modal')).toBeHidden();
  await finishPostcardIfShown(page);
}

async function openCareer(page) {
  await page.locator('#trap-house-btn').click();
  await expect(page.locator('#trap-house-modal')).toBeVisible();
  await page.locator('#open-career-btn').click();
  await expect(page.locator('#career-modal')).toBeVisible();
  await expect(page.locator('#trap-house-modal')).toBeHidden();
}

test('career stats track profit, best sale, fines, and cities, and persist across reload', async ({ page }) => {
  await openGame(page);
  expect(await readCareer(page)).toEqual({
    version: 1,
    stats: { runsPlayed: 0, totalProfit: 0, bestSale: 0, biggestFine: 0, citiesVisited: ['MIAMI'] },
    badges: {},
  });

  // Buy 2 WEED in MIAMI.
  await page.locator('#nav-market').click();
  await expect(page.locator('#street-market-modal')).toBeVisible();
  await page.locator('#market-list > div').filter({ hasText: 'WEED' }).getByRole('button', { name: 'BUY', exact: true }).click();
  await expect(page.locator('#trade-modal')).toBeVisible();
  await page.locator('#trade-qty').fill('2');
  await page.locator('#modal-action-btn').click();
  await expect(page.locator('#trade-modal')).toBeHidden();
  await page.locator('#street-market-modal [aria-label="Close Street Market"]').click();
  await expect(page.locator('#street-market-modal')).toBeHidden();

  // Travel to FT. LAUDERDALE and sell both units for a profit.
  await travelTo(page, 'FT. LAUDERDALE');
  await expect(page.locator('#day-text')).toHaveText('DAY 2 / 30');
  await expect(page.locator('#police-modal')).toBeHidden();
  await page.locator('#nav-market').click();
  await expect(page.locator('#street-market-modal')).toBeVisible();
  await page.locator('#market-list > div').filter({ hasText: 'WEED' }).getByRole('button', { name: 'SELL', exact: true }).click();
  await expect(page.locator('#trade-modal')).toBeVisible();
  const beforeSale = await page.evaluate(() => ({ cash: state.cash, basis: state.costBasis.weed }));
  await page.locator('#trade-qty').fill('2');
  await page.locator('#modal-action-btn').click();
  await expect(page.locator('#trade-modal')).toBeHidden();
  const afterSale = await page.evaluate(() => ({ cash: state.cash }));
  const expectedProfit = afterSale.cash - beforeSale.cash - beforeSale.basis;
  expect(expectedProfit).toBeGreaterThan(0);
  await page.locator('#street-market-modal [aria-label="Close Street Market"]').click();

  let career = await readCareer(page);
  expect(career.stats).toEqual({
    runsPlayed: 0,
    totalProfit: expectedProfit,
    bestSale: expectedProfit,
    biggestFine: 0,
    citiesVisited: ['MIAMI', 'FT. LAUDERDALE'],
  });
  expect(career.badges).toEqual({});

  // Take a big police fine in a dangerous city: 60% of $9,000 = $5,400.
  await page.evaluate(() => {
    state.cash = 9000;
    state.health = 100;
    state.inventory.cocaine = 1;
    state.costBasis.cocaine = 0;
    updateUI();
    Math.random = () => 0;
  });
  await travelTo(page, 'WEST PALM BEACH');
  await expect(page.locator('#police-modal')).toBeVisible();
  await page.evaluate(() => { Math.random = () => 0.999; });
  await page.locator('#police-modal button').filter({ hasText: 'TRY TO RUN' }).click();
  await expect(page.locator('#game-message-text')).toHaveText('Caught! Officer Hardass roughs you up for 44 damage and seizes $5,400 in cash!');
  await expect(page.locator('#police-modal')).toBeHidden();

  career = await readCareer(page);
  expect(career.stats).toEqual({
    runsPlayed: 0,
    totalProfit: expectedProfit,
    bestSale: expectedProfit,
    biggestFine: 5400,
    citiesVisited: ['MIAMI', 'FT. LAUDERDALE', 'WEST PALM BEACH'],
  });
  expect(career.badges).toEqual({ deep_pockets: true });

  // The Trap House career card opens the Career & Badges panel.
  await page.locator('#trap-house-btn').click();
  await expect(page.locator('#trap-house-modal')).toBeVisible();
  await expect(page.locator('#trap-career-badges')).toHaveText('1 / 14 BADGES');
  await expect(page.locator('#trap-career-summary')).toHaveText(`Runs: 0 • Total profit: ${money(expectedProfit)} • Cities: 3 / 30`);
  await page.locator('#open-career-btn').click();
  await expect(page.locator('#career-modal')).toBeVisible();
  await expect(page.locator('#trap-house-modal')).toBeHidden();
  await expect(page.locator('#career-runs')).toHaveText('0');
  await expect(page.locator('#career-profit')).toHaveText(money(expectedProfit));
  await expect(page.locator('#career-best-sale')).toHaveText(money(expectedProfit));
  await expect(page.locator('#career-biggest-fine')).toHaveText('$5,400');
  await expect(page.locator('#career-cities')).toHaveText('3 / 30');
  await expect(page.locator('#career-badge-count')).toHaveText('1 / 14');
  await expect(page.locator('#career-badge-list > div')).toHaveCount(14);
  await expect(page.locator('#career-badge-list [data-badge="deep_pockets"]')).toContainText('UNLOCKED');
  await expect(page.locator('#career-badge-list [data-badge="first_run"]')).toContainText('LOCKED');
  await page.locator('#career-modal [aria-label="Close Career"]').click();
  await expect(page.locator('#career-modal')).toBeHidden();
  await expect(page.locator('#trap-house-modal')).toBeVisible();
  await page.locator('#trap-house-modal [aria-label="Close Trap House"]').click();
  await expect(page.locator('#trap-house-modal')).toBeHidden();

  // Career stats and badges stay after a reload.
  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await openCareer(page);
  await expect(page.locator('#career-profit')).toHaveText(money(expectedProfit));
  await expect(page.locator('#career-biggest-fine')).toHaveText('$5,400');
  await expect(page.locator('#career-cities')).toHaveText('3 / 30');
  await expect(page.locator('#career-badge-list [data-badge="deep_pockets"]')).toContainText('UNLOCKED');
});

test('finishing runs updates runs played, unlocks run badges, and shows career on game over', async ({ page }) => {
  await openGame(page);

  // Run 1: survive to day 30 with debt still unpaid.
  await page.evaluate(() => { state.day = 30; updateUI(); });
  await travelTo(page, 'KEY LARGO');
  await expect(page.locator('#gameover-modal')).toBeVisible();
  await expect(page.locator('#gameover-title')).toHaveText('30 DAYS COMPLETED!');
  let career = await readCareer(page);
  expect(career.stats.runsPlayed).toBe(1);
  expect(career.badges).toEqual({ first_run: true });
  await expect(page.locator('#gameover-career-line')).toContainText('Runs: 1');
  await expect(page.locator('#gameover-career-badges')).toHaveText('1 / 14 BADGES');
  await expect(page.locator('#gameover-badge-list [data-badge="first_run"]')).toHaveText('FIRST NIGHT OUT');

  // Run 2: finish with $0 debt and a score of $20,000.
  await page.locator('#play-again-btn').click();
  await expect(page.locator('#gameover-modal')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
  await page.evaluate(() => {
    state.day = 30;
    state.cash = 20000;
    state.bank = 0;
    state.debt = 0;
    updateUI();
  });
  await travelTo(page, 'KEY LARGO');
  await expect(page.locator('#gameover-modal')).toBeVisible();
  career = await readCareer(page);
  expect(career.stats.runsPlayed).toBe(2);
  expect(career.badges).toEqual({ first_run: true, debt_free: true, corner_boss: true });
  await expect(page.locator('#gameover-career-badges')).toHaveText('3 / 14 BADGES');
  await expect(page.locator('#gameover-badge-list [data-badge="debt_free"]')).toHaveText('DEBT FREE');
  await expect(page.locator('#gameover-badge-list [data-badge="corner_boss"]')).toHaveText('CORNER BOSS');

  // Run 3: survive Hard mode.
  await page.locator('#gameover-mode-list [data-mode="hard"]').click();
  await page.locator('#play-again-btn').click();
  await expect(page.locator('#stat-mode')).toHaveText('HARD MODE — +10% RAID');
  await page.evaluate(() => {
    state.day = 30;
    state.cash = 0;
    state.bank = 0;
    state.debt = 0;
    updateUI();
  });
  await travelTo(page, 'KEY LARGO');
  await expect(page.locator('#gameover-modal')).toBeVisible();
  career = await readCareer(page);
  expect(career.stats.runsPlayed).toBe(3);
  expect(career.badges).toEqual({ first_run: true, debt_free: true, corner_boss: true, hard_survivor: true });
  await expect(page.locator('#gameover-career-badges')).toHaveText('4 / 14 BADGES');
  await expect(page.locator('#gameover-badge-list [data-badge="hard_survivor"]')).toHaveText('HARD MILES');

  // Run 4: finish with a score of $1,000,000 or more.
  await page.locator('#gameover-mode-list [data-mode="classic"]').click();
  await page.locator('#play-again-btn').click();
  await page.evaluate(() => {
    state.day = 30;
    state.cash = 1200000;
    state.bank = 0;
    state.debt = 0;
    updateUI();
  });
  await travelTo(page, 'KEY LARGO');
  await expect(page.locator('#gameover-modal')).toBeVisible();
  career = await readCareer(page);
  expect(career.stats.runsPlayed).toBe(4);
  expect(career.badges.millionaire).toBe(true);
  await expect(page.locator('#gameover-badge-list [data-badge="millionaire"]')).toHaveText('MILLIONAIRE');
});

test('faction, respect, job, and fight badges unlock and save', async ({ page }) => {
  await openGame(page);

  // KINGPIN badge at 600 respect.
  await page.evaluate(() => {
    state.respect = 590;
    addRespect(10);
    updateUI();
  });
  let career = await readCareer(page);
  expect(career.badges).toEqual({ kingpin: true });

  // Pay tribute in each state until all 5 factions are Friendly.
  await page.evaluate(() => { state.cash = 16000; updateUI(); });
  for (const city of ['MIAMI', 'ATLANTA', 'DALLAS', 'HUNTSVILLE', 'SALT LAKE CITY']) {
    if (city !== 'MIAMI') await travelTo(page, city);
    await page.locator('#faction-panel-btn').click();
    await expect(page.locator('#faction-modal')).toBeVisible();
    await page.locator('#faction-tribute-btn').click();
    await page.locator('#faction-tribute-btn').click();
    await expect(page.locator('#faction-modal-status')).toHaveText('Friendly');
    await page.locator('#faction-modal [aria-label="Close Faction"]').click();
    await expect(page.locator('#faction-modal')).toBeHidden();
  }
  career = await readCareer(page);
  expect(career.badges).toEqual({ kingpin: true, three_friends: true });

  // Complete a street job by paying Moe.
  await page.evaluate(() => {
    state.debt = 5000;
    state.cash = 5000;
    state.job = buildJob(0, { deadlineDay: 12, amount: 1000, progress: 0 });
    updateUI();
  });
  await page.locator('#stat-debt').click();
  await expect(page.locator('#shark-modal')).toBeVisible();
  await page.locator('#pay-shark-btn').click();
  await expect(page.locator('#game-message-text')).toHaveText("Job complete: MOE'S FIRST CALL! +$400 and +8 respect.");
  await page.locator('#shark-modal [aria-label="Close Loan Shark"]').click();
  await expect(page.locator('#shark-modal')).toBeHidden();
  career = await readCareer(page);
  expect(career.badges).toEqual({ kingpin: true, three_friends: true, job_runner: true });

  // Win a faction ambush fight.
  await page.evaluate(() => {
    state.location = 'MIAMI';
    state.reputation.FL = -30;
    state.health = 100;
    updateUI();
    triggerFactionAttack();
  });
  await expect(page.locator('#faction-attack-modal')).toBeVisible();
  await page.evaluate(() => { Math.random = () => 0; });
  await page.locator('#faction-fight-btn').click();
  await expect(page.locator('#faction-attack-modal')).toBeHidden();
  career = await readCareer(page);
  expect(career.badges).toEqual({ kingpin: true, three_friends: true, job_runner: true, faction_breaker: true });

  await openCareer(page);
  await expect(page.locator('#career-badge-count')).toHaveText('4 / 14');
  for (const id of ['kingpin', 'three_friends', 'job_runner', 'faction_breaker']) {
    await expect(page.locator(`#career-badge-list [data-badge="${id}"]`)).toContainText('UNLOCKED');
  }
});

test('career data stays out of the v3 run save and bad career data starts clean', async ({ page }) => {
  await page.addInitScript(() => {
    try { localStorage.setItem('drugWarsCareer', '{bad json'); } catch {}
  });
  await openGame(page);

  expect(await readCareer(page)).toEqual({
    version: 1,
    stats: { runsPlayed: 0, totalProfit: 0, bestSale: 0, biggestFine: 0, citiesVisited: ['MIAMI'] },
    badges: {},
  });
  const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), SAVE_KEY);
  expect(saved.version).toBe(3);
  expect(saved.career).toBeUndefined();
  expect(saved.stats).toBeUndefined();

  // How to Play lists the career section.
  await page.locator('#help-btn').click();
  await expect(page.locator('#howto-modal')).toBeVisible();
  await expect(page.locator('#howto-scroll')).toContainText('The game keeps lifetime stats in this browser');
  await expect(page.locator('#howto-scroll')).toContainText('Earn up to 14 badges');
  await page.locator('#howto-start-btn').click();
  await expect(page.locator('#howto-modal')).toBeHidden();

  // The Career panel starts clean with all 14 badges locked.
  await openCareer(page);
  await expect(page.locator('#career-runs')).toHaveText('0');
  await expect(page.locator('#career-profit')).toHaveText('$0');
  await expect(page.locator('#career-cities')).toHaveText('1 / 30');
  await expect(page.locator('#career-badge-count')).toHaveText('0 / 14');
  await expect(page.locator('#career-badge-list > div')).toHaveCount(14);
  await expect(page.locator('#career-badge-list')).toContainText('LOCKED');
});

test('career backup code saves and restores career progress without changing the run or history', async ({ page }) => {
  await openGame(page);
  await travelTo(page, 'FT. LAUDERDALE');
  await expect(page.locator('#day-text')).toHaveText('DAY 2 / 30');

  // Give the career some progress.
  await page.evaluate(() => {
    recordCareerCity('DALLAS');
    recordCareerSale(1000);
    unlockCareerBadge('first_run');
  });
  const runBefore = await page.evaluate(() => ({ day: state.day, location: state.location, cash: state.cash }));
  const saveBefore = await page.evaluate(() => localStorage.getItem('drugWarsSave'));
  const historyBefore = await page.evaluate(() => localStorage.getItem('drugWarsRunHistory'));
  expect(historyBefore).toBeNull();

  await openCareer(page);
  await expect(page.locator('#career-backup-summary')).toHaveText('Career only: 0 runs played • 1 / 14 badges. Import keeps your run and run history.');
  const code = await page.locator('#career-backup-code-output').inputValue();
  expect(code.startsWith('DWB1.')).toBe(true);
  const decoded = await page.evaluate(c => decodeBackupCode(c), code);
  expect(decoded.save).toBeNull();
  expect(decoded.history).toBeNull();
  expect(decoded.career.stats.bestSale).toBe(1000);
  expect(decoded.career.badges).toEqual({ first_run: true });

  // Lose the career data, then restore it from the career code.
  await page.evaluate(() => localStorage.removeItem('drugWarsCareer'));
  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 2 / 30');
  await expect(page.locator('#current-location')).toHaveText('FT. LAUDERDALE');
  await openCareer(page);
  await expect(page.locator('#career-runs')).toHaveText('0');
  await expect(page.locator('#career-badge-count')).toHaveText('0 / 14');
  await page.locator('#career-backup-code-input').fill(code);
  await page.locator('#import-career-backup-btn').click();
  await expect(page.locator('#career-backup-status')).toHaveText('Career progress restored: 0 runs played, 1 / 14 badges.');
  await expect(page.locator('#career-best-sale')).toHaveText(money(1000));
  await expect(page.locator('#career-cities')).toHaveText('3 / 30');
  await expect(page.locator('#career-badge-count')).toHaveText('1 / 14');
  await expect(page.locator('#career-badge-list [data-badge="first_run"]')).toContainText('UNLOCKED');
  await expect(page.locator('#career-backup-code-input')).toHaveValue('');

  // The run and run history stay unchanged.
  expect(await page.evaluate(() => ({ day: state.day, location: state.location, cash: state.cash }))).toEqual(runBefore);
  expect(await page.evaluate(() => localStorage.getItem('drugWarsSave'))).toBe(saveBefore);
  expect(await page.evaluate(() => localStorage.getItem('drugWarsRunHistory'))).toBeNull();

  // Bad codes and full backup codes are rejected and leave the career data alone.
  const careerBefore = await readCareer(page);
  await page.locator('#import-career-backup-btn').click();
  await expect(page.locator('#career-backup-status')).toHaveText('Paste a career backup code first.');
  await page.locator('#career-backup-code-input').fill('DWB1.not-base64!!');
  await page.locator('#import-career-backup-btn').click();
  await expect(page.locator('#career-backup-status')).toHaveText('That backup code is not valid.');
  const fullCode = await page.evaluate(() => encodeBackupCode({
    app: 'drugwars-backup',
    version: 1,
    save: JSON.parse(localStorage.getItem('drugWarsSave')),
    history: null,
    career: {
      version: 1,
      stats: { runsPlayed: 7, totalProfit: 99000, bestSale: 50000, biggestFine: 6000, citiesVisited: ['MIAMI'] },
      badges: { first_run: true, corner_boss: true },
    },
  }));
  await page.locator('#career-backup-code-input').fill(fullCode);
  await page.locator('#import-career-backup-btn').click();
  await expect(page.locator('#career-backup-status')).toHaveText('That is a full backup code. Use SAVE BACKUP to restore it.');
  expect(await readCareer(page)).toEqual(careerBefore);
});
