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
}

async function readState(page) {
  return page.evaluate(() => ({
    mode: state.mode,
    day: state.day,
    maxDays: state.maxDays,
    location: state.location,
    cash: state.cash,
    bank: state.bank,
    debt: state.debt,
    health: state.health,
  }));
}

async function travelTo(page, destination) {
  await page.evaluate(() => {
    let remaining = LOCATIONS.length * DRUG_DATA.length + 1;
    Math.random = () => (remaining-- > 0 ? 0.99 : 0.99);
  });
  await page.locator('#nav-travel').click();
  await expect(page.locator('#travel-modal')).toBeVisible();
  await page.locator('#travel-list > div').filter({ hasText: destination }).getByRole('button', { name: 'TRAVEL', exact: true }).click();
  await expect(page.locator('#travel-modal')).toBeHidden();
  await expect(page.locator('#police-modal')).toBeHidden();
}

test('how-to run modes: HARD starts a harder run, raises raid odds, and survives reload and restart', async ({ page }) => {
  await openGame(page, { howToSeen: false });
  const modal = page.locator('#howto-modal');
  await expect(modal).toBeVisible();
  const classicBtn = page.locator('#howto-mode-list [data-mode="classic"]');
  const hardBtn = page.locator('#howto-mode-list [data-mode="hard"]');
  const dailyBtn = page.locator('#howto-mode-list [data-mode="daily"]');
  await expect(page.locator('#howto-mode-list button')).toHaveCount(3);
  await expect(classicBtn).toHaveAttribute('aria-pressed', 'true');
  await expect(hardBtn).toHaveAttribute('aria-pressed', 'false');
  await expect(dailyBtn).toHaveText('DAILY');
  await expect(dailyBtn).toBeEnabled();
  await expect(page.locator('#howto-mode-desc')).toHaveText('The standard 30-day run. Start with $2,000 cash and $5,500 debt.');
  await expect(modal).toContainText('Free Play unlocks after you finish day 30.');

  await hardBtn.click();
  await expect(hardBtn).toHaveAttribute('aria-pressed', 'true');
  await expect(classicBtn).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('#howto-mode-desc')).toHaveText('A harder start: $1,000 cash and $7,500 debt. Cops raid 10% more often.');

  await page.locator('#howto-start-btn').click();
  await expect(modal).toBeHidden();
  expect(await readState(page)).toMatchObject({
    mode: 'hard', day: 1, maxDays: 30, location: 'MIAMI', cash: 1000, debt: 7500, health: 100,
  });
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
  await expect(page.locator('#stat-mode')).toHaveText('HARD MODE — +10% RAID');
  await expect(page.locator('#stat-cash')).toHaveText('$1,000');
  await expect(page.locator('#stat-debt')).toHaveText('$7,500');

  // HARD adds 10% raid chance: MIAMI 40% + 10% = 50%, FT. LAUDERDALE 25% + 10% = 35%.
  const odds = await page.evaluate(() => ({
    danger: getPoliceRaidChance('MIAMI'),
    safe: getPoliceRaidChance('FT. LAUDERDALE'),
  }));
  expect(odds.danger).toBeCloseTo(0.50, 5);
  expect(odds.safe).toBeCloseTo(0.35, 5);

  const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), SAVE_KEY);
  expect(saved).toMatchObject({ version: 3, mode: 'hard', day: 1, maxDays: 30, cash: 1000, debt: 7500 });

  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#stat-mode')).toHaveText('HARD MODE — +10% RAID');
  await expect(page.locator('#ticker-text')).toContainText('Run restored — Day 1 of 30 in MIAMI');
  expect(await readState(page)).toMatchObject({ mode: 'hard', day: 1, cash: 1000, debt: 7500 });

  // The restart button asks first, then starts a new HARD run while the current run is HARD.
  await page.locator('button[aria-label="Restart Game"]').click();
  await expect(page.locator('#restart-confirm-modal')).toBeVisible();
  await page.locator('#restart-confirm-btn').click();
  await expect(page.locator('#restart-confirm-modal')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
  expect(await readState(page)).toMatchObject({ mode: 'hard', day: 1, cash: 1000, debt: 7500 });
});

