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

  // Fixed 0.5 gives every drug its middle price and no price event.
  await page.addInitScript(() => {
    Math.random = () => 0.5;
    try {
      sessionStorage.setItem('drugWarsBootSkipped', '1');
      localStorage.setItem('drugWarsHowToSeen', '1');
    } catch {}
  });

  await page.goto('/');
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
});

test.afterEach(async ({ page }) => {
  expect(page._errors, 'browser errors').toEqual([]);
});

async function readState(page) {
  return page.evaluate(() => ({
    day: state.day,
    location: state.location,
    cash: state.cash,
    health: state.health,
    respect: state.respect,
    high: state.high ? { ...state.high } : null,
    comeDown: state.comeDown,
    inventory: { ...state.inventory },
  }));
}

async function setRandom(page, value) {
  await page.evaluate(roll => { Math.random = () => roll; }, value);
}

async function openMarket(page) {
  await page.locator('#nav-market').click();
  await expect(page.locator('#street-market-modal')).toBeVisible();
}

async function closeMarket(page) {
  await page.locator('#street-market-modal [aria-label="Close Street Market"]').click();
  await expect(page.locator('#street-market-modal')).toBeHidden();
}

async function tradeInMarket(page, drugName, mode, qty) {
  const card = page.locator('#market-list > div').filter({ hasText: drugName });
  await card.getByRole('button', { name: mode, exact: true }).click();
  await expect(page.locator('#trade-modal')).toBeVisible();
  await expect(page.locator('#modal-title')).toHaveText(`${mode} ${drugName}`);
  if (qty === 'MAX') {
    await page.locator('#trade-modal button').filter({ hasText: /^MAX$/ }).click();
  } else {
    await page.locator('#trade-qty').fill(String(qty));
  }
  await page.locator('#modal-action-btn').click();
  await expect(page.locator('#trade-modal')).toBeHidden();
}

async function travelWithoutRaid(page, destination) {
  await setRandom(page, 0.99);
  await page.locator('#nav-travel').click();
  await expect(page.locator('#travel-modal')).toBeVisible();
  await page.locator('#travel-list > div').filter({ hasText: destination }).getByRole('button', { name: 'TRAVEL', exact: true }).click();
  await expect(page.locator('#travel-modal')).toBeHidden();
  await expect(page.locator('#police-modal')).toBeHidden();
}

async function setTravelRandom(page, priceRoll, raidRoll = 0.99) {
  await page.evaluate(({ priceRoll: prices, raidRoll: raid }) => {
    let remaining = LOCATIONS.length * DRUG_DATA.length + (prices < 0.4 ? 2 : 1);
    Math.random = () => (remaining-- > 0 ? prices : raid);
  }, { priceRoll, raidRoll });
}

async function travelWithRaid(page, destination, raidRoll) {
  await setTravelRandom(page, 0.5, raidRoll);
  await page.locator('#nav-travel').click();
  await expect(page.locator('#travel-modal')).toBeVisible();
  await page.locator('#travel-list > div').filter({ hasText: destination }).getByRole('button', { name: 'TRAVEL', exact: true }).click();
  await expect(page.locator('#travel-modal')).toBeHidden();
}

async function buyDrug(page, drugName, qty = 1) {
  await openMarket(page);
  await tradeInMarket(page, drugName, 'BUY', qty);
  await closeMarket(page);
}

test('every drug has a high with a duration, a bonus, a downside, and active effects', async ({ page }) => {
  const drugs = await page.evaluate(() => getAllDrugs().map(drug => ({
    id: drug.id,
    name: drug.name,
    high: drug.high,
  })));

  expect(drugs.map(drug => drug.id)).toEqual([
    'cocaine', 'heroin', 'acid', 'weed', 'speed', 'ludes', 'pcp', 'peyote',
    'painkillers', 'morphine', 'crystal-meth', 'flake', 'syrup', 'redrock', 'moonshine',
  ]);

  for (const drug of drugs) {
    expect(drug.high, `${drug.id} high`).toBeTruthy();
    expect(Number.isInteger(drug.high.days), `${drug.id} days`).toBe(true);
    expect(drug.high.days).toBeGreaterThanOrEqual(2);
    expect(drug.high.days).toBeLessThanOrEqual(4);
    expect(typeof drug.high.bonus).toBe('string');
    expect(drug.high.bonus.length).toBeGreaterThan(0);
    expect(typeof drug.high.downside).toBe('string');
    expect(drug.high.downside.length).toBeGreaterThan(0);
    expect(drug.high.effects, `${drug.id} effects`).toBeTruthy();
    const changed = Object.entries(drug.high.effects).filter(([key, value]) => {
      const neutral = { sellMult: 1, buyMult: 1, escapeBonus: 0, fightBonus: 0, raidDelta: 0, fineMult: 1, respectMult: 1, healthPerDay: 0 }[key];
      return value !== neutral;
    });
    expect(changed.length, `${drug.id} has active effects`).toBeGreaterThan(0);
  }
});

test('buying a drug starts the high, keeps the stoned avatar for the full high, and ends after the high days', async ({ page }) => {
  await page.evaluate(() => { state.cash = 50000; updateUI(); });
  await buyDrug(page, 'WEED', 1);

  let s = await readState(page);
  expect(s.high).toEqual({ drugId: 'weed', remaining: 2, dose: 1, city: 'MIAMI' });
  await expect(page.locator('#player-avatar')).toHaveAttribute('alt', 'Player avatar: stoned');
  await expect(page.locator('#player-avatar')).toHaveAttribute('src', './assets/avatars/avatar-stoned-128.png');
  await expect(page.locator('#high-status-row')).toBeVisible();
  await expect(page.locator('#stat-high-drug')).toHaveText('WEED');
  await expect(page.locator('#stat-high-days')).toHaveText('2 DAYS LEFT');
  await expect(page.locator('#stat-high-effects')).toHaveText('Bonus: +15% fight odds. Downside: +5% police raid chance.');
  await expect(page.locator('#high-chip')).toBeVisible();
  await expect(page.locator('#high-chip-drug')).toHaveText('WEED');
  await expect(page.locator('#high-chip-days')).toHaveText('2 DAYS LEFT');

  await openMarket(page);
  await expect(page.locator('#market-list > div').filter({ hasText: 'WEED' })).toContainText('HIGH • 2D');
  await closeMarket(page);

  // The stoned face is tied to the high, not to the old 2-second reaction timer.
  await page.waitForTimeout(2300);
  await expect(page.locator('#player-avatar')).toHaveAttribute('alt', 'Player avatar: stoned');

  await page.locator('#trap-house-btn').click();
  await expect(page.locator('#trap-house-modal')).toBeVisible();
  await expect(page.locator('#trap-avatar')).toHaveAttribute('alt', 'Player avatar: stoned');
  await expect(page.locator('#trap-status')).toHaveText('STONED');
  await expect(page.locator('#trap-high')).toHaveText('WEED — 2 days left');
  await expect(page.locator('#trap-high-effects')).toHaveText('Bonus: +15% fight odds. Downside: +5% police raid chance.');
  await page.locator('#trap-house-modal [aria-label="Close Trap House"]').click();
  await expect(page.locator('#trap-house-modal')).toBeHidden();

  await travelWithoutRaid(page, 'FT. LAUDERDALE');
  s = await readState(page);
  expect(s.high).toEqual({ drugId: 'weed', remaining: 1, dose: 1, city: 'MIAMI' });
  await expect(page.locator('#stat-high-days')).toHaveText('1 DAY LEFT');
  await expect(page.locator('#high-chip-days')).toHaveText('1 DAY LEFT');
  await expect(page.locator('#player-avatar')).toHaveAttribute('alt', 'Player avatar: stoned');

  await travelWithoutRaid(page, 'KEY LARGO');
  s = await readState(page);
  expect(s.high).toBeNull();
  expect(s.comeDown).toBe(1);
  await expect(page.locator('#player-avatar')).toHaveAttribute('alt', 'Player avatar: neutral');
  await expect(page.locator('#high-status-row')).toBeHidden();
  await expect(page.locator('#come-down-row')).toBeVisible();
  await expect(page.locator('#stat-come-down-days')).toHaveText('1 DAY LEFT');
  await expect(page.locator('#high-chip')).toBeVisible();
  await expect(page.locator('#high-chip-drug')).toHaveText('COME-DOWN');
  await expect(page.locator('#high-chip-days')).toHaveText('1 DAY LEFT');

  await travelWithoutRaid(page, 'PALM BAY');
  s = await readState(page);
  expect(s.comeDown).toBe(0);
  await expect(page.locator('#come-down-row')).toBeHidden();
  await expect(page.locator('#high-chip')).toBeHidden();
});

