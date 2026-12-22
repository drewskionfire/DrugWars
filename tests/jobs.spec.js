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

async function openGame(page, { howToSeen = true } = {}) {
  await page.addInitScript(seen => {
    Math.random = () => 0.99;
    try {
      sessionStorage.setItem('drugWarsBootSkipped', '1');
      if (seen) localStorage.setItem('drugWarsHowToSeen', '1');
    } catch {}
  }, howToSeen);
  await page.goto('/');
  await expect(page.locator('#boot-screen')).toBeHidden();
  if (!howToSeen) {
    await expect(page.locator('#howto-modal')).toBeVisible();
    await page.locator('#howto-start-btn').click();
    await expect(page.locator('#howto-modal')).toBeHidden();
  }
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
  await expect(page.locator('#police-modal')).toBeHidden();
}

async function goToDay4PalmBay(page) {
  await travelTo(page, 'FT. LAUDERDALE');
  await travelTo(page, 'KEY LARGO');
  await travelTo(page, 'PALM BAY');
  await expect(page.locator('#day-text')).toHaveText('DAY 4 / 30');
}

async function buyInMarket(page, drugName, qty) {
  await page.locator('#nav-market').click();
  await expect(page.locator('#street-market-modal')).toBeVisible();
  await page.locator('#market-list > div')
    .filter({ hasText: drugName })
    .getByRole('button', { name: 'BUY', exact: true })
    .click();
  await expect(page.locator('#trade-modal')).toBeVisible();
  await page.locator('#trade-qty').fill(String(qty));
  await page.locator('#modal-action-btn').click();
  await expect(page.locator('#trade-modal')).toBeHidden();
  await page.locator('#street-market-modal [aria-label="Close Street Market"]').click();
  await expect(page.locator('#street-market-modal')).toBeHidden();
}

test('first-run guide gives way to Moe job on day 4 and a Moe payment completes it', async ({ page }) => {
  await openGame(page, { howToSeen: false });
  const jobCard = page.locator('#street-job');
  await expect(page.locator('#first-run-guide')).toBeVisible();
  await expect(jobCard).toBeHidden();

  await travelTo(page, 'FT. LAUDERDALE');
  await travelTo(page, 'KEY LARGO');
  await expect(page.locator('#day-text')).toHaveText('DAY 3 / 30');
  await expect(page.locator('#first-run-guide')).toBeVisible();
  await expect(jobCard).toBeHidden();

  await travelTo(page, 'PALM BAY');
  await expect(page.locator('#day-text')).toHaveText('DAY 4 / 30');
  await expect(page.locator('#first-run-guide')).toBeHidden();
  await expect(jobCard).toBeVisible();
  await expect(page.locator('#job-giver-name')).toHaveText('MOE');
  await expect(page.locator('#job-title')).toHaveText("MOE'S FIRST CALL");
  await expect(page.locator('#job-desc')).toHaveText('Moe wants $1,500 paid toward your debt.');
  await expect(page.locator('#job-deadline')).toHaveText('DUE DAY 7');
  await expect(page.locator('#job-days-left')).toHaveText('4 DAYS LEFT');
  await expect(page.locator('#job-progress-text')).toHaveText('$0 / $1,500');
  await expect(page.locator('#job-reward')).toHaveText('REWARD $400 + 8 RESP');
  await expect(page.locator('#job-action-btn')).toHaveText('PAY MOE');
  await expect(page.locator('#job-action-btn')).toHaveAttribute('data-job-action', 'pay');
  expect(await jobCard.evaluate(el => el.scrollWidth > el.clientWidth + 1)).toBe(false);
  expect(await page.evaluate(() => ({
    type: state.job.type,
    deadlineDay: state.job.deadlineDay,
    jobIndex: state.jobIndex,
    debt: state.debt,
  }))).toEqual({ type: 'pay', deadlineDay: 7, jobIndex: 1, debt: 7320 });
  const savedBefore = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), SAVE_KEY);
  expect(savedBefore.job).toEqual({ index: 0, progress: 0, deadlineDay: 7, destination: null, amount: 1500 });
  expect(savedBefore.jobIndex).toBe(1);

  // The active job survives a reload.
  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 4 / 30');
  await expect(jobCard).toBeVisible();
  await expect(page.locator('#job-title')).toHaveText("MOE'S FIRST CALL");

  await page.locator('#job-action-btn').click();
  await expect(page.locator('#shark-modal')).toBeVisible();
  await expect(page.locator('#pay-shark-btn')).toContainText('PAY $2,000');
  await page.locator('#pay-shark-btn').click();
  await expect(page.locator('#game-message-card')).toBeVisible();
  await expect(page.locator('#game-message-text')).toHaveText("Job complete: MOE'S FIRST CALL! +$400 and +8 respect.");
  await expect(page.locator('#game-message')).toHaveAttribute('data-type', 'success');
  await expect(jobCard).toBeHidden();
  expect(await page.evaluate(() => ({
    cash: state.cash,
    debt: state.debt,
    respect: state.respect,
    job: state.job,
    jobIndex: state.jobIndex,
  }))).toEqual({ cash: 400, debt: 5320, respect: 8, job: null, jobIndex: 1 });
  const savedAfter = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), SAVE_KEY);
  expect(savedAfter.job).toBeNull();
  expect(savedAfter.jobIndex).toBe(1);

  await page.locator('#shark-modal [aria-label="Close Loan Shark"]').click();
  await expect(page.locator('#shark-modal')).toBeHidden();
  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 4 / 30');
  await expect(jobCard).toBeHidden();
});

