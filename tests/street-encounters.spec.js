const { test, expect } = require('@playwright/test');

const SAVE_KEY = 'drugWarsSave';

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

async function createPlayer(browser, { iso = '2026-12-20T12:00:00Z', roll = 0.99 } = {}) {
  const context = await browser.newContext({ viewport: { width: 390, height: 667 } });
  const page = await context.newPage();
  const diagnostics = watchPage(page);
  await page.addInitScript(({ fixedIso, randomRoll }) => {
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
      localStorage.setItem('drugWarsHowToSeen', '1');
    } catch {}
  }, { fixedIso: iso, randomRoll: roll });
  await page.goto('/');
  await expect(page.locator('#boot-screen')).toBeHidden();
  return { context, page, diagnostics };
}

async function travel(page, destination) {
  await page.locator('#nav-travel').click();
  await expect(page.locator('#travel-modal')).toBeVisible();
  await page.locator('#travel-list > div')
    .filter({ hasText: destination })
    .getByRole('button', { name: 'TRAVEL', exact: true })
    .click();
  await expect(page.locator('#travel-modal')).toBeHidden();
}

async function readCard(page) {
  return page.evaluate(() => ({
    title: document.getElementById('street-encounter-title').textContent,
    city: document.getElementById('street-encounter-city').textContent,
    text: document.getElementById('street-encounter-text').textContent,
    choices: [...document.querySelectorAll('#street-encounter-choices button')].map(button => {
      const spans = button.querySelectorAll('span');
      return {
        id: button.id,
        label: spans[0] ? spans[0].textContent : '',
        effect: spans[1] ? spans[1].textContent : '',
        disabled: button.disabled,
      };
    }),
    day: state.day,
    location: state.location,
    cash: state.cash,
    health: state.health,
    respect: state.respect,
    rng: state.dailyRngState,
  }));
}

test('daily arrivals show the same fixed street encounter card for every player', async ({ browser }) => {
  const first = await createPlayer(browser, { roll: 0.01 });
  const second = await createPlayer(browser, { roll: 0.99 });
  await first.page.evaluate(() => initGame('daily'));
  await second.page.evaluate(() => initGame('daily'));
  await expect(first.page.locator('#stat-mode')).toHaveText('DAILY CHALLENGE — DEC 20');
  await expect(second.page.locator('#stat-mode')).toHaveText('DAILY CHALLENGE — DEC 20');

  const expected = await first.page.evaluate(() => {
    const card = getStreetEncounterForArrival('PANAMA CITY', 2, '2026-12-20');
    const again = getStreetEncounterForArrival('PANAMA CITY', 2, '2026-12-20');
    return {
      card: card ? { id: card.id, title: card.title, text: card.text, labels: card.choices.map(choice => choice.label) } : null,
      repeatId: again ? again.id : null,
      ftLauderdaleSameDate: getStreetEncounterForArrival('FT. LAUDERDALE', 2, '2026-12-20'),
      jacksonvilleSameDate: getStreetEncounterForArrival('JACKSONVILLE', 2, '2026-12-20')?.id ?? null,
      jacksonvilleNextDate: getStreetEncounterForArrival('JACKSONVILLE', 2, '2026-12-21')?.id ?? null,
      panamaNextDate: getStreetEncounterForArrival('PANAMA CITY', 2, '2026-12-21')?.id ?? null,
      panamaNextDay: getStreetEncounterForArrival('PANAMA CITY', 3, '2026-12-20')?.id ?? null,
    };
  });
  expect(expected.card).not.toBeNull();
  expect(expected.card.id).toBe('flat-tire');
  expect(expected.repeatId).toBe('flat-tire');
  // The fixed card changes with the date and the day.
  expect(expected.ftLauderdaleSameDate).toBeNull();
  expect(expected.jacksonvilleSameDate).toBe('alley-doc');
  expect(expected.jacksonvilleNextDate).toBe('taco-cart');
  expect(expected.panamaNextDate).toBeNull();
  expect(expected.panamaNextDay).toBeNull();

  await travel(first.page, 'PANAMA CITY');
  await travel(second.page, 'PANAMA CITY');

  for (const player of [first, second]) {
    await expect(player.page.locator('#street-encounter-modal')).toBeVisible();
  }
  const firstCard = await readCard(first.page);
  const secondCard = await readCard(second.page);
  expect(firstCard).toEqual(secondCard);
  expect(firstCard).toMatchObject({
    title: 'FLAT TIRE',
    city: 'PANAMA CITY',
    text: expected.card.text,
    day: 2,
    location: 'PANAMA CITY',
    cash: 2000,
    health: 100,
    respect: 0,
  });
  expect(firstCard.choices).toEqual([
    { id: 'street-encounter-choice-0', label: 'PATCH HIS TIRE FOR $30', effect: 'Cost $30 • Respect +3', disabled: false },
    { id: 'street-encounter-choice-1', label: 'SELL HIM YOUR SPARE FOR $80', effect: 'Reward $80 • Respect -2', disabled: false },
  ]);
  expect(firstCard.rng).toBe(secondCard.rng);
  expect(Number.isInteger(firstCard.rng)).toBe(true);

  expectClean(first.diagnostics);
  expectClean(second.diagnostics);
  await first.context.close();
  await second.context.close();
});

