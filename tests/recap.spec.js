const { test, expect } = require('@playwright/test');

async function openGame(page) {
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
}

test('recap: classic victory shows the run recap and copies the recap line', async ({ browser }) => {
  const context = await browser.newContext({ permissions: ['clipboard-read', 'clipboard-write'] });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await openGame(page);

  const line = 'Drug Wars | CLASSIC | $49,000 | Day 30 of 30 | Survived 30 days | CORNER BOSS';
  await page.evaluate(() => {
    recordCareerSale(1200);
    recordCareerSale(450);
    recordCareerFine(300);
    recordCareerCity('ATLANTA');
    state.runStats.policeWins = 2;
    state.runStats.factionWins = 1;
    state.day = 30;
    state.cash = 50000;
    state.bank = 0;
    state.debt = 1000;
    updateUI();
    endGame(false);
  });

  await expect(page.locator('#gameover-modal')).toBeVisible();
  await expect(page.locator('#run-recap-wrap')).toBeVisible();
  await expect(page.locator('#run-recap-mode')).toHaveText('CLASSIC');
  await expect(page.locator('#run-recap-line')).toHaveText(line);
  await expect(page.locator('#run-recap-outcome')).toHaveText('Survived 30 days');
  await expect(page.locator('#run-recap-days')).toHaveText('30 of 30');
  await expect(page.locator('#run-recap-profit')).toHaveText('$1,650');
  await expect(page.locator('#run-recap-best-sale')).toHaveText('$1,200');
  await expect(page.locator('#run-recap-fines')).toHaveText('$300');
  await expect(page.locator('#run-recap-cities')).toHaveText('2 / 15');
  await expect(page.locator('#run-recap-fights')).toHaveText('3 (2 police • 1 faction)');
  await expect(page.locator('#daily-result-wrap')).toBeHidden();

  await page.locator('#run-recap-copy-btn').click();
  await expect(page.locator('#run-recap-copy-btn')).toHaveText('COPIED!');
  await expect(page.locator('#run-recap-copy-status')).toHaveText('Copied to clipboard.');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(line);

  expect(errors).toEqual([]);
  await context.close();
});

test('recap: hard mode death shows the hard recap', async ({ page }) => {
  await openGame(page);
  await page.evaluate(() => {
    initGame('hard');
    recordCareerSale(800);
    recordCareerFine(250);
    recordCareerCity('SAVANNAH');
    state.runStats.factionWins = 1;
    state.day = 9;
    state.cash = 3000;
    state.bank = 500;
    state.debt = 2000;
    updateUI();
    endGame(true, 'faction');
  });

  await expect(page.locator('#gameover-modal')).toBeVisible();
  await expect(page.locator('#run-recap-wrap')).toBeVisible();
  await expect(page.locator('#run-recap-mode')).toHaveText('HARD');
  await expect(page.locator('#run-recap-line')).toHaveText('Drug Wars | HARD | $1,500 | Day 9 of 30 | Killed by faction | STREET HUSTLER');
  await expect(page.locator('#run-recap-outcome')).toHaveText('Killed by faction');
  await expect(page.locator('#run-recap-days')).toHaveText('9 of 30');
  await expect(page.locator('#run-recap-profit')).toHaveText('$800');
  await expect(page.locator('#run-recap-best-sale')).toHaveText('$800');
  await expect(page.locator('#run-recap-fines')).toHaveText('$250');
  await expect(page.locator('#run-recap-cities')).toHaveText('2 / 15');
  await expect(page.locator('#run-recap-fights')).toHaveText('1 (0 police • 1 faction)');
  await expect(page.locator('#daily-result-wrap')).toBeHidden();
  await expect(page.locator('#gameover-freeplay-wrap')).toBeHidden();
});

