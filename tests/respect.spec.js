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

  // Fixed 0.5 gives every drug its middle price and no price event or raid.
  await page.addInitScript(() => {
    Math.random = () => 0.5;
    try {
      sessionStorage.setItem('drugWarsBootSkipped', '1');
      localStorage.setItem('drugWarsHowToSeen', '1');
    } catch {}
  });
});

test.afterEach(async ({ page }) => {
  expect(page._dialogs, 'unexpected browser dialog').toEqual([]);
  expect(page._errors, 'browser errors').toEqual([]);
});

async function readState(page) {
  return page.evaluate(() => ({
    day: state.day,
    location: state.location,
    cash: state.cash,
    health: state.health,
    weapon: state.weapon,
    respect: state.respect,
    inventory: { ...state.inventory },
    costBasis: { ...state.costBasis },
    prices: { ...state.prices },
  }));
}

async function readSaved(page) {
  return page.evaluate(key => JSON.parse(localStorage.getItem(key)), SAVE_KEY);
}

async function setRandom(page, value) {
  await page.evaluate(roll => { Math.random = () => roll; }, value);
}

async function expectGameMessage(page, expected, type = null) {
  await expect(page.locator('#game-message-card')).toBeVisible();
  await expect(page.locator('#game-message-text')).toHaveText(expected);
  if (type) await expect(page.locator('#game-message')).toHaveAttribute('data-type', type);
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

async function travelTo(page, destination) {
  await page.locator('#nav-travel').click();
  await expect(page.locator('#travel-modal')).toBeVisible();
  await page.locator('#travel-list > div').filter({ hasText: destination }).getByRole('button', { name: 'TRAVEL', exact: true }).click();
  await expect(page.locator('#travel-modal')).toBeHidden();
}

async function triggerRaid(page, destination) {
  // Travel checks need at least one drug in the inventory.
  await page.evaluate(() => {
    if (getTotalDrugUnits() === 0) {
      state.inventory.cocaine = 1;
      state.costBasis.cocaine = 0;
      updateUI();
    }
  });
  await setRandom(page, 0);
  await travelTo(page, destination);
  await expect(page.locator('#police-modal')).toBeVisible();
}

async function clickPolice(page, actionText) {
  await page.locator('#police-modal button').filter({ hasText: actionText }).click();
}

test('selling at a profit adds respect, and selling at a loss adds none', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#stat-rank')).toHaveText('NOBODY');
  await expect(page.locator('#stat-respect')).toHaveText('0 / 25');

  await page.evaluate(() => { state.cash = 20000; updateUI(); });

  await openMarket(page);
  await tradeInMarket(page, 'WEED', 'BUY', 10);
  let s = await readState(page);
  expect(s.cash).toBe(14500);
  expect(s.inventory.weed).toBe(10);
  expect(s.costBasis.weed).toBe(5500);
  expect(s.respect).toBe(0);

  // Dangerous MIAMI pays 15% more: floor(550 * 1.15) = $632. Profit $820 -> 1 respect.
  await tradeInMarket(page, 'WEED', 'SELL', 10);
  s = await readState(page);
  expect(s.cash).toBe(14500 + 6320);
  expect(s.inventory.weed).toBe(0);
  expect(s.costBasis.weed).toBe(0);
  expect(s.respect).toBe(1);
  await expect(page.locator('#stat-respect')).toHaveText('1 / 25');
  await expect(page.locator('#stat-rank')).toHaveText('NOBODY');
  let saved = await readSaved(page);
  expect(saved.version).toBe(3);
  expect(saved.respect).toBe(1);
  expect(saved.costBasis.weed).toBe(0);
  await closeMarket(page);

  // Buy at $550, then the price drops to $400. The first sale today used the danger
  // bonus, so this sale pays $400 each and loses $1,500.
  await openMarket(page);
  await tradeInMarket(page, 'WEED', 'BUY', 10);
  await page.evaluate(() => { state.locationPrices[state.location].weed = 400; updateUI(); });
  await tradeInMarket(page, 'WEED', 'SELL', 10);
  s = await readState(page);
  expect(s.cash).toBe(14500 + 6320 - 5500 + 4000);
  expect(s.inventory.weed).toBe(0);
  expect(s.costBasis.weed).toBe(0);
  expect(s.respect).toBe(1);
  await expect(page.locator('#stat-respect')).toHaveText('1 / 25');
  saved = await readSaved(page);
  expect(saved.respect).toBe(1);
  await closeMarket(page);
});

