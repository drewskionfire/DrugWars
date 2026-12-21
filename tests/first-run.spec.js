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

test('a new player sees short live first-run goals that track buying, profit, travel, tribute, and debt', async ({ page }) => {
  await openNewPlayer(page);
  const guide = page.locator('#first-run-guide');
  await expect(guide).toBeVisible();
  await expect(page.locator('#guide-title')).toContainText('FIRST RUN GOALS');
  await expect(page.locator('#guide-day')).toHaveText('DAY 1 OF 3');
  await expect(page.locator('#guide-goal-list [data-guide-goal]')).toHaveCount(5);
  await expect(goalRow(page, 'buy')).toContainText('Buy 2 units of any drug');
  await expect(goalRow(page, 'buy')).toContainText('0 / 2');
  await expect(goalRow(page, 'buy')).toHaveClass(/text-slate-100/);
  await expect(goalRow(page, 'profit')).toContainText('Earn $50 profit in one sale');
  await expect(goalRow(page, 'profit')).toContainText('$0 / $50');
  await expect(goalRow(page, 'travel')).toContainText('Travel to another city');
  await expect(goalRow(page, 'travel')).toContainText('1 / 2 cities');
  await expect(goalRow(page, 'tribute')).toContainText('Pay $1,000 tribute to the local faction');
  await expect(goalRow(page, 'tribute')).toContainText('$0 / $1,000');
  await expect(goalRow(page, 'debt')).toContainText('Pay Moe $500 toward your debt');
  await expect(goalRow(page, 'debt')).toContainText('$0 / $500');
  expect(await progressWidth(page)).toBe('0%');
  expect(await page.evaluate(() => state.guide)).toEqual({ bought: 0, bestSaleProfit: 0, debtPaid: 0, tributePaid: 0, done: false });

  // Day 1 prices at roll 0.5: WEED costs $550 in Miami and sells for $632 (+15% danger bonus).
  await tradeInMarket(page, 'WEED', 'BUY', 1);
  await expect(goalRow(page, 'buy')).toContainText('1 / 2');
  expect(await progressWidth(page)).toBe('0%');

  await tradeInMarket(page, 'WEED', 'BUY', 1);
  await expect(goalRow(page, 'buy')).toContainText('DONE');
  await expect(goalRow(page, 'buy')).toHaveClass(/text-emerald-400/);
  await expect(goalRow(page, 'profit')).toHaveClass(/text-slate-100/);
  expect(await progressWidth(page)).toBe('20%');
  expect(await page.evaluate(() => ({ cash: state.cash, weed: state.inventory.weed, bought: state.guide.bought })))
    .toEqual({ cash: 900, weed: 2, bought: 2 });

  // Selling one WEED for $632 against a $550 cost is $82 profit, above the $50 goal.
  await tradeInMarket(page, 'WEED', 'SELL', 1);
  await expect(goalRow(page, 'profit')).toContainText('DONE');
  await expect(goalRow(page, 'travel')).toHaveClass(/text-slate-100/);
  expect(await progressWidth(page)).toBe('40%');
  expect(await page.evaluate(() => ({ cash: state.cash, weed: state.inventory.weed, profit: state.guide.bestSaleProfit })))
    .toEqual({ cash: 1532, weed: 1, profit: 82 });

  // The faction panel teaches factions: paying $1,000 tribute raises Florida Cartel rep.
  await page.locator('#faction-panel-btn').click();
  await expect(page.locator('#faction-modal')).toBeVisible();
  await expect(page.locator('#faction-modal-title')).toHaveText('FLORIDA CARTEL');
  await expect(page.locator('#faction-tribute-btn')).toContainText('PAY TRIBUTE ($1,000) +20 REP');
  await page.locator('#faction-tribute-btn').click();
  await expect(page.locator('#faction-rep-text')).toHaveText('20 / 100');
  await page.locator('#faction-modal [aria-label="Close Faction"]').click();
  await expect(page.locator('#faction-modal')).toBeHidden();
  await expect(goalRow(page, 'tribute')).toContainText('DONE');
  await expect(goalRow(page, 'tribute')).toHaveClass(/text-emerald-400/);
  await expect(goalRow(page, 'travel')).toHaveClass(/text-slate-100/);
  expect(await progressWidth(page)).toBe('60%');
  expect(await page.evaluate(() => ({
    cash: state.cash,
    rep: getFactionReputation(getFactionForLocation('MIAMI')),
    guide: state.guide,
  }))).toEqual({
    cash: 532,
    rep: 20,
    guide: { bought: 2, bestSaleProfit: 82, debtPaid: 0, tributePaid: 1000, done: false },
  });

  // Sell the second WEED to have enough cash for Moe. The danger bonus is used up,
  // so this second sale today pays the Miami base price of $550.
  await tradeInMarket(page, 'WEED', 'SELL', 1);
  expect(await page.evaluate(() => ({ cash: state.cash, weed: state.inventory.weed }))).toEqual({ cash: 1082, weed: 0 });

  await travelTo(page, 'FT. LAUDERDALE');
  await expect(page.locator('#day-text')).toHaveText('DAY 2 / 30');
  await expect(page.locator('#current-location')).toHaveText('FT. LAUDERDALE');
  await expect(page.locator('#guide-day')).toHaveText('DAY 2 OF 3');
  await expect(goalRow(page, 'travel')).toContainText('DONE');
  await expect(goalRow(page, 'debt')).toHaveClass(/text-slate-100/);
  expect(await progressWidth(page)).toBe('80%');

  // Paying Moe uses all cash ($1,082), which clears the $500 debt goal and all goals.
  await page.locator('#nav-shark').click();
  await expect(page.locator('#shark-modal')).toBeVisible();
  await expect(page.locator('#pay-shark-btn')).toContainText('PAY $1,082');
  await page.locator('#pay-shark-btn').click();
  await expect(guide).toBeHidden();
  await expect(page.locator('#game-message-card')).toBeVisible();
  await expect(page.locator('#game-message-text')).toHaveText('First run goals complete! You know the basics. Good luck out there.');
  await expect(page.locator('#game-message')).toHaveAttribute('data-type', 'success');
  expect(await page.evaluate(() => ({ cash: state.cash, debt: state.debt, guide: state.guide }))).toEqual({
    cash: 0,
    debt: 4968,
    guide: { bought: 2, bestSaleProfit: 82, debtPaid: 1082, tributePaid: 1000, done: true },
  });
  const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), SAVE_KEY);
  expect(saved.guide).toEqual({ bought: 2, bestSaleProfit: 82, debtPaid: 1082, tributePaid: 1000, done: true });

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
  expect(saved.guide).toEqual({ bought: 1, bestSaleProfit: 0, debtPaid: 0, tributePaid: 0, done: false });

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
  expect(await page.evaluate(() => state.guide)).toBeNull();
});

