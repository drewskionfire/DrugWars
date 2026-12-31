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
  await expect(page.locator('#police-modal')).toBeHidden();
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

test('a Friendly faction gives a hot tip and a favor job that pays when the exclusive drug is delivered', async ({ page }) => {
  await openGame(page);
  await page.evaluate(() => {
    state.cash = 60000;
    updateUI();
  });

  await page.locator('#faction-panel-btn').click();
  await expect(page.locator('#faction-modal')).toBeVisible();
  await expect(page.locator('#faction-favor-text')).toHaveText('Reach Friendly status (+20 rep) to earn a hot price tip and a one-time favor job.');
  await page.locator('#faction-tribute-btn').click();
  await page.locator('#faction-tribute-btn').click();
  await expect(page.locator('#faction-modal-status')).toHaveText('Friendly');

  // The hot tip names the real best sell city and price for cocaine today.
  const tip = await page.evaluate(() => getFactionPriceTip(getFactionForLocation('MIAMI')));
  expect(tip).toMatch(/^Hot tip: The cartel hears COCAINE pays best in [A-Z. ]+ today \(\$[\d,]+\)\.$/);
  const tipCheck = await page.evaluate(() => {
    const tipText = getFactionPriceTip(getFactionForLocation('MIAMI'));
    const city = tipText.match(/best in (.+) today/)[1];
    const cities = LOCATION_NAMES.filter(loc => getAccountedDrugsForLocation(loc).some(drug => drug.id === 'cocaine'));
    const prices = cities.map(loc => getSellPrice(getLiveBasePrice('cocaine', loc), loc, getHighModifiers(), 'cocaine'));
    return {
      tipPrice: getSellPrice(getLiveBasePrice('cocaine', city), city, getHighModifiers(), 'cocaine'),
      bestPrice: Math.max(...prices),
    };
  });
  expect(tipCheck.tipPrice).toBe(tipCheck.bestPrice);
  await expect(page.locator('#faction-favor-text')).toContainText(tip);
  await expect(page.locator('#faction-favor-text')).toContainText('Your favor job (CARTEL FLAKE RUN) starts on day 4.');
  await page.locator('#faction-modal [aria-label="Close Faction"]').click();
  await expect(page.locator('#faction-modal')).toBeHidden();

  // Day 4 starts the favor job on the job card.
  await travelTo(page, 'FT. LAUDERDALE');
  await travelTo(page, 'KEY LARGO');
  await travelTo(page, 'PALM BAY');
  await expect(page.locator('#day-text')).toHaveText('DAY 4 / 30');
  await expect(page.locator('#game-message-text')).toHaveText('FLORIDA CARTEL trusts you with a favor: CARTEL FLAKE RUN.');
  await expect(page.locator('#game-message')).toHaveAttribute('data-type', 'info');

  const jobCard = page.locator('#street-job');
  await expect(jobCard).toBeVisible();
  await expect(page.locator('#job-kind-label')).toHaveText('FACTION FAVOR');
  await expect(page.locator('#job-giver-name')).toHaveText('FLORIDA CARTEL');
  await expect(page.locator('#job-title')).toHaveText('CARTEL FLAKE RUN');
  await expect(page.locator('#job-desc')).toHaveText('Deliver 1 PURE FLAKE to ATLANTA.');
  await expect(page.locator('#job-deadline')).toHaveText('DUE DAY 8');
  await expect(page.locator('#job-days-left')).toHaveText('5 DAYS LEFT');
  await expect(page.locator('#job-progress-text')).toHaveText('Owned 0 / 1 PURE FLAKE');
  await expect(page.locator('#job-reward')).toHaveText('REWARD $32,000 + 25 RESP');
  await expect(page.locator('#job-action-btn')).toHaveText('TRAVEL TO ATLANTA');
  await expect(page.locator('#job-action-btn')).toHaveAttribute('data-job-action', 'travel');
  expect(await page.evaluate(() => ({
    favors: state.favors,
    jobIndex: state.jobIndex,
    favor: state.job.favor,
    factionState: state.job.factionState,
    deadlineDay: state.job.deadlineDay,
    destination: state.job.destination,
  }))).toEqual({
    favors: { FL: true, GA: false, TX: false, AL: false, UT: false },
    jobIndex: 0,
    favor: true,
    factionState: 'FL',
    deadlineDay: 8,
    destination: 'ATLANTA',
  });
  const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), SAVE_KEY);
  expect(saved.favors).toEqual({ FL: true, GA: false, TX: false, AL: false, UT: false });
  expect(saved.job).toEqual({ index: null, favor: 'FL', progress: 0, deadlineDay: 8, destination: 'ATLANTA', amount: null });

  // The favor job survives a reload.
  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 4 / 30');
  await expect(page.locator('#job-kind-label')).toHaveText('FACTION FAVOR');
  await expect(page.locator('#job-title')).toHaveText('CARTEL FLAKE RUN');

  // The Faction Favor panel shows the active job.
  await page.locator('#faction-panel-btn').click();
  await expect(page.locator('#faction-modal')).toBeVisible();
  await expect(page.locator('#faction-favor-text')).toContainText('Favor job active: CARTEL FLAKE RUN by day 8.');
  await page.locator('#faction-modal [aria-label="Close Faction"]').click();
  await expect(page.locator('#faction-modal')).toBeHidden();

  // Buy the exclusive drug in friendly Florida. The friendly price is 25% off $32,000.
  await buyInMarket(page, 'PURE FLAKE', 1);
  expect(await page.evaluate(() => ({ cash: state.cash, flake: state.inventory.flake, rep: state.reputation.FL })))
    .toEqual({ cash: 34000, flake: 1, rep: 48 });
  await expect(page.locator('#job-progress-text')).toHaveText('Owned 1 / 1 PURE FLAKE');
  await expect(page.locator('#job-action-btn')).toHaveText('TRAVEL TO ATLANTA');

  // The job button opens travel. Crossing a state line with the drug opens transit.
  await page.locator('#job-action-btn').click();
  await expect(page.locator('#travel-modal')).toBeVisible();
  await page.locator('#travel-list > div')
    .filter({ hasText: 'ATLANTA' })
    .getByRole('button', { name: 'TRAVEL', exact: true })
    .click();
  await expect(page.locator('#travel-modal')).toBeHidden();
  await expect(page.locator('#transit-modal')).toBeVisible();
  await page.locator('#transit-shipping-options').getByRole('button', { name: 'STEALTH DELIVERY', exact: true }).click();
  await expect(page.locator('#transit-modal')).toBeHidden();
  await page.locator('#travel-postcard-modal .tl-done-btn').click();
  await expect(page.locator('#travel-postcard-modal')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 5 / 30');
  await expect(jobCard).toBeVisible();
  await expect(page.locator('#job-days-left')).toHaveText('4 DAYS LEFT');
  await expect(page.locator('#job-action-btn')).toHaveText('DELIVER FOR $32,000');
  await expect(page.locator('#job-action-btn')).toHaveAttribute('data-job-action', 'deliver');

  await page.locator('#job-action-btn').click();
  await expect(jobCard).toBeHidden();
  await expect(page.locator('#game-message-text')).toHaveText('Favor complete: CARTEL FLAKE RUN! +$32,000 and +25 respect.');
  await expect(page.locator('#game-message')).toHaveAttribute('data-type', 'success');
  expect(await page.evaluate(() => ({
    cash: state.cash,
    flake: state.inventory.flake,
    basis: state.costBasis.flake,
    respect: state.respect,
    job: state.job,
    favors: state.favors,
  }))).toEqual({
    cash: 65500,
    flake: 0,
    basis: 0,
    respect: 25,
    job: null,
    favors: { FL: true, GA: false, TX: false, AL: false, UT: false },
  });

  // The next new day returns to the normal street job pool.
  await travelTo(page, 'SAVANNAH');
  await expect(page.locator('#day-text')).toHaveText('DAY 6 / 30');
  await expect(jobCard).toBeVisible();
  await expect(page.locator('#job-kind-label')).toHaveText('STREET JOB');
  await expect(page.locator('#job-giver-name')).toHaveText('MOE');
  await expect(page.locator('#job-title')).toHaveText("MOE'S FIRST CALL");
  expect(await page.evaluate(() => ({ jobIndex: state.jobIndex, index: state.job.index })))
    .toEqual({ jobIndex: 1, index: 0 });

  // Bad favor data is rejected by the save parser.
  const validation = await page.evaluate(() => {
    const snapshot = getSaveSnapshot();
    const withFavor = { ...snapshot, job: { index: null, favor: 'FL', progress: 0, deadlineDay: 9, destination: 'ATLANTA', amount: null } };
    const badFaction = { ...withFavor, job: { ...withFavor.job, favor: 'ZZ' } };
    const badFavors = { ...snapshot, favors: { FL: 'yes' } };
    return {
      valid: Boolean(parseSavedGame(JSON.stringify(withFavor))),
      badFaction: parseSavedGame(JSON.stringify(badFaction)),
      badFavors: parseSavedGame(JSON.stringify(badFavors)),
    };
  });
  expect(validation).toEqual({ valid: true, badFaction: null, badFavors: null });
});