test('day-30 victory in HARD: records HARD, defaults the next run to HARD, and lets the player pick CLASSIC', async ({ page }) => {
  await openGame(page);
  await page.evaluate(() => {
    initGame('hard');
    state.day = 30;
    state.cash = 50000;
    state.bank = 0;
    state.debt = 1000;
    updateUI();
  });
  await expect(page.locator('#stat-mode')).toHaveText('HARD MODE — +10% RAID');

  await travelTo(page, 'FT. LAUDERDALE');
  await expect(page.locator('#gameover-modal')).toBeVisible();
  await expect(page.locator('#gameover-title')).toHaveText('30 DAYS COMPLETED!');
  await expect(page.locator('#gameover-subtitle')).toHaveText('You survived 30 days on the streets!');
  await expect(page.locator('#end-mode')).toHaveText('HARD');
  await expect(page.locator('#gameover-freeplay-wrap')).toBeVisible();
  await expect(page.locator('#freeplay-btn')).toHaveText('CONTINUE IN FREE PLAY');

  const classicBtn = page.locator('#gameover-mode-list [data-mode="classic"]');
  const hardBtn = page.locator('#gameover-mode-list [data-mode="hard"]');
  await expect(hardBtn).toHaveAttribute('aria-pressed', 'true');
  await expect(classicBtn).toHaveAttribute('aria-pressed', 'false');

  const history = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), HISTORY_KEY);
  expect(history.runs[0]).toMatchObject({ mode: 'hard', day: 30, result: 'survived', score: 48900 });
  await expect(page.locator('#run-history-list > div').first()).toContainText('HARD • Day 30 • Survived 30 days');

  await classicBtn.click();
  await expect(classicBtn).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#gameover-mode-desc')).toHaveText('The standard 30-day run. Start with $2,000 cash and $5,500 debt.');
  await page.locator('#play-again-btn').click();
  await expect(page.locator('#gameover-modal')).toBeHidden();
  expect(await readState(page)).toMatchObject({
    mode: 'classic', day: 1, maxDays: 30, location: 'MIAMI', cash: 2000, debt: 5500,
  });
  await expect(page.locator('#stat-mode')).toHaveText('CLASSIC MODE');
});

