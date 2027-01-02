const { test, expect } = require('./helpers/clock');

test.beforeEach(async ({ page }) => {
  page._dialogs = [];
  page._errors = [];
  page.on('dialog', async dialog => { page._dialogs.push(dialog.message()); await dialog.accept(); });
  page.on('pageerror', error => page._errors.push(`pageerror: ${error.message}`));
  page.on('console', message => { if (message.type() === 'error') page._errors.push(`console: ${message.text()}`); });
  await page.route('https://fonts.googleapis.com/**', route => route.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await page.addInitScript(() => { Math.random = () => 0.99; try { localStorage.setItem('drugWarsHowToSeen', '1'); } catch {} });
  await page.goto('/');
  await page.evaluate(() => enterMiami());
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
});

test.afterEach(async ({ page }) => {
  expect(page._dialogs, 'unexpected browser dialog').toEqual([]);
  expect(page._errors, 'browser errors').toEqual([]);
});

async function setRandomSequence(page, values) {
  await page.evaluate(sequence => {
    Math.random = () => (sequence.length ? sequence.shift() : 0.99);
  }, values);
}

async function openTransitToAtlanta(page) {
  await page.locator('#nav-travel').click();
  await expect(page.locator('#travel-modal')).toBeVisible();
  await page.locator('#travel-list > div').filter({ hasText: 'ATLANTA' }).getByRole('button', { name: 'TRAVEL', exact: true }).click();
  await expect(page.locator('#travel-modal')).toBeHidden();
  await expect(page.locator('#transit-modal')).toBeVisible();
}

async function finishTravelPostcard(page) {
  const postcard = page.locator('#travel-postcard-modal');
  await expect(postcard).toBeVisible();
  await postcard.locator('.tl-done-btn').click();
  await expect(postcard).toBeHidden();
}

test('travel with no drugs skips all checks and negative encounters', async ({ page }) => {
  // All zero rolls: a courier check or a police raid would both fail.
  await page.evaluate(() => { Math.random = () => 0; });
  await page.locator('#nav-travel').click();
  await expect(page.locator('#travel-modal')).toBeVisible();
  await page.locator('#travel-list > div').filter({ hasText: 'ATLANTA' }).getByRole('button', { name: 'TRAVEL', exact: true }).click();
  await expect(page.locator('#travel-modal')).toBeHidden();
  await expect(page.locator('#transit-modal')).toBeHidden();
  await finishTravelPostcard(page);
  await expect(page.locator('#police-modal')).toBeHidden();
  await expect(page.locator('#faction-attack-modal')).toBeHidden();
  const s = await page.evaluate(() => ({
    day: state.day,
    location: state.location,
    health: state.health,
    cash: state.cash,
  }));
  expect(s).toEqual({ day: 2, location: 'ATLANTA', health: 100, cash: 2000 });
});

test('travel with no drugs skips a hostile faction ambush', async ({ page }) => {
  await page.evaluate(() => {
    const faction = getFactionForLocation('MIAMI');
    state.reputation[faction.state] = -40;
    updateUI();
  });
  await page.evaluate(() => { Math.random = () => 0; });
  await page.locator('#nav-travel').click();
  await expect(page.locator('#travel-modal')).toBeVisible();
  await page.locator('#travel-list > div').filter({ hasText: 'FT. LAUDERDALE' }).getByRole('button', { name: 'TRAVEL', exact: true }).click();
  await expect(page.locator('#travel-modal')).toBeHidden();
  await expect(page.locator('#faction-attack-modal')).toBeHidden();
  await expect(page.locator('#police-modal')).toBeHidden();
  const s = await page.evaluate(() => ({
    day: state.day,
    location: state.location,
    health: state.health,
    factionStatus: getFactionStatusForLocation(state.location),
  }));
  expect(s).toEqual({ day: 2, location: 'FT. LAUDERDALE', health: 100, factionStatus: 'Hostile' });
});

test('travel with drugs in a Friendly state skips police raids and faction ambushes', async ({ page }) => {
  await page.evaluate(() => {
    const faction = getFactionForLocation('MIAMI');
    state.reputation[faction.state] = 40;
    state.inventory.cocaine = 1;
    state.costBasis.cocaine = 0;
    updateUI();
  });
  // A zero raid roll would start a police raid, and a Hostile faction would ambush.
  await page.evaluate(() => { Math.random = () => 0; });
  await page.locator('#nav-travel').click();
  await expect(page.locator('#travel-modal')).toBeVisible();
  await page.locator('#travel-list > div').filter({ hasText: 'FT. LAUDERDALE' }).getByRole('button', { name: 'TRAVEL', exact: true }).click();
  await expect(page.locator('#travel-modal')).toBeHidden();
  await expect(page.locator('#transit-modal')).toBeHidden();
  await expect(page.locator('#police-modal')).toBeHidden();
  await expect(page.locator('#faction-attack-modal')).toBeHidden();
  const s = await page.evaluate(() => ({
    day: state.day,
    location: state.location,
    health: state.health,
    factionStatus: getFactionStatusForLocation(state.location),
    cocaine: state.inventory.cocaine,
  }));
  expect(s).toEqual({ day: 2, location: 'FT. LAUDERDALE', health: 100, factionStatus: 'Friendly', cocaine: 1 });
});

test('defying a faction with no drugs turns it Hostile without an ambush', async ({ page }) => {
  await page.evaluate(() => {
    const faction = getFactionForLocation('MIAMI');
    state.reputation[faction.state] = -19;
    updateUI();
  });
  await page.locator('#faction-panel-btn').click();
  await expect(page.locator('#faction-modal')).toBeVisible();
  await expect(page.locator('#faction-modal-status')).toHaveText('Neutral');
  await page.locator('#faction-defy-btn').click();
  await expect(page.locator('#faction-attack-modal')).toBeHidden();
  await expect(page.locator('#faction-modal')).toBeVisible();
  await expect(page.locator('#faction-modal-status')).toHaveText('Hostile');
  await expect(page.locator('#faction-effects')).toContainText('They ambush you on every arrival while you carry drugs.');
  await expect(page.locator('#faction-effects')).toContainText('Their exclusive drug cannot be bought.');
  await expect(page.locator('#faction-effects')).not.toContainText('Exclusive drug sales are locked');
  const s = await page.evaluate(() => ({
    reputation: getFactionReputation(getFactionForLocation('MIAMI')),
    status: getFactionStatusForLocation('MIAMI'),
    health: state.health,
  }));
  expect(s).toEqual({ reputation: -39, status: 'Hostile', health: 100 });
});

test('transit modal opens on cross-state travel with drugs', async ({ page }) => {
  await page.evaluate(() => {
    state.inventory.cocaine = 5;
    state.costBasis.cocaine = 1000;
    updateUI();
  });
  await page.locator('#nav-travel').click();
  await expect(page.locator('#travel-modal')).toBeVisible();
  await page.locator('#travel-list > div').filter({ hasText: 'ATLANTA' }).getByRole('button', { name: 'TRAVEL', exact: true }).click();
  await expect(page.locator('#travel-modal')).toBeHidden();
  await expect(page.locator('#transit-modal')).toBeVisible();
});

test('stealth delivery preserves inventory', async ({ page }) => {
  await page.evaluate(() => {
    state.inventory.cocaine = 5;
    state.costBasis.cocaine = 1000;
    updateUI();
  });
  await page.locator('#nav-travel').click();
  await page.locator('#travel-list > div').filter({ hasText: 'ATLANTA' }).getByRole('button', { name: 'TRAVEL', exact: true }).click();
  await expect(page.locator('#transit-modal')).toBeVisible();
  // Florida Cartel cost: shipping fees from Florida are 20% higher ($600, not $500).
  await expect(page.getByRole('button', { name: 'STEALTH DELIVERY', exact: true })).toHaveAttribute('title', '$600, guaranteed');
  await expect(page.locator('#transit-shipping-options')).toContainText('Shipping fee: $600');
  await page.getByRole('button', { name: 'STEALTH DELIVERY', exact: true }).click();
  await expect(page.locator('#transit-modal')).toBeHidden();
  await finishTravelPostcard(page);
  const s = await page.evaluate(() => ({ inventory: state.inventory.cocaine, cash: state.cash }));
  expect(s).toEqual({ inventory: 5, cash: 1400 });
});

test('scent spray can be bought in the gun shop', async ({ page }) => {
  await page.evaluate(() => { state.cash = 5000; updateUI(); });
  await page.locator('#nav-guns').click();
  await expect(page.locator('#gun-modal')).toBeVisible();
  await expect(page.locator('#gun-modal')).toContainText('1 unit covers 50 drug units in transit');
  await expect(page.locator('#scent-spray-stock')).toHaveText('You have: 0 units.');
  await page.locator('#scent-spray-btn').click();
  const spray = await page.evaluate(() => state.scentSpray);
  expect(spray).toBe(1);
  await expect(page.locator('#scent-spray-stock')).toHaveText('You have: 1 unit (covers 50 drug units).');
});

test('courier failure lets rivals steal part of the stash', async ({ page }) => {
  await page.evaluate(() => {
    state.inventory.cocaine = 5;
    state.costBasis.cocaine = 1000;
    updateUI();
  });
  // 0.7 fails the courier (needs below 0.7 with the Florida Cartel perk), 0.6 keeps the police out of it,
  // and 0.0 leaves 25% of the stash: floor(5 * 0.25) = 1.
  await setRandomSequence(page, [0.7, 0.6, 0.0]);
  await openTransitToAtlanta(page);
  await page.getByRole('button', { name: 'COURIER', exact: true }).click();
  await expect(page.locator('#transit-modal')).toBeHidden();
  await finishTravelPostcard(page);
  await expect(page.locator('#police-modal')).toBeHidden();
  await expect(page.locator('#buyback-modal')).toBeHidden();
  await expect(page.locator('#game-message-text')).toHaveText('Rivals robbed part of your shipment in transit!');
  await expect(page.locator('#game-message')).toHaveAttribute('data-type', 'danger');
  const s = await page.evaluate(() => ({
    day: state.day,
    location: state.location,
    cash: state.cash,
    cocaine: state.inventory.cocaine,
    costBasis: state.costBasis.cocaine,
    seized: state.seizedInventory,
  }));
  expect(s).toEqual({ day: 2, location: 'ATLANTA', cash: 1760, cocaine: 1, costBasis: 200, seized: null });
});

test('police seizure opens the buy-back modal', async ({ page }) => {
  await page.evaluate(() => {
    state.inventory.cocaine = 5;
    state.costBasis.cocaine = 1000;
    state.cash = 500000;
    updateUI();
  });
  // 0.7 fails the courier and 0.0 makes it a police seizure.
  await setRandomSequence(page, [0.7, 0.0]);
  await openTransitToAtlanta(page);
  await page.getByRole('button', { name: 'COURIER', exact: true }).click();
  await finishTravelPostcard(page);
  await expect(page.locator('#buyback-modal')).toBeVisible();
  await expect(page.locator('#game-message-text')).toHaveText('Police seized your shipment in transit!');
  const s = await page.evaluate(() => ({
    location: state.location,
    cocaine: state.inventory.cocaine,
    seizedCocaine: state.seizedInventory ? state.seizedInventory.cocaine : null,
    cost: formatMoney(state.prices.cocaine * 5),
  }));
  expect(s.location).toBe('ATLANTA');
  expect(s.cocaine).toBe(0);
  expect(s.seizedCocaine).toBe(5);
  await expect(page.locator('#buyback-cost')).toHaveText(s.cost);
});

test('buying back the seized stash restores inventory and costs cash', async ({ page }) => {
  await page.evaluate(() => {
    state.inventory.cocaine = 5;
    state.costBasis.cocaine = 1000;
    state.cash = 500000;
    updateUI();
  });
  await setRandomSequence(page, [0.7, 0.0]);
  await openTransitToAtlanta(page);
  await page.getByRole('button', { name: 'COURIER', exact: true }).click();
  await finishTravelPostcard(page);
  await expect(page.locator('#buyback-modal')).toBeVisible();
  const before = await page.evaluate(() => ({
    cash: state.cash,
    cost: state.prices.cocaine * 5,
  }));
  expect(before.cash).toBe(499760);
  await page.locator('#buyback-modal').getByRole('button', { name: 'BUY BACK STASH', exact: true }).click();
  await expect(page.locator('#buyback-modal')).toBeHidden();
  await expect(page.locator('#game-message-text')).toHaveText('You bought back your seized stash.');
  const s = await page.evaluate(() => ({
    cash: state.cash,
    cocaine: state.inventory.cocaine,
    seized: state.seizedInventory,
  }));
  expect(s).toEqual({ cash: 499760 - before.cost, cocaine: 5, seized: null });
});

test('buying back seized goods restores their cost basis', async ({ page }) => {
  await page.evaluate(() => {
    state.inventory.cocaine = 5;
    state.costBasis.cocaine = 1000;
    state.cash = 500000;
    updateUI();
  });
  // 0.7 fails the courier and 0.0 makes it a police seizure.
  await setRandomSequence(page, [0.7, 0.0]);
  await openTransitToAtlanta(page);
  await page.getByRole('button', { name: 'COURIER', exact: true }).click();
  await finishTravelPostcard(page);
  await expect(page.locator('#buyback-modal')).toBeVisible();
  const before = await page.evaluate(() => ({
    cash: state.cash,
    cost: getBuybackCost(state.seizedInventory),
    costBasis: state.costBasis.cocaine,
    seizedBasis: state.seizedCostBasis.cocaine,
  }));
  expect(before).toEqual({ cash: 499760, cost: before.cost, costBasis: 0, seizedBasis: 1000 });
  await page.locator('#buyback-modal').getByRole('button', { name: 'BUY BACK STASH', exact: true }).click();
  await expect(page.locator('#buyback-modal')).toBeHidden();
  const s = await page.evaluate(() => ({
    cash: state.cash,
    cocaine: state.inventory.cocaine,
    costBasis: state.costBasis.cocaine,
    seized: state.seizedInventory,
    seizedBasis: state.seizedCostBasis,
  }));
  expect(s).toEqual({ cash: 499760 - before.cost, cocaine: 5, costBasis: 1000 + before.cost, seized: null, seizedBasis: null });
});

test('seized exclusive drug from another state has a buyback price and keeps its cost basis', async ({ page }) => {
  await page.evaluate(() => {
    state.inventory.flake = 5;
    state.costBasis.flake = 160000;
    state.cash = 500000;
    updateUI();
  });
  // 0.7 fails the Florida Cartel courier and 0.0 makes it a police seizure.
  await setRandomSequence(page, [0.7, 0.0]);
  await openTransitToAtlanta(page);
  await page.getByRole('button', { name: 'COURIER', exact: true }).click();
  await finishTravelPostcard(page);
  await expect(page.locator('#buyback-modal')).toBeVisible();
  // PURE FLAKE is not sold in Georgia, so buy-back uses its $32,000 home price.
  await expect(page.locator('#buyback-cost')).toHaveText('$160,000');
  const before = await page.evaluate(() => ({
    cash: state.cash,
    costBasis: state.costBasis.flake,
    seizedBasis: state.seizedCostBasis.flake,
  }));
  expect(before).toEqual({ cash: 499760, costBasis: 0, seizedBasis: 160000 });
  await page.locator('#buyback-modal').getByRole('button', { name: 'BUY BACK STASH', exact: true }).click();
  await expect(page.locator('#buyback-modal')).toBeHidden();
  const s = await page.evaluate(() => ({
    cash: state.cash,
    flake: state.inventory.flake,
    costBasis: state.costBasis.flake,
    seized: state.seizedInventory,
    seizedBasis: state.seizedCostBasis,
  }));
  expect(s).toEqual({ cash: 339760, flake: 5, costBasis: 320000, seized: null, seizedBasis: null });
});

test('large loads of 50 units offer boat and aircraft delivery', async ({ page }) => {
  await page.evaluate(() => {
    state.inventory.cocaine = 50;
    state.costBasis.cocaine = 50;
    updateUI();
  });
  await openTransitToAtlanta(page);
  await expect(page.getByRole('button', { name: 'SHIP BY BOAT', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'AIRCRAFT DELIVERY', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'AIRCRAFT DELIVERY', exact: true })).toHaveAttribute('title', 'Free, guaranteed 100%');
  await expect(page.locator('#transit-shipping-options')).not.toContainText('Shipping fee');
  await expect(page.getByRole('button', { name: 'COURIER', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'STEALTH DELIVERY', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'AIRCRAFT DELIVERY', exact: true }).click();
  await expect(page.locator('#transit-modal')).toBeHidden();
  await finishTravelPostcard(page);
  await expect(page.locator('#buyback-modal')).toBeHidden();
  const s = await page.evaluate(() => ({
    day: state.day,
    location: state.location,
    cocaine: state.inventory.cocaine,
  }));
  expect(s).toEqual({ day: 2, location: 'ATLANTA', cocaine: 50 });
});

test('less than 50 units of one drug still offers courier and stealth delivery', async ({ page }) => {
  await page.evaluate(() => {
    state.inventory.cocaine = 49;
    state.costBasis.cocaine = 49;
    updateUI();
  });
  await openTransitToAtlanta(page);
  await expect(page.getByRole('button', { name: 'COURIER', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'STEALTH DELIVERY', exact: true })).toBeVisible();
  await expect(page.locator('#transit-shipping-options')).toContainText('Shipping fee: $240');
  await expect(page.locator('#transit-shipping-options')).toContainText('Shipping fee: $600');
  await expect(page.getByRole('button', { name: 'SHIP BY BOAT', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'AIRCRAFT DELIVERY', exact: true })).toHaveCount(0);
});

test('shipping options are disabled when the player cannot pay the fee', async ({ page }) => {
  await page.evaluate(() => {
    state.cash = 100;
    state.inventory.cocaine = 5;
    state.costBasis.cocaine = 1000;
    updateUI();
  });
  await openTransitToAtlanta(page);
  await expect(page.getByRole('button', { name: 'COURIER', exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'STEALTH DELIVERY', exact: true })).toBeDisabled();
  await expect(page.locator('#transit-shipping-options')).toContainText('Shipping fee: $240 - not enough cash');
  await expect(page.locator('#transit-shipping-options')).toContainText('Shipping fee: $600 - not enough cash');
  await expect(page.locator('#transit-modal')).toBeVisible();
  expect(await page.evaluate(() => state.cash)).toBe(100);
});

test('scent spray makes a courier shipment arrive safely', async ({ page }) => {
  await page.evaluate(() => {
    state.inventory.cocaine = 5;
    state.costBasis.cocaine = 1000;
    state.scentSpray = 1;
    updateUI();
  });
  // 0.7 would fail a courier shipment if the scent spray were ignored.
  await setRandomSequence(page, [0.7]);
  await openTransitToAtlanta(page);
  const scentBtn = page.locator('#transit-scent-btn');
  await expect(scentBtn).toBeEnabled();
  await expect(scentBtn).toHaveText('USE SCENT SPRAY');
  await scentBtn.click();
  await expect(page.locator('#transit-scent-status')).toHaveText('Scent spray applied.');
  await expect(scentBtn).toBeDisabled();
  await expect(scentBtn).toHaveText('SCENT SPRAY APPLIED');
  await page.getByRole('button', { name: 'COURIER', exact: true }).click();
  await expect(page.locator('#transit-modal')).toBeHidden();
  await finishTravelPostcard(page);
  await expect(page.locator('#police-modal')).toBeHidden();
  await expect(page.locator('#buyback-modal')).toBeHidden();
  await expect(page.locator('#game-message-text')).toHaveText('Your shipment arrived safely.');
  await expect(page.locator('#game-message')).toHaveAttribute('data-type', 'success');
  const s = await page.evaluate(() => ({
    day: state.day,
    location: state.location,
    cash: state.cash,
    cocaine: state.inventory.cocaine,
    costBasis: state.costBasis.cocaine,
    scentSpray: state.scentSpray,
    seized: state.seizedInventory,
  }));
  expect(s).toEqual({ day: 2, location: 'ATLANTA', cash: 1760, cocaine: 5, costBasis: 1000, scentSpray: 0, seized: null });
});

test('scent spray covers 50 drug units, so a full coat needs 2 or 3 units', async ({ page }) => {
  const needed = await page.evaluate(() => [0, 1, 50, 51, 100, 150].map(units => getScentSprayNeeded(units)));
  expect(needed).toEqual([0, 1, 1, 2, 2, 3]);

  // A full 150-slot coat needs 3 units. Two units are not enough.
  await page.evaluate(() => {
    state.coatMax = 150;
    state.inventory.cocaine = 150;
    state.costBasis.cocaine = 1500;
    state.scentSpray = 2;
    updateUI();
  });
  await openTransitToAtlanta(page);
  await expect(page.locator('#transit-modal')).toContainText('1 unit covers 50 drug units. A 100-slot coat needs 2 units; a 150-slot coat needs 3.');
  await expect(page.locator('#transit-inventory-summary')).toHaveText('Carrying 150 drug units. Scent spray needed: 3 unit(s) (50 drug units each). You have 2.');
  await expect(page.locator('#transit-scent-stock')).toHaveText('You have: 2 units (covers 100 drug units).');
  await expect(page.locator('#transit-scent-btn')).toBeDisabled();
  await page.locator('#transit-modal [aria-label="Cancel Transit"]').click();
  await expect(page.locator('#transit-modal')).toBeHidden();

  // Three units cover the full coat and are all used.
  await page.evaluate(() => { state.scentSpray = 3; updateUI(); });
  await openTransitToAtlanta(page);
  const scentBtn = page.locator('#transit-scent-btn');
  await expect(scentBtn).toBeEnabled();
  await scentBtn.click();
  await expect(scentBtn).toBeDisabled();
  await expect(page.locator('#transit-inventory-summary')).toHaveText('Carrying 150 drug units. Scent spray needed: 3 unit(s) (50 drug units each). You have 0.');
  await expect(page.locator('#transit-scent-stock')).toHaveText('You have: 0 units.');
  expect(await page.evaluate(() => state.scentSpray)).toBe(0);
});

test('declining the buy-back keeps the stash seized', async ({ page }) => {
  await page.evaluate(() => {
    state.inventory.cocaine = 5;
    state.costBasis.cocaine = 1000;
    state.cash = 500000;
    updateUI();
  });
  // 0.7 fails the courier and 0.0 makes it a police seizure.
  await setRandomSequence(page, [0.7, 0.0]);
  await openTransitToAtlanta(page);
  await page.getByRole('button', { name: 'COURIER', exact: true }).click();
  await finishTravelPostcard(page);
  await expect(page.locator('#buyback-modal')).toBeVisible();
  await page.locator('#buyback-modal').getByRole('button', { name: 'LEAVE IT', exact: true }).click();
  await expect(page.locator('#buyback-modal')).toBeHidden();
  const s = await page.evaluate(() => ({
    day: state.day,
    location: state.location,
    cash: state.cash,
    cocaine: state.inventory.cocaine,
    seized: state.seizedInventory,
  }));
  expect(s).toEqual({ day: 2, location: 'ATLANTA', cash: 499760, cocaine: 0, seized: null });
});