test('friendly factions give their favors one by one and a missed favor pays nothing', async ({ page }) => {
  await openGame(page);
  const result = await page.evaluate(() => {
    // Free Play has no day limit, so the timeline can pass day 30 and reach
    // the street job after the last faction favor.
    initGame('freeplay');
    state.day = 3;
    state.location = 'ATLANTA';
    state.reputation = { FL: 40, GA: 40, TX: 40, AL: 40, UT: 40 };
    state.guide = null;
    const timeline = [];
    for (let i = 0; i < 30; i += 1) {
      advanceDay();
      const notice = pendingJobMessage ? pendingJobMessage.message : null;
      pendingJobMessage = null;
      timeline.push({
        day: state.day,
        job: state.job ? state.job.title : null,
        favor: state.job ? (state.job.factionState || null) : null,
        destination: state.job ? state.job.destination : null,
        deadlineDay: state.job ? state.job.deadlineDay : null,
        notice,
      });
    }
    updateUI();
    return {
      timeline,
      favors: state.favors,
      jobIndex: state.jobIndex,
      cash: state.cash,
      respect: state.respect,
    };
  });

  // Day 4: the local friendly faction (Georgia) gives its favor first.
  expect(result.timeline[0]).toEqual({
    day: 4,
    job: 'HARVEST SYRUP RUN',
    favor: 'GA',
    destination: 'DALLAS',
    deadlineDay: 8,
    notice: 'SUNSHINE HARVEST MINISTRIES trusts you with a favor: HARVEST SYRUP RUN.',
  });
  expect(result.timeline[4]).toEqual({
    day: 8,
    job: 'HARVEST SYRUP RUN',
    favor: 'GA',
    destination: 'DALLAS',
    deadlineDay: 8,
    notice: null,
  });
  // Day 9: the missed favor pays nothing. The next friendly favor starts.
  // Atlanta is the Florida favor destination, so the job moves to the next city.
  expect(result.timeline[5]).toEqual({
    day: 9,
    job: 'CARTEL FLAKE RUN',
    favor: 'FL',
    destination: 'SAVANNAH',
    deadlineDay: 13,
    notice: 'Favor missed: HARVEST SYRUP RUN. SUNSHINE HARVEST MINISTRIES found someone else.',
  });
  expect(result.timeline[10]).toEqual({
    day: 14,
    job: 'OUTLAW ROCK RUN',
    favor: 'TX',
    destination: 'SAVANNAH',
    deadlineDay: 18,
    notice: 'Favor missed: CARTEL FLAKE RUN. FLORIDA CARTEL found someone else.',
  });
  // Day 19: the Alabama favor starts after the Texas favor is missed.
  expect(result.timeline[15]).toEqual({
    day: 19,
    job: 'PATRIOT MOONSHINE RUN',
    favor: 'AL',
    destination: 'TALLAHASSEE',
    deadlineDay: 23,
    notice: 'Favor missed: OUTLAW ROCK RUN. TEXAS OUTLAWS found someone else.',
  });
  expect(result.timeline[19]).toEqual({
    day: 23,
    job: 'PATRIOT MOONSHINE RUN',
    favor: 'AL',
    destination: 'TALLAHASSEE',
    deadlineDay: 23,
    notice: null,
  });
  // Day 24: the Utah favor starts after the Alabama favor is missed.
  expect(result.timeline[20]).toEqual({
    day: 24,
    job: 'WARD SACRAMENT RUN',
    favor: 'UT',
    destination: 'MIAMI',
    deadlineDay: 28,
    notice: 'Favor missed: PATRIOT MOONSHINE RUN. NATIONALIST PATRIOT FRONT found someone else.',
  });
  expect(result.timeline[24]).toEqual({
    day: 28,
    job: 'WARD SACRAMENT RUN',
    favor: 'UT',
    destination: 'MIAMI',
    deadlineDay: 28,
    notice: null,
  });
  // Day 29: the last favor is missed and the normal street job pool resumes.
  expect(result.timeline[25]).toEqual({
    day: 29,
    job: "MOE'S FIRST CALL",
    favor: null,
    destination: null,
    deadlineDay: 32,
    notice: 'Favor missed: WARD SACRAMENT RUN. THE WARD CLAN FUNDAMENTALISTS found someone else.',
  });
  // The street job deadline also works: day 33 misses Moe and starts CLUB RUN.
  expect(result.timeline[29]).toEqual({
    day: 33,
    job: 'CLUB RUN',
    favor: null,
    destination: 'FT. LAUDERDALE',
    deadlineDay: 36,
    notice: "Job missed: MOE'S FIRST CALL. MOE found someone else.",
  });
  expect(result.favors).toEqual({ FL: true, GA: true, TX: true, AL: true, UT: true });
  expect(result.jobIndex).toBe(2);
  expect(result.cash).toBe(2000);
  expect(result.respect).toBe(0);
});