test('returning players start without first-run goals', async ({ page }) => {
  await openNewPlayer(page, { howToSeen: true });
  await expect(page.locator('#howto-modal')).toBeHidden();
  await expect(page.locator('#first-run-guide')).toBeHidden();
  expect(await page.evaluate(() => state.guide)).toBeNull();
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)).guide, SAVE_KEY)).toBeNull();
});

test('a new player who picks HARD in How to Play gets the same first-run goals', async ({ page }) => {
  await openNewPlayer(page, { mode: 'hard' });
  await expect(page.locator('#stat-mode')).toHaveText('HARD MODE — +10% RAID');
  await expect(page.locator('#first-run-guide')).toBeVisible();
  await expect(page.locator('#guide-day')).toHaveText('DAY 1 OF 3');
  await expect(page.locator('#guide-goal-list [data-guide-goal]')).toHaveCount(5);
  await expect(goalRow(page, 'tribute')).toContainText('Pay $1,000 tribute to the local faction');
  expect(await page.evaluate(() => state.guide)).toEqual({ bought: 0, bestSaleProfit: 0, debtPaid: 0, tributePaid: 0, done: false });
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

test('first-run saves from before the tribute goal keep progress and start tribute at $0', async ({ page }) => {
  await openNewPlayer(page);
  await tradeInMarket(page, 'WEED', 'BUY', 1);
  await expect(goalRow(page, 'buy')).toContainText('1 / 2');

  await page.evaluate(key => {
    const saved = JSON.parse(localStorage.getItem(key));
    saved.guide = { bought: 2, bestSaleProfit: 82, debtPaid: 0, done: false };
    localStorage.setItem(key, JSON.stringify(saved));
  }, SAVE_KEY);

  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
  await expect(page.locator('#first-run-guide')).toBeVisible();
  await expect(goalRow(page, 'buy')).toContainText('DONE');
  await expect(goalRow(page, 'profit')).toContainText('DONE');
  await expect(goalRow(page, 'tribute')).toContainText('$0 / $1,000');
  expect(await progressWidth(page)).toBe('40%');
  expect(await page.evaluate(() => state.guide)).toEqual({ bought: 2, bestSaleProfit: 82, debtPaid: 0, tributePaid: 0, done: false });
});