test('free play: day-30 victory continues with no day limit, saves, and records a later death', async ({ page }) => {
  await openGame(page);
  await page.evaluate(() => {
    state.day = 30;
    state.cash = 50000;
    state.bank = 0;
    state.debt = 1000;
    updateUI();
  });

  await travelTo(page, 'FT. LAUDERDALE');
  await expect(page.locator('#gameover-modal')).toBeVisible();
  await expect(page.locator('#end-mode')).toHaveText('CLASSIC');
  await expect(page.locator('#gameover-freeplay-wrap')).toBeVisible();
  let history = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), HISTORY_KEY);
  expect(history.runs).toHaveLength(1);
  expect(history.runs[0]).toMatchObject({ mode: 'classic', day: 30, result: 'survived', score: 48900 });

  await page.locator('#freeplay-btn').click();
  await expect(page.locator('#gameover-modal')).toBeHidden();
  expect(await readState(page)).toMatchObject({
    mode: 'freeplay', maxDays: null, day: 31, location: 'FT. LAUDERDALE', cash: 50000, debt: 1100,
  });
  await expect(page.locator('#day-text')).toHaveText('DAY 31 / FREE');
  await expect(page.locator('#stat-mode')).toHaveText('FREE PLAY — NO DAY LIMIT');
  expect(await page.locator('#day-progress-bar').evaluate(el => el.style.width)).toBe('100%');
  await expect(page.locator('#ticker-text')).toContainText('FREE PLAY');

  // Travel past day 30 does not end the run.
  await travelTo(page, 'MIAMI');
  expect(await readState(page)).toMatchObject({ mode: 'freeplay', day: 32, location: 'MIAMI' });
  await expect(page.locator('#gameover-modal')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 32 / FREE');

  // The clinic still works after day 30.
  await page.evaluate(() => { state.health = 40; updateUI(); });
  await page.locator('#clinic-stat-btn').click();
  await expect(page.locator('#clinic-modal')).toBeVisible();
  await expect(page.locator('#clinic-heal-label')).toHaveText('FULL CHECKUP — $1,500 + 1 DAY');
  await expect(page.locator('#clinic-heal-btn')).toBeEnabled();
  await page.locator('#clinic-modal [aria-label="Close Clinic"]').click();
  await expect(page.locator('#clinic-modal')).toBeHidden();

  // Highs show the real day range instead of "run ends first".
  await page.evaluate(() => { state.cash = 100000; updateUI(); });
  await page.locator('#nav-market').click();
  await expect(page.locator('#street-market-modal')).toBeVisible();
  await page.locator('#market-list > div').filter({ hasText: 'COCAINE' }).getByRole('button', { name: 'BUY', exact: true }).click();
  await expect(page.locator('#modal-high-range')).toHaveText('ACTIVE DAYS 32–34 • ENDS ON DAY 35');
  await page.locator('#trade-modal [aria-label="Close Trade Sheet"]').click();
  await page.locator('#street-market-modal [aria-label="Close Street Market"]').click();

  // The free play save keeps version 3 and reloads.
  const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), SAVE_KEY);
  expect(saved).toMatchObject({ version: 3, mode: 'freeplay', maxDays: null, day: 32, location: 'MIAMI' });
  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 32 / FREE');
  await expect(page.locator('#stat-mode')).toHaveText('FREE PLAY — NO DAY LIMIT');
  await expect(page.locator('#ticker-text')).toContainText('Run restored — Free Play, Day 32 in MIAMI');
  expect(await readState(page)).toMatchObject({ mode: 'freeplay', maxDays: null, day: 32, location: 'MIAMI' });

  // The trap house shows free play instead of a countdown.
  await page.locator('#trap-house-btn').click();
  await expect(page.locator('#trap-house-subtitle')).toHaveText('MIAMI • FREE PLAY • DAY 32 / FREE');
  await expect(page.locator('#trap-days-left')).toHaveText('NO LIMIT');
  await expect(page.locator('#trap-day')).toHaveText('32 / FREE');
  await page.locator('#trap-house-modal [aria-label="Close Trap House"]').click();

  // The day-30 victory stays in history until the free play run ends.
  history = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), HISTORY_KEY);
  expect(history.runs).toHaveLength(1);

  // A free play death records the day past 30 and the FREE PLAY mode.
  await page.evaluate(() => {
    state.day = 35;
    state.cash = 1000;
    state.bank = 0;
    state.debt = 0;
    endGame(true);
  });
  await expect(page.locator('#gameover-modal')).toBeVisible();
  await expect(page.locator('#gameover-title')).toHaveText('WASTED');
  await expect(page.locator('#gameover-subtitle')).toHaveText('Officer Hardass got you. Game ended on Day 35');
  await expect(page.locator('#end-mode')).toHaveText('FREE PLAY');
  await expect(page.locator('#gameover-freeplay-wrap')).toBeHidden();
  await expect(page.locator('#gameover-mode-list [data-mode="classic"]')).toHaveAttribute('aria-pressed', 'true');
  history = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), HISTORY_KEY);
  expect(history.runs).toHaveLength(2);
  expect(history.runs[0]).toMatchObject({ mode: 'freeplay', day: 35, result: 'police', score: 1000 });
  expect(history.bestScores).toEqual({ classic: 48900, hard: null, daily: null, freeplay: 1000 });
  const rows = page.locator('#run-history-list > div');
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toContainText('FREE PLAY • Day 35 • Killed by police');
  await expect(rows.nth(1)).toContainText('Day 30');
  await expect(rows.nth(1)).toContainText('Survived 30 days');

  // Play Again after free play starts a fresh CLASSIC run.
  await page.locator('#play-again-btn').click();
  await expect(page.locator('#gameover-modal')).toBeHidden();
  expect(await readState(page)).toMatchObject({
    mode: 'classic', day: 1, maxDays: 30, location: 'MIAMI', cash: 2000, debt: 5500,
  });
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
});