test('a Hostile faction ambush lets you pay a fine to walk away, and the button disables without cash', async ({ page }) => {
  await openGame(page);
  await page.evaluate(() => {
    state.cash = 5000;
    state.reputation.FL = FACTION_MIN_REPUTATION;
    state.inventory.weed = 1;
    state.costBasis.weed = 0;
    updateUI();
  });

  await travelTo(page, 'FT. LAUDERDALE');
  await expect(page.locator('#faction-attack-modal')).toBeVisible();
  await expect(page.locator('#faction-pay-btn')).toHaveText('PAY FINE ($2,000)');
  await expect(page.locator('#faction-pay-btn')).toBeEnabled();
  await page.locator('#faction-pay-btn').click();
  await expect(page.locator('#faction-attack-modal')).toBeHidden();
  await expect(page.locator('#game-message-text')).toHaveText('You paid the FLORIDA CARTEL $2,000 to walk away.');
  await expect(page.locator('#game-message')).toHaveAttribute('data-type', 'info');
  expect(await page.evaluate(() => ({
    day: state.day,
    location: state.location,
    cash: state.cash,
    health: state.health,
    weed: state.inventory.weed,
  }))).toEqual({ day: 2, location: 'FT. LAUDERDALE', cash: 3000, health: 100, weed: 1 });
  const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), SAVE_KEY);
  expect(saved.cash).toBe(3000);

  // The faction panel lists the fine option.
  await page.locator('#faction-panel-btn').click();
  await expect(page.locator('#faction-modal')).toBeVisible();
  await expect(page.locator('#faction-effects')).toContainText('You can pay a $2,000 fine on arrival to pass safely.');
  await page.locator('#faction-modal [aria-label="Close Faction"]').click();
  await expect(page.locator('#faction-modal')).toBeHidden();

  // With less than $2,000, the fine button is disabled.
  await page.evaluate(() => {
    state.cash = 1500;
    updateUI();
  });
  await travelTo(page, 'MIAMI');
  await expect(page.locator('#faction-attack-modal')).toBeVisible();
  await expect(page.locator('#faction-attack-title')).toHaveText('FLORIDA CARTEL AMBUSH!');
  await expect(page.locator('#faction-pay-btn')).toHaveText('PAY FINE ($2,000)');
  await expect(page.locator('#faction-pay-btn')).toBeDisabled();

  // The help text explains faction favors and the hostile fine.
  await page.evaluate(() => {
    document.getElementById('faction-attack-modal').classList.add('hidden');
  });
  await page.locator('#help-btn').click();
  await expect(page.locator('#howto-modal')).toBeVisible();
  await expect(page.locator('#howto-scroll')).toContainText('Friendly factions also give a hot price tip in their panel and one favor job per run');
  await expect(page.locator('#howto-scroll')).toContainText('In a Hostile ambush you can pay a $2,000 fine, run, or fight back.');
  await page.locator('#howto-start-btn').click();
  await expect(page.locator('#howto-modal')).toBeHidden();
});

