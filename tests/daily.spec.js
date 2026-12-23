const { test, expect } = require('@playwright/test');

const BASE_URL = 'http://127.0.0.1:4173';
const SAVE_KEY = 'drugWarsSave';
const HISTORY_KEY = 'drugWarsRunHistory';
const DAILY_KEY = 'drugWarsDailyChallenge';
const DAILY_LINE = 'Drug Wars Daily 2026-12-20 | $51,000 | Day 30 | Survived 30 days | SYNDICATE BOSS';

function watchPage(page) {
  const diagnostics = { dialogs: [], errors: [] };
  page.on('dialog', async dialog => {
    diagnostics.dialogs.push(dialog.message());
    await dialog.accept();
  });
  page.on('pageerror', error => diagnostics.errors.push(`pageerror: ${error.message}`));
  page.on('console', message => {
    if (message.type() === 'error') diagnostics.errors.push(`console: ${message.text()}`);
  });
  return diagnostics;
}

function expectClean(diagnostics) {
  expect(diagnostics.dialogs, 'unexpected browser dialog').toEqual([]);
  expect(diagnostics.errors, 'browser errors').toEqual([]);
}

async function openPage(context, { iso = '2026-12-20T12:00:00Z', howToSeen = true, roll = 0.99 } = {}) {
  const page = await context.newPage();
  const diagnostics = watchPage(page);
  await page.addInitScript(({ fixedIso, seen, randomRoll }) => {
    const RealDate = Date;
    const fixedTime = new RealDate(fixedIso).getTime();
    class FixedDate extends RealDate {
      constructor(...args) {
        if (args.length === 0) super(fixedTime);
        else super(...args);
      }
      static now() { return fixedTime; }
    }
    window.Date = FixedDate;
    Math.random = () => randomRoll;
    try {
      sessionStorage.setItem('drugWarsBootSkipped', '1');
      if (seen) localStorage.setItem('drugWarsHowToSeen', '1');
    } catch {}
  }, { fixedIso: iso, seen: howToSeen, randomRoll: roll });
  await page.goto(`${BASE_URL}/`);
  await expect(page.locator('#boot-screen')).toBeHidden();
  return { page, diagnostics };
}

async function createPlayer(browser, options = {}) {
  const contextOptions = { viewport: options.viewport || { width: 390, height: 667 } };
  if (options.permissions) contextOptions.permissions = options.permissions;
  const context = await browser.newContext(contextOptions);
  const opened = await openPage(context, options);
  return { context, ...opened };
}

async function resolveArrival(page) {
  if (await page.locator('#police-modal').isVisible()) {
    await page.locator('#police-run-btn').click();
    await expect(page.locator('#police-modal')).toBeHidden();
  }
  if (await page.locator('#faction-attack-modal').isVisible()) {
    await page.locator('#faction-run-btn').click();
    await expect(page.locator('#faction-attack-modal')).toBeHidden();
  }
  if (await page.locator('#game-message-card').isVisible()) {
    await page.locator('#game-message-close').click();
  }
}

async function travelTo(page, destination) {
  await page.locator('#nav-travel').click();
  await expect(page.locator('#travel-modal')).toBeVisible();
  await page.locator('#travel-list > div').filter({ hasText: destination }).getByRole('button', { name: 'TRAVEL', exact: true }).click();
  await expect(page.locator('#travel-modal')).toBeHidden();
  await resolveArrival(page);
}

async function dailyFingerprint(page) {
  return page.evaluate(() => ({
    mode: state.mode,
    dailyDate: state.dailyDate,
    dailyRngState: state.dailyRngState,
    day: state.day,
    maxDays: state.maxDays,
    location: state.location,
    cash: state.cash,
    bank: state.bank,
    debt: state.debt,
    health: state.health,
    respect: state.respect,
    prices: JSON.parse(JSON.stringify(state.locationPrices)),
    eventIndex: EVENTS.indexOf(state.currentEvent),
    inventory: { ...state.inventory },
  }));
}