test('high chip stays inside the viewport on short phones and while scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.evaluate(() => { state.cash = 50000; updateUI(); });
  await expect(page.locator('#high-chip')).toBeHidden();
  await buyDrug(page, 'WEED', 1);

  const inView = async () => page.evaluate(() => {
    const chip = document.getElementById('high-chip');
    const rect = chip.getBoundingClientRect();
    return { visible: !chip.classList.contains('hidden'), top: Math.round(rect.top), bottom: Math.round(rect.bottom), vh: innerHeight, scrollW: document.documentElement.scrollWidth, vw: innerWidth };
  });
  let box = await inView();
  expect(box.visible).toBe(true);
  expect(box.top).toBeGreaterThanOrEqual(0);
  expect(box.bottom).toBeLessThanOrEqual(box.vh);
  expect(box.scrollW).toBeLessThanOrEqual(box.vw);

  // Scroll the play area down: the sticky chip stays at the top of the screen.
  await page.evaluate(() => { document.getElementById('main-play-space').scrollTop = 400; });
  box = await inView();
  expect(box.top).toBeGreaterThanOrEqual(0);
  expect(box.bottom).toBeLessThanOrEqual(box.vh);
  await expect(page.locator('#high-chip')).toBeVisible();
});

test('trade sheet shows the high duration, bonus, and downside before you buy', async ({ page }) => {
  await openMarket(page);
  const card = page.locator('#market-list > div').filter({ hasText: 'COCAINE' });
  await card.getByRole('button', { name: 'BUY', exact: true }).click();
  await expect(page.locator('#trade-modal')).toBeVisible();
  await expect(page.locator('#modal-high-title')).toHaveText('HIGH — 3 DAYS (STARTS WHEN YOU BUY)');
  await expect(page.locator('#modal-high-range')).toHaveText('ACTIVE DAYS 1–3 • ENDS ON DAY 4');
  await expect(page.locator('#modal-high-tolerance')).toBeHidden();
  await expect(page.locator('#modal-high-bonus')).toHaveText('Bonus: +20% sale prices in other cities');
  await expect(page.locator('#modal-high-downside')).toHaveText('Downside: -6 health each day');
  // The cocaine high pays in other cities, not in the city where the high starts.
  const cocaineRows = page.locator('#modal-high-numbers p');
  await expect(cocaineRows).toHaveCount(2);
  await expect(cocaineRows.nth(0)).toContainText('Sale prices in other cities');
  await expect(cocaineRows.nth(0)).toContainText('×1 → ×1.2');
  await expect(cocaineRows.nth(1)).toContainText('Health each day');
  await expect(cocaineRows.nth(1)).toContainText('0 → -6');
  await page.locator('#trade-modal [aria-label="Close Trade Sheet"]').click();
  await expect(page.locator('#trade-modal')).toBeHidden();

  const weedCard = page.locator('#market-list > div').filter({ hasText: 'WEED' });
  await weedCard.getByRole('button', { name: 'BUY', exact: true }).click();
  await expect(page.locator('#modal-high-title')).toHaveText('HIGH — 2 DAYS (STARTS WHEN YOU BUY)');
  await expect(page.locator('#modal-high-range')).toHaveText('ACTIVE DAYS 1–2 • ENDS ON DAY 3');
  await expect(page.locator('#modal-high-bonus')).toHaveText('Bonus: +15% fight odds');
  await expect(page.locator('#modal-high-downside')).toHaveText('Downside: +5% police raid chance');
  // MIAMI: fight odds 15% + 15% = 30%; raid chance 40% + 5% = 45%.
  const weedRows = page.locator('#modal-high-numbers p');
  await expect(weedRows).toHaveCount(2);
  await expect(weedRows.nth(0)).toContainText('Police fight odds');
  await expect(weedRows.nth(0)).toContainText('15% → 30%');
  await expect(weedRows.nth(1)).toContainText('Raid chance (MIAMI)');
  await expect(weedRows.nth(1)).toContainText('40% → 45%');
  await page.locator('#trade-modal [aria-label="Close Trade Sheet"]').click();
  await closeMarket(page);
});

