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
});

test.afterEach(async ({ page }) => {
  expect(page._dialogs, 'unexpected browser dialog').toEqual([]);
  expect(page._errors, 'browser errors').toEqual([]);
});

async function openNewPlayer(page, { howToSeen = false, roll = 0.5, mode = null } = {}) {
  await page.addInitScript(({ seen, value }) => {
    Math.random = () => value;
    try {
      sessionStorage.setItem('drugWarsBootSkipped', '1');
      if (seen) localStorage.setItem('drugWarsHowToSeen', '1');
    } catch {}
  }, { seen: howToSeen, value: roll });
  await page.goto('/');
  await expect(page.locator('#boot-screen')).toBeHidden();
  if (!howToSeen) {
    await expect(page.locator('#howto-modal')).toBeVisible();
    if (mode) await page.locator(`#howto-mode-list [data-mode="${mode}"]`).click();
    await page.locator('#howto-start-btn').click();
    await expect(page.locator('#howto-modal')).toBeHidden();
  }
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
}

async function tradeInMarket(page, drugName, mode, qty) {
  await page.locator('#nav-market').click();
  await expect(page.locator('#street-market-modal')).toBeVisible();
  const card = page.locator('#market-list > div').filter({ hasText: drugName });
  await card.getByRole('button', { name: mode, exact: true }).click();
  await expect(page.locator('#trade-modal')).toBeVisible();
  await page.locator('#trade-qty').fill(String(qty));
  await page.locator('#modal-action-btn').click();
  await expect(page.locator('#trade-modal')).toBeHidden();
  await page.locator('#street-market-modal [aria-label="Close Street Market"]').click();
  await expect(page.locator('#street-market-modal')).toBeHidden();
}

async function travelTo(page, destination, raidRoll = 0.99) {
  await page.evaluate(raid => {
    let remaining = LOCATIONS.length * DRUG_DATA.length + 1;
    Math.random = () => (remaining-- > 0 ? 0.5 : raid);
  }, raidRoll);
  await page.locator('#nav-travel').click();
  await expect(page.locator('#travel-modal')).toBeVisible();
  await page.locator('#travel-list > div')
    .filter({ hasText: destination })
    .getByRole('button', { name: 'TRAVEL', exact: true })
    .click();
  await expect(page.locator('#travel-modal')).toBeHidden();
  await expect(page.locator('#police-modal')).toBeHidden();
}

function goalRow(page, id) {
  return page.locator(`#guide-goal-list [data-guide-goal="${id}"]`);
}

async function progressWidth(page) {
  return page.locator('#guide-progress-bar').evaluate(el => el.style.width);
}