test('daily picker starts a fixed daily run with the same setup for every player', async ({ browser }) => {
  const first = await createPlayer(browser, { howToSeen: false, roll: 0.11 });
  const second = await createPlayer(browser, { iso: '2026-12-20T23:59:00Z', roll: 0.92 });
  const nextDay = await createPlayer(browser, { iso: '2026-12-21T00:01:00Z', roll: 0.5 });

  await expect(first.page.locator('#howto-modal')).toBeVisible();
  await expect(first.page.locator('#howto-mode-list button')).toHaveCount(3);
  const dailyBtn = first.page.locator('#howto-mode-list [data-mode="daily"]');
  await expect(dailyBtn).toHaveText('DAILY');
  await expect(dailyBtn).toHaveAttribute('aria-pressed', 'false');
  await dailyBtn.click();
  await expect(dailyBtn).toHaveAttribute('aria-pressed', 'true');
  await expect(first.page.locator('#howto-mode-desc')).toHaveText('One scored run per day. Everyone gets the same start, and the same choices give the same results on DEC 20, 2026 (UTC).');
  expect(await first.page.evaluate(() => RUN_MODES.daily.description)).toBe('One scored run per day. Everyone gets the same start, and the same choices give the same results.');
  await first.page.locator('#howto-start-btn').click();
  await expect(first.page.locator('#howto-modal')).toBeHidden();

  await expect(first.page.locator('#stat-mode')).toHaveText('DAILY CHALLENGE — DEC 20');
  const firstState = await dailyFingerprint(first.page);
  expect(firstState).toMatchObject({
    mode: 'daily', dailyDate: '2026-12-20', day: 1, maxDays: 30, location: 'MIAMI', cash: 2000, debt: 5500, respect: 0,
  });
  expect(Number.isInteger(firstState.dailyRngState)).toBe(true);
  const saved = await first.page.evaluate(key => JSON.parse(localStorage.getItem(key)), SAVE_KEY);
  expect(saved).toMatchObject({
    version: 3, mode: 'daily', dailyDate: '2026-12-20', dailyRngState: firstState.dailyRngState,
  });

  await second.page.evaluate(() => initGame('daily'));
  await expect(second.page.locator('#stat-mode')).toHaveText('DAILY CHALLENGE — DEC 20');
  expect(await dailyFingerprint(second.page)).toEqual(firstState);

  await nextDay.page.evaluate(() => initGame('daily'));
  await expect(nextDay.page.locator('#stat-mode')).toHaveText('DAILY CHALLENGE — DEC 21');
  const nextState = await dailyFingerprint(nextDay.page);
  expect(nextState.dailyDate).toBe('2026-12-21');
  expect(nextState.dailyRngState).not.toBe(firstState.dailyRngState);
  expect(nextState.prices).not.toEqual(firstState.prices);

  // The same actions give the same results for both players on the same date.
  await travelTo(first.page, 'FT. LAUDERDALE');
  await travelTo(second.page, 'FT. LAUDERDALE');
  const firstAfter = await dailyFingerprint(first.page);
  const secondAfter = await dailyFingerprint(second.page);
  expect(firstAfter.day).toBe(2);
  expect(secondAfter).toEqual(firstAfter);

  expectClean(first.diagnostics);
  expectClean(second.diagnostics);
  expectClean(nextDay.diagnostics);
  await first.context.close();
  await second.context.close();
  await nextDay.context.close();
});