test('older version 3 saves without favor data load and start a favor on the next day', async ({ page }) => {
  await openGame(page);
  await travelTo(page, 'FT. LAUDERDALE');
  await page.evaluate(key => {
    const saved = JSON.parse(localStorage.getItem(key));
    saved.day = 4;
    saved.location = 'MIAMI';
    saved.reputation.FL = 40;
    delete saved.favors;
    delete saved.job;
    delete saved.jobIndex;
    localStorage.setItem(key, JSON.stringify(saved));
  }, SAVE_KEY);

  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 4 / 30');
  await expect(page.locator('#street-job')).toBeHidden();
  expect(await page.evaluate(() => ({ favors: state.favors, job: state.job, jobIndex: state.jobIndex })))
    .toEqual({ favors: { FL: false, GA: false, TX: false, AL: false, UT: false }, job: null, jobIndex: 0 });

  await travelTo(page, 'FT. LAUDERDALE');
  await expect(page.locator('#day-text')).toHaveText('DAY 5 / 30');
  await expect(page.locator('#street-job')).toBeVisible();
  await expect(page.locator('#job-kind-label')).toHaveText('FACTION FAVOR');
  await expect(page.locator('#job-giver-name')).toHaveText('FLORIDA CARTEL');
  await expect(page.locator('#job-title')).toHaveText('CARTEL FLAKE RUN');
  await expect(page.locator('#job-deadline')).toHaveText('DUE DAY 9');
  expect(await page.evaluate(() => ({ favors: state.favors, factionState: state.job.factionState, favor: state.job.favor })))
    .toEqual({ favors: { FL: true, GA: false, TX: false, AL: false, UT: false }, factionState: 'FL', favor: true });
});