test('trade sheet high numbers show the day range and update while an active high is replaced', async ({ page }) => {
  await page.evaluate(() => { state.cash = 60000; updateUI(); });
  await buyDrug(page, 'WEED', 1);

  // Day 2 with WEED active: now values include WEED, and the new high shows its own range.
  await travelWithoutRaid(page, 'FT. LAUDERDALE');
  await openMarket(page);
  const cocaineCard = page.locator('#market-list > div').filter({ hasText: 'COCAINE' });
  await cocaineCard.getByRole('button', { name: 'BUY', exact: true }).click();
  await expect(page.locator('#modal-high-range')).toHaveText('ACTIVE DAYS 2–4 • ENDS ON DAY 5');
  await expect(page.locator('#modal-high-tolerance')).toBeHidden();
  // WEED has no sale bonus. The cocaine high adds 20% to sale prices in other cities.
  const cocaineRows = page.locator('#modal-high-numbers p');
  await expect(cocaineRows).toHaveCount(2);
  await expect(cocaineRows.nth(0)).toContainText('Sale prices in other cities');
  await expect(cocaineRows.nth(0)).toContainText('×1 → ×1.2');
  await expect(cocaineRows.nth(1)).toContainText('0 → -6');
  await page.locator('#trade-modal [aria-label="Close Trade Sheet"]').click();

  const weedCard = page.locator('#market-list > div').filter({ hasText: 'WEED' });
  await weedCard.getByRole('button', { name: 'BUY', exact: true }).click();
  // A repeat dose has tolerance: 50% effect. Now (full WEED): fight 30%, raid 30%.
  // Next dose: fight 15% + 7.5% = 22.5%; safe raid 25% + 2.5% = 27.5%.
  await expect(page.locator('#modal-high-tolerance')).toHaveText('TOLERANCE — REPEAT DOSE GIVES 50% EFFECT');
  const weedRows = page.locator('#modal-high-numbers p');
  await expect(weedRows).toHaveCount(2);
  await expect(weedRows.nth(0)).toContainText('30% → 22.5%');
  await expect(weedRows.nth(1)).toContainText('Raid chance (FT. LAUDERDALE)');
  await expect(weedRows.nth(1)).toContainText('30% → 27.5%');
  await page.locator('#trade-modal [aria-label="Close Trade Sheet"]').click();
  await closeMarket(page);

  // A high that outlasts the run says the run ends first.
  await page.evaluate(() => { state.day = 30; updateUI(); });
  await openMarket(page);
  await cocaineCard.getByRole('button', { name: 'BUY', exact: true }).click();
  await expect(page.locator('#modal-high-range')).toHaveText('ACTIVE DAY 30 • RUN ENDS FIRST');
  await page.locator('#trade-modal [aria-label="Close Trade Sheet"]').click();
  await closeMarket(page);
});

test('trade sheet warns which active high a new purchase will replace', async ({ page }) => {
  await page.evaluate(() => { state.cash = 60000; updateUI(); });

  // With no active high, the warning stays hidden.
  await openMarket(page);
  const cocaineCard = page.locator('#market-list > div').filter({ hasText: 'COCAINE' });
  await cocaineCard.getByRole('button', { name: 'BUY', exact: true }).click();
  await expect(page.locator('#trade-modal')).toBeVisible();
  await expect(page.locator('#modal-high-replace-warning')).toBeHidden();
  await page.locator('#trade-modal [aria-label="Close Trade Sheet"]').click();
  await closeMarket(page);

  await buyDrug(page, 'WEED', 1);

  // A different drug names the active high that will end.
  await openMarket(page);
  await cocaineCard.getByRole('button', { name: 'BUY', exact: true }).click();
  await expect(page.locator('#modal-high-replace-warning')).toBeVisible();
  await expect(page.locator('#modal-high-replace-text')).toHaveText('Your active WEED high will end if you buy COCAINE. 2 days left.');
  await page.locator('#tab-sell').click();
  await expect(page.locator('#modal-high-replace-warning')).toBeHidden();
  await page.locator('#trade-modal [aria-label="Close Trade Sheet"]').click();
  await closeMarket(page);

  // The same drug warns about the remaining days and the new high.
  await travelWithoutRaid(page, 'FT. LAUDERDALE');
  await openMarket(page);
  const weedCard = page.locator('#market-list > div').filter({ hasText: 'WEED' });
  await weedCard.getByRole('button', { name: 'BUY', exact: true }).click();
  await expect(page.locator('#modal-high-replace-warning')).toBeVisible();
  await expect(page.locator('#modal-high-replace-text')).toHaveText('Your active WEED high will end, and a new one will start. 1 day left.');
  await page.locator('#trade-modal [aria-label="Close Trade Sheet"]').click();
  await closeMarket(page);
});

test('highs: high details and trade sheet fit a 320px phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.evaluate(() => { state.cash = 200000; updateUI(); });
  await openMarket(page);

  const marketLayout = await page.evaluate(() => {
    const xOverflow = el => {
      const cs = getComputedStyle(el);
      const borders = (parseFloat(cs.borderLeftWidth) || 0) + (parseFloat(cs.borderRightWidth) || 0);
      const scrollbar = Math.max(0, el.offsetWidth - el.clientWidth - borders);
      return el.scrollWidth > el.clientWidth + scrollbar;
    };
    const list = document.getElementById('market-list');
    return {
      listOverflow: xOverflow(list),
      cards: [...list.children].map(card => ({
        name: card.querySelector('.font-bold.text-xs')?.textContent,
        overflowX: xOverflow(card),
      })),
    };
  });
  expect(marketLayout.listOverflow).toBe(false);
  expect(marketLayout.cards).toHaveLength(12);
  for (const card of marketLayout.cards) {
    expect(card.overflowX, `${card.name} market card overflow`).toBe(false);
  }

  for (const name of marketLayout.cards.map(card => card.name)) {
    const card = page.locator('#market-list > div').filter({ hasText: name }).first();
    await card.getByRole('button', { name: 'BUY', exact: true }).click();
    await expect(page.locator('#trade-modal')).toBeVisible();
    await expect(page.locator('#modal-action-btn')).toBeInViewport({ ratio: 1 });

    const layout = await page.evaluate(() => {
      const xOverflow = el => {
        const cs = getComputedStyle(el);
        const borders = (parseFloat(cs.borderLeftWidth) || 0) + (parseFloat(cs.borderRightWidth) || 0);
        const scrollbar = Math.max(0, el.offsetWidth - el.clientWidth - borders);
        return el.scrollWidth > el.clientWidth + scrollbar;
      };
      const modal = document.getElementById('trade-modal');
      const info = document.getElementById('modal-high-info');
      return {
        modalOverflowX: xOverflow(modal),
        infoOverflowX: xOverflow(info),
        clippedLines: [...info.children]
          .filter(el => el.getClientRects().length && el.scrollWidth > el.clientWidth + 1)
          .map(el => el.id || el.textContent.trim()),
      };
    });
    expect(layout.modalOverflowX, `${name} trade sheet overflow`).toBe(false);
    expect(layout.infoOverflowX, `${name} high info overflow`).toBe(false);
    expect(layout.clippedLines, `${name} high info clipped lines`).toEqual([]);

    await page.locator('#trade-modal [aria-label="Close Trade Sheet"]').click();
    await expect(page.locator('#trade-modal')).toBeHidden();
  }

  // Start a high, then check the replacement warning and the home high row.
  await tradeInMarket(page, 'WEED', 'BUY', 1);
  const weedCard = page.locator('#market-list > div').filter({ hasText: 'WEED' }).first();
  await weedCard.getByRole('button', { name: 'BUY', exact: true }).click();
  await expect(page.locator('#modal-high-replace-warning')).toBeVisible();
  await expect(page.locator('#modal-action-btn')).toBeInViewport({ ratio: 1 });
  expect(await page.locator('#modal-high-replace-warning').evaluate(el => {
    const cs = getComputedStyle(el);
    const borders = (parseFloat(cs.borderLeftWidth) || 0) + (parseFloat(cs.borderRightWidth) || 0);
    const scrollbar = Math.max(0, el.offsetWidth - el.clientWidth - borders);
    return el.scrollWidth > el.clientWidth + scrollbar;
  })).toBe(false);
  await page.locator('#trade-modal [aria-label="Close Trade Sheet"]').click();
  await closeMarket(page);

  await expect(page.locator('#high-status-row')).toBeVisible();
  const row = await page.evaluate(() => {
    const el = document.getElementById('high-status-row');
    el.scrollIntoView({ block: 'center' });
    const cs = getComputedStyle(el);
    const borders = (parseFloat(cs.borderLeftWidth) || 0) + (parseFloat(cs.borderRightWidth) || 0);
    const scrollbar = Math.max(0, el.offsetWidth - el.clientWidth - borders);
    return { overflowX: el.scrollWidth > el.clientWidth + scrollbar, text: el.innerText.replace(/\s+/g, ' ') };
  });
  expect(row.overflowX).toBe(false);
  expect(row.text).toContain('HIGH: WEED');
  expect(row.text).toContain('2 DAYS LEFT');
});