test('a daily street encounter choice applies its cost or reward and keeps the daily roll state', async ({ browser }) => {
  const player = await createPlayer(browser);
  const { page } = player;
  await page.evaluate(() => {
    initGame('daily');
    state.health = 80;
    updateUI();
    saveGame();
  });

  await travel(page, 'JACKSONVILLE');
  await expect(page.locator('#street-encounter-modal')).toBeVisible();
  const before = await readCard(page);
  expect(before).toMatchObject({ title: 'ALLEY DOC', city: 'JACKSONVILLE', day: 2, cash: 2000, health: 80, respect: 0 });
  expect(before.choices).toEqual([
    { id: 'street-encounter-choice-0', label: 'PAY $75 FOR A PATCH-UP', effect: 'Cost $75 • Health +15', disabled: false },
    { id: 'street-encounter-choice-1', label: 'SELL PLASMA FOR $90', effect: 'Reward $90 • Health -10', disabled: false },
  ]);

  await page.locator('#street-encounter-choice-0').click();
  await expect(page.locator('#street-encounter-modal')).toBeHidden();
  const after = await readCard(page);
  expect(after).toMatchObject({ day: 2, location: 'JACKSONVILLE', cash: 1925, health: 95, respect: 0, rng: before.rng });
  expect(await page.evaluate(() => pendingStreetEncounter)).toBeNull();
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)), SAVE_KEY)).toMatchObject({
    mode: 'daily', dailyDate: '2026-12-20', day: 2, location: 'JACKSONVILLE', cash: 1925, health: 95, respect: 0,
  });
  await expect(page.locator('#game-message-text')).toHaveText('ALLEY DOC: Cost $75 • Health +15.');
  await expect(page.locator('#game-message')).toHaveAttribute('data-type', 'info');

  expectClean(player.diagnostics);
  await player.context.close();
});

test('a cash cost choice is disabled when cash is short, and the reward choice still works', async ({ browser }) => {
  const player = await createPlayer(browser);
  const { page } = player;
  await page.evaluate(() => {
    initGame('daily');
    state.cash = 0;
    updateUI();
    saveGame();
  });

  await travel(page, 'PANAMA CITY');
  await expect(page.locator('#street-encounter-modal')).toBeVisible();
  const before = await readCard(page);
  expect(before.choices[0]).toEqual({
    id: 'street-encounter-choice-0',
    label: 'PATCH HIS TIRE FOR $30',
    effect: 'Cost $30 • Respect +3 • NEED MORE CASH',
    disabled: true,
  });
  expect(before.choices[1]).toEqual({
    id: 'street-encounter-choice-1',
    label: 'SELL HIM YOUR SPARE FOR $80',
    effect: 'Reward $80 • Respect -2',
    disabled: false,
  });
  await expect(page.locator('#street-encounter-choice-0')).toBeDisabled();

  await page.locator('#street-encounter-choice-1').click();
  await expect(page.locator('#street-encounter-modal')).toBeHidden();
  const after = await readCard(page);
  expect(after).toMatchObject({ day: 2, location: 'PANAMA CITY', cash: 80, health: 100, respect: 0, rng: before.rng });
  await expect(page.locator('#game-message-text')).toHaveText('FLAT TIRE: Reward $80 • Respect -2.');

  expectClean(player.diagnostics);
  await player.context.close();
});