test('winning a police fight adds 5 respect, and losing a fight adds none', async ({ page }) => {
  await page.goto('/');

  // Safe city FT. LAUDERDALE: unarmed fight odds are 15%, so roll 0.99 loses.
  await triggerRaid(page, 'FT. LAUDERDALE');
  await setRandom(page, 0.99);
  await clickPolice(page, 'FIGHT BACK');
  await expectGameMessage(page, 'You were outgunned! Caught 59 damage, lost $1,400, and lost some inventory!', 'danger');
  await expect(page.locator('#police-modal')).toBeHidden();
  let s = await readState(page);
  expect(s.health).toBe(41);
  expect(s.cash).toBe(600);
  expect(s.respect).toBe(0);
  expect((await readSaved(page)).respect).toBe(0);

  // Dangerous WEST PALM BEACH: roll 0.1 is still below 15%, so the fight is won.
  await triggerRaid(page, 'WEST PALM BEACH');
  await setRandom(page, 0.1);
  await clickPolice(page, 'FIGHT BACK');
  await expectGameMessage(page, 'With your No Weapon, you outgunned the patrol and escaped into the city!', 'success');
  await expect(page.locator('#police-modal')).toBeHidden();
  s = await readState(page);
  expect(s.health).toBe(41);
  expect(s.respect).toBe(5);
  await expect(page.locator('#stat-respect')).toHaveText('5 / 25');
  expect((await readSaved(page)).respect).toBe(5);
});

test('winning a faction fight adds 10 respect', async ({ page }) => {
  await page.goto('/');

  // Defying from -19 pushes the Florida Cartel to Hostile (-39) and starts an ambush.
  // Carry a drug so the Hostile ambush applies.
  await page.evaluate(() => {
    const faction = getFactionForLocation('MIAMI');
    state.reputation[faction.state] = -19;
    state.inventory.weed = 1;
    state.costBasis.weed = 0;
    updateUI();
  });
  // The sticky main-screen launchers can cover this button, so open the modal directly.
  await page.evaluate(() => openFactionModal());
  await expect(page.locator('#faction-modal')).toBeVisible();
  await page.locator('#faction-defy-btn').click();
  await expect(page.locator('#faction-attack-modal')).toBeVisible();

  // Unarmed faction fight odds are 15% / 2 = 7.5%, so roll 0 wins.
  await setRandom(page, 0);
  await page.locator('#faction-fight-btn').click();
  await expectGameMessage(page, 'You held off the FLORIDA CARTEL and escaped! They will remember this.', 'success');
  await expect(page.locator('#faction-attack-modal')).toBeHidden();
  const s = await readState(page);
  expect(s.respect).toBe(10);
  await expect(page.locator('#stat-respect')).toHaveText('10 / 25');
  expect((await readSaved(page)).respect).toBe(10);
});

test('a rank up shows its banner during a price event and raises fight odds', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => {
    state.currentEvent = EVENTS[0];
    updateTicker();
    state.respect = 24;
    state.cash = 20000;
    updateUI();
  });

  await openMarket(page);
  await tradeInMarket(page, 'WEED', 'BUY', 10);
  await tradeInMarket(page, 'WEED', 'SELL', 10);
  await closeMarket(page);

  // Profit $820 adds 1 respect, which crosses 25 and unlocks SMALL TIME.
  expect((await readState(page)).respect).toBe(25);
  await expect(page.locator('#stat-rank')).toHaveText('SMALL TIME');
  await expect(page.locator('#stat-respect')).toHaveText('25 / 75');
  await expect(page.locator('#rank-perk')).toHaveText('+5% chance to win fights.');
  await expect(page.locator('#ticker-text')).toContainText('RANK UP — SMALL TIME!');
  await expect(page.locator('#ticker-text')).toContainText('+5% chance to win fights.');
  expect(await page.evaluate(() => Boolean(state.currentEvent))).toBe(true);

  // SMALL TIME raises unarmed fight odds from 15% to 20%, so roll 0.17 wins.
  await triggerRaid(page, 'FT. LAUDERDALE');
  await setRandom(page, 0.17);
  await clickPolice(page, 'FIGHT BACK');
  await expectGameMessage(page, 'With your No Weapon, you outgunned the patrol and escaped into the city!', 'success');
  await expect(page.locator('#police-modal')).toBeHidden();
  const s = await readState(page);
  expect(s.health).toBe(100);
  expect(s.respect).toBe(30);
  await expect(page.locator('#stat-respect')).toHaveText('30 / 75');
});