test('free play: debt does not grow, entry keeps prices, and RETIRE ends the run', async ({ page }) => {
  await openGame(page);
  await page.evaluate(() => {
    state.day = 30;
    state.cash = 50000;
    state.bank = 0;
    state.debt = 1000;
    updateUI();
  });

  await travelTo(page, 'FT. LAUDERDALE');
  await expect(page.locator('#gameover-modal')).toBeVisible();
  // The day-30 travel still adds Classic debt interest before the run ends.
  expect(await readState(page)).toMatchObject({ mode: 'classic', day: 31, maxDays: 30, location: 'FT. LAUDERDALE', debt: 1100 });

  // Rig random rolls so a price refresh would change every price if it ran.
  const pricesBefore = await page.evaluate(() => JSON.parse(JSON.stringify(state.locationPrices)));
  await page.evaluate(() => { Math.random = () => 0; });
  await page.locator('#freeplay-btn').click();
  await expect(page.locator('#gameover-modal')).toBeHidden();
  expect(await page.evaluate(() => state.locationPrices)).toEqual(pricesBefore);
  await expect(page.locator('#ticker-text')).toContainText('Your debt stops growing');
  expect(await readState(page)).toMatchObject({ mode: 'freeplay', maxDays: null, day: 31, debt: 1100 });

  // A day in Free Play keeps debt and bank the same.
  await page.evaluate(() => { state.bank = 1000; updateUI(); });
  await travelTo(page, 'MIAMI');
  expect(await readState(page)).toMatchObject({ mode: 'freeplay', day: 32, location: 'MIAMI', debt: 1100, bank: 1000 });
  await expect(page.locator('#ticker-text')).toContainText('Debt does not grow in Free Play.');

  // The clinic preview shows that debt stays the same in Free Play.
  await page.evaluate(() => { state.health = 40; updateUI(); });
  await page.locator('#clinic-stat-btn').click();
  await expect(page.locator('#clinic-modal')).toBeVisible();
  await expect(page.locator('#clinic-debt-after')).toHaveText('$1,100');
  await expect(page.locator('#clinic-note')).toHaveText('One day passes: debt does not grow, bank pays no interest, and any high or come-down advances.');
  await page.locator('#clinic-modal [aria-label="Close Clinic"]').click();
  await expect(page.locator('#clinic-modal')).toBeHidden();

  // RETIRE asks first, then ends the run and records the FREE PLAY score.
  await page.locator('#trap-house-btn').click();
  await expect(page.locator('#trap-retire-wrap')).toBeVisible();
  await page.locator('#retire-btn').click();
  await expect(page.locator('#retire-confirm-modal')).toBeVisible();
  await page.locator('#retire-cancel-btn').click();
  await expect(page.locator('#retire-confirm-modal')).toBeHidden();
  await expect(page.locator('#gameover-modal')).toBeHidden();
  expect(await page.evaluate(() => state.mode)).toBe('freeplay');
  await page.locator('#retire-btn').click();
  await expect(page.locator('#retire-confirm-modal')).toBeVisible();
  await page.locator('#retire-confirm-btn').click();
  await expect(page.locator('#retire-confirm-modal')).toBeHidden();
  await expect(page.locator('#trap-house-modal')).toBeHidden();
  await expect(page.locator('#gameover-modal')).toBeVisible();
  await expect(page.locator('#gameover-title')).toHaveText('RETIRED');
  await expect(page.locator('#gameover-subtitle')).toHaveText('You retired on Day 32. Your final score is locked in.');
  await expect(page.locator('#end-mode')).toHaveText('FREE PLAY');
  await expect(page.locator('#end-total')).toHaveText('$49,900');
  await expect(page.locator('#end-debt')).toHaveText('$1,100');
  await expect(page.locator('#gameover-freeplay-wrap')).toBeHidden();
  expect(await page.evaluate(key => localStorage.getItem(key), SAVE_KEY)).toBeNull();
  const history = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), HISTORY_KEY);
  expect(history.runs).toHaveLength(2);
  expect(history.runs[0]).toMatchObject({ mode: 'freeplay', day: 32, result: 'retired', score: 49900 });
  expect(history.runs[1]).toMatchObject({ mode: 'classic', day: 30, result: 'survived', score: 48900 });
  expect(history.bestScores).toEqual({ classic: 48900, hard: null, daily: null, freeplay: 49900 });
  await expect(page.locator('#run-history-list > div').first()).toContainText('FREE PLAY • Day 32 • Retired');

  // A fresh CLASSIC run does not show the RETIRE button.
  await page.locator('#play-again-btn').click();
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
  await page.locator('#trap-house-btn').click();
  await expect(page.locator('#trap-retire-wrap')).toBeHidden();
});