test('cocaine high raises sale prices 20% in other cities and costs 6 health each day', async ({ page }) => {
  await page.evaluate(() => { state.cash = 60000; updateUI(); });
  await buyDrug(page, 'COCAINE', 2);
  let s = await readState(page);
  expect(s.cash).toBe(20000);
  expect(s.high).toEqual({ drugId: 'cocaine', remaining: 3, dose: 1, city: 'MIAMI' });

  // MIAMI started the high, so a same-city sale pays the local buy price, not the high bonus.
  await openMarket(page);
  const card = page.locator('#market-list > div').filter({ hasText: 'COCAINE' });
  await card.getByRole('button', { name: 'SELL', exact: true }).click();
  await expect(page.locator('#modal-price')).toHaveText('$20,000');
  await page.locator('#trade-qty').fill('1');
  await page.locator('#modal-action-btn').click();
  await expect(page.locator('#trade-modal')).toBeHidden();
  await closeMarket(page);
  s = await readState(page);
  expect(s.cash).toBe(40000);

  await travelWithoutRaid(page, 'FT. LAUDERDALE');
  s = await readState(page);
  expect(s.health).toBe(94);
  expect(s.high).toEqual({ drugId: 'cocaine', remaining: 2, dose: 1, city: 'MIAMI' });

  // The high still lifts sale prices in other cities. FT. LAUDERDALE is safe:
  // round(20400 * 1.098) = 22399, then +20% = 26878.
  await openMarket(page);
  const ftlCard = page.locator('#market-list > div').filter({ hasText: 'COCAINE' });
  await ftlCard.getByRole('button', { name: 'SELL', exact: true }).click();
  await expect(page.locator('#modal-price')).toHaveText('$26,878');
  await page.locator('#trade-qty').fill('1');
  await page.locator('#modal-action-btn').click();
  await expect(page.locator('#trade-modal')).toBeHidden();
  await closeMarket(page);
  s = await readState(page);
  expect(s.cash).toBe(66878);

  await travelWithoutRaid(page, 'KEY LARGO');
  s = await readState(page);
  expect(s.health).toBe(88);
  expect(s.high).toEqual({ drugId: 'cocaine', remaining: 1, dose: 1, city: 'MIAMI' });

  await travelWithoutRaid(page, 'PALM BAY');
  s = await readState(page);
  expect(s.health).toBe(82);
  expect(s.high).toBeNull();

  await travelWithoutRaid(page, 'TALLAHASSEE');
  s = await readState(page);
  expect(s.health).toBe(82);
});

test('acid high cuts buy prices 20% and lowers fight odds 15%', async ({ page }) => {
  await page.evaluate(() => { state.cash = 60000; updateUI(); });
  await buyDrug(page, 'ACID (LSD)', 1);
  let s = await readState(page);
  expect(s.cash).toBe(58000);
  expect(s.high).toEqual({ drugId: 'acid', remaining: 3, dose: 1, city: 'MIAMI' });

  // Middle acid price is $2,000. The acid high cuts the next buy to $1,600.
  await openMarket(page);
  const card = page.locator('#market-list > div').filter({ hasText: 'ACID (LSD)' });
  await card.getByRole('button', { name: 'BUY', exact: true }).click();
  await expect(page.locator('#modal-price')).toHaveText('$1,600');
  await page.locator('#trade-qty').fill('1');
  await page.locator('#modal-action-btn').click();
  await expect(page.locator('#trade-modal')).toBeHidden();
  await closeMarket(page);
  s = await readState(page);
  expect(s.cash).toBe(56400);

  // The second acid buy is a repeat dose, so tolerance cuts its effect to 50%.
  expect(s.high).toEqual({ drugId: 'acid', remaining: 3, dose: 2, city: 'MIAMI' });
  const odds = await page.evaluate(() => ({
    police: getPoliceFightOdds(),
    faction: getFactionFightOdds(),
  }));
  // Unarmed 15% - 7.5% = 7.5%. Faction odds are halved.
  expect(odds.police).toBeCloseTo(0.075, 5);
  expect(odds.faction).toBeCloseTo(0.0375, 5);
});