test('a new player gets a first-day tutorial that walks through buy, travel, and sell once', async ({ page }) => {
  await openNewPlayer(page);
  const tutorial = page.locator('#first-day-tutorial');
  await expect(tutorial).toBeVisible();
  await expect(page.locator('#tutorial-title')).toContainText('FIRST DAY TUTORIAL');
  await expect(page.locator('#tutorial-step-label')).toHaveText('STEP 1 OF 3');
  await expect(page.locator('#tutorial-step-list [data-tutorial-step]')).toHaveCount(3);
  await expect(page.locator('#tutorial-step-list [data-tutorial-step="buy"]')).toContainText('1 BUY');
  await expect(page.locator('#tutorial-step-list [data-tutorial-step="travel"]')).toContainText('2 TRAVEL');
  await expect(page.locator('#tutorial-step-list [data-tutorial-step="sell"]')).toContainText('3 SELL');
  await expect(page.locator('#tutorial-step-list [data-tutorial-step="buy"]')).toHaveClass(/text-accentYellow/);
  await expect(page.locator('#tutorial-instruction')).toContainText('buy 1 unit of any drug you can afford');
  await expect(page.locator('#tutorial-action-btn')).toHaveText('OPEN MARKET');
  expect(await page.evaluate(() => state.tutorial)).toEqual({ bought: false, traveled: false, sold: false, skipped: false, profit: 0 });

  // The tutorial button opens the market. A buy moves the tutorial to travel.
  await page.locator('#tutorial-action-btn').click();
  await expect(page.locator('#street-market-modal')).toBeVisible();
  await page.locator('#street-market-modal [aria-label="Close Street Market"]').click();
  await expect(page.locator('#street-market-modal')).toBeHidden();
  await tradeInMarket(page, 'WEED', 'BUY', 1);
  await expect(page.locator('#tutorial-step-label')).toHaveText('STEP 2 OF 3');
  await expect(page.locator('#tutorial-step-list [data-tutorial-step="buy"]')).toContainText('✓ BUY');
  await expect(page.locator('#tutorial-step-list [data-tutorial-step="travel"]')).toHaveClass(/text-accentYellow/);
  await expect(page.locator('#tutorial-instruction')).toContainText('drive to another city');
  await expect(page.locator('#tutorial-action-btn')).toHaveText('OPEN TRAVEL');
  expect(await page.evaluate(() => state.tutorial)).toEqual({ bought: true, traveled: false, sold: false, skipped: false, profit: 0 });

  // Tutorial progress survives a reload.
  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(tutorial).toBeVisible();
  await expect(page.locator('#tutorial-step-label')).toHaveText('STEP 2 OF 3');
  await expect(page.locator('#tutorial-action-btn')).toHaveText('OPEN TRAVEL');

  // The travel step opens the travel list. A trip moves the tutorial to sell.
  await page.locator('#tutorial-action-btn').click();
  await expect(page.locator('#travel-modal')).toBeVisible();
  await page.locator('#travel-modal [aria-label="Close Travel Menu"]').click();
  await expect(page.locator('#travel-modal')).toBeHidden();
  await travelTo(page, 'FT. LAUDERDALE');
  await expect(page.locator('#day-text')).toHaveText('DAY 2 / 30');
  await expect(page.locator('#tutorial-step-label')).toHaveText('STEP 3 OF 3');
  await expect(page.locator('#tutorial-step-list [data-tutorial-step="travel"]')).toContainText('✓ TRAVEL');
  await expect(page.locator('#tutorial-step-list [data-tutorial-step="sell"]')).toHaveClass(/text-accentYellow/);
  await expect(page.locator('#tutorial-instruction')).toContainText('sell the drug you carry');
  await expect(page.locator('#tutorial-action-btn')).toHaveText('OPEN MARKET');

  // Selling 1 WEED for $570 against a $550 buy price completes the tutorial.
  // The success message sits over the market close button, so check it first.
  await page.locator('#nav-market').click();
  await expect(page.locator('#street-market-modal')).toBeVisible();
  await page.locator('#market-list > div').filter({ hasText: 'WEED' }).getByRole('button', { name: 'SELL', exact: true }).click();
  await expect(page.locator('#trade-modal')).toBeVisible();
  await page.locator('#trade-qty').fill('1');
  await page.locator('#modal-action-btn').click();
  await expect(page.locator('#trade-modal')).toBeHidden();
  await expect(tutorial).toBeHidden();
  await expect(page.locator('#game-message-card')).toBeVisible();
  await expect(page.locator('#game-message-text')).toHaveText('First day tutorial complete! You bought, traveled, and sold for a $20 profit.');
  await expect(page.locator('#game-message')).toHaveAttribute('data-type', 'success');
  expect(await page.evaluate(() => state.tutorial)).toEqual({ bought: true, traveled: true, sold: true, skipped: false, profit: 20 });
  await page.locator('#game-message-close').click();
  await page.locator('#street-market-modal [aria-label="Close Street Market"]').click();
  await expect(page.locator('#street-market-modal')).toBeHidden();
  const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), SAVE_KEY);
  expect(saved.tutorial).toEqual({ bought: true, traveled: true, sold: true, skipped: false, profit: 20 });

  // A finished tutorial stays hidden after reload.
  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(tutorial).toBeHidden();
  await expect(page.locator('#game-message-card')).toBeHidden();
});