test('daily records one scored run, copies the result line, and stays locked after reload', async ({ browser }) => {
  const player = await createPlayer(browser, {
    permissions: ['clipboard-read', 'clipboard-write'],
  });
  const { page } = player;

  await page.evaluate(() => {
    initGame('daily');
    state.day = 30;
    state.location = 'MIAMI';
    state.cash = 51000;
    state.bank = 1000;
    state.debt = 1000;
    state.respect = 150;
    updateUI();
    endGame(false);
  });

  await expect(page.locator('#gameover-modal')).toBeVisible();
  await expect(page.locator('#end-mode')).toHaveText('DAILY');
  await expect(page.locator('#gameover-freeplay-wrap')).toBeHidden();
  await expect(page.locator('#daily-result-wrap')).toBeVisible();
  await expect(page.locator('#daily-result-date')).toHaveText('DEC 20, 2026');
  await expect(page.locator('#daily-share-line')).toHaveText(DAILY_LINE);
  await expect(page.locator('#end-best-label')).toHaveText('PERSONAL BEST (DAILY):');
  await expect(page.locator('#end-best')).toHaveText('$51,000');
  await expect(page.locator('#end-new-best')).toBeVisible();
  await expect(page.locator('#run-history-list > div').first()).toContainText('DAILY • Day 30 • Survived 30 days');

  const storedDaily = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), DAILY_KEY);
  expect(storedDaily).toMatchObject({
    version: 1,
    results: {
      '2026-12-20': { score: 51000, day: 30, respect: 150, result: 'survived', location: 'MIAMI' },
    },
  });
  const history = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), HISTORY_KEY);
  expect(history.bestScores).toEqual({ classic: null, hard: null, daily: 51000, freeplay: null });
  expect(history.runs[0]).toMatchObject({ mode: 'daily', day: 30, score: 51000, result: 'survived' });

  const gameoverDailyBtn = page.locator('#gameover-mode-list [data-mode="daily"]');
  await expect(gameoverDailyBtn).toBeDisabled();
  await expect(gameoverDailyBtn).toHaveText('DAILY DONE');
  await expect(gameoverDailyBtn).toHaveAttribute('title', /complete for today/);
  await expect(page.locator('#gameover-mode-list [data-mode="classic"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#gameover-mode-desc')).toHaveText('The standard 30-day run. Start with $2,000 cash and $5,500 debt.');

  await page.locator('#daily-share-btn').click();
  await expect(page.locator('#daily-share-btn')).toHaveText('COPIED!');
  await expect(page.locator('#daily-share-status')).toHaveText('Copied to clipboard.');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(DAILY_LINE);

  expect(await page.evaluate(() => {
    selectRunMode('daily');
    return selectedRunMode;
  })).toBe('classic');

  await page.locator('#play-again-btn').click();
  await expect(page.locator('#gameover-modal')).toBeHidden();
  expect(await page.evaluate(() => ({ mode: state.mode, dailyDate: state.dailyDate, day: state.day, cash: state.cash }))).toEqual({
    mode: 'classic', dailyDate: null, day: 1, cash: 2000,
  });

  // A second daily start on the same date falls back to CLASSIC.
  expect(await page.evaluate(() => {
    initGame('daily');
    return { mode: state.mode, dailyDate: state.dailyDate };
  })).toEqual({ mode: 'classic', dailyDate: null });

  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
  expect(await page.evaluate(() => ({
    locked: hasCompletedDailyChallenge('2026-12-20'),
    stored: JSON.parse(localStorage.getItem('drugWarsDailyChallenge')).results['2026-12-20'].score,
    desc: getRunModeDescription('daily'),
  }))).toMatchObject({ locked: true, stored: 51000 });
  expect(await page.evaluate(() => getRunModeDescription('daily'))).toContain('Daily challenge complete for DEC 20, 2026');

  // Finish a CLASSIC run to reopen the end screen picker; DAILY stays disabled.
  await page.evaluate(() => {
    initGame();
    state.day = 2;
    state.cash = 100;
    state.bank = 0;
    state.debt = 0;
    endGame(true);
  });
  await expect(page.locator('#gameover-modal')).toBeVisible();
  await expect(page.locator('#daily-result-wrap')).toBeHidden();
  const pickerDailyBtn = page.locator('#gameover-mode-list [data-mode="daily"]');
  await expect(pickerDailyBtn).toBeDisabled();
  await expect(pickerDailyBtn).toHaveText('DAILY DONE');

  expectClean(player.diagnostics);
  await player.context.close();
});

test('a daily save resumes the same random state, so later rolls match an uninterrupted run', async ({ browser }) => {
  const uninterrupted = await createPlayer(browser);
  const resumed = await createPlayer(browser);
  await uninterrupted.page.evaluate(() => initGame('daily'));
  await resumed.page.evaluate(() => initGame('daily'));

  await travelTo(uninterrupted.page, 'FT. LAUDERDALE');
  await travelTo(uninterrupted.page, 'KEY LARGO');
  const expected = await dailyFingerprint(uninterrupted.page);

  await travelTo(resumed.page, 'FT. LAUDERDALE');
  const beforeReload = await dailyFingerprint(resumed.page);
  await expect(resumed.page.locator('#day-text')).toHaveText('DAY 2 / 30');
  const saved = await resumed.page.evaluate(key => JSON.parse(localStorage.getItem(key)), SAVE_KEY);
  expect(saved).toMatchObject({
    version: 3, mode: 'daily', dailyDate: '2026-12-20', dailyRngState: beforeReload.dailyRngState, day: 2, location: 'FT. LAUDERDALE',
  });

  await resumed.page.reload();
  await expect(resumed.page.locator('#boot-screen')).toBeHidden();
  await expect(resumed.page.locator('#stat-mode')).toHaveText('DAILY CHALLENGE — DEC 20');
  expect(await dailyFingerprint(resumed.page)).toEqual(beforeReload);

  await travelTo(resumed.page, 'KEY LARGO');
  expect(await dailyFingerprint(resumed.page)).toEqual(expected);
  expect(expected.day).toBe(3);
  expect(expected.location).toBe('KEY LARGO');

  expectClean(uninterrupted.diagnostics);
  expectClean(resumed.diagnostics);
  await uninterrupted.context.close();
  await resumed.context.close();
});