test('acid high cannot make a same-city resale loop in safe or dangerous cities', async ({ page }) => {
  await page.evaluate(() => { state.cash = 60000; updateUI(); });
  // First buy pays full price ($2,000) and starts the acid high (buys cost 20% less).
  await buyDrug(page, 'ACID (LSD)', 1);
  let s = await readState(page);
  expect(s.cash).toBe(58000);
  expect(s.high).toEqual({ drugId: 'acid', remaining: 3, dose: 1, city: 'MIAMI' });

  // MIAMI is dangerous and the danger bonus is ready. The local acid buy is
  // $1,600, so the local sale also pays $1,600. It does not pay $2,300.
  await openMarket(page);
  const card = page.locator('#market-list > div').filter({ hasText: 'ACID (LSD)' });
  await card.getByRole('button', { name: 'BUY', exact: true }).click();
  await expect(page.locator('#modal-price')).toHaveText('$1,600');
  await page.locator('#tab-sell').click();
  await expect(page.locator('#modal-title')).toHaveText('SELL ACID (LSD)');
  await expect(page.locator('#modal-price')).toHaveText('$1,600');
  await expect(page.locator('#modal-danger-line')).toHaveText('Buy-price high active: local sales pay the city buy price.');
  await page.locator('#trade-qty').fill('1');
  await page.locator('#modal-action-btn').click();
  await expect(page.locator('#trade-modal')).toBeHidden();
  await closeMarket(page);
  s = await readState(page);
  expect(s.cash).toBe(59600);
  expect(s.inventory.acid).toBe(0);

  // Travel to another dangerous city. The acid high still cuts local buys by 20%.
  await setTravelRandom(page, 0.5, 0.99);
  await page.locator('#nav-travel').click();
  await expect(page.locator('#travel-modal')).toBeVisible();
  await page.locator('#travel-list > div').filter({ hasText: 'WEST PALM BEACH' }).getByRole('button', { name: 'TRAVEL', exact: true }).click();
  await expect(page.locator('#travel-modal')).toBeHidden();
  await expect(page.locator('#police-modal')).toBeHidden();
  s = await readState(page);
  expect(s.day).toBe(2);
  expect(s.high).toEqual({ drugId: 'acid', remaining: 2, dose: 1, city: 'MIAMI' });

  // WEST PALM BEACH acid starts at $1,950, so the buy is $1,560. The purchase
  // starts the acid high here at dose 2: buys cost 10% less, so floor($1,950 * 0.9) = $1,755.
  await openMarket(page);
  const wpbCard = page.locator('#market-list > div').filter({ hasText: 'ACID (LSD)' });
  await wpbCard.getByRole('button', { name: 'BUY', exact: true }).click();
  await expect(page.locator('#modal-price')).toHaveText('$1,560');
  await page.locator('#trade-qty').fill('1');
  await page.locator('#modal-action-btn').click();
  await expect(page.locator('#trade-modal')).toBeHidden();
  await closeMarket(page);
  s = await readState(page);
  expect(s.cash).toBe(58040);
  expect(s.high).toEqual({ drugId: 'acid', remaining: 3, dose: 2, city: 'WEST PALM BEACH' });

  // The danger bonus is ready again on day 2, but the local acid sale pays the
  // $1,755 local buy price. It does not pay the $2,242 danger sale price.
  await openMarket(page);
  await wpbCard.getByRole('button', { name: 'SELL', exact: true }).click();
  await expect(page.locator('#modal-price')).toHaveText('$1,755');
  await expect(page.locator('#modal-danger-line')).toHaveText('Buy-price high active: local sales pay the city buy price.');
  await page.locator('#trade-qty').fill('1');
  await page.locator('#modal-action-btn').click();
  await expect(page.locator('#trade-modal')).toBeHidden();
  await closeMarket(page);
  s = await readState(page);
  expect(s.cash).toBe(59795);
  expect(s.inventory.acid).toBe(0);
});

test('weed high raises fight odds 15% and police raid chance 5%', async ({ page }) => {
  await page.evaluate(() => { state.cash = 20000; updateUI(); });
  await buyDrug(page, 'WEED', 1);

  const odds = await page.evaluate(() => ({
    fight: getPoliceFightOdds(),
    safeRaid: getPoliceRaidChance('FT. LAUDERDALE'),
    dangerRaid: getPoliceRaidChance('MIAMI'),
  }));
  expect(odds.fight).toBeCloseTo(0.30, 5);
  expect(odds.safeRaid).toBeCloseTo(0.30, 5);
  expect(odds.dangerRaid).toBeCloseTo(0.45, 5);

  // Safe city base raid chance is 25%. A 0.28 roll raids only while the weed high is active.
  await travelWithRaid(page, 'FT. LAUDERDALE', 0.28);
  await expect(page.locator('#police-modal')).toBeVisible();
  await setRandom(page, 0.5);
  await page.locator('#police-run-btn').click();
  await expect(page.locator('#police-modal')).toBeHidden();
});

test('ludes high lowers fines 20% and escape chance 15%', async ({ page }) => {
  await page.evaluate(() => { state.cash = 20000; updateUI(); });
  await buyDrug(page, 'LUDES', 1);
  let s = await readState(page);
  expect(s.cash).toBe(19965);
  expect(s.high).toEqual({ drugId: 'ludes', remaining: 2, dose: 1, city: 'MIAMI' });

  const odds = await page.evaluate(() => ({
    fine: getFineMultiplier(),
    safeEscape: getPoliceEscapeChance('FT. LAUDERDALE'),
    dangerEscape: getPoliceEscapeChance('MIAMI'),
  }));
  expect(odds.fine).toBeCloseTo(0.8, 5);
  expect(odds.safeEscape).toBeCloseTo(0.45, 5);
  expect(odds.dangerEscape).toBeCloseTo(0.30, 5);

  await travelWithRaid(page, 'FT. LAUDERDALE', 0);
  await expect(page.locator('#police-modal')).toBeVisible();
  await expect(page.locator('#police-run-btn')).toHaveText('TRY TO RUN (45% Success)');
  await setRandom(page, 0.999);
  await page.locator('#police-run-btn').click();
  await expect(page.locator('#police-modal')).toBeHidden();
  s = await readState(page);
  // Caught: 44 damage, fine = floor(19965 * 0.5 * 0.8) = $7,986.
  expect(s.health).toBe(56);
  expect(s.cash).toBe(19965 - 7986);
});

test('speed high raises escape chance 15% and costs 4 health each day', async ({ page }) => {
  await page.evaluate(() => { state.cash = 20000; updateUI(); });
  await buyDrug(page, 'SPEED', 1);
  let s = await readState(page);
  expect(s.cash).toBe(19840);
  expect(s.high).toEqual({ drugId: 'speed', remaining: 2, dose: 1, city: 'MIAMI' });

  const odds = await page.evaluate(() => ({
    safeEscape: getPoliceEscapeChance('FT. LAUDERDALE'),
    dangerEscape: getPoliceEscapeChance('MIAMI'),
  }));
  expect(odds.safeEscape).toBeCloseTo(0.75, 5);
  expect(odds.dangerEscape).toBeCloseTo(0.60, 5);

  await travelWithRaid(page, 'FT. LAUDERDALE', 0);
  await expect(page.locator('#police-modal')).toBeVisible();
  await expect(page.locator('#police-run-btn')).toHaveText('TRY TO RUN (75% Success)');
  await setRandom(page, 0.6);
  await page.locator('#police-run-btn').click();
  await expect(page.locator('#police-modal')).toBeHidden();
  s = await readState(page);
  expect(s.health).toBe(96);
  expect(s.high).toEqual({ drugId: 'speed', remaining: 1, dose: 1, city: 'MIAMI' });

  await travelWithoutRaid(page, 'KEY LARGO');
  s = await readState(page);
  expect(s.health).toBe(92);
  expect(s.high).toBeNull();
});