test('some daily arrivals have no street encounter, and every card has two small choices', async ({ browser }) => {
  const player = await createPlayer(browser);
  const { page } = player;
  await page.evaluate(() => initGame('daily'));

  const report = await page.evaluate(() => {
    const problems = [];
    const seen = new Set();
    let triggers = 0;
    let total = 0;
    for (const city of LOCATION_NAMES) {
      for (let day = 2; day <= MAX_DAYS; day += 1) {
        total += 1;
        const roll = getStreetEncounterRoll(`street-encounter-v1:2026-12-20:${day}:${city}`);
        const card = getStreetEncounterCardForRoll(roll);
        if (card) {
          triggers += 1;
          seen.add(card.id);
        }
        const fixed = getStreetEncounterForArrival(city, day, '2026-12-20');
        if ((fixed ? fixed.id : null) !== (card ? card.id : null)) problems.push(`not fixed: ${city} day ${day}`);
      }
    }
    for (const card of STREET_ENCOUNTER_CARDS) {
      if (!card.id || !card.title || !card.text) problems.push(`missing card fields: ${card.id}`);
      if (!Array.isArray(card.choices) || card.choices.length !== 2) {
        problems.push(`card choices: ${card.id}`);
        continue;
      }
      for (const choice of card.choices) {
        const effects = choice.effects || {};
        const values = [effects.cash, effects.health, effects.respect].filter(value => typeof value === 'number' && value !== 0);
        if (!choice.label || values.length === 0) problems.push(`no cost or reward: ${card.id}`);
        if (values.some(value => Math.abs(value) > 150)) problems.push(`effect too big: ${card.id}`);
      }
    }
    return {
      cardCount: STREET_ENCOUNTER_CARDS.length,
      chance: STREET_ENCOUNTER_CHANCE,
      triggers,
      total,
      rate: triggers / total,
      seen: [...seen].sort(),
      problems,
    };
  });
  expect(report.problems).toEqual([]);
  expect(report.cardCount).toBeGreaterThanOrEqual(8);
  expect(report.chance).toBeGreaterThan(0);
  expect(report.chance).toBeLessThan(0.5);
  expect(report.rate).toBeGreaterThan(0.15);
  expect(report.rate).toBeLessThan(0.35);
  expect(report.seen).toHaveLength(report.cardCount);

  // FT. LAUDERDALE on day 2 has no fixed Daily card for DEC 20.
  await travel(page, 'FT. LAUDERDALE');
  await expect(page.locator('#street-encounter-modal')).toBeHidden();
  expect(await page.evaluate(() => ({ day: state.day, pending: pendingStreetEncounter }))).toEqual({ day: 2, pending: null });

  expectClean(player.diagnostics);
  await player.context.close();
});

test('classic arrivals roll the street encounter with the run random', async ({ browser }) => {
  const player = await createPlayer(browser, { roll: 0.99 });
  const { page } = player;
  await page.evaluate(() => {
    initGame('classic');
    state.cash = 500;
    updateUI();
    saveGame();
  });

  // A high roll gives no card.
  await travel(page, 'FT. LAUDERDALE');
  await expect(page.locator('#street-encounter-modal')).toBeHidden();
  expect(await page.evaluate(() => pendingStreetEncounter)).toBeNull();

  // Roll 0 picks the first card: ALLEY DOC.
  await page.evaluate(() => { Math.random = () => 0; });
  await travel(page, 'KEY LARGO');
  await expect(page.locator('#street-encounter-modal')).toBeVisible();
  const card = await readCard(page);
  expect(card).toMatchObject({ title: 'ALLEY DOC', city: 'KEY LARGO', day: 3, cash: 500, health: 100, respect: 0 });
  expect(card.choices[1]).toEqual({
    id: 'street-encounter-choice-1',
    label: 'SELL PLASMA FOR $90',
    effect: 'Reward $90 • Health -10',
    disabled: false,
  });

  await page.locator('#street-encounter-choice-1').click();
  await expect(page.locator('#street-encounter-modal')).toBeHidden();
  expect(await readCard(page)).toMatchObject({ day: 3, location: 'KEY LARGO', cash: 590, health: 90, respect: 0 });
  await expect(page.locator('#game-message-text')).toHaveText('ALLEY DOC: Reward $90 • Health -10.');

  expectClean(player.diagnostics);
  await player.context.close();
});