test('a partial Moe payment saves job progress and resumes after reload', async ({ page }) => {
  await openGame(page);
  await goToDay4PalmBay(page);

  await page.evaluate(() => {
    state.cash = 700;
    updateUI();
  });
  await page.locator('#job-action-btn').click();
  await expect(page.locator('#shark-modal')).toBeVisible();
  await page.locator('#pay-shark-btn').click();
  expect(await page.evaluate(() => ({
    cash: state.cash,
    debt: state.debt,
    progress: state.job.progress,
    jobIndex: state.jobIndex,
  }))).toEqual({ cash: 0, debt: 6620, progress: 700, jobIndex: 1 });

  await page.locator('#shark-modal [aria-label="Close Loan Shark"]').click();
  await expect(page.locator('#shark-modal')).toBeHidden();
  await expect(page.locator('#street-job')).toBeVisible();
  await expect(page.locator('#job-progress-text')).toHaveText('$700 / $1,500');
  await expect(page.locator('#job-progress-bar')).toHaveAttribute('style', /width: 46\.6/);
  const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), SAVE_KEY);
  expect(saved.job).toEqual({ index: 0, progress: 700, deadlineDay: 7, destination: null, amount: 1500 });

  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 4 / 30');
  await expect(page.locator('#street-job')).toBeVisible();
  await expect(page.locator('#job-title')).toHaveText("MOE'S FIRST CALL");
  await expect(page.locator('#job-progress-text')).toHaveText('$700 / $1,500');
  expect(await page.evaluate(() => ({ progress: state.job.progress, cash: state.cash, debt: state.debt })))
    .toEqual({ progress: 700, cash: 0, debt: 6620 });
});