test('heroin high lowers fines 30% and costs 5 health each day over 4 days', async ({ page }) => {
  await page.evaluate(() => { state.cash = 20000; updateUI(); });
  await buyDrug(page, 'HEROIN', 1);
  let s = await readState(page);
  expect(s.cash).toBe(11000);
  expect(s.high).toEqual({ drugId: 'heroin', remaining: 4, dose: 1, city: 'MIAMI' });
  expect(await page.evaluate(() => getFineMultiplier())).toBeCloseTo(0.7, 5);

  const stops = [
    { destination: 'FT. LAUDERDALE', remaining: 3, health: 95 },
    { destination: 'KEY LARGO', remaining: 2, health: 90 },
    { destination: 'PALM BAY', remaining: 1, health: 85 },
    { destination: 'TALLAHASSEE', remaining: null, health: 80 },
  ];
  for (const stop of stops) {
    await travelWithoutRaid(page, stop.destination);
    s = await readState(page);
    expect(s.health).toBe(stop.health);
    expect(s.high ? s.high.remaining : null).toBe(stop.remaining);
  }
});

test('pcp high raises fight odds 30% and lowers escape chance 15%', async ({ page }) => {
  await page.evaluate(() => { state.cash = 20000; updateUI(); });
  await buyDrug(page, 'PCP', 1);
  const odds = await page.evaluate(() => ({
    fight: getPoliceFightOdds(),
    factionFight: getFactionFightOdds(),
    safeEscape: getPoliceEscapeChance('FT. LAUDERDALE'),
    dangerEscape: getPoliceEscapeChance('MIAMI'),
  }));
  expect(odds.fight).toBeCloseTo(0.45, 5);
  expect(odds.factionFight).toBeCloseTo(0.225, 5);
  expect(odds.safeEscape).toBeCloseTo(0.45, 5);
  expect(odds.dangerEscape).toBeCloseTo(0.30, 5);
});

test('peyote high adds 25% respect from sales and raises police raid chance 5%', async ({ page }) => {
  await page.evaluate(() => { state.cash = 60000; updateUI(); });
  await openMarket(page);
  await tradeInMarket(page, 'WEED', 'BUY', 50);
  await closeMarket(page);
  // Buying peyote last sets the peyote high, then the weed is sold while high.
  await buyDrug(page, 'PEYOTE', 1);
  let s = await readState(page);
  expect(s.high).toEqual({ drugId: 'peyote', remaining: 3, dose: 1, city: 'MIAMI' });

  await openMarket(page);
  await tradeInMarket(page, 'WEED', 'SELL', 50);
  await closeMarket(page);
  s = await readState(page);
  // Profit $4,100: base respect floor(4100 / 500) = 8. Peyote high adds 25%: floor(10.25) = 10.
  expect(s.respect).toBe(10);

  const raid = await page.evaluate(() => ({
    safe: getPoliceRaidChance('FT. LAUDERDALE'),
    danger: getPoliceRaidChance('MIAMI'),
  }));
  expect(raid.safe).toBeCloseTo(0.30, 5);
  expect(raid.danger).toBeCloseTo(0.45, 5);
});

test('pure flake high raises fight odds 25%, adds raid chance 10%, and raises fines 20%', async ({ page }) => {
  await page.evaluate(() => { state.cash = 50000; updateUI(); });
  await buyDrug(page, 'PURE FLAKE', 1);
  let s = await readState(page);
  expect(s.cash).toBe(18000);
  expect(s.high).toEqual({ drugId: 'flake', remaining: 3, dose: 1, city: 'MIAMI' });

  const odds = await page.evaluate(() => ({
    fight: getPoliceFightOdds(),
    fine: getFineMultiplier(),
    safeRaid: getPoliceRaidChance('FT. LAUDERDALE'),
    dangerRaid: getPoliceRaidChance('MIAMI'),
  }));
  expect(odds.fight).toBeCloseTo(0.40, 5);
  expect(odds.fine).toBeCloseTo(1.2, 5);
  expect(odds.safeRaid).toBeCloseTo(0.35, 5);
  expect(odds.dangerRaid).toBeCloseTo(0.50, 5);

  await travelWithRaid(page, 'FT. LAUDERDALE', 0);
  await expect(page.locator('#police-modal')).toBeVisible();
  await setRandom(page, 0.999);
  await page.locator('#police-run-btn').click();
  await expect(page.locator('#police-modal')).toBeHidden();
  s = await readState(page);
  // Caught: 44 damage, fine = floor(18000 * 0.5 * 1.2) = $10,800.
  expect(s.health).toBe(56);
  expect(s.cash).toBe(18000 - 10800);
});

test('health loss from a high never drops below 1, and worried overrides stoned at low health', async ({ page }) => {
  await page.evaluate(() => { state.cash = 60000; state.health = 15; updateUI(); });
  await buyDrug(page, 'COCAINE', 1);
  // Low health keeps the worried face even while high.
  await expect(page.locator('#player-avatar')).toHaveAttribute('alt', 'Player avatar: worried');
  await expect(page.locator('#high-status-row')).toBeVisible();
  await expect(page.locator('#high-chip')).toBeVisible();

  await travelWithoutRaid(page, 'FT. LAUDERDALE');
  let s = await readState(page);
  expect(s.health).toBe(9);
  await travelWithoutRaid(page, 'KEY LARGO');
  s = await readState(page);
  expect(s.health).toBe(3);
  await travelWithoutRaid(page, 'PALM BAY');
  s = await readState(page);
  expect(s.health).toBe(1);
  expect(s.high).toBeNull();
});

test('a new drug replaces the old high, the high survives a reload, and Play Again clears it', async ({ page }) => {
  await page.evaluate(() => { state.cash = 60000; updateUI(); });
  await buyDrug(page, 'WEED', 1);
  await buyDrug(page, 'PEYOTE', 1);
  let s = await readState(page);
  expect(s.high).toEqual({ drugId: 'peyote', remaining: 3, dose: 1, city: 'MIAMI' });

  await travelWithoutRaid(page, 'FT. LAUDERDALE');
  s = await readState(page);
  expect(s.high).toEqual({ drugId: 'peyote', remaining: 2, dose: 1, city: 'MIAMI' });

  const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), SAVE_KEY);
  expect(saved.version).toBe(3);
  expect(saved.high).toEqual({ drugId: 'peyote', remaining: 2, dose: 1, city: 'MIAMI' });

  await page.reload();
  await expect(page.locator('#day-text')).toHaveText('DAY 2 / 30');
  s = await readState(page);
  expect(s.high).toEqual({ drugId: 'peyote', remaining: 2, dose: 1, city: 'MIAMI' });
  await expect(page.locator('#player-avatar')).toHaveAttribute('alt', 'Player avatar: stoned');
  await expect(page.locator('#stat-high-drug')).toHaveText('PEYOTE');
  await expect(page.locator('#stat-high-days')).toHaveText('2 DAYS LEFT');

  await page.locator('button[aria-label="Restart Game"]').click();
  await expect(page.locator('#restart-confirm-modal')).toBeVisible();
  await page.locator('#restart-confirm-btn').click();
  await expect(page.locator('#restart-confirm-modal')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
  s = await readState(page);
  expect(s.high).toBeNull();
  await expect(page.locator('#player-avatar')).toHaveAttribute('alt', 'Player avatar: neutral');
  await expect(page.locator('#high-status-row')).toBeHidden();
  await expect(page.locator('#high-chip')).toBeHidden();
});