test('tutorial hint bars guide the player inside the Market, Trade, and Travel screens', async ({ page }) => {
  await openNewPlayer(page);
  const marketHint = page.locator('#tutorial-market-hint');
  const tradeHint = page.locator('#tutorial-trade-hint');
  const travelHint = page.locator('#tutorial-travel-hint');

  // On the buy step, the travel screen reminds the player to buy first.
  await page.locator('#nav-travel').click();
  await expect(page.locator('#travel-modal')).toBeVisible();
  await expect(travelHint).toBeVisible();
  await expect(travelHint).toHaveText('Tutorial: First buy 1 unit in MARKET.');
  await page.locator('#travel-modal [aria-label="Close Travel Menu"]').click();
  await expect(page.locator('#travel-modal')).toBeHidden();

  // The market hint shows on the buy step.
  await page.locator('#nav-market').click();
  await expect(page.locator('#street-market-modal')).toBeVisible();
  await expect(marketHint).toBeVisible();
  await expect(marketHint).toHaveText('Tutorial: Tap BUY on a drug you can afford. Set the quantity to 1, then confirm.');

  // The trade sheet hint shows on the buy step and reacts to the wrong tab.
  await page.locator('#market-list > div').filter({ hasText: 'WEED' }).getByRole('button', { name: 'BUY', exact: true }).click();
  await expect(page.locator('#trade-modal')).toBeVisible();
  await expect(tradeHint).toBeVisible();
  await expect(tradeHint).toHaveText('Tutorial: Tap + to set the quantity to 1, then tap CONFIRM PURCHASE.');
  await page.locator('#tab-sell').click();
  await expect(tradeHint).toHaveText('Tutorial: The first step is to buy. Close this and tap BUY on a drug.');
  await page.locator('#tab-buy').click();
  await expect(tradeHint).toHaveText('Tutorial: Tap + to set the quantity to 1, then tap CONFIRM PURCHASE.');
  await page.locator('#trade-qty').fill('1');
  await page.locator('#modal-action-btn').click();
  await expect(page.locator('#trade-modal')).toBeHidden();

  // After the buy, the market hint points to travel.
  await expect(marketHint).toBeVisible();
  await expect(marketHint).toHaveText('Tutorial: Close this screen and tap TRAVEL to drive to another city.');
  await page.locator('#street-market-modal [aria-label="Close Street Market"]').click();
  await expect(page.locator('#street-market-modal')).toBeHidden();

  // The travel hint shows on the travel step.
  await page.locator('#nav-travel').click();
  await expect(page.locator('#travel-modal')).toBeVisible();
  await expect(travelHint).toBeVisible();
  await expect(travelHint).toHaveText('Tutorial: Tap TRAVEL on another city. FT. LAUDERDALE has no state line to cross.');
  await page.locator('#travel-modal [aria-label="Close Travel Menu"]').click();
  await expect(page.locator('#travel-modal')).toBeHidden();
  await travelTo(page, 'FT. LAUDERDALE');

  // On the sell step, the market and trade hints point to the sale.
  await page.locator('#nav-market').click();
  await expect(page.locator('#street-market-modal')).toBeVisible();
  await expect(marketHint).toBeVisible();
  await expect(marketHint).toHaveText('Tutorial: Tap SELL on the drug you carry, set the quantity to 1, then confirm.');
  await page.locator('#market-list > div').filter({ hasText: 'WEED' }).getByRole('button', { name: 'SELL', exact: true }).click();
  await expect(page.locator('#trade-modal')).toBeVisible();
  await expect(tradeHint).toBeVisible();
  await expect(tradeHint).toHaveText('Tutorial: Tap + to set the quantity to 1, then tap CONFIRM SALE.');
  await page.locator('#trade-qty').fill('1');
  await page.locator('#modal-action-btn').click();
  await expect(page.locator('#trade-modal')).toBeHidden();
  await expect(page.locator('#game-message-card')).toBeVisible();
  await expect(page.locator('#first-day-tutorial')).toBeHidden();
  await expect(marketHint).toBeHidden();
  await page.locator('#game-message-close').click();
  await page.locator('#street-market-modal [aria-label="Close Street Market"]').click();
  await expect(page.locator('#street-market-modal')).toBeHidden();

  // After the tutorial is done, no hint bar returns.
  await page.locator('#nav-market').click();
  await expect(page.locator('#street-market-modal')).toBeVisible();
  await expect(marketHint).toBeHidden();
  await page.locator('#street-market-modal [aria-label="Close Street Market"]').click();
  await expect(page.locator('#street-market-modal')).toBeHidden();
});