test('a new UTC date unlocks a new daily run while yesterday keeps its result', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 667 } });
  const first = await openPage(context, { iso: '2026-12-20T12:00:00Z' });
  await first.page.evaluate(() => {
    initGame('daily');
    state.day = 4;
    state.cash = 500;
    state.bank = 0;
    state.debt = 0;
    endGame(true);
  });
  const firstStored = await first.page.evaluate(key => JSON.parse(localStorage.getItem(key)), DAILY_KEY);
  expect(firstStored.results['2026-12-20']).toMatchObject({ score: 500, day: 4, result: 'police' });
  await first.page.close();

  const second = await openPage(context, { iso: '2026-12-21T00:00:05Z' });
  await expect(second.page.locator('#stat-mode')).toHaveText('CLASSIC MODE');
  const unlock = await second.page.evaluate(() => {
    renderRunModePicker();
    const button = document.querySelector('#gameover-mode-list [data-mode="daily"]');
    return {
      yesterday: hasCompletedDailyChallenge('2026-12-20'),
      today: hasCompletedDailyChallenge('2026-12-21'),
      disabled: button.disabled,
      text: button.textContent,
      desc: getRunModeDescription('daily'),
    };
  });
  expect(unlock).toMatchObject({
    yesterday: true, today: false, disabled: false, text: 'DAILY',
  });
  expect(unlock.desc).toContain('DEC 21, 2026');

  await second.page.evaluate(() => initGame('daily'));
  await expect(second.page.locator('#stat-mode')).toHaveText('DAILY CHALLENGE — DEC 21');
  expect(await second.page.evaluate(() => ({ mode: state.mode, dailyDate: state.dailyDate, day: state.day }))).toEqual({
    mode: 'daily', dailyDate: '2026-12-21', day: 1,
  });
  await second.page.evaluate(() => {
    state.day = 3;
    state.cash = 250;
    state.bank = 0;
    state.debt = 0;
    endGame(true);
  });
  const bothStored = await second.page.evaluate(key => JSON.parse(localStorage.getItem(key)), DAILY_KEY);
  expect(Object.keys(bothStored.results).sort()).toEqual(['2026-12-20', '2026-12-21']);
  expect(bothStored.results['2026-12-20']).toMatchObject({ score: 500, day: 4 });
  expect(bothStored.results['2026-12-21']).toMatchObject({ score: 250, day: 3 });

  expectClean(first.diagnostics);
  expectClean(second.diagnostics);
  await context.close();
});