test('a missed job deadline pays nothing and the next job starts', async ({ page }) => {
  await openGame(page);
  await goToDay4PalmBay(page);

  await travelTo(page, 'MIAMI');
  await travelTo(page, 'FT. LAUDERDALE');
  await travelTo(page, 'KEY LARGO');
  await expect(page.locator('#day-text')).toHaveText('DAY 7 / 30');
  await expect(page.locator('#job-title')).toHaveText("MOE'S FIRST CALL");
  await expect(page.locator('#job-days-left')).toHaveText('LAST DAY');

  await travelTo(page, 'PALM BAY');
  await expect(page.locator('#day-text')).toHaveText('DAY 8 / 30');
  await expect(page.locator('#game-message-text')).toHaveText("Job missed: MOE'S FIRST CALL. MOE found someone else.");
  await expect(page.locator('#game-message')).toHaveAttribute('data-type', 'danger');
  await expect(page.locator('#street-job')).toBeVisible();
  await expect(page.locator('#job-giver-name')).toHaveText("RICO'S CLUB");
  await expect(page.locator('#job-title')).toHaveText('CLUB RUN');
  await expect(page.locator('#job-desc')).toHaveText('Deliver 4 LUDES to FT. LAUDERDALE.');
  await expect(page.locator('#job-deadline')).toHaveText('DUE DAY 11');
  await expect(page.locator('#job-days-left')).toHaveText('4 DAYS LEFT');
  expect(await page.evaluate(() => ({
    cash: state.cash,
    respect: state.respect,
    jobIndex: state.jobIndex,
    job: { index: state.job.index, destination: state.job.destination, deadlineDay: state.job.deadlineDay },
  }))).toEqual({
    cash: 2000,
    respect: 0,
    jobIndex: 2,
    job: { index: 1, destination: 'FT. LAUDERDALE', deadlineDay: 11 },
  });
});

test('a delivery job opens travel, checks the destination and goods, and pays on delivery', async ({ page }) => {
  await openGame(page);
  await goToDay4PalmBay(page);

  // Finish Moe's first job so the next job starts on the next day.
  await page.locator('#job-action-btn').click();
  await expect(page.locator('#shark-modal')).toBeVisible();
  await page.locator('#pay-shark-btn').click();
  await page.locator('#shark-modal [aria-label="Close Loan Shark"]').click();
  await expect(page.locator('#shark-modal')).toBeHidden();
  await travelTo(page, 'MIAMI');
  await expect(page.locator('#day-text')).toHaveText('DAY 5 / 30');

  const jobCard = page.locator('#street-job');
  await expect(jobCard).toBeVisible();
  await expect(page.locator('#job-giver-name')).toHaveText("RICO'S CLUB");
  await expect(page.locator('#job-title')).toHaveText('CLUB RUN');
  await expect(page.locator('#job-desc')).toHaveText('Deliver 4 LUDES to FT. LAUDERDALE.');
  await expect(page.locator('#job-deadline')).toHaveText('DUE DAY 8');
  await expect(page.locator('#job-days-left')).toHaveText('4 DAYS LEFT');
  await expect(page.locator('#job-progress-text')).toHaveText('Owned 0 / 4 LUDES');
  await expect(page.locator('#job-reward')).toHaveText('REWARD $550 + 8 RESP');
  await expect(page.locator('#job-action-btn')).toHaveText('TRAVEL TO FT. LAUDERDALE');
  await expect(page.locator('#job-action-btn')).toHaveAttribute('data-job-action', 'travel');

  await page.locator('#job-action-btn').click();
  await expect(page.locator('#travel-modal')).toBeVisible();
  await page.locator('#travel-modal [aria-label="Close Travel Menu"]').click();
  await expect(page.locator('#travel-modal')).toBeHidden();

  // At the destination without the goods, delivery is blocked.
  await travelTo(page, 'FT. LAUDERDALE');
  await expect(page.locator('#day-text')).toHaveText('DAY 6 / 30');
  await expect(page.locator('#job-action-btn')).toHaveText('NEED 4 LUDES');
  await expect(page.locator('#job-action-btn')).toBeDisabled();
  await expect(page.locator('#job-action-btn')).toHaveAttribute('data-job-action', 'blocked');

  // Buy the goods in Miami and return on the final day of the job.
  await travelTo(page, 'MIAMI');
  await expect(page.locator('#day-text')).toHaveText('DAY 7 / 30');
  await buyInMarket(page, 'LUDES', 4);
  await expect(page.locator('#job-progress-text')).toHaveText('Owned 4 / 4 LUDES');
  await expect(page.locator('#job-action-btn')).toHaveText('TRAVEL TO FT. LAUDERDALE');
  await page.locator('#job-action-btn').click();
  await expect(page.locator('#travel-modal')).toBeVisible();
  await page.locator('#travel-list > div')
    .filter({ hasText: 'FT. LAUDERDALE' })
    .getByRole('button', { name: 'TRAVEL', exact: true })
    .click();
  await expect(page.locator('#travel-modal')).toBeHidden();
  await expect(page.locator('#police-modal')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 8 / 30');
  await expect(page.locator('#job-days-left')).toHaveText('LAST DAY');
  await expect(page.locator('#job-action-btn')).toHaveText('DELIVER FOR $550');
  await expect(page.locator('#job-action-btn')).toHaveAttribute('data-job-action', 'deliver');

  const before = await page.evaluate(() => ({
    cash: state.cash,
    ludes: state.inventory.ludes,
    basis: state.costBasis.ludes,
    respect: state.respect,
  }));
  expect(before.ludes).toBe(4);
  expect(before.basis).toBeGreaterThan(0);
  await page.locator('#job-action-btn').click();
  await expect(jobCard).toBeHidden();
  await expect(page.locator('#game-message-text')).toHaveText('Job complete: CLUB RUN! +$550 and +8 respect.');
  await expect(page.locator('#game-message')).toHaveAttribute('data-type', 'success');
  expect(await page.evaluate(() => ({
    cash: state.cash,
    ludes: state.inventory.ludes,
    basis: state.costBasis.ludes,
    respect: state.respect,
    job: state.job,
    jobIndex: state.jobIndex,
  }))).toEqual({
    cash: before.cash + 550,
    ludes: 0,
    basis: 0,
    respect: before.respect + 8,
    job: null,
    jobIndex: 2,
  });
  const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), SAVE_KEY);
  expect(saved.job).toBeNull();
  expect(saved.jobIndex).toBe(2);
});