test('free play: borrowing from Moe and banking it does not grow money', async ({ page }) => {
  await openGame(page);
  await page.evaluate(() => {
    state.day = 30;
    state.cash = 50000;
    state.bank = 0;
    state.debt = 1000;
    updateUI();
  });

  await travelTo(page, 'FT. LAUDERDALE');
  await expect(page.locator('#gameover-modal')).toBeVisible();
  await page.locator('#freeplay-btn').click();
  await expect(page.locator('#gameover-modal')).toBeHidden();

  // Borrow from Moe, then put the borrowed cash in the bank.
  await page.locator('#nav-shark').click();
  await expect(page.locator('#shark-modal')).toBeVisible();
  await page.locator('#shark-modal button').filter({ hasText: 'BORROW $2,000' }).click();
  await page.locator('#shark-modal [aria-label="Close Loan Shark"]').click();
  await expect(page.locator('#shark-modal')).toBeHidden();
  await page.locator('#nav-bank').click();
  await expect(page.locator('#bank-modal')).toBeVisible();
  await expect(page.locator('#bank-subtitle')).toHaveText('Secure your cash • No interest in Free Play');
  await page.locator('#bank-deposit-btn').click();
  await expect(page.locator('#bank-bal-display')).toHaveText('$52,000');
  await page.locator('#bank-modal [aria-label="Close Bank"]').click();
  await expect(page.locator('#bank-modal')).toBeHidden();

  // With empty pockets and no drugs, a day passes but money and debt do not change.
  expect(await readState(page)).toMatchObject({ mode: 'freeplay', cash: 0, bank: 52000, debt: 3100 });
  await travelTo(page, 'MIAMI');
  expect(await readState(page)).toMatchObject({ mode: 'freeplay', cash: 0, bank: 52000, debt: 3100 });

  // Retiring locks in the same score: bank still counts and debt still counts.
  await page.locator('#trap-house-btn').click();
  await page.locator('#retire-btn').click();
  await expect(page.locator('#retire-confirm-modal')).toBeVisible();
  await page.locator('#retire-confirm-btn').click();
  await expect(page.locator('#gameover-modal')).toBeVisible();
  await expect(page.locator('#end-bank')).toHaveText('$52,000');
  await expect(page.locator('#end-debt')).toHaveText('$3,100');
  await expect(page.locator('#end-total')).toHaveText('$48,900');
});

test('saves: an older v3 save without a mode loads as CLASSIC, and an unknown mode starts a new run', async ({ page }) => {
  await openGame(page);
  await travelTo(page, 'FT. LAUDERDALE');
  await expect(page.locator('#day-text')).toHaveText('DAY 2 / 30');

  await page.evaluate(key => {
    const saved = JSON.parse(localStorage.getItem(key));
    delete saved.mode;
    localStorage.setItem(key, JSON.stringify(saved));
  }, SAVE_KEY);
  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 2 / 30');
  await expect(page.locator('#current-location')).toHaveText('FT. LAUDERDALE');
  await expect(page.locator('#stat-mode')).toHaveText('CLASSIC MODE');
  expect(await readState(page)).toMatchObject({ mode: 'classic', day: 2, maxDays: 30 });

  await page.evaluate(key => {
    const saved = JSON.parse(localStorage.getItem(key));
    saved.mode = 'nightmare';
    localStorage.setItem(key, JSON.stringify(saved));
  }, SAVE_KEY);
  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
  await expect(page.locator('#current-location')).toHaveText('MIAMI');
  expect(await readState(page)).toMatchObject({
    mode: 'classic', day: 1, maxDays: 30, location: 'MIAMI', cash: 2000, debt: 5500,
  });
});