test('daily history lists saved results, play streak, and best daily score', async ({ browser }) => {
  const player = await createPlayer(browser, { iso: '2026-12-22T12:00:00Z' });
  const { page } = player;

  await page.evaluate(() => {
    const base = { day: 30, respect: 60, result: 'survived', location: 'MIAMI', playedAt: 1766400000000 };
    recordDailyResult('2026-12-18', { ...base, score: 12000 });
    recordDailyResult('2026-12-19', { ...base, score: 30000 });
    recordDailyResult('2026-12-20', { ...base, score: 45000 });
    recordDailyResult('2026-12-21', { day: 5, respect: 10, result: 'police', location: 'MIAMI', playedAt: 1766400000000, score: -500 });
    initGame('daily');
    state.day = 30;
    state.cash = 40000;
    state.bank = 0;
    state.debt = 0;
    state.respect = 200;
    updateUI();
    endGame(false);
  });

  await expect(page.locator('#gameover-modal')).toBeVisible();
  await expect(page.locator('#daily-history-wrap')).toBeVisible();
  await expect(page.locator('#daily-history-count')).toHaveText('5 RESULTS');
  await expect(page.locator('#daily-history-best')).toHaveText('$45,000');
  await expect(page.locator('#daily-history-best-date')).toHaveText('DEC 20, 2026');
  await expect(page.locator('#daily-history-streak')).toHaveText('5 days');

  const rows = page.locator('#daily-history-list > div');
  await expect(rows).toHaveCount(5);
  expect(await rows.evaluateAll(items => items.map(item => item.dataset.date))).toEqual([
    '2026-12-22', '2026-12-21', '2026-12-20', '2026-12-19', '2026-12-18',
  ]);
  await expect(rows.nth(0)).toContainText('DEC 22, 2026');
  await expect(rows.nth(0)).toContainText('$40,000');
  await expect(rows.nth(0)).toContainText('Day 30');
  await expect(rows.nth(0)).toContainText('Survived 30 days');
  await expect(rows.nth(0)).toContainText('TODAY');
  await expect(rows.nth(1)).toContainText('DEC 21, 2026');
  await expect(rows.nth(1)).toContainText('-$500');
  await expect(rows.nth(1)).toContainText('IN DEBT TO THE MOB • Day 5 • Killed by police');
  await expect(rows.nth(1)).not.toContainText('TODAY');
  await expect(rows.nth(2)).toContainText('DEC 20, 2026');
  await expect(rows.nth(2)).toContainText('$45,000');

  // The history also shows on later end screens from other modes.
  await page.locator('#play-again-btn').click();
  await expect(page.locator('#gameover-modal')).toBeHidden();
  await page.evaluate(() => {
    initGame();
    state.day = 2;
    state.cash = 100;
    state.bank = 0;
    state.debt = 0;
    updateUI();
    endGame(true);
  });
  await expect(page.locator('#daily-result-wrap')).toBeHidden();
  await expect(page.locator('#daily-history-wrap')).toBeVisible();
  await expect(page.locator('#daily-history-count')).toHaveText('5 RESULTS');
  await expect(page.locator('#daily-history-streak')).toHaveText('5 days');
  await expect(page.locator('#daily-history-list > div').first()).toContainText('DEC 22, 2026');

  expectClean(player.diagnostics);
  await player.context.close();
});

test('daily history stays hidden without saved results, and streak handles gaps and month ends', async ({ browser }) => {
  const player = await createPlayer(browser, { iso: '2026-12-22T12:00:00Z' });
  const { page } = player;

  await expect(page.locator('#daily-history-wrap')).toBeHidden();
  await page.evaluate(() => {
    initGame();
    state.day = 2;
    state.cash = 100;
    state.bank = 0;
    state.debt = 0;
    updateUI();
    endGame(true);
  });
  await expect(page.locator('#gameover-modal')).toBeVisible();
  await expect(page.locator('#daily-history-wrap')).toBeHidden();

  const summary = await page.evaluate(() => {
    const empty = getDailyHistorySummary();
    const base = { day: 30, respect: 60, result: 'survived', location: 'MIAMI', playedAt: 1766400000000 };
    recordDailyResult('2026-12-19', { ...base, score: 5000 });
    recordDailyResult('2026-12-20', { ...base, score: 9000 });
    recordDailyResult('2026-12-21', { ...base, score: 4000 });
    const alive = getDailyHistorySummary();
    recordDailyResult('2026-12-21', { ...base, score: 9000 });
    const tied = getDailyHistorySummary();
    return {
      empty,
      alive: {
        entries: alive.entries.map(entry => entry.date),
        bestScore: alive.bestScore,
        bestDate: alive.bestDate,
        streak: alive.streak,
      },
      tied: { bestScore: tied.bestScore, bestDate: tied.bestDate },
      gapToday: getDailyPlayStreak(['2026-12-18', '2026-12-19', '2026-12-21', '2026-12-22'], '2026-12-22'),
      missedYesterday: getDailyPlayStreak(['2026-12-20', '2026-12-22'], '2026-12-22'),
      expired: getDailyPlayStreak(['2026-12-20'], '2026-12-22'),
      monthBoundary: getDailyPlayStreak(['2026-11-30', '2026-12-01'], '2026-12-01'),
    };
  });
  expect(summary).toEqual({
    empty: { entries: [], bestScore: null, bestDate: null, streak: 0 },
    alive: {
      entries: ['2026-12-21', '2026-12-20', '2026-12-19'],
      bestScore: 9000,
      bestDate: '2026-12-20',
      streak: 3,
    },
    tied: { bestScore: 9000, bestDate: '2026-12-21' },
    gapToday: 2,
    missedYesterday: 1,
    expired: 0,
    monthBoundary: 2,
  });

  expectClean(player.diagnostics);
  await player.context.close();
});