test('the street encounter card fits a small phone, scrolls on a short screen, and keeps both choices tappable', async ({ browser }) => {
  const player = await createPlayer(browser);
  const { page } = player;
  await page.setViewportSize({ width: 320, height: 568 });
  await page.evaluate(() => {
    initGame('daily');
    state.cash = 0;
    document.documentElement.classList.add('large-text');
    updateUI();
    saveGame();
  });

  await travel(page, 'PANAMA CITY');
  await expect(page.locator('#street-encounter-modal')).toBeVisible();
  const smallLayout = await page.evaluate(() => {
    const modal = document.getElementById('street-encounter-modal');
    const card = modal.querySelector('.card-3d');
    const problems = [];
    const xOver = el => el.scrollWidth > el.clientWidth + 1;
    for (const cardData of STREET_ENCOUNTER_CARDS) {
      openStreetEncounterModal(cardData);
      if (xOver(modal)) problems.push(`${cardData.id}: modal overflow`);
      if (xOver(card)) problems.push(`${cardData.id}: card overflow`);
      for (const button of document.querySelectorAll('#street-encounter-choices button')) {
        const rect = button.getBoundingClientRect();
        if (xOver(button)) problems.push(`${cardData.id}: button overflow`);
        if (rect.left < 0 || rect.right > innerWidth) problems.push(`${cardData.id}: button off screen`);
        if (rect.top < 0 || rect.bottom > innerHeight) problems.push(`${cardData.id}: button clipped`);
        if (rect.height < 44) problems.push(`${cardData.id}: small tap target`);
      }
    }
    openStreetEncounterModal(getStreetEncounterForArrival('PANAMA CITY', 2, '2026-12-20'));
    return { problems, title: document.getElementById('street-encounter-title').textContent };
  });
  expect(smallLayout.problems).toEqual([]);
  expect(smallLayout.title).toBe('FLAT TIRE');

  // On a very short screen the modal scrolls, so the reward choice stays reachable.
  await page.setViewportSize({ width: 320, height: 240 });
  const shortLayout = await page.evaluate(() => {
    const modal = document.getElementById('street-encounter-modal');
    const card = modal.querySelector('.card-3d');
    return {
      overflowY: getComputedStyle(modal).overflowY,
      scrollable: modal.scrollHeight > modal.clientHeight,
      cardTop: Math.round(card.getBoundingClientRect().top),
    };
  });
  expect(shortLayout.overflowY).toBe('auto');
  expect(shortLayout.scrollable).toBe(true);
  expect(shortLayout.cardTop).toBeGreaterThanOrEqual(0);

  await page.locator('#street-encounter-choice-1').scrollIntoViewIfNeeded();
  await expect(page.locator('#street-encounter-choice-1')).toBeInViewport({ ratio: 1 });
  await page.locator('#street-encounter-choice-1').click();
  await expect(page.locator('#street-encounter-modal')).toBeHidden();
  expect(await readCard(page)).toMatchObject({ day: 2, location: 'PANAMA CITY', cash: 80, health: 100, respect: 0 });
  expect(await page.evaluate(() => pendingStreetEncounter)).toBeNull();

  expectClean(player.diagnostics);
  await player.context.close();
});

test('a daily street encounter card saves with the run and reopens after a reload with the same roll state', async ({ browser }) => {
  const player = await createPlayer(browser);
  const { page } = player;
  await page.evaluate(() => initGame('daily'));

  await travel(page, 'PANAMA CITY');
  await expect(page.locator('#street-encounter-modal')).toBeVisible();
  const before = await readCard(page);
  expect(before).toMatchObject({ title: 'FLAT TIRE', city: 'PANAMA CITY', day: 2, location: 'PANAMA CITY', cash: 2000, health: 100, respect: 0 });
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)).pendingArrival, SAVE_KEY)).toEqual({
    type: 'street-encounter', cardId: 'flat-tire',
  });

  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#street-encounter-modal')).toBeVisible();
  expect(await readCard(page)).toEqual(before);
  expect(await page.evaluate(() => pendingStreetEncounter?.card.id ?? null)).toBe('flat-tire');

  await page.locator('#street-encounter-choice-0').click();
  await expect(page.locator('#street-encounter-modal')).toBeHidden();
  expect(await page.evaluate(() => pendingStreetEncounter)).toBeNull();
  expect(await readCard(page)).toMatchObject({ day: 2, location: 'PANAMA CITY', cash: 1970, health: 100, respect: 3, rng: before.rng });
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)).pendingArrival, SAVE_KEY)).toBeNull();

  expectClean(player.diagnostics);
  await player.context.close();
});

test('a classic street encounter card reopens after a reload without rolling a new card', async ({ browser }) => {
  const player = await createPlayer(browser, { roll: 0.99 });
  const { page } = player;
  await page.evaluate(() => {
    initGame('classic');
    state.cash = 500;
    updateUI();
    saveGame();
    Math.random = () => 0;
  });

  // Roll 0 picks ALLEY DOC for this arrival.
  await travel(page, 'KEY LARGO');
  await expect(page.locator('#street-encounter-modal')).toBeVisible();
  const before = await readCard(page);
  expect(before).toMatchObject({ title: 'ALLEY DOC', city: 'KEY LARGO', day: 2, cash: 500, health: 100, respect: 0 });
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)).pendingArrival, SAVE_KEY)).toEqual({
    type: 'street-encounter', cardId: 'alley-doc',
  });

  // The reload restores Math.random to 0.99, but the saved card must stay ALLEY DOC.
  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#street-encounter-modal')).toBeVisible();
  expect(await page.evaluate(() => Math.random())).toBe(0.99);
  expect(await readCard(page)).toEqual(before);

  await page.locator('#street-encounter-choice-1').click();
  await expect(page.locator('#street-encounter-modal')).toBeHidden();
  expect(await readCard(page)).toMatchObject({ day: 2, location: 'KEY LARGO', cash: 590, health: 90, respect: 0 });
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)).pendingArrival, SAVE_KEY)).toBeNull();

  expectClean(player.diagnostics);
  await player.context.close();
});