test('HUSTLER, CONNECT, HEAVY HITTER, and KINGPIN perks apply in play', async ({ page }) => {
  await page.goto('/');

  // HUSTLER: safe city bribe costs 15% less: $1,500 -> $1,275.
  await page.evaluate(() => { state.respect = 75; updateUI(); });
  await expect(page.locator('#stat-rank')).toHaveText('HUSTLER');
  await expect(page.locator('#stat-respect')).toHaveText('75 / 150');
  await expect(page.locator('#rank-perk')).toHaveText('Bribes cost 15% less.');
  await triggerRaid(page, 'FT. LAUDERDALE');
  await expect(page.locator('#police-run-btn')).toHaveText('TRY TO RUN (60% Success)');
  await expect(page.locator('#police-bribe-btn')).toHaveText('BRIBE COPS ($1,275)');
  await setRandom(page, 0.5);
  await clickPolice(page, 'BRIBE COPS');
  await expectGameMessage(page, 'You bribed Officer Hardass with $1,275. He walks away looking the other way.', 'success');
  await expect(page.locator('#police-modal')).toBeHidden();
  let s = await readState(page);
  expect(s.cash).toBe(2000 - 1275);
  expect(s.respect).toBe(75);

  // CONNECT: danger city escape rises from 45% to 55%, so roll 0.5 now escapes.
  // Danger bribe is $2,125, more than the $725 on hand, so the button is disabled and marked.
  await page.evaluate(() => { state.respect = 150; updateUI(); });
  await expect(page.locator('#stat-rank')).toHaveText('CONNECT');
  await expect(page.locator('#rank-perk')).toHaveText('+10% chance to run from police and factions.');
  await triggerRaid(page, 'MIAMI');
  await expect(page.locator('#police-run-btn')).toHaveText('TRY TO RUN (55% Success)');
  await expect(page.locator('#police-bribe-btn')).toHaveText('BRIBE COPS ($2,125) — NOT ENOUGH CASH');
  await expect(page.locator('#police-bribe-btn')).toBeDisabled();
  await setRandom(page, 0.5);
  await clickPolice(page, 'TRY TO RUN');
  await expectGameMessage(page, 'You successfully evaded Officer Hardass on the backstreets!', 'success');
  await expect(page.locator('#police-modal')).toBeHidden();
  s = await readState(page);
  expect(s.health).toBe(100);
  expect(s.cash).toBe(725);
  expect(s.respect).toBe(150);

  // HEAVY HITTER: guns cost 20% less: $640, $1,760, $2,560, $3,120, $3,600, $4,400, and $5,200.
  await page.evaluate(() => { state.respect = 300; state.cash = 1000; updateUI(); });
  await expect(page.locator('#stat-rank')).toHaveText('HEAVY HITTER');
  await expect(page.locator('#stat-respect')).toHaveText('300 / 600');
  await expect(page.locator('#rank-perk')).toHaveText('Guns cost 20% less.');
  await page.locator('#nav-guns').click();
  await expect(page.locator('#gun-modal')).toBeVisible();
  await expect(page.locator('#weapon-price-38')).toHaveText('$640');
  await expect(page.locator('#weapon-price-9mm')).toHaveText('$1,760');
  await expect(page.locator('#weapon-price-uzi')).toHaveText('$2,560');
  await expect(page.locator('#weapon-price-mac10')).toHaveText('$3,120');
  await expect(page.locator('#weapon-price-shotgun')).toHaveText('$3,600');
  await expect(page.locator('#weapon-price-sxp')).toHaveText('$4,400');
  await expect(page.locator('#weapon-price-m16')).toHaveText('$5,200');
  await page.locator('#weapon-btn-38').click();
  await expectGameMessage(page, 'Purchased .38 Special Revolver! Damage: 40.', 'success');
  await expect(page.locator('#gun-modal')).toBeVisible();
  await page.locator('#gun-modal button[aria-label="Close Gun Shop"]').click();
  await expect(page.locator('#gun-modal')).toBeHidden();
  s = await readState(page);
  expect(s.cash).toBe(360);
  expect(s.weapon).toBe('.38 Special');

  // KINGPIN: caught in danger city, fine is 60% of $2,000 = $1,200, cut by 25% to $900.
  await page.evaluate(() => { state.respect = 600; state.cash = 2000; state.health = 100; updateUI(); });
  await expect(page.locator('#stat-rank')).toHaveText('KINGPIN');
  await expect(page.locator('#stat-respect')).toHaveText('600 (MAX)');
  await expect(page.locator('#rank-perk')).toHaveText('Fines are 25% lower when caught.');
  expect(await page.locator('#respect-progress-bar').evaluate(el => el.style.width)).toBe('100%');
  await triggerRaid(page, 'WEST PALM BEACH');
  await setRandom(page, 0.999);
  await clickPolice(page, 'TRY TO RUN');
  await expectGameMessage(page, 'Caught! Officer Hardass roughs you up for 44 damage and seizes $900 in cash!', 'danger');
  await expect(page.locator('#police-modal')).toBeHidden();
  s = await readState(page);
  expect(s.cash).toBe(1100);
  expect(s.health).toBe(56);
  expect(s.respect).toBe(600);
  expect((await readSaved(page)).respect).toBe(600);
});

test('respect, rank, cost basis, and perks survive the auto-save restore', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => { state.respect = 85; state.cash = 10000; updateUI(); });

  await openMarket(page);
  await tradeInMarket(page, 'WEED', 'BUY', 10);
  await closeMarket(page);

  const saved = await readSaved(page);
  expect(saved.version).toBe(3);
  expect(saved.respect).toBe(85);
  expect(saved.costBasis.weed).toBe(5500);

  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#stat-rank')).toHaveText('HUSTLER');
  await expect(page.locator('#stat-respect')).toHaveText('85 / 150');
  await expect(page.locator('#rank-perk')).toHaveText('Bribes cost 15% less.');
  const s = await readState(page);
  expect(s.respect).toBe(85);
  expect(s.cash).toBe(4500);
  expect(s.inventory.weed).toBe(10);
  expect(s.costBasis.weed).toBe(5500);

  // The restored HUSTLER rank still gives its perk in a police raid.
  await triggerRaid(page, 'FT. LAUDERDALE');
  await expect(page.locator('#police-bribe-btn')).toHaveText('BRIBE COPS ($1,275)');
});