test('a new player can skip the first-day tutorial and it stays hidden after reload', async ({ page }) => {
  await openNewPlayer(page);
  const tutorial = page.locator('#first-day-tutorial');
  await expect(tutorial).toBeVisible();

  await page.locator('#tutorial-skip-btn').click();
  await expect(tutorial).toBeHidden();
  await expect(page.locator('#first-run-guide')).toBeVisible();
  await expect(page.locator('#game-message-text')).toHaveText('Tutorial skipped. Tap the Help button to open How to Play.');
  expect(await page.evaluate(() => state.tutorial)).toEqual({ bought: false, traveled: false, sold: false, skipped: true, profit: 0 });

  // Skipping hides the hint bars too.
  await page.locator('#nav-market').click();
  await expect(page.locator('#street-market-modal')).toBeVisible();
  await expect(page.locator('#tutorial-market-hint')).toBeHidden();
  await page.locator('#street-market-modal [aria-label="Close Street Market"]').click();
  await expect(page.locator('#street-market-modal')).toBeHidden();

  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(tutorial).toBeHidden();
  await expect(page.locator('#first-run-guide')).toBeVisible();
});

test('a new player sees short live first-run goals that fit 3 days and track buying, profit, travel, and debt', async ({ page }) => {
  await openNewPlayer(page);
  const guide = page.locator('#first-run-guide');
  await expect(guide).toBeVisible();
  await expect(page.locator('#guide-title')).toContainText('FIRST RUN GOALS');
  await expect(page.locator('#guide-day')).toHaveText('DAY 1 OF 3');
  await expect(page.locator('#guide-goal-list [data-guide-goal]')).toHaveCount(4);
  await expect(goalRow(page, 'buy')).toContainText('Buy 2 units of any drug');
  await expect(goalRow(page, 'buy')).toContainText('0 / 2');
  await expect(goalRow(page, 'buy')).toHaveClass(/text-slate-100/);
  await expect(goalRow(page, 'profit')).toContainText('Earn $50 profit in one sale');
  await expect(goalRow(page, 'profit')).toContainText('$0 / $50');
  await expect(goalRow(page, 'travel')).toContainText('Travel to another city');
  await expect(goalRow(page, 'travel')).toContainText('1 / 2 cities');
  await expect(goalRow(page, 'debt')).toContainText('Pay Moe $500 toward your debt');
  await expect(goalRow(page, 'debt')).toContainText('$0 / $500');
  // Tribute is not a first-run goal: it competes with the debt goal.
  await expect(goalRow(page, 'tribute')).toHaveCount(0);
  expect(await progressWidth(page)).toBe('0%');
  expect(await page.evaluate(() => state.guide)).toEqual({ bought: 0, bestSaleProfit: 0, debtPaid: 0, done: false });

  // Day 1 prices at roll 0.5: WEED costs $550 in Miami and sells for $632 (+15% danger bonus).
  await tradeInMarket(page, 'WEED', 'BUY', 1);
  await expect(goalRow(page, 'buy')).toContainText('1 / 2');
  expect(await progressWidth(page)).toBe('0%');

  await tradeInMarket(page, 'WEED', 'BUY', 1);
  await expect(goalRow(page, 'buy')).toContainText('DONE');
  await expect(goalRow(page, 'buy')).toHaveClass(/text-emerald-400/);
  await expect(goalRow(page, 'profit')).toHaveClass(/text-slate-100/);
  expect(await progressWidth(page)).toBe('25%');
  expect(await page.evaluate(() => ({ cash: state.cash, weed: state.inventory.weed, bought: state.guide.bought })))
    .toEqual({ cash: 900, weed: 2, bought: 2 });

  // Selling one WEED for $632 against a $550 cost is $82 profit, above the $50 goal.
  await tradeInMarket(page, 'WEED', 'SELL', 1);
  await expect(goalRow(page, 'profit')).toContainText('DONE');
  await expect(goalRow(page, 'travel')).toHaveClass(/text-slate-100/);
  expect(await progressWidth(page)).toBe('50%');
  expect(await page.evaluate(() => ({ cash: state.cash, weed: state.inventory.weed, profit: state.guide.bestSaleProfit })))
    .toEqual({ cash: 1532, weed: 1, profit: 82 });

  // Pay Moe $500 of the $1,532 on hand. The loan shark takes a chosen amount.
  await page.locator('#nav-shark').click();
  await expect(page.locator('#shark-modal')).toBeVisible();
  await expect(page.locator('#shark-amount')).toHaveValue('1532');
  await expect(page.locator('#pay-shark-btn')).toContainText('PAY $1,532');
  await page.locator('#shark-amount').fill('500');
  await expect(page.locator('#pay-shark-label')).toHaveText('PAY $500');
  await page.locator('#pay-shark-btn').click();
  expect(await page.evaluate(() => ({ cash: state.cash, debt: state.debt, guide: state.guide }))).toEqual({
    cash: 1032,
    debt: 5000,
    guide: { bought: 2, bestSaleProfit: 82, debtPaid: 500, done: false },
  });
  await page.locator('#shark-modal [aria-label="Close Loan Shark"]').click();
  await expect(page.locator('#shark-modal')).toBeHidden();
  await expect(goalRow(page, 'debt')).toContainText('DONE');
  await expect(goalRow(page, 'debt')).toHaveClass(/text-emerald-400/);
  await expect(goalRow(page, 'travel')).toHaveClass(/text-slate-100/);
  expect(await progressWidth(page)).toBe('75%');

  // Travel on day 2 finishes the last goal, so the guide closes with a message.
  await travelTo(page, 'FT. LAUDERDALE');
  await expect(page.locator('#day-text')).toHaveText('DAY 2 / 30');
  await expect(page.locator('#current-location')).toHaveText('FT. LAUDERDALE');
  await expect(guide).toBeHidden();
  await expect(page.locator('#game-message-card')).toBeVisible();
  await expect(page.locator('#game-message-text')).toHaveText('First run goals complete! You know the basics. Good luck out there.');
  await expect(page.locator('#game-message')).toHaveAttribute('data-type', 'success');
  expect(await page.evaluate(() => state.guide)).toEqual({ bought: 2, bestSaleProfit: 82, debtPaid: 500, done: true });
  const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), SAVE_KEY);
  expect(saved.guide).toEqual({ bought: 2, bestSaleProfit: 82, debtPaid: 500, done: true });

  // A completed guide stays hidden after reload and does not show the message again.
  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 2 / 30');
  await expect(page.locator('#current-location')).toHaveText('FT. LAUDERDALE');
  await expect(guide).toBeHidden();
  await expect(page.locator('#game-message-card')).toBeHidden();
});