test('repeat doses of the same drug have tolerance, and a different drug resets it', async ({ page }) => {
  await page.evaluate(() => { state.cash = 60000; updateUI(); });
  await buyDrug(page, 'WEED', 1);
  let s = await readState(page);
  expect(s.high).toEqual({ drugId: 'weed', remaining: 2, dose: 1, city: 'MIAMI' });
  expect(await page.evaluate(() => getPoliceFightOdds())).toBeCloseTo(0.30, 5);
  expect(await page.evaluate(() => getPoliceRaidChance('MIAMI'))).toBeCloseTo(0.45, 5);

  // Second dose: half effect. Fight 15% + 7.5% = 22.5%; raid 40% + 2.5% = 42.5%.
  await buyDrug(page, 'WEED', 1);
  s = await readState(page);
  expect(s.high).toEqual({ drugId: 'weed', remaining: 2, dose: 2, city: 'MIAMI' });
  expect(await page.evaluate(() => getPoliceFightOdds())).toBeCloseTo(0.225, 5);
  expect(await page.evaluate(() => getPoliceRaidChance('MIAMI'))).toBeCloseTo(0.425, 5);
  await expect(page.locator('#stat-high-effects')).toHaveText('Tolerance: 50% effect. Bonus: +15% fight odds. Downside: +5% police raid chance.');

  // Third and later doses: quarter effect. Fight 15% + 3.75% = 18.75%; raid 40% + 1.25% = 41.25%.
  await buyDrug(page, 'WEED', 1);
  await buyDrug(page, 'WEED', 1);
  s = await readState(page);
  expect(s.high).toEqual({ drugId: 'weed', remaining: 2, dose: 3, city: 'MIAMI' });
  expect(await page.evaluate(() => getPoliceFightOdds())).toBeCloseTo(0.1875, 5);
  expect(await page.evaluate(() => getPoliceRaidChance('MIAMI'))).toBeCloseTo(0.4125, 5);
  await expect(page.locator('#stat-high-effects')).toHaveText('Tolerance: 25% effect. Bonus: +15% fight odds. Downside: +5% police raid chance.');

  // A different drug starts again at dose 1 with full effect. Peyote: raid +5% => 45%.
  await buyDrug(page, 'PEYOTE', 1);
  s = await readState(page);
  expect(s.high).toEqual({ drugId: 'peyote', remaining: 3, dose: 1, city: 'MIAMI' });
  expect(await page.evaluate(() => getPoliceRaidChance('MIAMI'))).toBeCloseTo(0.45, 5);
  expect(await page.evaluate(() => getPoliceFightOdds())).toBeCloseTo(0.15, 5);
});

test('a high ending starts a one-day come-down that lowers fight and run odds, and a new high clears it', async ({ page }) => {
  await page.evaluate(() => { state.cash = 100000; updateUI(); });
  await buyDrug(page, 'WEED', 1);
  await travelWithoutRaid(page, 'FT. LAUDERDALE');
  await travelWithoutRaid(page, 'KEY LARGO');
  let s = await readState(page);
  expect(s.high).toBeNull();
  expect(s.comeDown).toBe(1);
  const odds = await page.evaluate(() => ({
    fight: getPoliceFightOdds(),
    safeEscape: getPoliceEscapeChance('FT. LAUDERDALE'),
    dangerEscape: getPoliceEscapeChance('MIAMI'),
    safeRaid: getPoliceRaidChance('FT. LAUDERDALE'),
    dangerRaid: getPoliceRaidChance('MIAMI'),
    factionFight: getFactionFightOdds(),
  }));
  // Unarmed 15% - 10% = 5% (floor). Safe run 60% - 10% = 50%; danger run 45% - 10% = 35%.
  expect(odds.fight).toBeCloseTo(0.05, 5);
  expect(odds.safeEscape).toBeCloseTo(0.50, 5);
  expect(odds.dangerEscape).toBeCloseTo(0.35, 5);
  expect(odds.safeRaid).toBeCloseTo(0.25, 5);
  expect(odds.dangerRaid).toBeCloseTo(0.40, 5);
  expect(odds.factionFight).toBeCloseTo(0.025, 5);
  await expect(page.locator('#come-down-row')).toBeVisible();
  await expect(page.locator('#stat-come-down-days')).toHaveText('1 DAY LEFT');
  await expect(page.locator('#high-chip')).toBeVisible();
  await expect(page.locator('#high-chip-drug')).toHaveText('COME-DOWN');
  await expect(page.locator('#high-chip-days')).toHaveText('1 DAY LEFT');
  await expect(page.locator('#high-status-row')).toBeHidden();

  // A trade sheet during come-down shows the penalty as the "now" value.
  await openMarket(page);
  await page.locator('#market-list > div').filter({ hasText: 'WEED' }).getByRole('button', { name: 'BUY', exact: true }).click();
  const rows = page.locator('#modal-high-numbers p');
  await expect(rows.nth(0)).toContainText('5% → 30%');
  await expect(rows.nth(1)).toContainText('Raid chance (KEY LARGO)');
  await expect(rows.nth(1)).toContainText('25% → 30%');
  await expect(page.locator('#modal-high-tolerance')).toBeHidden();
  await page.locator('#trade-modal [aria-label="Close Trade Sheet"]').click();
  await closeMarket(page);

  // One more travel ends the come-down.
  await travelWithoutRaid(page, 'PALM BAY');
  s = await readState(page);
  expect(s.comeDown).toBe(0);
  expect(await page.evaluate(() => getPoliceFightOdds())).toBeCloseTo(0.15, 5);
  expect(await page.evaluate(() => getPoliceEscapeChance('FT. LAUDERDALE'))).toBeCloseTo(0.60, 5);
  await expect(page.locator('#come-down-row')).toBeHidden();
  await expect(page.locator('#high-chip')).toBeHidden();

  // Buy WEED again, let the high end, then buy COCAINE during the come-down: it clears.
  await buyDrug(page, 'WEED', 1);
  await travelWithoutRaid(page, 'TALLAHASSEE');
  await travelWithoutRaid(page, 'JACKSONVILLE');
  s = await readState(page);
  expect(s.high).toBeNull();
  expect(s.comeDown).toBe(1);
  await buyDrug(page, 'COCAINE', 1);
  s = await readState(page);
  expect(s.comeDown).toBe(0);
  expect(s.high).toEqual({ drugId: 'cocaine', remaining: 3, dose: 1, city: 'JACKSONVILLE' });
  expect(await page.evaluate(() => getPoliceFightOdds())).toBeCloseTo(0.15, 5);
  await expect(page.locator('#come-down-row')).toBeHidden();
});