test('personal best is kept per run mode and Free Play runs stay out of the 30-day bests', async ({ page }) => {
  await openGame(page);

  // A CLASSIC death sets only the CLASSIC best.
  await page.evaluate(() => {
    initGame('classic');
    state.day = 5;
    state.cash = 5000;
    state.bank = 0;
    state.debt = 0;
    endGame(true);
  });
  await expect(page.locator('#gameover-modal')).toBeVisible();
  await expect(page.locator('#end-best-label')).toHaveText('PERSONAL BEST (CLASSIC):');
  await expect(page.locator('#end-best')).toHaveText('$5,000');
  await expect(page.locator('#end-new-best')).toBeVisible();
  let history = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), HISTORY_KEY);
  expect(history.version).toBe(2);
  expect(history.bestScores).toEqual({ classic: 5000, hard: null, daily: null, freeplay: null });

  // The first HARD run has its own best, unrelated to the CLASSIC best.
  await page.locator('#play-again-btn').click();
  await page.evaluate(() => {
    initGame('hard');
    state.day = 4;
    state.cash = 3000;
    state.bank = 0;
    state.debt = 0;
    endGame(true);
  });
  await expect(page.locator('#end-best-label')).toHaveText('PERSONAL BEST (HARD):');
  await expect(page.locator('#end-best')).toHaveText('$3,000');
  await expect(page.locator('#end-new-best')).toBeVisible();
  history = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), HISTORY_KEY);
  expect(history.bestScores).toEqual({ classic: 5000, hard: 3000, daily: null, freeplay: null });

  // A high FREE PLAY score sets only the FREE PLAY best and leaves both 30-day bests alone.
  await page.locator('#play-again-btn').click();
  await page.evaluate(() => {
    initGame('freeplay');
    state.day = 42;
    state.cash = 90000;
    state.bank = 0;
    state.debt = 0;
    endGame(true);
  });
  await expect(page.locator('#end-best-label')).toHaveText('PERSONAL BEST (FREE PLAY):');
  await expect(page.locator('#end-best')).toHaveText('$90,000');
  await expect(page.locator('#end-new-best')).toBeVisible();
  history = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), HISTORY_KEY);
  expect(history.bestScores).toEqual({ classic: 5000, hard: 3000, daily: null, freeplay: 90000 });

  // A lower CLASSIC run keeps the CLASSIC best, even with the high FREE PLAY score stored.
  await page.locator('#play-again-btn').click();
  await page.evaluate(() => {
    initGame('classic');
    state.day = 2;
    state.cash = 100;
    state.bank = 0;
    state.debt = 0;
    endGame(true);
  });
  await expect(page.locator('#end-best-label')).toHaveText('PERSONAL BEST (CLASSIC):');
  await expect(page.locator('#end-best')).toHaveText('$5,000');
  await expect(page.locator('#end-new-best')).toBeHidden();

  // A higher CLASSIC run replaces the CLASSIC best and nothing else.
  await page.locator('#play-again-btn').click();
  await page.evaluate(() => {
    initGame('classic');
    state.day = 6;
    state.cash = 6000;
    state.bank = 0;
    state.debt = 0;
    endGame(true);
  });
  await expect(page.locator('#end-best')).toHaveText('$6,000');
  await expect(page.locator('#end-new-best')).toBeVisible();
  history = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), HISTORY_KEY);
  expect(history.bestScores).toEqual({ classic: 6000, hard: 3000, daily: null, freeplay: 90000 });

  // The per-mode bests survive a reload.
  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await page.evaluate(() => {
    initGame('hard');
    state.day = 3;
    state.cash = 100;
    state.bank = 0;
    state.debt = 0;
    endGame(true);
  });
  await expect(page.locator('#end-best-label')).toHaveText('PERSONAL BEST (HARD):');
  await expect(page.locator('#end-best')).toHaveText('$3,000');
  await expect(page.locator('#end-new-best')).toBeHidden();
  history = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), HISTORY_KEY);
  expect(history.bestScores).toEqual({ classic: 6000, hard: 3000, daily: null, freeplay: 90000 });
});

test('old run history with one shared best migrates to per-mode bests', async ({ page }) => {
  await openGame(page);
  const seed = (bestScore, runs) => page.evaluate(({ key, best, records }) => {
    localStorage.setItem(key, JSON.stringify({ version: 1, bestScore: best, runs: records }));
  }, { key: HISTORY_KEY, best: bestScore, records: runs });
  const record = (score, mode, day, result) => ({
    score, mode, day, respect: 5, result, location: 'MIAMI', playedAt: 1000 + day,
  });

  // A shared 30-day best from a dropped run moves to CLASSIC and does not touch HARD.
  await seed(7000, [record(4000, 'classic', 10, 'police'), record(3000, 'hard', 30, 'survived')]);
  let history = await page.evaluate(() => loadRunHistory());
  expect(history.bestScores).toEqual({ classic: 7000, hard: 3000, daily: null, freeplay: null });

  // When the shared best equals a Free Play run, it stays out of the 30-day bests.
  await seed(9000, [record(9000, 'freeplay', 35, 'police'), record(4000, 'classic', 10, 'police')]);
  history = await page.evaluate(() => loadRunHistory());
  expect(history.bestScores).toEqual({ classic: 4000, hard: null, daily: null, freeplay: 9000 });

  // A HARD-only player keeps the shared best in HARD.
  await seed(7000, [record(3000, 'hard', 30, 'survived')]);
  history = await page.evaluate(() => loadRunHistory());
  expect(history.bestScores).toEqual({ classic: null, hard: 7000, daily: null, freeplay: null });

  // The migrated best is kept on the end screen, and the next run saves version 2.
  await page.evaluate(() => {
    initGame('hard');
    state.day = 2;
    state.cash = 100;
    state.bank = 0;
    state.debt = 0;
    endGame(true);
  });
  await expect(page.locator('#end-best-label')).toHaveText('PERSONAL BEST (HARD):');
  await expect(page.locator('#end-best')).toHaveText('$7,000');
  await expect(page.locator('#end-new-best')).toBeHidden();
  history = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), HISTORY_KEY);
  expect(history.version).toBe(2);
  expect(history.bestScores).toEqual({ classic: null, hard: 7000, daily: null, freeplay: null });
});