test('first-run goal progress survives reload, ends after day 3, and a restart has no guide', async ({ page }) => {
  await openNewPlayer(page);
  const guide = page.locator('#first-run-guide');
  await expect(guide).toBeVisible();

  await tradeInMarket(page, 'WEED', 'BUY', 1);
  await expect(goalRow(page, 'buy')).toContainText('1 / 2');
  const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), SAVE_KEY);
  expect(saved.guide).toEqual({ bought: 1, bestSaleProfit: 0, debtPaid: 0, done: false });

  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
  await expect(guide).toBeVisible();
  await expect(goalRow(page, 'buy')).toContainText('1 / 2');

  await travelTo(page, 'FT. LAUDERDALE');
  await expect(page.locator('#guide-day')).toHaveText('DAY 2 OF 3');
  await expect(goalRow(page, 'travel')).toContainText('DONE');
  await travelTo(page, 'KEY LARGO');
  await expect(page.locator('#guide-day')).toHaveText('DAY 3 OF 3');
  await expect(guide).toBeVisible();
  await travelTo(page, 'PALM BAY');
  await expect(page.locator('#day-text')).toHaveText('DAY 4 / 30');
  await expect(guide).toBeHidden();

  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 4 / 30');
  await expect(guide).toBeHidden();

  // Restart starts a fresh run, which is not a first run anymore.
  await page.locator('button[aria-label="Restart Game"]').click();
  await expect(page.locator('#restart-confirm-modal')).toBeVisible();
  await page.locator('#restart-confirm-btn').click();
  await expect(page.locator('#restart-confirm-modal')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
  await expect(guide).toBeHidden();
  await expect(page.locator('#first-day-tutorial')).toBeHidden();
  expect(await page.evaluate(() => state.guide)).toBeNull();
  expect(await page.evaluate(() => state.tutorial)).toBeNull();
});