test('older version 3 saves without job fields load and start a job on the next day', async ({ page }) => {
  await openGame(page);
  await travelTo(page, 'FT. LAUDERDALE');
  await page.evaluate(key => {
    const saved = JSON.parse(localStorage.getItem(key));
    saved.day = 4;
    saved.location = 'MIAMI';
    delete saved.job;
    delete saved.jobIndex;
    localStorage.setItem(key, JSON.stringify(saved));
  }, SAVE_KEY);

  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 4 / 30');
  await expect(page.locator('#street-job')).toBeHidden();
  expect(await page.evaluate(() => ({ job: state.job, jobIndex: state.jobIndex, guide: state.guide })))
    .toEqual({ job: null, jobIndex: 0, guide: null });

  await travelTo(page, 'FT. LAUDERDALE');
  await expect(page.locator('#day-text')).toHaveText('DAY 5 / 30');
  await expect(page.locator('#street-job')).toBeVisible();
  await expect(page.locator('#job-title')).toHaveText("MOE'S FIRST CALL");
  await expect(page.locator('#job-deadline')).toHaveText('DUE DAY 8');
});

test('when debt is cleared, the job board skips payment work and the help text lists Street Jobs', async ({ page }) => {
  await openGame(page);
  const result = await page.evaluate(() => {
    initGame('classic');
    state.day = 3;
    state.debt = 0;
    updateUI();
    advanceDay();
    updateUI();
    return {
      day: state.day,
      jobIndex: state.jobIndex,
      job: {
        type: state.job.type,
        title: state.job.title,
        index: state.job.index,
        destination: state.job.destination,
      },
    };
  });
  expect(result).toEqual({
    day: 4,
    jobIndex: 2,
    job: { type: 'deliver', title: 'CLUB RUN', index: 1, destination: 'FT. LAUDERDALE' },
  });
  await expect(page.locator('#job-title')).toHaveText('CLUB RUN');

  await page.locator('#help-btn').click();
  await expect(page.locator('#howto-modal')).toBeVisible();
  await expect(page.locator('#howto-scroll')).toContainText('From day 4 you get one short job at a time with a deadline.');
  await page.locator('#howto-start-btn').click();
  await expect(page.locator('#howto-modal')).toBeHidden();
  await expect(page.locator('#job-title')).toHaveText('CLUB RUN');
});