test('painkillers heal over 3 days and cut escape odds 10%', async ({ page }) => {
  await page.evaluate(() => { state.cash = 5000; state.health = 80; updateUI(); });
  await buyDrug(page, 'PAINKILLERS', 1);
  let s = await readState(page);
  expect(s.cash).toBe(4740);
  expect(s.high).toEqual({ drugId: 'painkillers', remaining: 3, dose: 1, city: 'MIAMI' });
  const odds = await page.evaluate(() => ({
    safeEscape: getPoliceEscapeChance('FT. LAUDERDALE'),
    dangerEscape: getPoliceEscapeChance('MIAMI'),
    healthPerDay: getHighModifiers().healthPerDay,
  }));
  expect(odds.safeEscape).toBeCloseTo(0.50, 5);
  expect(odds.dangerEscape).toBeCloseTo(0.35, 5);
  expect(odds.healthPerDay).toBe(5);

  const stops = [
    { destination: 'FT. LAUDERDALE', remaining: 2, health: 85 },
    { destination: 'KEY LARGO', remaining: 1, health: 90 },
    { destination: 'TALLAHASSEE', remaining: null, health: 95 },
  ];
  for (const stop of stops) {
    await travelWithoutRaid(page, stop.destination);
    s = await readState(page);
    expect(s.health).toBe(stop.health);
    expect(s.high ? s.high.remaining : null).toBe(stop.remaining);
  }
});

test('morphine heals 8 health each day and cuts escape odds 20%', async ({ page }) => {
  await page.evaluate(() => { state.cash = 6000; updateUI(); });
  await buyDrug(page, 'MORPHINE', 1);
  const s = await readState(page);
  expect(s.cash).toBe(1800);
  expect(s.high).toEqual({ drugId: 'morphine', remaining: 3, dose: 1, city: 'MIAMI' });
  const odds = await page.evaluate(() => ({
    safeEscape: getPoliceEscapeChance('FT. LAUDERDALE'),
    dangerEscape: getPoliceEscapeChance('MIAMI'),
    healthPerDay: getHighModifiers().healthPerDay,
  }));
  expect(odds.safeEscape).toBeCloseTo(0.40, 5);
  expect(odds.dangerEscape).toBeCloseTo(0.25, 5);
  expect(odds.healthPerDay).toBe(8);
});

test('crystal meth raises escape and fight odds and costs 6 health each day', async ({ page }) => {
  await page.evaluate(() => { state.cash = 5000; state.health = 80; updateUI(); });
  await travelWithoutRaid(page, 'LAKE CITY');
  await buyDrug(page, 'CRYSTAL METH', 1);
  let s = await readState(page);
  expect(s.high).toEqual({ drugId: 'crystal-meth', remaining: 3, dose: 1, city: 'LAKE CITY' });
  const odds = await page.evaluate(() => ({
    fight: getPoliceFightOdds(),
    safeEscape: getPoliceEscapeChance('FT. LAUDERDALE'),
    dangerEscape: getPoliceEscapeChance('MIAMI'),
  }));
  expect(odds.fight).toBeCloseTo(0.25, 5);
  expect(odds.safeEscape).toBeCloseTo(0.75, 5);
  expect(odds.dangerEscape).toBeCloseTo(0.60, 5);

  await travelWithoutRaid(page, 'GAINESVILLE');
  s = await readState(page);
  expect(s.health).toBe(74);
  expect(s.high).toEqual({ drugId: 'crystal-meth', remaining: 2, dose: 1, city: 'LAKE CITY' });
});

test('balance: high downsides, police raid chance, and event factors stay in fair bounds', async ({ page }) => {
  const report = await page.evaluate(() => {
    const drugs = getAllDrugs();
    const highs = drugs.map(drug => {
      state.high = { drugId: drug.id, remaining: drug.high.days, dose: 1 };
      state.comeDown = 0;
      return {
        id: drug.id,
        days: drug.high.days,
        healthCost: -(drug.high.effects.healthPerDay || 0) * drug.high.days,
        safeRaid: getPoliceRaidChance('FT. LAUDERDALE'),
        dangerRaid: getPoliceRaidChance('MIAMI'),
      };
    });
    state.high = null;
    state.comeDown = 0;
    return {
      highs,
      baseSafeRaid: getPoliceRaidChance('FT. LAUDERDALE'),
      baseDangerRaid: getPoliceRaidChance('MIAMI'),
      eventFactors: EVENTS.map(event => event.factor),
    };
  });

  expect(report.baseSafeRaid).toBeCloseTo(0.25, 5);
  expect(report.baseDangerRaid).toBeCloseTo(0.40, 5);
  for (const high of report.highs) {
    // Even the riskiest high keeps danger city raids at 50% or less and safe city raids at 35% or less.
    expect(high.dangerRaid, `${high.id} danger raid`).toBeLessThanOrEqual(0.50);
    expect(high.safeRaid, `${high.id} safe raid`).toBeLessThanOrEqual(0.35);
    // A full high never costs more than 20 health in total.
    expect(high.healthCost, `${high.id} total health cost`).toBeLessThanOrEqual(20);
  }
  for (const factor of report.eventFactors) {
    expect(factor).toBeGreaterThanOrEqual(0.5);
    expect(factor).toBeLessThanOrEqual(2.5);
  }
  // The original extreme event factors are moderated.
  const ludesEvent = await page.evaluate(() => EVENTS.find(event => event.drug === 'ludes').factor);
  const peyoteEvent = await page.evaluate(() => EVENTS.find(event => event.drug === 'peyote').factor);
  expect(ludesEvent).toBe(2.5);
  expect(peyoteEvent).toBe(0.5);
});

test('a version 2 save loads with a full first-dose high and no come-down', async ({ page }) => {
  await page.evaluate(() => { state.cash = 60000; updateUI(); });
  await buyDrug(page, 'WEED', 1);
  await page.evaluate(key => {
    const saved = JSON.parse(localStorage.getItem(key));
    saved.version = 2;
    delete saved.comeDown;
    delete saved.high.dose;
    localStorage.setItem(key, JSON.stringify(saved));
  }, SAVE_KEY);
  await page.reload();
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
  const s = await readState(page);
  expect(s.high).toEqual({ drugId: 'weed', remaining: 2, dose: 1, city: 'MIAMI' });
  expect(s.comeDown).toBe(0);
  expect(await page.evaluate(() => getPoliceFightOdds())).toBeCloseTo(0.30, 5);
});

test('a save with a broken high falls back to a new run', async ({ page }) => {
  await page.evaluate(() => { state.cash = 60000; updateUI(); });
  await buyDrug(page, 'WEED', 1);
  await page.evaluate(key => {
    const saved = JSON.parse(localStorage.getItem(key));
    saved.high = { drugId: 'weed', remaining: 99 };
    localStorage.setItem(key, JSON.stringify(saved));
  }, SAVE_KEY);

  await page.reload();
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
  expect((await readState(page)).high).toBeNull();
});