test('returning players start without first-run goals', async ({ page }) => {
  await openNewPlayer(page, { howToSeen: true });
  await expect(page.locator('#howto-modal')).toBeHidden();
  await expect(page.locator('#first-run-guide')).toBeHidden();
  await expect(page.locator('#first-day-tutorial')).toBeHidden();
  expect(await page.evaluate(() => state.guide)).toBeNull();
  expect(await page.evaluate(() => state.tutorial)).toBeNull();
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)).guide, SAVE_KEY)).toBeNull();
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)).tutorial, SAVE_KEY)).toBeNull();
});

test('a new player who picks HARD in How to Play gets the same 4 first-run goals', async ({ page }) => {
  await openNewPlayer(page, { mode: 'hard' });
  await expect(page.locator('#stat-mode')).toHaveText('HARD MODE — +10% RAID');
  await expect(page.locator('#first-run-guide')).toBeVisible();
  await expect(page.locator('#guide-day')).toHaveText('DAY 1 OF 3');
  await expect(page.locator('#guide-goal-list [data-guide-goal]')).toHaveCount(4);
  await expect(goalRow(page, 'debt')).toContainText('Pay Moe $500 toward your debt');
  expect(await page.evaluate(() => state.guide)).toEqual({ bought: 0, bestSaleProfit: 0, debtPaid: 0, done: false });
});

test('older saves without guide data load with first-run goals hidden', async ({ page }) => {
  await openNewPlayer(page);
  await tradeInMarket(page, 'WEED', 'BUY', 1);
  await expect(page.locator('#first-run-guide')).toBeVisible();

  await page.evaluate(key => {
    const saved = JSON.parse(localStorage.getItem(key));
    delete saved.guide;
    localStorage.setItem(key, JSON.stringify(saved));
  }, SAVE_KEY);

  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
  await expect(page.locator('#first-run-guide')).toBeHidden();
  expect(await page.evaluate(() => ({ guide: state.guide, weed: state.inventory.weed }))).toEqual({ guide: null, weed: 1 });
});

test('first-run saves with old tribute data keep progress and load without a tribute goal', async ({ page }) => {
  await openNewPlayer(page);
  await tradeInMarket(page, 'WEED', 'BUY', 1);
  await expect(goalRow(page, 'buy')).toContainText('1 / 2');

  await page.evaluate(key => {
    const saved = JSON.parse(localStorage.getItem(key));
    saved.guide = { bought: 2, bestSaleProfit: 82, debtPaid: 0, tributePaid: 1000, done: false };
    localStorage.setItem(key, JSON.stringify(saved));
  }, SAVE_KEY);

  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
  await expect(page.locator('#first-run-guide')).toBeVisible();
  await expect(page.locator('#guide-goal-list [data-guide-goal]')).toHaveCount(4);
  await expect(goalRow(page, 'tribute')).toHaveCount(0);
  await expect(goalRow(page, 'buy')).toContainText('DONE');
  await expect(goalRow(page, 'profit')).toContainText('DONE');
  await expect(goalRow(page, 'debt')).toContainText('$0 / $500');
  expect(await progressWidth(page)).toBe('50%');
  expect(await page.evaluate(() => state.guide)).toEqual({ bought: 2, bestSaleProfit: 82, debtPaid: 0, done: false });
});