test('recap: free play death shows no day limit in the recap', async ({ page }) => {
  await openGame(page);
  await page.evaluate(() => {
    state.mode = 'freeplay';
    state.maxDays = null;
    state.day = 42;
    state.cash = 12000;
    state.bank = 0;
    state.debt = 1000;
    recordCareerSale(300);
    updateUI();
    endGame(true);
  });

  await expect(page.locator('#run-recap-mode')).toHaveText('FREE PLAY');
  await expect(page.locator('#run-recap-line')).toHaveText('Drug Wars | FREE PLAY | $11,000 | Day 42 | Killed by police | CORNER BOSS');
  await expect(page.locator('#run-recap-outcome')).toHaveText('Killed by police');
  await expect(page.locator('#run-recap-days')).toHaveText('42 (no limit)');
  await expect(page.locator('#run-recap-profit')).toHaveText('$300');
  await expect(page.locator('#gameover-freeplay-wrap')).toBeHidden();
  const history = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), 'drugWarsRunHistory');
  expect(history.runs[0]).toMatchObject({ mode: 'freeplay', day: 42, result: 'police', score: 11000 });
});

test('recap: daily run shows the recap and keeps the daily share card', async ({ page }) => {
  await openGame(page);
  await page.evaluate(() => {
    initGame('daily');
    state.day = 30;
    state.cash = 51000;
    state.bank = 1000;
    state.debt = 1000;
    updateUI();
    endGame(false);
  });

  await expect(page.locator('#run-recap-wrap')).toBeVisible();
  await expect(page.locator('#run-recap-mode')).toContainText('DAILY •');
  await expect(page.locator('#run-recap-line')).toHaveText('Drug Wars | DAILY | $51,000 | Day 30 of 30 | Survived 30 days | SYNDICATE BOSS');
  await expect(page.locator('#run-recap-outcome')).toHaveText('Survived 30 days');
  await expect(page.locator('#daily-result-wrap')).toBeVisible();
  await expect(page.locator('#daily-share-line')).toContainText('Drug Wars Daily');
  await expect(page.locator('#run-recap-copy-btn')).toBeVisible();
  await expect(page.locator('#daily-share-btn')).toBeVisible();
});

test('recap: run stats save and reload, and old saves without run stats still load', async ({ page }) => {
  await openGame(page);
  await page.evaluate(() => {
    recordCareerSale(700);
    recordCareerFine(200);
    recordCareerCity('ATLANTA');
    state.runStats.policeWins = 1;
    saveGame();
  });

  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
  expect(await page.evaluate(() => ({ ...state.runStats, cities: [...state.runStats.cities] }))).toEqual({
    bestSale: 700,
    salesProfit: 700,
    finesPaid: 200,
    cities: ['MIAMI', 'ATLANTA'],
    policeWins: 1,
    factionWins: 0,
  });

  // An old save without runStats still loads and gets fresh run stats from its city.
  expect(await page.evaluate(() => {
    const raw = JSON.parse(localStorage.getItem('drugWarsSave'));
    delete raw.runStats;
    const saved = parseSavedGame(JSON.stringify(raw));
    return saved ? saved.runStats : 'invalid';
  })).toBeNull();
  await page.evaluate(() => {
    const raw = JSON.parse(localStorage.getItem('drugWarsSave'));
    delete raw.runStats;
    localStorage.setItem('drugWarsSave', JSON.stringify(raw));
  });
  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  expect(await page.evaluate(() => ({ ...state.runStats, cities: [...state.runStats.cities] }))).toEqual({
    bestSale: 0,
    salesProfit: 0,
    finesPaid: 0,
    cities: ['MIAMI'],
    policeWins: 0,
    factionWins: 0,
  });
});

test('recap: how to play explains the run recap', async ({ page }) => {
  await openGame(page);
  await page.locator('#help-btn').click();
  await expect(page.locator('#howto-modal')).toBeVisible();
  await expect(page.locator('#howto-recap-text')).toContainText('Every run in every mode ends with a Run Recap card.');
  await expect(page.locator('#howto-recap-text')).toContainText('COPY RECAP');
  await page.locator('#howto-start-btn').click();
  await expect(page.locator('#howto-modal')).toBeHidden();
});