test('first-use hint bars show once on Heat, Faction, Trap House, Loan Shark, and Gun Shop screens', async ({ page }) => {
  await openNewPlayer(page, { howToSeen: true });

  // Faction: shows on first open, hides after GOT IT, and stays hidden on later opens.
  const factionHint = page.locator('#first-use-factions-hint');
  await expect(factionHint).toBeHidden();
  await page.locator('#faction-panel-btn').click();
  await expect(page.locator('#faction-modal')).toBeVisible();
  await expect(factionHint).toBeVisible();
  await expect(factionHint).toContainText('Friendly factions skip arrival checks');
  await factionHint.getByRole('button', { name: 'Dismiss Faction hint' }).click();
  await expect(factionHint).toBeHidden();
  await page.locator('#faction-modal [aria-label="Close Faction"]').click();
  await expect(page.locator('#faction-modal')).toBeHidden();
  await page.locator('#faction-panel-btn').click();
  await expect(factionHint).toBeHidden();
  await page.locator('#faction-modal [aria-label="Close Faction"]').click();

  // Trap House: closing the screen counts as seen.
  const trapHint = page.locator('#first-use-trap-house-hint');
  await page.locator('#trap-house-btn').click();
  await expect(page.locator('#trap-house-modal')).toBeVisible();
  await expect(trapHint).toBeVisible();
  await expect(trapHint).toContainText('Test your stash to start a high');
  await page.locator('#trap-house-modal [aria-label="Close Trap House"]').click();
  await expect(page.locator('#trap-house-modal')).toBeHidden();
  await page.locator('#trap-house-btn').click();
  await expect(trapHint).toBeHidden();
  await page.locator('#trap-house-modal [aria-label="Close Trap House"]').click();

  // Loan Shark.
  const sharkHint = page.locator('#first-use-loan-shark-hint');
  await page.locator('#nav-shark').click();
  await expect(page.locator('#shark-modal')).toBeVisible();
  await expect(sharkHint).toBeVisible();
  await expect(sharkHint).toContainText('Debt grows 10% each day');
  await page.locator('#shark-modal [aria-label="Close Loan Shark"]').click();
  await expect(page.locator('#shark-modal')).toBeHidden();
  await page.locator('#nav-shark').click();
  await expect(sharkHint).toBeHidden();
  await page.locator('#shark-modal [aria-label="Close Loan Shark"]').click();

  // Gun Shop. The banner stays the first child of the scroll area.
  const gunHint = page.locator('#first-use-gun-shop-hint');
  await page.locator('#nav-guns').click();
  await expect(page.locator('#gun-modal')).toBeVisible();
  await expect(gunHint).toBeVisible();
  await expect(gunHint).toContainText('A better weapon raises your fight odds');
  await expect(page.locator('#gun-modal .overflow-y-auto > :first-child')).toHaveId('gun-shop-banner');
  await page.locator('#gun-modal [aria-label="Close Gun Shop"]').click();
  await expect(page.locator('#gun-modal')).toBeHidden();
  await page.locator('#nav-guns').click();
  await expect(gunHint).toBeHidden();
  await page.locator('#gun-modal [aria-label="Close Gun Shop"]').click();

  // Heat: shows when heat first rises above zero, and GOT IT hides it.
  const heatHint = page.locator('#first-use-heat-hint');
  await expect(heatHint).toBeHidden();
  await page.evaluate(() => {
    state.heat.FL = 1;
    updateUI();
  });
  await expect(heatHint).toBeVisible();
  await expect(heatHint).toContainText('Each level adds 5% to the police raid chance');
  await expect(page.locator('#heat-status-row')).toContainText('1 / 5');
  await heatHint.getByRole('button', { name: 'Dismiss Heat hint' }).click();
  await expect(heatHint).toBeHidden();

  // All five hints stay seen after a reload.
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('drugWarsFirstUseHints')))).toEqual(
    expect.arrayContaining(['heat', 'factions', 'trap-house', 'loan-shark', 'gun-shop'])
  );
  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(heatHint).toBeHidden();
  await page.locator('#faction-panel-btn').click();
  await expect(factionHint).toBeHidden();
  await page.locator('#faction-modal [aria-label="Close Faction"]').click();
  await page.locator('#nav-shark').click();
  await expect(sharkHint).toBeHidden();
});
