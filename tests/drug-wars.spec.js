const { test, expect } = require('./helpers/clock');

const MODAL_IDS = [
  'price-compare-modal',
  'street-market-modal',
  'trade-modal',
  'travel-modal',
  'bank-modal',
  'shark-modal',
  'clinic-modal',
  'gun-modal',
  'police-modal',
  'faction-modal',
  'faction-attack-modal',
  'trap-house-modal',
  'transit-modal',
  'buyback-modal',
  'career-modal',
  'backup-modal',
  'gameover-modal',
  'restart-confirm-modal',
];

function money(amount) {
  const value = Math.round(amount);
  return `${value < 0 ? '-' : ''}$${Math.abs(value).toLocaleString('en-US')}`;
}

function grow(amount, rate, days = 1) {
  let value = amount;
  for (let i = 0; i < days; i += 1) value = Math.floor(value * (1 + rate));
  return value;
}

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

  // Keep the browser tests offline and independent of Google Fonts.
  await page.route('https://fonts.googleapis.com/**', route => route.fulfill({
    status: 200,
    contentType: 'text/css',
    body: '',
  }));

  // The game reads Math.random for prices, events, and raids. Tests override
  // this per action to reach exact branches; each test gets a fresh page.
  await page.addInitScript(() => {
    Math.random = () => 0.99;
    try {
      localStorage.setItem('drugWarsHowToSeen', '1');
    } catch {}
  });

  await page.goto('/');
  // Boot flow has its own tests; start the game menu directly for gameplay tests.
  await page.evaluate(() => enterMiami());
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
});

test.afterEach(async ({ page }) => {
  expect(page._dialogs, 'unexpected browser dialog').toEqual([]);
  expect(page._errors, 'browser errors').toEqual([]);
});

async function readState(page) {
  return page.evaluate(() => ({
    day: state.day,
    maxDays: state.maxDays,
    location: state.location,
    cash: state.cash,
    bank: state.bank,
    debt: state.debt,
    health: state.health,
    maxHealth: state.maxHealth,
    hasArmor: state.hasArmor,
    weapon: state.weapon,
    coatMax: state.coatMax,
    inventory: { ...state.inventory },
    prices: { ...state.prices },
  }));
}

async function readTopBar(page) {
  return page.evaluate(() => ({
    day: document.getElementById('day-text').textContent,
    location: document.getElementById('current-location').textContent,
    cash: document.getElementById('stat-cash').textContent,
    debt: document.getElementById('stat-debt').textContent,
    bank: document.getElementById('stat-bank').textContent,
    health: document.getElementById('stat-health').textContent,
    coat: document.getElementById('stat-coat').textContent,
    weapon: document.getElementById('stat-weapon').textContent,
  }));
}

async function readVisibleModals(page) {
  return page.evaluate(ids => ids.filter(id => !document.getElementById(id).classList.contains('hidden')), MODAL_IDS);
}

async function setRandom(page, value) {
  await page.evaluate(roll => { Math.random = () => roll; }, value);
}

async function restartWithRandom(page, value) {
  await setRandom(page, value);
  await page.locator('button[aria-label="Restart Game"]').click();
  await expect(page.locator('#restart-confirm-modal')).toBeVisible();
  await page.locator('#restart-confirm-btn').click();
  await expect(page.locator('#restart-confirm-modal')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
}

// generatePrices uses one roll per city and drug, plus 1 event roll (2 when
// an event is chosen). The next call is the raid check in travelTo.
async function setTravelRandom(page, priceRoll, raidRoll = 0.99) {
  await page.evaluate(({ priceRoll: prices, raidRoll: raid }) => {
    let remaining = LOCATIONS.length * DRUG_DATA.length + (prices < 0.4 ? 2 : 1);
    Math.random = () => (remaining-- > 0 ? prices : raid);
  }, { priceRoll, raidRoll });
}

async function expectGameMessage(page, expected, type = null) {
  await expect(page.locator('#game-message-card')).toBeVisible();
  await expect(page.locator('#game-message-text')).toHaveText(expected);
  if (type) await expect(page.locator('#game-message')).toHaveAttribute('data-type', type);
}

async function openTravel(page) {
  await page.locator('#nav-travel').click();
  await expect(page.locator('#travel-modal')).toBeVisible();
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

async function clickTravel(page, destination) {
  await page.locator('#travel-list > div')
    .filter({ has: page.locator(`span.font-bold.text-sm:text-is("${destination}")`) })
    .getByRole('button', { name: 'TRAVEL', exact: true })
    .click();
  await expect(page.locator('#travel-modal')).toBeHidden();
  await finishPostcardIfShown(page);
}

async function travelWithoutRaid(page, destination) {
  await openTravel(page);
  await clickTravel(page, destination);
  await expect(page.locator('#police-modal')).toBeHidden();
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
  await openTravel(page);
  await clickTravel(page, destination);
  await expect(page.locator('#police-modal')).toBeVisible();
}

async function expectPoliceModal(page, { hp, weapon, cash }) {
  await expect(page.locator('#police-modal')).toBeVisible();
  await expect(page.locator('#police-hp')).toHaveText(hp);
  await expect(page.locator('#police-weapon')).toHaveText(weapon);
  await expect(page.locator('#police-cash')).toHaveText(cash);
}

async function clickPolice(page, actionText) {
  await page.locator('#police-modal button').filter({ hasText: actionText }).click();
}

async function expectNoModals(page) {
  expect(await readVisibleModals(page)).toEqual([]);
}

async function openBank(page) {
  await page.locator('#nav-bank').click();
  await expect(page.locator('#bank-modal')).toBeVisible();
}

async function closeBank(page) {
  await page.locator('#bank-modal [aria-label="Close Bank"]').click();
  await expect(page.locator('#bank-modal')).toBeHidden();
}

async function closeShark(page) {
  await page.locator('#shark-modal [aria-label="Close Loan Shark"]').click();
  await expect(page.locator('#shark-modal')).toBeHidden();
}

async function closeMarket(page) {
  // A job notice can sit over the top-right close button for a few seconds.
  const dismiss = page.locator('#game-message-close');
  if (await dismiss.isVisible()) await dismiss.click();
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

async function tradeViaMarket(page, drugName, mode, qty, expectedPrice) {
  const id = drugName.toLowerCase();
  const before = await readState(page);
  expect(before.prices[id]).toBe(expectedPrice);
  const ownedBefore = before.inventory[id];
  const freeSlots = before.coatMax - Object.values(before.inventory).reduce((sum, n) => sum + n, 0);
  const maxQty = mode === 'BUY'
    ? Math.min(Math.floor(before.cash / expectedPrice), freeSlots)
    : ownedBefore;
  const actualQty = qty === 'MAX' ? maxQty : qty;

  await page.locator('#nav-market').click();
  await expect(page.locator('#street-market-modal')).toBeVisible();
  await tradeInMarket(page, drugName, mode, qty);

  const after = await readState(page);
  const cashDelta = mode === 'BUY' ? -actualQty : actualQty;
  const inventoryDelta = mode === 'BUY' ? actualQty : -actualQty;
  expect(after.cash).toBe(before.cash + cashDelta * expectedPrice);
  expect(after.inventory[id]).toBe(ownedBefore + inventoryDelta);
  expect(after.day).toBe(before.day);
  expect(after.debt).toBe(before.debt);
  await closeMarket(page);
  return { qty: actualQty, before, after };
}

async function readGameOver(page) {
  return page.evaluate(() => {
    const iconBox = document.getElementById('gameover-icon-box');
    const title = document.getElementById('gameover-title');
    const playAgain = document.getElementById('play-again-btn');
    return {
      title: title.textContent,
      subtitle: document.getElementById('gameover-subtitle').textContent,
      titleClass: title.className,
      iconUse: iconBox.querySelector('use')?.getAttribute('href'),
      iconSvgClass: iconBox.querySelector('svg')?.getAttribute('class'),
      iconImgAlt: iconBox.querySelector('img')?.getAttribute('alt'),
      iconImgSrc: iconBox.querySelector('img')?.getAttribute('src'),
      iconBoxClass: iconBox.className,
      cash: document.getElementById('end-cash').textContent,
      bank: document.getElementById('end-bank').textContent,
      debt: document.getElementById('end-debt').textContent,
      total: document.getElementById('end-total').textContent,
      rank: document.getElementById('end-rank').textContent,
      playAgainText: playAgain?.textContent.trim(),
      playAgainVisible: !!(playAgain && (playAgain.offsetWidth || playAgain.offsetHeight)),
    };
  });
}

async function expectFreshGame(page) {
  const fresh = await readState(page);
  expect(fresh).toMatchObject({
    day: 1,
    maxDays: 30,
    location: 'MIAMI',
    cash: 2000,
    bank: 0,
    debt: 5500,
    health: 100,
    maxHealth: 100,
    hasArmor: false,
    weapon: 'No Weapon',
    coatMax: 100,
  });
  for (const amount of Object.values(fresh.inventory)) expect(amount).toBe(0);
  expect(await readTopBar(page)).toEqual({
    day: 'DAY 1 / 30',
    location: 'MIAMI',
    cash: '$2,000',
    debt: '$5,500',
    bank: '$0',
    health: '100/100',
    coat: '0 / 100',
    weapon: 'No Weapon',
  });
  expect(await readVisibleModals(page)).toEqual([]);
  await expect(page.locator('#gameover-modal')).toBeHidden();
  await expect(page.locator('#boot-screen')).toBeHidden();
}

test('locations: starts in Miami with 30 cities across five states and hidden danger flags', async ({ page }) => {
  expect((await readState(page)).location).toBe('MIAMI');
  await expect(page.locator('#current-location')).toHaveText('MIAMI');
  await expect(page.locator('#compare-modal-subtitle')).toHaveText('All 30 cities in 5 states • Day 1 prices');

  const locations = await page.evaluate(() => LOCATIONS.map(loc => ({ name: loc.name, danger: loc.danger })));
  expect(locations).toEqual([
    { name: 'MIAMI', danger: true },
    { name: 'FT. LAUDERDALE', danger: false },
    { name: 'WEST PALM BEACH', danger: true },
    { name: 'KEY LARGO', danger: false },
    { name: 'PALM BAY', danger: false },
    { name: 'LAKE CITY', danger: true },
    { name: 'TALLAHASSEE', danger: false },
    { name: 'JACKSONVILLE', danger: true },
    { name: 'GAINESVILLE', danger: true },
    { name: 'PANAMA CITY', danger: false },
    { name: 'ATLANTA', danger: true },
    { name: 'SAVANNAH', danger: false },
    { name: 'DALLAS', danger: true },
    { name: 'HOUSTON', danger: true },
    { name: 'AUSTIN', danger: false },
    { name: 'HUNTSVILLE', danger: false },
    { name: 'MOBILE', danger: true },
    { name: 'BIRMINGHAM', danger: true },
    { name: 'MONTGOMERY', danger: false },
    { name: 'ANNISTON', danger: false },
    { name: 'SELMA', danger: true },
    { name: 'TALLADEGA', danger: false },
    { name: 'TUSKEGEE', danger: false },
    { name: 'FAIRFIELD', danger: true },
    { name: 'BESSEMER', danger: true },
    { name: 'SALT LAKE CITY', danger: true },
    { name: 'OGDEN', danger: true },
    { name: 'MURRAY', danger: true },
    { name: 'LOGAN', danger: false },
    { name: 'WEST VALLEY CITY', danger: false },
  ]);

  await openTravel(page);
  const rows = page.locator('#travel-list > div');
  await expect(rows).toHaveCount(30);
  await expect(rows.locator('span.font-bold.text-sm')).toHaveText(locations.map(loc => loc.name));
  await expect(page.locator('#travel-list')).not.toContainText('*');
  await expect(rows.nth(0).locator('p')).toHaveText('FLORIDA • Current Location');
  await expect(rows.nth(10).locator('p')).toHaveText('GEORGIA • Highway drive');
  await expect(rows.nth(12).locator('p')).toHaveText('TEXAS • Highway drive');
  await expect(rows.nth(15).locator('p')).toHaveText('ALABAMA • Highway drive');
  await expect(rows.nth(25).locator('p')).toHaveText('UTAH • Highway drive');
  await expect(page.locator('#travel-list')).not.toContainText('Advances 1 Day');
  await expect(rows.getByRole('button', { name: 'TRAVEL', exact: true })).toHaveCount(29);
});

test('danger: dangerous cities raid more often and stay unmarked in the travel list', async ({ page }) => {
  // This route visits all 30 cities and waits for each cross-state postcard.
  test.setTimeout(150_000);
  const locations = await page.evaluate(() => LOCATIONS.map(loc => ({ name: loc.name, danger: loc.danger })));
  let current = (await readState(page)).location;
  // Carry one drug so every arrival runs its checks. Cross-state trips ship it by stealth delivery.
  await page.evaluate(() => { state.inventory.cocaine = 1; state.costBasis.cocaine = 0; state.cash = 100000; updateUI(); });
  let shippingFees = 0;

  for (const loc of locations) {
    if (loc.name === current) continue;
    // Pick a raid roll per city. In a dangerous city it starts a raid and
    // still lets the run check succeed. In a safe city it avoids the raid
    // and stays above the 25% street encounter chance.
    const raidRoll = await page.evaluate(name => {
      const chance = getPoliceRaidChance(name);
      return isDangerousLocation(name)
        ? Math.min(chance, getPoliceEscapeChance(name)) - 0.02
        : Math.max(chance + 0.02, 0.26);
    }, loc.name);
    await setTravelRandom(page, 0.5, raidRoll);
    await openTravel(page);
    await expect(page.locator('#travel-list')).not.toContainText('*');
    const crossState = await page.evaluate(dest => isCrossStateTravel(dest), loc.name);
    await clickTravel(page, loc.name);
    if (crossState) {
      await expect(page.locator('#transit-modal')).toBeVisible();
      // Shipping fees are 20% higher from Florida (Florida Cartel cost).
      const originFee = await page.evaluate(name => getShippingFee('stealth', name), current);
      await page.getByRole('button', { name: 'STEALTH DELIVERY', exact: true }).click();
      shippingFees += originFee;
      await expect(page.locator('#transit-modal')).toBeHidden();
      await page.locator('#travel-postcard-modal .tl-done-btn').click();
      await expect(page.locator('#travel-postcard-modal')).toBeHidden();
    }
    current = loc.name;

    const modal = page.locator('#police-modal');
    if (loc.danger) {
      await expect(modal).toBeVisible();
      await clickPolice(page, 'TRY TO RUN');
      await expectGameMessage(page, 'You successfully evaded Officer Hardass on the backstreets!', 'success');
    } else {
      await expect(modal).toBeHidden();
    }
    const s = await readState(page);
    expect(s.location).toBe(loc.name);
    expect(s.health).toBe(100);
    expect(s.cash).toBe(100000 - shippingFees);
  }
});

test('danger: dangerous cities have tougher police but pay 15% more when you sell', async ({ page }) => {
  await restartWithRandom(page, 0.5);
  await page.locator('#nav-market').click();
  await expect(page.locator('#street-market-modal')).toBeVisible();
  // MIAMI is dangerous: buy WEED at the base $550, then sell it for $632.
  await tradeInMarket(page, 'WEED', 'BUY', 1);
  const weedCard = page.locator('#market-list > div').filter({ hasText: 'WEED' });
  await weedCard.getByRole('button', { name: 'SELL', exact: true }).click();
  await expect(page.locator('#modal-title')).toHaveText('SELL WEED');
  await expect(page.locator('#modal-price')).toHaveText('$632');
  await page.locator('#trade-qty').fill('1');
  await expect(page.locator('#modal-breakdown-total')).toHaveText('$632');
  await page.locator('#modal-action-btn').click();
  await expect(page.locator('#trade-modal')).toBeHidden();
  await closeMarket(page);
  const cashAfterSale = 1450 + 632;
  expect((await readState(page)).cash).toBe(cashAfterSale);

  // Safe city: 60% escape, $1,500 bribe. A 0.5 roll escapes.
  await triggerRaid(page, 'FT. LAUDERDALE');
  await expect(page.locator('#police-run-btn')).toHaveText('TRY TO RUN (60% Success)');
  await expect(page.locator('#police-bribe-btn')).toHaveText('BRIBE COPS ($1,500)');
  await setRandom(page, 0.5);
  await clickPolice(page, 'TRY TO RUN');
  await expectGameMessage(page, 'You successfully evaded Officer Hardass on the backstreets!', 'success');
  await expect(page.locator('#police-modal')).toBeHidden();

  // Day 3: no high is active, so the danger city run chance stays 45%.
  // Danger city: 45% escape, $2,500 bribe. Cash is below the bribe, so the button is disabled and marked.
  await triggerRaid(page, 'WEST PALM BEACH');
  await expect(page.locator('#police-run-btn')).toHaveText('TRY TO RUN (45% Success)');
  await expect(page.locator('#police-bribe-btn')).toHaveText('BRIBE COPS ($2,500) — NOT ENOUGH CASH');
  await expect(page.locator('#police-bribe-btn')).toBeDisabled();
  await setRandom(page, 0.5);
  await clickPolice(page, 'TRY TO RUN');
  const dangerFine = Math.floor(cashAfterSale * 0.6);
  await expectGameMessage(page, `Caught! Officer Hardass roughs you up for 30 damage and seizes ${money(dangerFine)} in cash!`, 'danger');
  await expect(page.locator('#police-modal')).toBeHidden();
  const s = await readState(page);
  expect(s).toMatchObject({
    day: 3,
    location: 'WEST PALM BEACH',
    health: 70,
    cash: cashAfterSale - dangerFine,
  });
});

test('factions: each state has one faction that starts neutral with a custom exclusive drug', async ({ page }) => {
  const info = await page.evaluate(() => ({
    states: LOCATIONS.map(loc => loc.state),
    factions: FACTIONS.map(faction => ({
      state: faction.state,
      name: faction.name,
      drug: { ...faction.exclusiveDrug },
    })),
    status: getFactionStatusForLocation('MIAMI'),
    reputation: getFactionReputation(getFactionForLocation('MIAMI')),
    flakePrice: state.prices.flake,
    flakeOwned: state.inventory.flake,
  }));
  expect(new Set(info.states)).toEqual(new Set(['FL', 'GA', 'TX', 'AL', 'UT']));
  expect(info.factions).toEqual([
    {
      state: 'FL',
      name: 'FLORIDA CARTEL',
      drug: {
        id: 'flake',
        name: 'PURE FLAKE',
        price: 32000,
        icon: './assets/drug-icons/png/pure-flake.png',
        classification: 'high',
        high: {
          days: 3,
          comeDownDays: 1,
          bonus: '+30% fight odds',
          downside: '+15% police raid chance, fines 25% higher',
          effects: { fightBonus: 0.30, raidDelta: 0.15, fineMult: 1.25 },
        },
      },
    },
    {
      state: 'GA',
      name: 'SUNSHINE HARVEST MINISTRIES',
      drug: {
        id: 'syrup',
        name: 'SYRUP',
        price: 9000,
        icon: './assets/drug-icons/png/syrup.png',
        classification: 'medium',
        high: {
          days: 3,
          comeDownDays: 1,
          bonus: '+30% respect from sales',
          downside: '-15% fight odds',
          effects: { respectMult: 1.30, fightBonus: -0.15 },
        },
      },
    },
    {
      state: 'TX',
      name: 'TEXAS OUTLAWS',
      drug: {
        id: 'redrock',
        name: 'RED ROCK',
        price: 16000,
        icon: './assets/drug-icons/png/red-rock.png',
        classification: 'high',
        high: {
          days: 4,
          comeDownDays: 1,
          bonus: 'Fines 45% lower',
          downside: '+10% police raid chance',
          effects: { fineMult: 0.55, raidDelta: 0.10 },
        },
      },
    },
    {
      state: 'AL',
      name: 'NATIONALIST PATRIOT FRONT',
      drug: {
        id: 'moonshine',
        name: 'MOONSHINE',
        price: 12000,
        icon: './assets/drug-icons/png/moonshine.png',
        classification: 'medium',
        high: {
          days: 3,
          comeDownDays: 1,
          bonus: '+25% fight odds',
          downside: '-10% escape chance',
          effects: { fightBonus: 0.25, escapeBonus: -0.10 },
        },
      },
    },
    {
      state: 'UT',
      name: 'THE WARD CLAN FUNDAMENTALISTS',
      drug: {
        id: 'sacrament',
        name: 'SACRAMENT',
        price: 14000,
        icon: './assets/drug-icons/png/sacrament.png',
        classification: 'high',
        high: {
          days: 3,
          comeDownDays: 1,
          bonus: '+20% respect from sales, fines 30% lower',
          downside: '-10% escape chance',
          effects: { respectMult: 1.20, fineMult: 0.70, escapeBonus: -0.10 },
        },
      },
    },
  ]);
  expect(info.status).toBe('Neutral');
  expect(info.reputation).toBe(0);
  expect(info.flakePrice).toBe(32000);
  expect(info.flakeOwned).toBe(0);

  await restartWithRandom(page, 0.5);
  await expect(page.locator('#faction-panel-name')).toHaveText('FLORIDA CARTEL');
  await expect(page.locator('#faction-panel-status')).toHaveText('NEUTRAL');
  await page.locator('#faction-panel-btn').click();
  await expect(page.locator('#faction-modal')).toBeVisible();
  await expect(page.locator('#faction-modal-title')).toHaveText('FLORIDA CARTEL');
  await expect(page.locator('#faction-modal-state')).toHaveText('FLORIDA STATE FACTION');
  await expect(page.locator('#faction-modal-status')).toHaveText('Neutral');
  await expect(page.locator('#faction-header-image')).toBeVisible();
  await expect(page.locator('#faction-header-image')).toHaveAttribute('src', './assets/media/florida-cartel-header.jpg');
  await expect(page.locator('#faction-header-image')).toHaveAttribute('alt', 'Florida Cartel members in camouflage holding rifles in a field of dry grass before a forest');
  await expect.poll(() => page.evaluate(() => {
    const img = document.getElementById('faction-header-image');
    return img.complete && img.naturalWidth > 0;
  })).toBe(true);
  await expect(page.locator('#faction-rep-text')).toHaveText('0');
  await expect(page.locator('#faction-exclusive-name')).toContainText('PURE FLAKE');
  await expect(page.locator('#faction-exclusive-price')).toHaveText('$32,000 high retail');
  await expect(page.locator('#faction-effects')).toContainText('Only regular police and non-faction encounters.');
  await expect(page.locator('#faction-effects')).toContainText('Regular goods use normal prices unless a faction trait changes them.');
  await expect(page.locator('#faction-effects')).not.toContainText('Standard buy and sell prices.');
  await page.locator('#faction-modal [aria-label="Close Faction"]').click();
  await expect(page.locator('#faction-modal')).toBeHidden();

  // Neutral status: exclusive drug sells at full high retail, regular prices are unchanged.
  await page.locator('#nav-market').click();
  const exclusiveCard = page.locator('#market-list > div').filter({ hasText: 'PURE FLAKE' });
  await expect(exclusiveCard).toContainText('FACTION EXCLUSIVE');
  await expect(exclusiveCard).toContainText('$32,000');
  await exclusiveCard.getByRole('button', { name: 'BUY', exact: true }).click();
  await expect(page.locator('#trade-modal')).toBeVisible();
  await expect(page.locator('#modal-price')).toHaveText('$32,000');
  await page.locator('#trade-modal [aria-label="Close Trade Sheet"]').click();
  await expect(page.locator('#trade-modal')).toBeHidden();
  await expect(page.locator('#market-list > div').filter({ hasText: 'WEED' })).toContainText('$550');
  await closeMarket(page);
});

test('factions: each state keeps its own faction, exclusive drug, and reputation', async ({ page }) => {
  await setTravelRandom(page, 0.5, 0.99);
  await openTravel(page);
  await clickTravel(page, 'ATLANTA');
  await expect(page.locator('#current-location')).toHaveText('ATLANTA');
  await expect(page.locator('#faction-panel-name')).toHaveText('SUNSHINE HARVEST MINISTRIES');
  await expect(page.locator('#faction-panel-status')).toHaveText('NEUTRAL');
  await page.locator('#faction-panel-btn').click();
  await expect(page.locator('#faction-modal-title')).toHaveText('SUNSHINE HARVEST MINISTRIES');
  await expect(page.locator('#faction-modal-state')).toHaveText('GEORGIA STATE FACTION');
  await expect(page.locator('#faction-header-image')).toBeVisible();
  await expect(page.locator('#faction-header-image')).toHaveAttribute('src', './assets/media/sunshine-harvest-header.jpg');
  await expect(page.locator('#faction-header-image')).toHaveAttribute('alt', 'Hooded figures in red robes holding blades on a path to a small wooden church in a dark forest');
  await expect.poll(() => page.evaluate(() => {
    const img = document.getElementById('faction-header-image');
    return img.complete && img.naturalWidth > 0;
  })).toBe(true);
  await expect(page.locator('#faction-exclusive-name')).toContainText('SYRUP');
  await expect(page.locator('#faction-exclusive-name img')).toHaveAttribute('src', './assets/drug-icons/png/syrup.png');
  await expect(page.locator('#faction-exclusive-name img')).toHaveAttribute('data-drug-icon', 'syrup');
  await expect(page.locator('#faction-exclusive-price')).toHaveText('$9,000 high retail');
  await page.locator('#faction-tribute-btn').click();
  expect(await page.evaluate(() => ({
    ga: getFactionReputation(getFactionForLocation('ATLANTA')),
    fl: getFactionReputation(getFactionForLocation('MIAMI')),
    tx: getFactionReputation(getFactionForLocation('DALLAS')),
    al: getFactionReputation(getFactionForLocation('HUNTSVILLE')),
  }))).toEqual({ ga: 20, fl: 0, tx: 0, al: 0 });
  // +20 reaches Friendly in Georgia, so its exclusive drug drops to 25% off.
  await expect(page.locator('#faction-modal-status')).toHaveText('Friendly');
  await expect(page.locator('#faction-rep-text')).toHaveText('+20');
  await page.locator('#faction-modal [aria-label="Close Faction"]').click();

  await page.locator('#nav-market').click();
  await expect(page.locator('#market-list > div')).toHaveCount(12);
  const syrupCard = page.locator('#market-list > div').filter({ hasText: 'SYRUP' });
  await expect(syrupCard).toContainText('FACTION • 25% OFF');
  await expect(syrupCard).toContainText('$6,750');
  await expect(syrupCard.locator('img[data-drug-icon="syrup"]')).toHaveAttribute('src', './assets/drug-icons/png/syrup.png');
  await expect(page.locator('#market-list > div').filter({ hasText: 'PURE FLAKE' })).toHaveCount(0);
  await syrupCard.getByRole('button', { name: 'BUY', exact: true }).click();
  await expect(page.locator('#trade-modal')).toBeVisible();
  await expect(page.locator('#modal-drug-icon img[data-drug-icon="syrup"]')).toHaveAttribute('src', './assets/drug-icons/png/syrup.png');
  await page.locator('#trade-modal [aria-label="Close Trade Sheet"]').click();
  await expect(page.locator('#trade-modal')).toBeHidden();
  await closeMarket(page);

  await setTravelRandom(page, 0.5, 0.99);
  await openTravel(page);
  await clickTravel(page, 'DALLAS');
  await expect(page.locator('#current-location')).toHaveText('DALLAS');
  await expect(page.locator('#faction-panel-name')).toHaveText('TEXAS OUTLAWS');
  await page.locator('#faction-panel-btn').click();
  await expect(page.locator('#faction-modal-state')).toHaveText('TEXAS STATE FACTION');
  await expect(page.locator('#faction-header-image')).toBeVisible();
  await expect(page.locator('#faction-header-image')).toHaveAttribute('src', './assets/media/texas-outlaws-header.jpg');
  await expect(page.locator('#faction-header-image')).toHaveAttribute('alt', 'Outlaw in a black cowboy hat and glasses holding an Uzi in front of a Texas flag on a wooden wall');
  await expect.poll(() => page.evaluate(() => {
    const img = document.getElementById('faction-header-image');
    return img.complete && img.naturalWidth > 0;
  })).toBe(true);
  await expect(page.locator('#faction-exclusive-name')).toContainText('RED ROCK');
  await expect(page.locator('#faction-exclusive-name img')).toHaveAttribute('src', './assets/drug-icons/png/red-rock.png');
  await expect(page.locator('#faction-exclusive-name img')).toHaveAttribute('data-drug-icon', 'redrock');
  await expect(page.locator('#faction-exclusive-price')).toHaveText('$16,000 high retail');
  await page.locator('#faction-modal [aria-label="Close Faction"]').click();

  await page.locator('#nav-market').click();
  const redrockCard = page.locator('#market-list > div').filter({ hasText: 'RED ROCK' });
  await expect(redrockCard.locator('img[data-drug-icon="redrock"]')).toHaveAttribute('src', './assets/drug-icons/png/red-rock.png');
  await closeMarket(page);

  await setTravelRandom(page, 0.5, 0.99);
  await openTravel(page);
  await clickTravel(page, 'SALT LAKE CITY');
  await expect(page.locator('#current-location')).toHaveText('SALT LAKE CITY');
  await expect(page.locator('#faction-panel-name')).toHaveText('THE WARD CLAN FUNDAMENTALISTS');
  await page.locator('#faction-panel-btn').click();
  await expect(page.locator('#faction-modal-title')).toHaveText('THE WARD CLAN FUNDAMENTALISTS');
  await expect(page.locator('#faction-modal-state')).toHaveText('UTAH STATE FACTION');
  await expect(page.locator('#faction-header-image')).toBeVisible();
  await expect(page.locator('#faction-header-image')).toHaveAttribute('src', './assets/media/ward-clan-header.jpg');
  await expect(page.locator('#faction-header-image')).toHaveAttribute('alt', 'Smiling man in a blue suit and red tie with his arms crossed in front of a brick church, with a group of people behind him');
  await expect.poll(() => page.evaluate(() => {
    const img = document.getElementById('faction-header-image');
    return img.complete && img.naturalWidth > 0;
  })).toBe(true);
  await expect(page.locator('#faction-exclusive-name')).toContainText('SACRAMENT');
  await expect(page.locator('#faction-exclusive-name img')).toHaveAttribute('src', './assets/drug-icons/png/sacrament.png');
  await expect(page.locator('#faction-exclusive-name img')).toHaveAttribute('data-drug-icon', 'sacrament');
  await expect(page.locator('#faction-exclusive-price')).toHaveText('$14,000 high retail');
  await page.locator('#faction-modal [aria-label="Close Faction"]').click();
});

test('factions: Sunshine Harvest Ministries cuts cocaine prices and police raids in Georgia', async ({ page }) => {
  await restartWithRandom(page, 0.5);
  const info = await page.evaluate(() => ({
    miamiRaid: getPoliceRaidChance('MIAMI'),
    atlantaRaid: getPoliceRaidChance('ATLANTA'),
    savannahRaid: getPoliceRaidChance('SAVANNAH'),
    miamiCocaine: getBuyPrice(state.locationPrices.MIAMI.cocaine, 'cocaine', 'MIAMI'),
    atlantaCocaine: getBuyPrice(state.locationPrices.ATLANTA.cocaine, 'cocaine', 'ATLANTA'),
    miamiWeed: getBuyPrice(state.locationPrices.MIAMI.weed, 'weed', 'MIAMI'),
    atlantaWeed: getBuyPrice(state.locationPrices.ATLANTA.weed, 'weed', 'ATLANTA'),
  }));
  expect(info.miamiRaid).toBeCloseTo(0.40, 5);
  expect(info.atlantaRaid).toBeCloseTo(0.30, 5);
  expect(info.savannahRaid).toBeCloseTo(0.15, 5);
  expect(info.miamiCocaine).toBe(20000);
  // ATLANTA starts COCAINE at $19,000. The Georgia faction cuts 20%: $15,200.
  expect(info.atlantaCocaine).toBe(15200);
  expect(info.miamiWeed).toBe(550);
  expect(info.atlantaWeed).toBe(575);

  await setTravelRandom(page, 0.5, 0.99);
  await openTravel(page);
  await clickTravel(page, 'ATLANTA');
  await expect(page.locator('#current-location')).toHaveText('ATLANTA');
  await page.locator('#faction-panel-btn').click();
  await expect(page.locator('#faction-description')).toContainText('A religious cult that funds itself through Georgia');
  await expect(page.locator('#faction-effects')).toContainText('Regular goods use normal prices unless a faction trait changes them.');
  await expect(page.locator('#faction-effects')).not.toContainText('Standard buy and sell prices.');
  await expect(page.locator('#faction-effects')).toContainText('Cocaine costs 20% less to buy and sells for 20% less here.');
  await expect(page.locator('#faction-effects')).toContainText('Police raids are 10% less likely here.');
  await expect(page.locator('#faction-effects')).toContainText('This police bonus also blocks extra police attention from drug highs.');
  await page.locator('#faction-modal [aria-label="Close Faction"]').click();

  await page.locator('#nav-market').click();
  const cocaineCard = page.locator('#market-list > div').filter({ hasText: 'COCAINE' });
  await expect(cocaineCard).toContainText('LOCAL SOURCE • 20% OFF');
  await expect(cocaineCard).toContainText('$15,200');

  // Neutral Georgia sells cocaine at the same 20% lower price as the local buy.
  await page.evaluate(() => { state.cash = 50000; updateUI(); });
  await cocaineCard.getByRole('button', { name: 'BUY', exact: true }).click();
  await expect(page.locator('#modal-price')).toHaveText('$15,200');
  await page.locator('#trade-qty').fill('2');
  await page.locator('#modal-action-btn').click();
  await expect(page.locator('#trade-modal')).toBeHidden();
  let s = await readState(page);
  expect(s.cash).toBe(19600);
  expect(s.inventory.cocaine).toBe(2);

  // Buying does not start a high. Use 1 cocaine in the Trap House to start the
  // cocaine high (+25% sale prices in other cities for 3 days). ATLANTA started
  // the high, so local sales pay the $15,200 buy price. The high bonus and the
  // danger bonus do not apply here, so there is no same-city profit.
  await closeMarket(page);
  await page.locator('#trap-house-btn').click();
  await expect(page.locator('#trap-house-modal')).toBeVisible();
  await page.locator('#test-stash-btn').click();
  await expect(page.locator('#stash-tester')).toBeVisible();
  await page.locator('#stash-tester [data-use-drug="cocaine"]').click();
  await expect(page.locator('#trap-high')).toHaveText('COCAINE — 3 days left');
  await page.locator('#trap-house-modal [aria-label="Close Trap House"]').click();
  await expect(page.locator('#trap-house-modal')).toBeHidden();

  await page.locator('#nav-market').click();
  await expect(page.locator('#street-market-modal')).toBeVisible();
  await cocaineCard.getByRole('button', { name: 'SELL', exact: true }).click();
  await expect(page.locator('#modal-price')).toHaveText('$15,200');
  await expect(page.locator('#modal-danger-line')).toHaveText('Sale-price high active here: local sales pay the city buy price.');
  await page.locator('#trade-qty').fill('1');
  await page.locator('#modal-action-btn').click();
  await expect(page.locator('#trade-modal')).toBeHidden();
  s = await readState(page);
  expect(s.cash).toBe(34800);
  expect(s.inventory.cocaine).toBe(0);
  await closeMarket(page);

  // The high pays outside ATLANTA. Neutral and hostile Georgia match local buy
  // and sell when no high is active. Other states keep full price and only add
  // their danger bonus.
  expect(await page.evaluate(() => {
    const highMods = getHighModifiers();
    const highPrices = {
      highCity: state.high && state.high.city,
      atlantaLocal: getSellPrice(state.prices.cocaine, 'ATLANTA', highMods, 'cocaine'),
      ftLauderdale: getSellPrice(state.locationPrices['FT. LAUDERDALE'].cocaine, 'FT. LAUDERDALE', highMods, 'cocaine'),
      miami: getSellPrice(state.locationPrices.MIAMI.cocaine, 'MIAMI', highMods, 'cocaine'),
    };
    const mods = { buyMult: 1, sellMult: 1 };
    const buy = (loc, drugId) => getBuyPrice(state.locationPrices[loc][drugId], drugId, loc, mods);
    const sell = (loc, drugId) => getSellPrice(state.locationPrices[loc][drugId], loc, mods, drugId);
    const afterDanger = (loc, drugId) => applySellBonuses(state.locationPrices[loc][drugId], loc, mods, drugId);
    const neutral = {
      atlantaBuy: buy('ATLANTA', 'cocaine'),
      atlantaSellAfterDanger: afterDanger('ATLANTA', 'cocaine'),
      savannahBuy: buy('SAVANNAH', 'cocaine'),
      savannahSell: sell('SAVANNAH', 'cocaine'),
      miamiBuy: buy('MIAMI', 'cocaine'),
      miamiSell: sell('MIAMI', 'cocaine'),
    };
    state.reputation.GA = FACTION_MIN_REPUTATION;
    const hostile = {
      savannahBuy: buy('SAVANNAH', 'cocaine'),
      savannahSell: sell('SAVANNAH', 'cocaine'),
    };
    return { highPrices, neutral, hostile };
  })).toEqual({
    highPrices: {
      highCity: 'ATLANTA',
      atlantaLocal: 15200,
      ftLauderdale: 25500,
      miami: 28750,
    },
    neutral: {
      atlantaBuy: 15200,
      atlantaSellAfterDanger: 15200,
      savannahBuy: 15040,
      savannahSell: 15040,
      miamiBuy: 20000,
      miamiSell: 23000,
    },
    hostile: {
      savannahBuy: 15040,
      savannahSell: 15040,
    },
  });
});

test('factions: Nationalist Patriot Front cuts speed prices and police raids in Alabama', async ({ page }) => {
  await restartWithRandom(page, 0.5);
  const info = await page.evaluate(() => ({
    huntsvilleRaid: getPoliceRaidChance('HUNTSVILLE'),
    mobileRaid: getPoliceRaidChance('MOBILE'),
    huntsvilleSpeed: getBuyPrice(state.locationPrices.HUNTSVILLE.speed, 'speed', 'HUNTSVILLE'),
    mobileSpeed: getBuyPrice(state.locationPrices.MOBILE.speed, 'speed', 'MOBILE'),
    miamiSpeed: getBuyPrice(state.locationPrices.MIAMI.speed, 'speed', 'MIAMI'),
    faction: getFactionForLocation('BIRMINGHAM').name,
    moonshine: getExclusiveDrugPrice(getFactionForLocation('BIRMINGHAM'), 'BIRMINGHAM'),
  }));
  expect(info.huntsvilleRaid).toBeCloseTo(0.15, 5);
  expect(info.mobileRaid).toBeCloseTo(0.30, 5);
  // HUNTSVILLE starts SPEED at $164: 15% off is $139. MOBILE starts at $152: 15% off is $129. MIAMI stays $160.
  expect(info.huntsvilleSpeed).toBe(139);
  expect(info.mobileSpeed).toBe(129);
  expect(info.miamiSpeed).toBe(160);
  expect(info.faction).toBe('NATIONALIST PATRIOT FRONT');
  expect(info.moonshine).toBe(12000);

  await setTravelRandom(page, 0.5, 0.99);
  await openTravel(page);
  await clickTravel(page, 'HUNTSVILLE');
  await expect(page.locator('#current-location')).toHaveText('HUNTSVILLE');
  await expect(page.locator('#faction-panel-name')).toHaveText('NATIONALIST PATRIOT FRONT');
  await page.locator('#faction-panel-btn').click();
  await expect(page.locator('#faction-modal-title')).toHaveText('NATIONALIST PATRIOT FRONT');
  await expect(page.locator('#faction-modal-state')).toHaveText('ALABAMA STATE FACTION');
  await expect(page.locator('#faction-header-image')).toBeVisible();
  await expect(page.locator('#faction-header-image')).toHaveAttribute('src', './assets/media/patriot-front-header.jpg');
  await expect(page.locator('#faction-header-image')).toHaveAttribute('alt', 'Nationalist Patriot Front member in camo holding a machine gun in front of an American flag');
  await expect.poll(() => page.evaluate(() => {
    const img = document.getElementById('faction-header-image');
    return img.complete && img.naturalWidth > 0;
  })).toBe(true);
  await expect(page.locator('#faction-description')).toContainText('A militant patriot group that runs Alabama');
  await expect(page.locator('#faction-exclusive-name')).toContainText('MOONSHINE');
  await expect(page.locator('#faction-exclusive-price')).toHaveText('$12,000 high retail');
  await expect(page.locator('#faction-effects')).toContainText('Speed costs 15% less to buy and sells for 15% less here.');
  await expect(page.locator('#faction-effects')).toContainText('Police raids are 10% less likely here.');
  await expect(page.locator('#faction-effects')).toContainText('This police bonus also blocks extra police attention from drug highs.');
  await page.locator('#faction-modal [aria-label="Close Faction"]').click();

  await page.locator('#nav-market').click();
  const speedCard = page.locator('#market-list > div').filter({ hasText: 'SPEED' });
  await expect(speedCard).toContainText('LOCAL SOURCE • 15% OFF');
  await expect(speedCard).toContainText('$139');
  const moonshineCard = page.locator('#market-list > div').filter({ hasText: 'MOONSHINE' });
  await expect(moonshineCard).toContainText('FACTION EXCLUSIVE');
  await expect(moonshineCard).toContainText('$12,000');
  await expect(page.locator('#market-list > div')).toHaveCount(12);
  await closeMarket(page);
});

test('trap house: modal shows avatar, status, level, money, loadout, inventory, factions, and vitals', async ({ page }) => {
  await restartWithRandom(page, 0.5);
  await expect(page.locator('#trap-house-btn')).toBeVisible();
  await expect(page.locator('#trap-house-level-badge')).toHaveText('LV 1');
  await page.locator('#trap-house-btn').click();
  await expect(page.locator('#trap-house-modal')).toBeVisible();
  await expect(page.locator('#trap-avatar')).toHaveAttribute('alt', 'Player avatar: neutral');
  await expect(page.locator('#trap-status')).toHaveText('NEUTRAL');
  await expect(page.locator('#trap-level')).toHaveText('LEVEL 1 • NOBODY');
  await expect(page.locator('#trap-location')).toHaveText('MIAMI');
  await expect(page.locator('#trap-cash')).toHaveText('$2,000');
  await expect(page.locator('#trap-bank')).toHaveText('$0');
  await expect(page.locator('#trap-debt')).toHaveText('$5,500');
  await expect(page.locator('#trap-days-left')).toHaveText('30');
  await expect(page.locator('#trap-weapon')).toHaveText('No Weapon');
  await expect(page.locator('#trap-armor')).toHaveText('None');
  await expect(page.locator('#trap-scent-spray')).toHaveText('0 units');
  await expect(page.locator('#trap-health')).toHaveText('100/100');
  await expect(page.locator('#trap-coat')).toHaveText('0 / 100');
  await expect(page.locator('#trap-day')).toHaveText('1 / 30');
  await expect(page.locator('#trap-location-stat')).toHaveText('MIAMI');
  await expect(page.locator('#trap-respect')).toHaveText('0 / 25');
  await expect(page.locator('#trap-net-worth')).toHaveText('-$3,500');
  await expect(page.locator('#trap-perk')).toContainText('No perk yet');
  await expect(page.locator('#trap-inventory > div').filter({ hasText: 'WEED' })).toContainText('x0');
  await expect(page.locator('#trap-inventory > div').filter({ hasText: 'SYRUP' }).locator('img[data-drug-icon="syrup"]')).toHaveAttribute('src', './assets/drug-icons/png/syrup.png');
  await expect(page.locator('#trap-inventory > div').filter({ hasText: 'RED ROCK' }).locator('img[data-drug-icon="redrock"]')).toHaveAttribute('src', './assets/drug-icons/png/red-rock.png');
  await expect(page.locator('#trap-inventory > div').filter({ hasText: 'MOONSHINE' }).locator('img[data-drug-icon="moonshine"]')).toHaveAttribute('src', './assets/drug-icons/png/moonshine.png');
  await expect(page.locator('#trap-inventory > div').filter({ hasText: 'SACRAMENT' }).locator('img[data-drug-icon="sacrament"]')).toHaveAttribute('src', './assets/drug-icons/png/sacrament.png');
  await expect(page.locator('#trap-factions')).toContainText('FLORIDA');
  await expect(page.locator('#trap-factions')).toContainText('FLORIDA CARTEL');
  await expect(page.locator('#trap-factions')).toContainText('SUNSHINE HARVEST MINISTRIES');
  await expect(page.locator('#trap-factions')).toContainText('TEXAS OUTLAWS');
  await expect(page.locator('#trap-factions')).toContainText('ALABAMA');
  await expect(page.locator('#trap-factions')).toContainText('NATIONALIST PATRIOT FRONT');
  await expect(page.locator('#trap-factions')).toContainText('UTAH');
  await expect(page.locator('#trap-factions')).toContainText('THE WARD CLAN FUNDAMENTALISTS');
  await expect(page.locator('#trap-factions')).toContainText('NEUTRAL');
  await page.locator('#trap-house-modal [aria-label="Close Trap House"]').click();
  await expect(page.locator('#trap-house-modal')).toBeHidden();

  await page.evaluate(() => {
    state.cash = 12000;
    state.bank = 5000;
    state.debt = 0;
    state.inventory.weed = 3;
    state.weapon = '9mm Handgun';
    state.hasArmor = true;
    state.maxHealth = 150;
    state.health = 20;
    state.day = 5;
    state.respect = 25;
    state.scentSpray = 2;
    updateUI();
  });
  await expect(page.locator('#trap-house-level-badge')).toHaveText('LV 2');
  await page.locator('#trap-house-btn').click();
  await expect(page.locator('#trap-avatar')).toHaveAttribute('alt', 'Player avatar: worried');
  await expect(page.locator('#trap-status')).toHaveText('WORRIED');
  await expect(page.locator('#trap-level')).toHaveText('LEVEL 2 • SMALL TIME');
  await expect(page.locator('#trap-respect')).toHaveText('25 / 75');
  await expect(page.locator('#trap-perk')).toHaveText('+5% chance to win fights.');
  await expect(page.locator('#trap-net-worth')).toHaveText('$17,000');
  await expect(page.locator('#trap-cash')).toHaveText('$12,000');
  await expect(page.locator('#trap-bank')).toHaveText('$5,000');
  await expect(page.locator('#trap-debt')).toHaveText('$0');
  await expect(page.locator('#trap-days-left')).toHaveText('26');
  await expect(page.locator('#trap-weapon')).toHaveText('9mm Handgun');
  await expect(page.locator('#trap-armor')).toHaveText('Kevlar Body Armor');
  await expect(page.locator('#trap-scent-spray')).toHaveText('2 units');
  await expect(page.locator('#trap-health')).toHaveText('20/150');
  await expect(page.locator('#trap-coat')).toHaveText('3 / 100');
  await expect(page.locator('#trap-inventory > div').filter({ hasText: 'WEED' })).toContainText('x3');
  await expect(page.locator('#trap-factions')).toContainText('Reputation: 0');
  await page.locator('#trap-house-modal [aria-label="Close Trap House"]').click();
  await expect(page.locator('#trap-house-modal')).toBeHidden();
});

test('trap house scrolls far enough to reach the Save Backup button', async ({ page }) => {
  await restartWithRandom(page, 0.5);
  await page.locator('#trap-house-btn').click();
  await expect(page.locator('#trap-house-modal')).toBeVisible();

  const layout = await page.evaluate(() => {
    const scroll = document.getElementById('trap-house-scroll');
    scroll.scrollTop = scroll.scrollHeight;
    const btn = document.getElementById('open-backup-btn');
    const btnRect = btn.getBoundingClientRect();
    const scrollRect = scroll.getBoundingClientRect();
    return {
      scrollTop: scroll.scrollTop,
      maxScroll: scroll.scrollHeight - scroll.clientHeight,
      btnBottom: btnRect.bottom,
      scrollBottom: scrollRect.bottom,
      spaceBelowBtn: scrollRect.bottom - btnRect.bottom,
    };
  });
  expect(layout.scrollTop).toBe(layout.maxScroll);
  expect(layout.btnBottom).toBeLessThanOrEqual(layout.scrollBottom);
  // Extra room below the card keeps the button clear of the bottom edge and home bar.
  expect(layout.spaceBelowBtn).toBeGreaterThanOrEqual(48);
});

test('factions: friendly status removes attacks, halves local buy and sell prices, and discounts the exclusive drug', async ({ page }) => {
  await restartWithRandom(page, 0.5);
  await page.locator('#faction-panel-btn').click();
  await expect(page.locator('#faction-modal')).toBeVisible();
  // +20 is the Friendly threshold, so one tribute is enough.
  await page.locator('#faction-tribute-btn').click();
  await expect(page.locator('#faction-modal-status')).toHaveText('Friendly');
  expect(await page.evaluate(() => getFactionReputation(getFactionForLocation('MIAMI')))).toBe(20);
  await page.locator('#faction-tribute-btn').click();
  let s = await readState(page);
  expect(s.cash).toBe(0);
  const reputation = await page.evaluate(() => getFactionReputation(getFactionForLocation('MIAMI')));
  expect(reputation).toBe(40);
  await expect(page.locator('#faction-modal-status')).toHaveText('Friendly');
  await expect(page.locator('#faction-panel-status')).toHaveText('FRIENDLY');
  await expect(page.locator('#faction-exclusive-price')).toHaveText('$24,000 (25% off $32,000)');
  await expect(page.locator('#faction-effects')).toContainText('No arrival checks in this state: no police raids and no faction ambushes.');
  await expect(page.locator('#faction-effects')).toContainText('Regular goods cost 50% less to buy and sell here.');
  await expect(page.locator('#faction-effects')).toContainText('Sell goods in other states for full price.');
  await expect(page.locator('#faction-effects')).toContainText('Exclusive drug is 25% off.');
  await page.locator('#faction-modal [aria-label="Close Faction"]').click();

  await page.evaluate(() => { state.cash = 50000; updateUI(); });
  await page.locator('#nav-market').click();
  const weedCard = page.locator('#market-list > div').filter({ hasText: 'WEED' });
  await expect(weedCard).toContainText('$275');
  await expect(weedCard).toContainText('FRIENDLY • 50% OFF');
  await tradeInMarket(page, 'WEED', 'BUY', 2);
  s = await readState(page);
  expect(s.cash).toBe(49450);
  expect(s.inventory.weed).toBe(2);

  // A Friendly faction cannot be defied while the player carries drugs.
  expect(await page.evaluate(() => {
    const before = getFactionReputation(getFactionForLocation('MIAMI'));
    defyFaction();
    return { before, after: getFactionReputation(getFactionForLocation('MIAMI')) };
  })).toEqual({ before: 40, after: 40 });
  await expect(page.locator('#game-message-text')).toHaveText('Sell your goods before you defy a Friendly faction.');

  // Friendly local sales pay the local buy price. The danger bonus does not add a same-city profit.
  await weedCard.getByRole('button', { name: 'SELL', exact: true }).click();
  await expect(page.locator('#modal-price')).toHaveText('$275');
  await expect(page.locator('#modal-danger-line')).toHaveText('Friendly faction: local sales pay the local buy price.');
  await page.locator('#trade-qty').fill('1');
  await page.locator('#modal-action-btn').click();
  await expect(page.locator('#trade-modal')).toBeHidden();
  s = await readState(page);
  expect(s.cash).toBe(49725);

  // Same-city resale loop is gone: the next sale pays $275, the same price as the local buy.
  await weedCard.getByRole('button', { name: 'SELL', exact: true }).click();
  await expect(page.locator('#modal-price')).toHaveText('$275');
  await page.locator('#trade-qty').fill('1');
  await page.locator('#modal-action-btn').click();
  await expect(page.locator('#trade-modal')).toBeHidden();
  s = await readState(page);
  expect(s.cash).toBe(50000);
  expect(s.inventory.weed).toBe(0);

  const exclusiveCard = page.locator('#market-list > div').filter({ hasText: 'PURE FLAKE' });
  await expect(exclusiveCard).toContainText('$24,000');
  await expect(exclusiveCard).toContainText('FACTION • 25% OFF');
  await exclusiveCard.getByRole('button', { name: 'BUY', exact: true }).click();
  await expect(page.locator('#modal-price')).toHaveText('$24,000');
  await page.locator('#trade-qty').fill('1');
  await page.locator('#modal-action-btn').click();
  await expect(page.locator('#trade-modal')).toBeHidden();
  s = await readState(page);
  expect(s.cash).toBe(26000);
  expect(s.inventory.flake).toBe(1);
  // Buying the exclusive drug builds reputation: 40 + 8 = 48, still Friendly.
  expect(await page.evaluate(() => getFactionReputation(getFactionForLocation('MIAMI')))).toBe(48);
  await closeMarket(page);

  // Friendly states have no police or faction attacks. Carry a drug so arrival
  // checks would run in any other state. Keep the roll high so no random
  // street encounter card opens over the Friendly arrival.
  await page.evaluate(() => { state.inventory.cocaine = 1; state.costBasis.cocaine = 0; updateUI(); });
  await setTravelRandom(page, 0.5, 0.99);
  await openTravel(page);
  await clickTravel(page, 'FT. LAUDERDALE');
  await expect(page.locator('#police-modal')).toBeHidden();
  await expect(page.locator('#faction-attack-modal')).toBeHidden();
  s = await readState(page);
  expect(s).toMatchObject({ day: 2, location: 'FT. LAUDERDALE', health: 100, cash: 26000 });

  // Friendly local prices match, and other states still pay full price.
  expect(await page.evaluate(() => ({
    buyWeed: getBuyPrice(state.prices.weed, 'weed', 'FT. LAUDERDALE'),
    sellWeed: getSellPrice(state.prices.weed, 'FT. LAUDERDALE', getHighModifiers(), 'weed'),
    sellSavannah: getSellPrice(state.locationPrices.SAVANNAH.weed, 'SAVANNAH', getHighModifiers(), 'weed'),
  }))).toEqual({ buyWeed: 285, sellWeed: 285, sellSavannah: 590 });

  // Safe friendly city: the exclusive drug sells for the same discounted price as the local buy.
  await page.locator('#nav-market').click();
  const safeExclusiveCard = page.locator('#market-list > div').filter({ hasText: 'PURE FLAKE' });
  await safeExclusiveCard.getByRole('button', { name: 'SELL', exact: true }).click();
  await expect(page.locator('#modal-price')).toHaveText('$24,000');
  await page.locator('#trade-qty').fill('1');
  await page.locator('#modal-action-btn').click();
  await expect(page.locator('#trade-modal')).toBeHidden();
  s = await readState(page);
  expect(s.cash).toBe(50000);
  expect(s.inventory.flake).toBe(0);
  await closeMarket(page);

  // Friendly Georgia stacks its cocaine source discount on both local buy and sell prices.
  expect(await page.evaluate(() => {
    adjustFactionReputation('SAVANNAH', 40);
    return {
      status: getFactionStatusForLocation('SAVANNAH'),
      buy: getBuyPrice(state.locationPrices.SAVANNAH.cocaine, 'cocaine', 'SAVANNAH'),
      sell: getSellPrice(state.locationPrices.SAVANNAH.cocaine, 'SAVANNAH', getHighModifiers(), 'cocaine'),
    };
  })).toEqual({ status: 'Friendly', buy: 7520, sell: 7520 });
});

test('factions: hostile status locks the exclusive drug, ambushes on arrival, and fights are 2x tougher', async ({ page }) => {
  await page.locator('#nav-guns').click();
  await page.locator('#weapon-btn-38').click();
  await expectGameMessage(page, 'Purchased .38 Special Revolver! Damage: 40.', 'success');
  await expect(page.locator('#gun-modal')).toBeVisible();
  await page.locator('#gun-modal button[aria-label="Close Gun Shop"]').click();
  await expect(page.locator('#gun-modal')).toBeHidden();

  // -19 reputation is still Neutral. Carry a drug so defying to Hostile (-39) triggers an ambush.
  await page.evaluate(() => {
    const faction = getFactionForLocation('MIAMI');
    state.reputation[faction.state] = -19;
    state.inventory.cocaine = 1;
    state.costBasis.cocaine = 0;
    updateUI();
  });
  await expect(page.locator('#faction-panel-status')).toHaveText('NEUTRAL');
  await page.locator('#faction-panel-btn').click();
  await expect(page.locator('#faction-modal-status')).toHaveText('Neutral');
  await page.locator('#faction-defy-btn').click();
  await expect(page.locator('#faction-modal')).toBeHidden();
  await expect(page.locator('#faction-attack-modal')).toBeVisible();
  await expect(page.locator('#faction-attack-title')).toHaveText('FLORIDA CARTEL AMBUSH!');
  await expect(page.locator('#faction-attack-hp')).toHaveText('100/100');
  await expect(page.locator('#faction-attack-weapon')).toHaveText('.38 Special');
  await expect(page.locator('#faction-run-btn')).toHaveText('TRY TO RUN (23% Success)');

  // .38 Special has 40% police fight odds; hostile faction halves that to 20%.
  // A 0.3 roll wins against police but loses here: damage (floor(0.3*40)+20)*2 = 64, fine 80% of $1,200 = $960.
  await setRandom(page, 0.3);
  await page.locator('#faction-fight-btn').click();
  await expectGameMessage(page, 'FLORIDA CARTEL overpowered you! Took 64 damage, lost $960, and lost half your stash!', 'danger');
  await expect(page.locator('#faction-attack-modal')).toBeHidden();
  let s = await readState(page);
  expect(s).toMatchObject({ day: 1, location: 'MIAMI', health: 36, cash: 240, weapon: '.38 Special' });
  const rep = await page.evaluate(() => getFactionReputation(getFactionForLocation('MIAMI')));
  expect(rep).toBe(-39);
  await expect(page.locator('#faction-panel-status')).toHaveText('HOSTILE');

  // Hostile market locks the exclusive drug.
  await page.locator('#nav-market').click();
  const exclusiveCard = page.locator('#market-list > div').filter({ hasText: 'PURE FLAKE' });
  await expect(exclusiveCard).toContainText('FACTION • HOSTILE');
  await expect(exclusiveCard).toContainText('LOCKED');
  await expect(exclusiveCard.getByRole('button', { name: 'LOCKED', exact: true })).toBeDisabled();
  expect(await page.evaluate(() => getBuyPrice(state.prices.flake, 'flake', 'MIAMI'))).toBeNull();
  await closeMarket(page);

  await page.locator('#faction-panel-btn').click();
  await expect(page.locator('#faction-modal-status')).toHaveText('Hostile');
  await expect(page.locator('#faction-exclusive-price')).toHaveText('LOCKED — HOSTILE');
  await page.locator('#faction-modal [aria-label="Close Faction"]').click();

  // Hostile arrival forces an ambush instead of a police roll. Safe city escape chance is 60% / 2 = 30%.
  // Carry a drug so arrival checks run.
  await page.evaluate(() => { state.inventory.cocaine = 1; state.costBasis.cocaine = 0; updateUI(); });
  await setTravelRandom(page, 0.5, 0.99);
  await openTravel(page);
  await clickTravel(page, 'FT. LAUDERDALE');
  await expect(page.locator('#faction-attack-modal')).toBeVisible();
  await expect(page.locator('#police-modal')).toBeHidden();
  await expect(page.locator('#faction-run-btn')).toHaveText('TRY TO RUN (30% Success)');
  await setRandom(page, 0.1);
  await page.locator('#faction-run-btn').click();
  await expectGameMessage(page, 'You slipped past the FLORIDA CARTEL and escaped into the night!', 'success');
  await expect(page.locator('#faction-attack-modal')).toBeHidden();
  s = await readState(page);
  expect(s).toMatchObject({ day: 2, location: 'FT. LAUDERDALE', health: 36, cash: 240 });
});

test('factions: police losses lower reputation, and tribute raises it', async ({ page }) => {
  await triggerRaid(page, 'FT. LAUDERDALE');
  await setRandom(page, 0.999);
  await clickPolice(page, 'TRY TO RUN');
  await expectGameMessage(page, 'Caught! Officer Hardass roughs you up for 44 damage and seizes $1,000 in cash!', 'danger');
  await expect(page.locator('#police-modal')).toBeHidden();
  let rep = await page.evaluate(() => getFactionReputation(getFactionForLocation('FT. LAUDERDALE')));
  expect(rep).toBe(-10);
  await expect(page.locator('#faction-panel-status')).toHaveText('NEUTRAL');

  await page.locator('#faction-panel-btn').click();
  await page.locator('#faction-tribute-btn').click();
  rep = await page.evaluate(() => getFactionReputation(getFactionForLocation('FT. LAUDERDALE')));
  expect(rep).toBe(10);
  await expect(page.locator('#faction-panel-status')).toHaveText('NEUTRAL');
  await expect(page.locator('#faction-rep-text')).toHaveText('+10');
  await page.locator('#faction-modal [aria-label="Close Faction"]').click();
});

test('factions: reputation runs from -50 to +50 with Neutral from -19 to +19 and a visual scale', async ({ page }) => {
  await restartWithRandom(page, 0.5);
  const statuses = await page.evaluate(() => [50, 20, 19, 0, -19, -20, -50].map(rep => [rep, getFactionStatusValue(rep)]));
  expect(statuses).toEqual([
    [50, 'Friendly'],
    [20, 'Friendly'],
    [19, 'Neutral'],
    [0, 'Neutral'],
    [-19, 'Neutral'],
    [-20, 'Hostile'],
    [-50, 'Hostile'],
  ]);

  // Gains and losses stay inside the -50 to +50 scale, and the scale runs from 0% to 100%.
  expect(await page.evaluate(() => {
    state.reputation.FL = 50;
    adjustFactionReputation('MIAMI', 20);
    const high = state.reputation.FL;
    state.reputation.FL = -50;
    adjustFactionReputation('MIAMI', -20);
    return { high, low: state.reputation.FL, scale: [-50, -20, 0, 20, 50].map(rep => getFactionReputationScalePercent(rep)) };
  })).toEqual({ high: 50, low: -50, scale: [0, 30, 50, 70, 100] });

  // The faction panel shows the bar from -50 to +50 with the marker at the current standing.
  await page.evaluate(() => {
    state.reputation.FL = 10;
    state.cash = 5000;
    updateUI();
  });
  await page.locator('#faction-panel-btn').click();
  await expect(page.locator('#faction-modal')).toBeVisible();
  await expect(page.locator('#faction-rep-text')).toHaveText('+10');
  await expect(page.locator('#faction-rep-scale')).toHaveAttribute('aria-label', 'Faction reputation +10 on a scale from -50 Hostile to +50 Friendly');
  await expect(page.locator('#faction-rep-scale')).toContainText('-50 HOSTILE');
  await expect(page.locator('#faction-rep-scale')).toContainText('+50 FRIENDLY');
  expect(await page.evaluate(() => {
    const scale = document.getElementById('faction-rep-scale').getBoundingClientRect();
    const marker = document.getElementById('faction-rep-marker');
    const mr = marker.getBoundingClientRect();
    return {
      left: marker.style.left,
      centerPercent: Math.round(((mr.left + mr.width / 2 - scale.left) / scale.width) * 100),
      markerColor: marker.className.includes('bg-amber-300'),
    };
  })).toEqual({ left: '60%', centerPercent: 60, markerColor: true });

  // Tribute moves the marker to Friendly (+30) and turns the marker green.
  await page.locator('#faction-tribute-btn').click();
  await expect(page.locator('#faction-rep-text')).toHaveText('+30');
  await expect(page.locator('#faction-modal-status')).toHaveText('Friendly');
  expect(await page.evaluate(() => {
    const marker = document.getElementById('faction-rep-marker');
    return { left: marker.style.left, green: marker.className.includes('bg-emerald-400') };
  })).toEqual({ left: '80%', green: true });
  await page.locator('#faction-modal [aria-label="Close Faction"]').click();
  await expect(page.locator('#faction-modal')).toBeHidden();

  // The Trap House lists each faction with the signed value and its own small bar.
  await page.locator('#trap-house-btn').click();
  await expect(page.locator('#trap-house-modal')).toBeVisible();
  const mi = page.locator('#trap-factions > div').filter({ hasText: 'FLORIDA CARTEL' });
  await expect(mi).toContainText('Reputation: +30');
  await expect(mi.locator('[role="img"]')).toHaveAttribute('aria-label', 'Reputation +30 on a scale from -50 Hostile to +50 Friendly');
  await expect(page.locator('#trap-factions > div').filter({ hasText: 'TEXAS OUTLAWS' })).toContainText('Reputation: 0');
  await page.locator('#trap-house-modal [aria-label="Close Trap House"]').click();
  await expect(page.locator('#trap-house-modal')).toBeHidden();

  // Saves from the older -100 to +100 scale clamp into the new range.
  await page.evaluate(() => {
    saveGame();
    const saved = JSON.parse(localStorage.getItem('drugWarsSave'));
    saved.reputation.FL = 85;
    saved.reputation.GA = -120;
    localStorage.setItem('drugWarsSave', JSON.stringify(saved));
    sessionStorage.setItem('drugWarsBootSkipped', '1');
  });
  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  expect(await page.evaluate(() => ({ ...state.reputation }))).toEqual({ FL: 50, GA: -50, TX: 0, AL: 0, UT: 0 });
});

test('trading: buy and sell update cash, inventory, coat, and totals correctly', async ({ page }) => {
  await restartWithRandom(page, 0.5);
  expect((await readState(page)).prices.weed).toBe(550);

  await page.locator('#nav-market').click();
  await expect(page.locator('#street-market-modal')).toBeVisible();
  await expect(page.locator('#market-list > div')).toHaveCount(12);
  const weedCard = page.locator('#market-list > div').filter({ hasText: 'WEED' });
  await expect(weedCard).toContainText('$550');
  await expect(weedCard).toContainText('Own: 0');
  await expect(weedCard.getByRole('button', { name: 'SELL', exact: true })).toBeDisabled();

  await weedCard.getByRole('button', { name: 'BUY', exact: true }).click();
  await expect(page.locator('#trade-modal')).toBeVisible();
  await expect(page.locator('#modal-title')).toHaveText('BUY WEED');
  await expect(page.locator('#modal-price')).toHaveText('$550');
  await expect(page.locator('#slider-max-label')).toHaveText('Max: 3');
  await expect(page.locator('#modal-action-btn')).toBeDisabled();

  await page.locator('#trade-qty').fill('2');
  await expect(page.locator('#qty-slider')).toHaveValue('2');
  await expect(page.locator('#modal-breakdown-unit')).toHaveText('$550');
  await expect(page.locator('#modal-breakdown-total')).toHaveText('$1,100');
  await expect(page.locator('#modal-math-label')).toHaveText('Cash Remaining:');
  await expect(page.locator('#modal-math-result')).toHaveText('$900');
  await expect(page.locator('#modal-action-btn')).toBeEnabled();
  await page.locator('#modal-action-btn').click();
  await expect(page.locator('#trade-modal')).toBeHidden();

  let s = await readState(page);
  expect(s.cash).toBe(900);
  expect(s.inventory.weed).toBe(2);
  expect(await readTopBar(page)).toMatchObject({ cash: '$900', coat: '2 / 100' });
  await expect(page.locator('#market-modal-subtitle')).toHaveText('MIAMI • Coat: 2 / 100 • Cash: $900');
  await expect(weedCard).toContainText('Own: 2');
  await expect(weedCard.getByRole('button', { name: 'SELL', exact: true })).toBeEnabled();

  await weedCard.getByRole('button', { name: 'SELL', exact: true }).click();
  await expect(page.locator('#trade-modal')).toBeVisible();
  await expect(page.locator('#modal-title')).toHaveText('SELL WEED');
  // MIAMI is dangerous, so sales pay 15% more: floor(550 * 1.15) = 632.
  await expect(page.locator('#modal-price')).toHaveText('$632');
  await expect(page.locator('#slider-max-label')).toHaveText('Max: 2');
  await expect(page.locator('#modal-action-btn')).toHaveText('CONFIRM SALE');
  await expect(page.locator('#modal-action-btn')).toBeDisabled();
  await page.locator('#trade-qty').fill('1');
  await expect(page.locator('#modal-breakdown-unit')).toHaveText('$632');
  await expect(page.locator('#modal-breakdown-total')).toHaveText('$632');
  await expect(page.locator('#modal-math-label')).toHaveText('New Cash Total:');
  await expect(page.locator('#modal-math-result')).toHaveText('$1,532');
  await page.locator('#modal-action-btn').click();
  await expect(page.locator('#trade-modal')).toBeHidden();
  s = await readState(page);
  expect(s.cash).toBe(1532);
  expect(s.inventory.weed).toBe(1);

  await weedCard.getByRole('button', { name: 'SELL', exact: true }).click();
  await expect(page.locator('#trade-modal')).toBeVisible();
  // The danger bonus is used up for the day, so the second sale pays the base price of $550.
  await page.locator('#trade-modal button').filter({ hasText: /^MAX$/ }).click();
  await expect(page.locator('#trade-qty')).toHaveValue('1');
  await expect(page.locator('#modal-breakdown-total')).toHaveText('$550');
  await expect(page.locator('#modal-math-result')).toHaveText('$2,082');
  await page.locator('#modal-action-btn').click();
  await expect(page.locator('#trade-modal')).toBeHidden();

  s = await readState(page);
  expect(s.cash).toBe(2082);
  expect(s.inventory.weed).toBe(0);
  await expect(weedCard).toContainText('Own: 0');
  await expect(weedCard.getByRole('button', { name: 'SELL', exact: true })).toBeDisabled();
  expect(await readTopBar(page)).toMatchObject({ cash: '$2,082', coat: '0 / 100' });
  await closeMarket(page);
  await expectNoModals(page);
});

test('in-game messages replace browser alerts for trade errors and can be dismissed', async ({ page }) => {
  await restartWithRandom(page, 0.5);
  await page.locator('#nav-market').click();
  await expect(page.locator('#street-market-modal')).toBeVisible();
  const weedCard = page.locator('#market-list > div').filter({ hasText: 'WEED' });
  await weedCard.getByRole('button', { name: 'BUY', exact: true }).click();
  await expect(page.locator('#trade-modal')).toBeVisible();
  await page.locator('#trade-qty').fill('2');
  await expect(page.locator('#modal-action-btn')).toBeEnabled();
  await expect(page.locator('#game-message-card')).toBeHidden();

  // Cash drops after the sheet opens, so the purchase fails while the sheet stays open.
  await page.evaluate(() => {
    state.cash = 500;
    document.getElementById('modal-action-btn').click();
  });
  await expect(page.locator('#trade-modal')).toBeVisible();
  await expectGameMessage(page, 'Not enough cash!', 'danger');
  expect((await readState(page)).inventory.weed).toBe(0);
  expect(page._dialogs).toEqual([]);

  // The message sits above the open trade sheet and does not close the modal.
  const layering = await page.evaluate(() => ({
    messageZ: Number(getComputedStyle(document.getElementById('game-message')).zIndex),
    tradeZ: Number(getComputedStyle(document.getElementById('trade-modal')).zIndex),
  }));
  expect(layering.messageZ).toBeGreaterThan(layering.tradeZ);

  await page.locator('#game-message-close').click();
  await expect(page.locator('#game-message-card')).toBeHidden();
  await expect(page.locator('#trade-modal')).toBeVisible();
});

test('bank and debt: deposit, 5% bank growth, 10% debt growth, withdraw, borrow, and repay', async ({ page }) => {
  await setRandom(page, 0.99);
  await openBank(page);
  await expect(page.locator('#bank-subtitle')).toHaveText('Secure your cash • Earn 5% daily interest');
  await expect(page.locator('#bank-cash-display')).toHaveText('$2,000');
  await expect(page.locator('#bank-bal-display')).toHaveText('$0');
  await expect(page.locator('#bank-withdraw-btn')).toBeDisabled();
  await page.locator('#bank-deposit-btn').click();
  await expect(page.locator('#bank-cash-display')).toHaveText('$0');
  await expect(page.locator('#bank-bal-display')).toHaveText('$2,000');
  await expect(page.locator('#bank-deposit-btn')).toBeDisabled();
  await expect(page.locator('#bank-withdraw-btn')).toBeEnabled();
  await closeBank(page);

  const stops = [
    { day: 2, location: 'FT. LAUDERDALE', bank: 2100, debt: 6050 },
    { day: 3, location: 'WEST PALM BEACH', bank: 2205, debt: 6655 },
    { day: 4, location: 'KEY LARGO', bank: 2315, debt: 7320 },
  ];
  for (const stop of stops) {
    await travelWithoutRaid(page, stop.location);
    const s = await readState(page);
    expect(s.day).toBe(stop.day);
    expect(s.location).toBe(stop.location);
    expect(s.cash).toBe(0);
    expect(s.bank).toBe(stop.bank);
    expect(s.debt).toBe(stop.debt);
    expect(await readTopBar(page)).toMatchObject({
      day: `DAY ${stop.day} / 30`,
      location: stop.location,
      cash: '$0',
      bank: money(stop.bank),
      debt: money(stop.debt),
    });
  }
  expect(stops[2].bank).toBe(grow(2000, 0.05, 3));
  expect(stops[2].debt).toBe(grow(5500, 0.10, 3));

  await openBank(page);
  await expect(page.locator('#bank-bal-display')).toHaveText('$2,315');
  await page.locator('#bank-withdraw-btn').click();
  await expect(page.locator('#bank-cash-display')).toHaveText('$2,315');
  await expect(page.locator('#bank-bal-display')).toHaveText('$0');
  await expect(page.locator('#bank-withdraw-btn')).toBeDisabled();
  await closeBank(page);
  let s = await readState(page);
  expect(s.cash).toBe(2315);
  expect(s.bank).toBe(0);

  await page.locator('#nav-shark').click();
  await expect(page.locator('#shark-modal')).toBeVisible();
  await expect(page.locator('#shark-debt-display')).toHaveText('$7,320');
  await expect(page.locator('#shark-cash-display')).toHaveText('$2,315');
  await expect(page.locator('#pay-shark-label')).toHaveText('PAY $2,315');
  await page.locator('#shark-modal button').filter({ hasText: 'BORROW $2,000' }).click();
  s = await readState(page);
  expect(s.cash).toBe(4315);
  expect(s.debt).toBe(9320);
  await expect(page.locator('#shark-debt-display')).toHaveText('$9,320');
  await expect(page.locator('#shark-cash-display')).toHaveText('$4,315');
  await expect(page.locator('#pay-shark-label')).toHaveText('PAY $4,315');
  await page.locator('#pay-shark-btn').click();
  // Day 4 starts Moe's first street job. This payment completes it and pays $400.
  await expect(page.locator('#game-message-text')).toHaveText("Job complete: MOE'S FIRST CALL! +$400 and +8 respect.");
  s = await readState(page);
  expect(s.cash).toBe(400);
  expect(s.debt).toBe(5005);
  expect(await page.evaluate(() => state.respect)).toBe(8);
  await expect(page.locator('#shark-debt-display')).toHaveText('$5,005');
  await expect(page.locator('#shark-cash-display')).toHaveText('$400');
  await expect(page.locator('#pay-shark-label')).toHaveText('PAY $400');
  await expect(page.locator('#pay-shark-btn')).toBeEnabled();
  expect(await readTopBar(page)).toMatchObject({
    cash: '$400', debt: '$5,005', bank: '$0', day: 'DAY 4 / 30', location: 'KEY LARGO',
  });
  await closeShark(page);
  await expectNoModals(page);
});

test('bank: deposit and withdraw chosen amounts and clamp to what is available', async ({ page }) => {
  await setRandom(page, 0.99);
  await openBank(page);
  await expect(page.locator('#bank-deposit-amount')).toHaveValue('2000');
  await expect(page.locator('#bank-deposit-btn')).toHaveText('DEPOSIT $2,000');
  await expect(page.locator('#bank-withdraw-amount')).toHaveValue('0');
  await expect(page.locator('#bank-withdraw-btn')).toBeDisabled();
  await expect(page.locator('#bank-withdraw-btn')).toHaveText('WITHDRAW');

  // A number above the cash on hand clamps the label, and the field snaps on change.
  await page.locator('#bank-deposit-amount').fill('9999');
  await expect(page.locator('#bank-deposit-btn')).toHaveText('DEPOSIT $2,000');
  await page.locator('#bank-deposit-amount').blur();
  await expect(page.locator('#bank-deposit-amount')).toHaveValue('2000');

  // Deposit $750 of $2,000. Both fields reset to the new maximums.
  await page.locator('#bank-deposit-amount').fill('750');
  await expect(page.locator('#bank-deposit-btn')).toHaveText('DEPOSIT $750');
  await page.locator('#bank-deposit-btn').click();
  let s = await readState(page);
  expect(s).toMatchObject({ cash: 1250, bank: 750 });
  await expect(page.locator('#bank-cash-display')).toHaveText('$1,250');
  await expect(page.locator('#bank-bal-display')).toHaveText('$750');
  await expect(page.locator('#bank-deposit-amount')).toHaveValue('1250');
  await expect(page.locator('#bank-withdraw-amount')).toHaveValue('750');
  await expect(page.locator('#bank-withdraw-btn')).toHaveText('WITHDRAW $750');

  // A zero amount disables the button and moves no money.
  await page.locator('#bank-deposit-amount').fill('0');
  await expect(page.locator('#bank-deposit-btn')).toBeDisabled();
  await expect(page.locator('#bank-deposit-btn')).toHaveText('DEPOSIT');
  await page.locator('#bank-deposit-btn').evaluate(btn => btn.click());
  expect(await readState(page)).toMatchObject({ cash: 1250, bank: 750 });

  // Withdraw $250 of $750.
  await page.locator('#bank-withdraw-amount').fill('250');
  await expect(page.locator('#bank-withdraw-btn')).toHaveText('WITHDRAW $250');
  await page.locator('#bank-withdraw-btn').click();
  s = await readState(page);
  expect(s).toMatchObject({ cash: 1500, bank: 500 });
  await expect(page.locator('#bank-withdraw-amount')).toHaveValue('500');
  await expect(page.locator('#bank-deposit-amount')).toHaveValue('1500');
  await closeBank(page);
  expect(await readTopBar(page)).toMatchObject({ cash: '$1,500', bank: '$500', debt: '$5,500', day: 'DAY 1 / 30' });
});

test('loan shark: pay a chosen amount, clamp to cash and debt, and clear the debt', async ({ page }) => {
  await page.locator('#nav-shark').click();
  await expect(page.locator('#shark-modal')).toBeVisible();
  await expect(page.locator('#shark-amount')).toHaveValue('2000');
  await expect(page.locator('#shark-pay-max')).toHaveText('You can pay up to $2,000');
  await expect(page.locator('#pay-shark-btn')).toHaveText('PAY $2,000');

  // Pay $750 of the $2,000 on hand. The rest of the cash stays and the debt drops by $750.
  await page.locator('#shark-amount').fill('750');
  await expect(page.locator('#pay-shark-btn')).toHaveText('PAY $750');
  await page.locator('#pay-shark-btn').click();
  let s = await readState(page);
  expect(s).toMatchObject({ cash: 1250, debt: 4750 });
  await expect(page.locator('#shark-debt-display')).toHaveText('$4,750');
  await expect(page.locator('#shark-cash-display')).toHaveText('$1,250');
  await expect(page.locator('#shark-amount')).toHaveValue('1250');
  await expect(page.locator('#pay-shark-btn')).toHaveText('PAY $1,250');

  // With $6,000 cash the debt is the limit. A bigger number clamps to the full debt.
  await page.evaluate(() => { state.cash = 6000; updateUI(); });
  await expect(page.locator('#shark-cash-display')).toHaveText('$1,250');
  await closeShark(page);
  await page.locator('#nav-shark').click();
  await expect(page.locator('#shark-amount')).toHaveValue('4750');
  await expect(page.locator('#shark-pay-max')).toHaveText('You can pay up to $4,750');
  await expect(page.locator('#pay-shark-btn')).toHaveText('PAY $4,750');
  await page.locator('#shark-amount').fill('9999');
  await expect(page.locator('#pay-shark-btn')).toHaveText('PAY $4,750');
  await page.locator('#shark-amount').blur();
  await expect(page.locator('#shark-amount')).toHaveValue('4750');

  // A zero amount disables the pay button. Paying the full debt clears it.
  await page.locator('#shark-amount').fill('0');
  await expect(page.locator('#pay-shark-btn')).toBeDisabled();
  await expect(page.locator('#pay-shark-label')).toHaveText('ENTER AMOUNT');
  await page.locator('#shark-amount').fill('4750');
  await expect(page.locator('#pay-shark-btn')).toBeEnabled();
  await page.locator('#pay-shark-btn').click();
  s = await readState(page);
  expect(s).toMatchObject({ cash: 1250, debt: 0 });
  await expect(page.locator('#shark-amount')).toHaveValue('0');
  await expect(page.locator('#shark-pay-max')).toHaveText('You can pay up to $0');
  await expect(page.locator('#pay-shark-label')).toHaveText('NO DEBT');
  await expect(page.locator('#pay-shark-btn')).toBeDisabled();
  await closeShark(page);
});

test('loan shark: Moe caps loans at $25,000, raises the cap 4x with assets, and never lowers it', async ({ page }) => {
  await page.locator('#nav-shark').click();
  await expect(page.locator('#shark-modal')).toBeVisible();
  await expect(page.locator('#shark-limit-display')).toHaveText('$25,000');
  await expect(page.locator('#shark-available-display')).toHaveText('$19,500');
  await expect(page.locator('#borrow-shark-label')).toHaveText('BORROW $2,000');
  await expect(page.locator('#shark-limit-note')).toHaveText("Moe's loan limit starts at $25,000. It rises 4x when cash + bank passes $100,000. It rises 4x again at $1,000,000, then 4x for each extra $2,000,000. The limit never drops. You can borrow up to the limit minus your debt.");

  // Debt starts at $5,500, so $19,500 is left under the $25,000 cap.
  for (let i = 0; i < 9; i += 1) {
    await page.locator('#borrow-shark-btn').click();
  }
  let s = await readState(page);
  expect(s.debt).toBe(5500 + 9 * 2000);
  await expect(page.locator('#shark-available-display')).toHaveText('$1,500');
  await expect(page.locator('#borrow-shark-label')).toHaveText('BORROW $1,500');
  await page.locator('#borrow-shark-btn').click();
  s = await readState(page);
  expect(s.debt).toBe(25000);
  expect(s.cash).toBe(2000 + 19500);
  await expect(page.locator('#shark-available-display')).toHaveText('$0');
  await expect(page.locator('#borrow-shark-label')).toHaveText('LOAN MAXED');
  await expect(page.locator('#borrow-shark-btn')).toBeDisabled();
  await closeShark(page);

  // Over $100,000 in cash or bank raises the cap 4x to $100,000.
  await page.evaluate(() => { state.cash = 150000; state.bank = 0; state.debt = 0; updateUI(); });
  await page.locator('#nav-shark').click();
  await expect(page.locator('#shark-limit-display')).toHaveText('$100,000');
  await expect(page.locator('#shark-available-display')).toHaveText('$100,000');
  await closeShark(page);

  // $1,000,000 raises the cap 4x again to $400,000.
  await page.evaluate(() => { state.cash = 0; state.bank = 1000000; updateUI(); });
  await page.locator('#nav-shark').click();
  await expect(page.locator('#shark-limit-display')).toHaveText('$400,000');
  await closeShark(page);

  // Each additional $2,000,000 raises the cap 4x: $3,000,000 -> $1,600,000.
  await page.evaluate(() => { state.cash = 1500000; state.bank = 1500000; updateUI(); });
  await page.locator('#nav-shark').click();
  await expect(page.locator('#shark-limit-display')).toHaveText('$1,600,000');
  await closeShark(page);

  // The cap never goes down after the player spends the money.
  await page.evaluate(() => { state.cash = 0; state.bank = 0; updateUI(); });
  await page.locator('#nav-shark').click();
  await expect(page.locator('#shark-limit-display')).toHaveText('$1,600,000');
  await expect(page.locator('#shark-available-display')).toHaveText('$1,600,000');
  await closeShark(page);
});

test('raid run: evade keeps health and cash; caught in a danger city takes 44 damage and 60% of cash', async ({ page }) => {
  await triggerRaid(page, 'FT. LAUDERDALE');
  await expectPoliceModal(page, { hp: '100/100', weapon: 'No Weapon', cash: '$2,000' });
  await setRandom(page, 0.1);
  await clickPolice(page, 'TRY TO RUN');
  await expectGameMessage(page, 'You successfully evaded Officer Hardass on the backstreets!', 'success');
  await expect(page.locator('#police-modal')).toBeHidden();
  await expectNoModals(page);
  let s = await readState(page);
  expect(s).toMatchObject({ day: 2, location: 'FT. LAUDERDALE', health: 100, maxHealth: 100, cash: 2000, debt: 6050, bank: 0 });
  expect(await readTopBar(page)).toMatchObject({
    day: 'DAY 2 / 30', location: 'FT. LAUDERDALE', health: '100/100', cash: '$2,000', debt: '$6,050',
  });

  await triggerRaid(page, 'WEST PALM BEACH');
  await expectPoliceModal(page, { hp: '100/100', weapon: 'No Weapon', cash: '$2,000' });
  await setRandom(page, 0.999);
  await clickPolice(page, 'TRY TO RUN');
  await expectGameMessage(page, 'Caught! Officer Hardass roughs you up for 44 damage and seizes $1,200 in cash!', 'danger');
  await expect(page.locator('#police-modal')).toBeHidden();
  await expectNoModals(page);
  s = await readState(page);
  expect(s).toMatchObject({ day: 3, location: 'WEST PALM BEACH', health: 56, maxHealth: 100, cash: 800, debt: 6655 });
  expect(await readTopBar(page)).toMatchObject({
    day: 'DAY 3 / 30', location: 'WEST PALM BEACH', health: '56/100', cash: '$800', debt: '$6,655',
  });
});

test('raid fight: armed win succeeds; loss takes health, cash, and half of each inventory stack', async ({ page }) => {
  await restartWithRandom(page, 0.5);
  await page.locator('#nav-guns').click();
  await expect(page.locator('#gun-modal')).toBeVisible();
  await page.locator('#weapon-btn-38').click();
  await expectGameMessage(page, 'Purchased .38 Special Revolver! Damage: 40.', 'success');
  await expect(page.locator('#gun-modal')).toBeVisible();
  await page.locator('#gun-modal button[aria-label="Close Gun Shop"]').click();
  await expect(page.locator('#gun-modal')).toBeHidden();

  // Buy one WEED at the deterministic $550 price so inventory loss is observable.
  await page.locator('#nav-market').click();
  await expect(page.locator('#street-market-modal')).toBeVisible();
  await tradeInMarket(page, 'WEED', 'BUY', 1);
  await closeMarket(page);
  let s = await readState(page);
  expect(s).toMatchObject({ cash: 650, weapon: '.38 Special' });
  expect(s.inventory.weed).toBe(1);

  await triggerRaid(page, 'FT. LAUDERDALE');
  await expectPoliceModal(page, { hp: '100/100', weapon: '.38 Special', cash: '$650' });
  // 0.3 wins only because the .38 Special has 40% odds (unarmed odds are 15%).
  await setRandom(page, 0.3);
  await clickPolice(page, 'FIGHT BACK');
  await expectGameMessage(page, 'With your .38 Special, you outgunned the patrol and escaped into the city!', 'success');
  await expect(page.locator('#police-modal')).toBeHidden();
  await expectNoModals(page);
  s = await readState(page);
  expect(s).toMatchObject({ day: 2, location: 'FT. LAUDERDALE', health: 100, cash: 650, debt: 6050, weapon: '.38 Special' });
  expect(s.inventory.weed).toBe(1);
  expect(await readTopBar(page)).toMatchObject({
    day: 'DAY 2 / 30', location: 'FT. LAUDERDALE', health: '100/100', cash: '$650', debt: '$6,050',
    coat: '1 / 100', weapon: '.38 Special',
  });

  await triggerRaid(page, 'WEST PALM BEACH');
  await expectPoliceModal(page, { hp: '100/100', weapon: '.38 Special', cash: '$650' });
  await setRandom(page, 0.999);
  await clickPolice(page, 'FIGHT BACK');
  // WEST PALM BEACH is dangerous: fight losses seize 80% of cash.
  const fine = Math.floor(650 * 0.8);
  expect(fine).toBe(520);
  await expectGameMessage(page, 'You were outgunned! Caught 59 damage, lost $520, and lost some inventory!', 'danger');
  await expect(page.locator('#police-modal')).toBeHidden();
  await expectNoModals(page);
  s = await readState(page);
  expect(s).toMatchObject({ day: 3, location: 'WEST PALM BEACH', health: 41, cash: 650 - fine, debt: 6655 });
  expect(s.inventory.weed).toBe(0);
  expect(await readTopBar(page)).toMatchObject({
    day: 'DAY 3 / 30', location: 'WEST PALM BEACH', health: '41/100', cash: money(650 - fine), debt: '$6,655', coat: '0 / 100',
  });
});

test('gun shop: the 9mm weapon uses the name 9mm Handgun in the shop, popup, and HUD', async ({ page }) => {
  await page.evaluate(() => {
    state.cash = 5000;
    state.weapon = '.38 Special';
    updateUI();
    saveGame();
  });
  await page.locator('#nav-guns').click();
  await expect(page.locator('#gun-modal')).toBeVisible();
  const banner = page.locator('#gun-shop-banner');
  await expect(banner).toBeVisible();
  await expect.poll(() => banner.evaluate(img => img.complete && img.naturalWidth > 0)).toBe(true);
  await expect(page.locator('#gun-modal .overflow-y-auto > :first-child')).toHaveId('gun-shop-banner');
  const revolverIcon = page.locator('#weapon-icon-38');
  await expect(revolverIcon).toBeVisible();
  await expect.poll(() => revolverIcon.evaluate(img => img.complete && img.naturalWidth > 0)).toBe(true);
  const handgunIcon = page.locator('#weapon-icon-9mm');
  await expect(handgunIcon).toBeVisible();
  await expect.poll(() => handgunIcon.evaluate(img => img.complete && img.naturalWidth > 0)).toBe(true);
  const uziIcon = page.locator('#weapon-icon-uzi');
  await expect(uziIcon).toBeVisible();
  await expect.poll(() => uziIcon.evaluate(img => img.complete && img.naturalWidth > 0)).toBe(true);
  const mac10Icon = page.locator('#weapon-icon-mac10');
  await expect(mac10Icon).toBeVisible();
  await expect.poll(() => mac10Icon.evaluate(img => img.complete && img.naturalWidth > 0)).toBe(true);
  const shotgunIcon = page.locator('#weapon-icon-shotgun');
  await expect(shotgunIcon).toBeVisible();
  await expect.poll(() => shotgunIcon.evaluate(img => img.complete && img.naturalWidth > 0)).toBe(true);
  const sxpIcon = page.locator('#weapon-icon-sxp');
  await expect(sxpIcon).toBeVisible();
  await expect.poll(() => sxpIcon.evaluate(img => img.complete && img.naturalWidth > 0)).toBe(true);
  expect(await sxpIcon.evaluate(img => ({ width: img.naturalWidth, height: img.naturalHeight }))).toEqual({ width: 512, height: 512 });
  const m16Icon = page.locator('#weapon-icon-m16');
  await expect(m16Icon).toBeVisible();
  await expect.poll(() => m16Icon.evaluate(img => img.complete && img.naturalWidth > 0)).toBe(true);
  expect(await m16Icon.evaluate(img => ({ width: img.naturalWidth, height: img.naturalHeight }))).toEqual({ width: 512, height: 512 });
  const shotgunCard = page.locator('#gun-modal .card-3d').filter({ has: page.locator('#weapon-btn-shotgun') });
  await expect(shotgunCard).toContainText('12 Gauge Shotgun');
  const card = page.locator('#gun-modal .card-3d').filter({ has: page.locator('#weapon-btn-9mm') });
  await expect(card).toContainText('9mm Handgun');
  await expect(card).not.toContainText('9mm Pistol');
  const uziCard = page.locator('#gun-modal .card-3d').filter({ has: page.locator('#weapon-btn-uzi') });
  await expect(uziCard).toContainText('Uzi');
  await expect(uziCard).toContainText('$3,200');
  const mac10Card = page.locator('#gun-modal .card-3d').filter({ has: page.locator('#weapon-btn-mac10') });
  await expect(mac10Card).toContainText('MAC 10');
  await expect(mac10Card).toContainText('$3,900');
  const sxpCard = page.locator('#gun-modal .card-3d').filter({ has: page.locator('#weapon-btn-sxp') });
  await expect(sxpCard).toContainText('SXP 20 Gauge Tactical Shotgun');
  await expect(sxpCard).toContainText('$5,500');
  const m16Card = page.locator('#gun-modal .card-3d').filter({ has: page.locator('#weapon-btn-m16') });
  await expect(m16Card).toContainText('Colt M16 Rifle');
  await expect(m16Card).toContainText('$6,500');
  await page.locator('#weapon-btn-9mm').click();
  await expectGameMessage(page, 'Purchased 9mm Handgun! Damage: 55.', 'success');
  await expect(page.locator('#stat-weapon')).toHaveText('9mm Handgun');
  const s = await readState(page);
  expect(s.weapon).toBe('9mm Handgun');
  expect(s.cash).toBe(2800);
});

test('street clinic: the clinic banner shows at the top of the clinic modal', async ({ page }) => {
  await page.locator('#nav-clinic').click();
  await expect(page.locator('#clinic-modal')).toBeVisible();
  const banner = page.locator('#clinic-modal > #clinic-banner');
  await expect(banner).toHaveCount(1);
  await expect(page.locator('#clinic-modal > :nth-child(2)')).toHaveId('clinic-banner');
  await expect(banner).toBeVisible();
  await expect.poll(() => banner.evaluate(img => img.complete && img.naturalWidth > 0)).toBe(true);
  expect(await banner.evaluate(img => ({ width: img.naturalWidth, height: img.naturalHeight }))).toEqual({ width: 1200, height: 800 });
  await expect(page.locator('#clinic-modal img').first()).toHaveId('clinic-banner');
});

test('loan shark: the Moe header image shows at the top of the shark modal', async ({ page }) => {
  await page.locator('#nav-shark').click();
  await expect(page.locator('#shark-modal')).toBeVisible();
  const banner = page.locator('#shark-modal > #shark-header-image');
  await expect(banner).toHaveCount(1);
  await expect(page.locator('#shark-modal > :nth-child(2)')).toHaveId('shark-header-image');
  await expect(banner).toBeVisible();
  await expect(banner).toHaveAttribute('src', './assets/media/moe-loan-shark-header.jpg');
  await expect(banner).toHaveAttribute('alt', 'Moe, an older man in a blue cardigan and glasses, rests his chin on his hand at a green newsstand window');
  await expect.poll(() => banner.evaluate(img => img.complete && img.naturalWidth > 0)).toBe(true);
  expect(await banner.evaluate(img => ({ width: img.naturalWidth, height: img.naturalHeight }))).toEqual({ width: 1200, height: 800 });
  await expect(page.locator('#shark-modal img').first()).toHaveId('shark-header-image');
});

test('bank: the bank banner shows at the top of the bank modal', async ({ page }) => {
  await openBank(page);
  const banner = page.locator('#bank-modal > #bank-banner');
  await expect(banner).toHaveCount(1);
  await expect(page.locator('#bank-modal > :nth-child(2)')).toHaveId('bank-banner');
  await expect(banner).toBeVisible();
  await expect.poll(() => banner.evaluate(img => img.complete && img.naturalWidth > 0)).toBe(true);
  expect(await banner.evaluate(img => ({ width: img.naturalWidth, height: img.naturalHeight }))).toEqual({ width: 1200, height: 800 });
  await expect(page.locator('#bank-modal img').first()).toHaveId('bank-banner');
});

test('street market: the market banner shows at the top of the street market modal', async ({ page }) => {
  await page.locator('#nav-market').click();
  await expect(page.locator('#street-market-modal')).toBeVisible();
  const banner = page.locator('#street-market-modal > #market-banner');
  await expect(banner).toHaveCount(1);
  await expect(page.locator('#street-market-modal > :nth-child(2)')).toHaveId('market-banner');
  await expect(banner).toBeVisible();
  await expect.poll(() => banner.evaluate(img => img.complete && img.naturalWidth > 0)).toBe(true);
  expect(await banner.evaluate(img => ({ width: img.naturalWidth, height: img.naturalHeight }))).toEqual({ width: 1200, height: 800 });
  await expect(page.locator('#street-market-modal img').first()).toHaveId('market-banner');
  await expect(page.locator('#market-list > div')).toHaveCount(12);
});

test('avatar: losing a fight shows the shot face, which stays until a clinic visit', async ({ page }) => {
  await restartWithRandom(page, 0.5);
  await triggerRaid(page, 'FT. LAUDERDALE');
  await setRandom(page, 0.999);
  await clickPolice(page, 'FIGHT BACK');
  await expectGameMessage(page, 'You were outgunned! Caught 59 damage, lost $1,400, and lost some inventory!', 'danger');
  await expect(page.locator('#player-avatar')).toHaveAttribute('alt', 'Player avatar: shot');
  await expect(page.locator('#player-avatar')).toHaveAttribute('src', './assets/avatars/avatar-shot-128.png');
  expect(await page.evaluate(() => {
    const avatar = document.getElementById('player-avatar');
    return { complete: avatar.complete, width: avatar.naturalWidth, height: avatar.naturalHeight };
  })).toEqual({ complete: true, width: 128, height: 128 });
  await page.waitForTimeout(2300);
  await expect(page.locator('#player-avatar')).toHaveAttribute('alt', 'Player avatar: shot');
  await page.evaluate(() => { state.cash = 5000; updateUI(); });
  await page.locator('#nav-clinic').click();
  await expect(page.locator('#clinic-heal-btn')).toBeEnabled();
  await page.locator('#clinic-heal-btn').click();
  await expect(page.locator('#clinic-modal')).toBeHidden();
  await expect(page.locator('#player-avatar')).toHaveAttribute('alt', 'Player avatar: neutral');
});

test('avatar: a shot wound during come-down shows the sick face with a bullet hole until the clinic', async ({ page }) => {
  await restartWithRandom(page, 0.5);
  await triggerRaid(page, 'FT. LAUDERDALE');
  await page.evaluate(() => { state.comeDown = 1; updateUI(); });
  await setRandom(page, 0.999);
  await clickPolice(page, 'FIGHT BACK');
  await expect(page.locator('#player-avatar')).toHaveAttribute('alt', 'Player avatar: sick');
  await expect(page.locator('#player-avatar')).toHaveAttribute('src', './assets/avatars/avatar-sick-128.png');
  expect(await page.locator('#player-avatar').evaluate(avatar => avatar.parentElement.classList.contains('has-shot-wound'))).toBe(true);
  // The bullet hole is centered on the forehead, like the wound on the shot face,
  // so the Santa hat brim does not hide it.
  const hole = await page.locator('#player-avatar').evaluate(avatar => {
    const frame = avatar.parentElement;
    const style = getComputedStyle(frame, '::after');
    const px = value => parseFloat(value);
    return {
      left: px(style.left),
      right: px(style.right),
      centerX: (px(style.left) + px(style.width) / 2) / frame.clientWidth,
      centerY: (px(style.top) + px(style.height) / 2) / frame.clientHeight,
    };
  });
  expect(hole.left).toBeCloseTo(hole.right, 1);
  expect(hole.centerX).toBeCloseTo(0.5, 2);
  expect(hole.centerY).toBeCloseTo(0.32, 2);
  await page.evaluate(() => { state.cash = 5000; updateUI(); });
  await page.locator('#nav-clinic').click();
  await expect(page.locator('#clinic-heal-btn')).toBeEnabled();
  await page.locator('#clinic-heal-btn').click();
  await expect(page.locator('#clinic-modal')).toBeHidden();
  await expect(page.locator('#player-avatar')).toHaveAttribute('alt', 'Player avatar: neutral');
  expect(await page.locator('#player-avatar').evaluate(avatar => avatar.parentElement.classList.contains('has-shot-wound'))).toBe(false);
});

test('avatar: beaten up by cops shows the bruised face, then returns to neutral', async ({ page }) => {
  await restartWithRandom(page, 0.5);
  await triggerRaid(page, 'FT. LAUDERDALE');
  await setRandom(page, 0.999);
  await clickPolice(page, 'TRY TO RUN');
  await expect(page.locator('#police-modal')).toBeHidden();
  await expect(page.locator('#game-message-text')).toContainText('roughs you up');
  await expect(page.locator('#player-avatar')).toHaveAttribute('alt', 'Player avatar: bruised');
  await expect(page.locator('#player-avatar')).toHaveAttribute('src', './assets/avatars/avatar-bruised-128.png');
  expect(await page.evaluate(() => {
    const avatar = document.getElementById('player-avatar');
    return { complete: avatar.complete, width: avatar.naturalWidth, height: avatar.naturalHeight };
  })).toEqual({ complete: true, width: 128, height: 128 });
  await page.waitForTimeout(2300);
  await expect(page.locator('#player-avatar')).toHaveAttribute('alt', 'Player avatar: neutral');
});

test('raid bribe: $1,500 succeeds; low cash disables the bribe button and marks it', async ({ page }) => {
  await triggerRaid(page, 'FT. LAUDERDALE');
  await expectPoliceModal(page, { hp: '100/100', weapon: 'No Weapon', cash: '$2,000' });
  await expect(page.locator('#police-bribe-btn')).toBeEnabled();
  await setRandom(page, 0.5);
  await clickPolice(page, 'BRIBE COPS');
  await expectGameMessage(page, 'You bribed Officer Hardass with $1,500. He walks away looking the other way.', 'success');
  await expect(page.locator('#police-modal')).toBeHidden();
  await expectNoModals(page);
  let s = await readState(page);
  expect(s).toMatchObject({ day: 2, location: 'FT. LAUDERDALE', health: 100, cash: 500, debt: 6050 });
  expect(await readTopBar(page)).toMatchObject({ cash: '$500', health: '100/100', debt: '$6,050' });

  // Low cash in a danger city: the bribe button is disabled and marked. A direct
  // bribe call shows a danger message and keeps the raid open instead of running.
  await triggerRaid(page, 'WEST PALM BEACH');
  await expectPoliceModal(page, { hp: '100/100', weapon: 'No Weapon', cash: '$500' });
  await expect(page.locator('#police-bribe-btn')).toBeDisabled();
  await expect(page.locator('#police-bribe-btn')).toHaveText('BRIBE COPS ($2,500) — NOT ENOUGH CASH');
  await setRandom(page, 0.1);
  await page.evaluate(() => policeAction('bribe'));
  await expectGameMessage(page, "You don't have $2,500 to bribe them!", 'danger');
  await expect(page.locator('#police-modal')).toBeVisible();
  expect(await readState(page)).toMatchObject({ day: 3, location: 'WEST PALM BEACH', health: 100, cash: 500 });
  await clickPolice(page, 'TRY TO RUN');
  await expectGameMessage(page, 'You successfully evaded Officer Hardass on the backstreets!', 'success');
  await expect(page.locator('#police-modal')).toBeHidden();
  await expectNoModals(page);
  s = await readState(page);
  expect(s).toMatchObject({ day: 3, location: 'WEST PALM BEACH', health: 100, cash: 500, debt: 6655 });
  expect(await readTopBar(page)).toMatchObject({
    day: 'DAY 3 / 30', location: 'WEST PALM BEACH', health: '100/100', cash: '$500', debt: '$6,655',
  });

  // Low cash in a safe city: the bribe button is still disabled and marked.
  await triggerRaid(page, 'KEY LARGO');
  await expectPoliceModal(page, { hp: '100/100', weapon: 'No Weapon', cash: '$500' });
  await expect(page.locator('#police-bribe-btn')).toBeDisabled();
  await expect(page.locator('#police-bribe-btn')).toHaveText('BRIBE COPS ($1,500) — NOT ENOUGH CASH');
  await setRandom(page, 0.999);
  await clickPolice(page, 'TRY TO RUN');
  await expectGameMessage(page, 'Caught! Officer Hardass roughs you up for 44 damage and seizes $250 in cash!', 'danger');
  await expect(page.locator('#police-modal')).toBeHidden();
  await expectNoModals(page);
  s = await readState(page);
  expect(s).toMatchObject({ day: 4, location: 'KEY LARGO', health: 56, maxHealth: 100, cash: 250, debt: 7320 });
  expect(await readTopBar(page)).toMatchObject({
    day: 'DAY 4 / 30', location: 'KEY LARGO', health: '56/100', cash: '$250', debt: '$7,320',
  });
});

test('raid death: HP 0 shows WASTED with correct values, and Play Again resets the game', async ({ page }) => {
  await setRandom(page, 0.99);
  await openBank(page);
  await page.locator('#bank-deposit-btn').click();
  await closeBank(page);
  await page.locator('#nav-shark').click();
  await expect(page.locator('#shark-modal')).toBeVisible();
  await page.locator('#shark-modal button').filter({ hasText: 'BORROW $2,000' }).click();
  await closeShark(page);
  let s = await readState(page);
  expect(s).toMatchObject({ day: 1, cash: 2000, bank: 2000, debt: 7500, health: 100 });

  // First raid in a danger city: run caught. 100 HP -> 56 HP, cash $2,000 -> $800 (60% seized).
  await triggerRaid(page, 'WEST PALM BEACH');
  await expectPoliceModal(page, { hp: '100/100', weapon: 'No Weapon', cash: '$2,000' });
  await setRandom(page, 0.999);
  await clickPolice(page, 'TRY TO RUN');
  await expectGameMessage(page, 'Caught! Officer Hardass roughs you up for 44 damage and seizes $1,200 in cash!', 'danger');
  await expect(page.locator('#police-modal')).toBeHidden();
  await expectNoModals(page);
  s = await readState(page);
  expect(s).toMatchObject({ day: 2, location: 'WEST PALM BEACH', health: 56, cash: 800, bank: 2100, debt: 8250 });

  // Second raid in a safe city: fight lost. 56 HP -> 0 HP, cash $800 -> $240, bank $2,100 -> $2,205, debt -> $9,075.
  await triggerRaid(page, 'KEY LARGO');
  await expectPoliceModal(page, { hp: '56/100', weapon: 'No Weapon', cash: '$800' });
  await setRandom(page, 0.999);
  await clickPolice(page, 'FIGHT BACK');
  await expectGameMessage(page, 'You were outgunned! Caught 59 damage, lost $560, and lost some inventory!', 'danger');
  await expect(page.locator('#gameover-modal')).toBeVisible();
  await expect(page.locator('#police-modal')).toBeHidden();
  expect(await readVisibleModals(page)).toEqual(['gameover-modal']);
  s = await readState(page);
  expect(s).toMatchObject({ day: 3, location: 'KEY LARGO', health: 0, maxHealth: 100, cash: 240, bank: 2205, debt: 9075 });
  const expectedTotal = 240 + 2205 - 9075;
  expect(expectedTotal).toBe(-6630);
  const screen = await readGameOver(page);
  expect(screen).toMatchObject({
    title: 'WASTED',
    subtitle: 'Officer Hardass got you. Game ended on Day 3',
    iconImgAlt: 'Player avatar: dead',
    iconImgSrc: './assets/avatars/avatar-dead-128.png',
    cash: '$240',
    bank: '$2,205',
    debt: '$9,075',
    total: '-$6,630',
    rank: 'RANK: IN DEBT TO THE MOB',
    playAgainText: 'PLAY AGAIN',
    playAgainVisible: true,
  });
  expect(screen.iconBoxClass).toContain('border-rose-500');
  expect(screen.titleClass).toContain('text-rose-500');

  await page.locator('#play-again-btn').click();
  await expectFreshGame(page);
});

test('day-30 victory: day 30 finishes, final travel opens victory with correct score, and Play Again resets', async ({ page }) => {
  test.setTimeout(120_000);
  await restartWithRandom(page, 0);
  let expectedDay = 1;
  let expectedDebt = 5500;
  let expectedCash = 2000;
  const expectedBank = 0;

  async function check() {
    const s = await readState(page);
    expect(s.day).toBe(expectedDay);
    expect(s.debt).toBe(expectedDebt);
    expect(s.cash).toBe(expectedCash);
    expect(s.bank).toBe(expectedBank);
    expect(s.health).toBe(100);
    return s;
  }

  async function travelDay(destination, priceRoll) {
    await setTravelRandom(page, priceRoll, 0.99);
    await openTravel(page);
    await clickTravel(page, destination);
    await expect(page.locator('#police-modal')).toBeHidden();
    expectedDay += 1;
    expectedDebt = Math.floor(expectedDebt * 1.1);
    const s = await check();
    expect(s.location).toBe(destination);
    expect(await readVisibleModals(page)).toEqual([]);
  }

  // PEYOTE prices follow the city start price, the roll, and the swing of the current rank.
  async function peyotePrice(location, roll) {
    return page.evaluate(({ location, roll }) => {
      const start = getStartingPrice(location, 'peyote');
      return Math.round(start * (1 + (roll * 2 - 1) * getPriceSwing()));
    }, { location, roll });
  }

  // Day 1 (roll 0): MIAMI prices sit at the low end of the rank 1 swing.
  // PEYOTE starts at $800, so it costs round(800 * 0.9) = $720.
  let s = await check();
  expect(s.prices.peyote).toBe(720);
  let trade = await tradeViaMarket(page, 'PEYOTE', 'BUY', 'MAX', 720);
  expect(trade.qty).toBe(2);
  expectedCash -= 2 * 720;
  await check();

  // Day 2 (roll 0.999): KEY LARGO (safe) starts PEYOTE at $835. Roll 0.999 adds 9.98%: $918.
  await travelDay('KEY LARGO', 0.999);
  trade = await tradeViaMarket(page, 'PEYOTE', 'SELL', 'MAX', 918);
  expect(trade.qty).toBe(2);
  expectedCash += 2 * 918;
  await check();

  // Days 3-30: buy PEYOTE in GAINESVILLE at roll 0 and sell in KEY LARGO (safe) at roll 0.999.
  // Rank ups during the run widen the swing, so each price moves farther from the city start price.
  for (let day = 3; day <= 30; day += 2) {
    await travelDay('GAINESVILLE', 0);
    const buyPrice = await peyotePrice('GAINESVILLE', 0);
    const buyQty = Math.min(Math.floor(expectedCash / buyPrice), 100);
    expect(buyQty).toBeGreaterThan(0);
    trade = await tradeViaMarket(page, 'PEYOTE', 'BUY', 'MAX', buyPrice);
    expect(trade.qty).toBe(buyQty);
    expectedCash -= buyQty * buyPrice;
    await check();

    await travelDay('KEY LARGO', 0.999);
    const sellPrice = await peyotePrice('KEY LARGO', 0.999);
    trade = await tradeViaMarket(page, 'PEYOTE', 'SELL', 'MAX', sellPrice);
    expect(trade.qty).toBe(buyQty);
    expectedCash += buyQty * sellPrice;
    await check();
  }

  s = await check();
  expect(s.day).toBe(30);
  expect(s.location).toBe('KEY LARGO');
  expect(await readTopBar(page)).toMatchObject({
    day: 'DAY 30 / 30', location: 'KEY LARGO', cash: money(expectedCash), debt: money(expectedDebt),
  });
  expect(await page.locator('#day-progress-bar').evaluate(el => el.style.width)).toBe('100%');
  expect(await readVisibleModals(page)).toEqual([]);

  // Final travel advances to Day 31, adds the last debt growth, then ends the game.
  await openTravel(page);
  await clickTravel(page, 'MIAMI');
  expectedDay += 1;
  expectedDebt = Math.floor(expectedDebt * 1.1);
  const expectedTotal = expectedCash + expectedBank - expectedDebt;
  // City starting prices now sit close together, so this fixed city pair earns a
  // smaller score than before. Rank ups still widen the daily price swing.
  expect(expectedTotal).toBeGreaterThan(25000);
  expect(expectedTotal).toBeLessThanOrEqual(250000);
  const finalState = await check();
  expect(finalState).toMatchObject({ day: 31, location: 'MIAMI', cash: expectedCash, bank: 0, debt: expectedDebt, health: 100 });
  const expectedRank = await page.evaluate(score => `RANK: ${getScoreRank(score)}`, expectedTotal);
  await expect(page.locator('#gameover-modal')).toBeVisible();
  expect(await readVisibleModals(page)).toEqual(['gameover-modal']);
  const screen = await readGameOver(page);
  expect(screen).toMatchObject({
    title: '30 DAYS COMPLETED!',
    subtitle: 'You survived 30 days on the streets!',
    iconUse: '#i-trophy',
    cash: money(expectedCash),
    bank: '$0',
    debt: money(expectedDebt),
    total: money(expectedTotal),
    rank: expectedRank,
    playAgainText: 'PLAY AGAIN',
    playAgainVisible: true,
  });
  expect(screen.titleClass).toContain('text-slate-100');
  expect(screen.iconSvgClass).toContain('text-amber-500');
  expect(screen.iconBoxClass).toContain('border-amber-500');

  await page.locator('#play-again-btn').click();
  await expectFreshGame(page);
});

test('clinic: full checkup costs $1,500 and 1 day, heals health, and advances interest and highs', async ({ page }) => {
  await restartWithRandom(page, 0.5);
  await page.evaluate(() => {
    state.day = 5;
    state.health = 20;
    state.cash = 2000;
    state.bank = 1000;
    state.debt = 5000;
    state.high = { drugId: 'cocaine', remaining: 1, dose: 1 };
    updateUI();
  });
  await expect(page.locator('#stat-health')).toHaveText('20/100');
  await expect(page.locator('#player-avatar')).toHaveAttribute('alt', 'Player avatar: worried');

  await page.locator('#stat-health').click();
  await expect(page.locator('#clinic-modal')).toBeHidden();
  await page.locator('#nav-clinic').click();
  await expect(page.locator('#clinic-modal')).toBeVisible();
  expect(await readVisibleModals(page)).toEqual(['clinic-modal']);
  await expect(page.locator('#clinic-hp-current')).toHaveText('20/100');
  await expect(page.locator('#clinic-hp-after')).toHaveText('100/100');
  await expect(page.locator('#clinic-cost')).toHaveText('$1,500');
  await expect(page.locator('#clinic-cash-after')).toHaveText('$500');
  await expect(page.locator('#clinic-debt-after')).toHaveText('$5,500');
  await expect(page.locator('#clinic-note')).toHaveText('One day passes: debt grows 10%, bank earns 5%, and any high or come-down advances.');
  await expect(page.locator('#clinic-heal-label')).toHaveText('FULL CHECKUP — $1,500 + 1 DAY');
  await expect(page.locator('#clinic-heal-btn')).toBeEnabled();

  await page.locator('#clinic-heal-btn').click();
  await expect(page.locator('#clinic-modal')).toBeHidden();
  await expect(page.locator('#police-modal')).toBeHidden();
  await expect(page.locator('#faction-attack-modal')).toBeHidden();
  await expect(page.locator('#gameover-modal')).toBeHidden();

  const after = await readState(page);
  expect(after).toMatchObject({ day: 6, health: 100, maxHealth: 100, cash: 500, bank: 1050, debt: 5500 });
  expect(await page.evaluate(() => ({ high: state.high, comeDown: state.comeDown }))).toEqual({ high: null, comeDown: 1 });
  await expect(page.locator('#stat-health')).toHaveText('100/100');
  await expect(page.locator('#player-avatar')).toHaveAttribute('alt', 'Player avatar: sick');

  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('drugWarsSave')));
  expect(saved).toMatchObject({ day: 6, health: 100, cash: 500, bank: 1050, debt: 5500, high: null, comeDown: 1 });

  await page.evaluate(() => sessionStorage.setItem('drugWarsBootSkipped', '1'));
  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 6 / 30');
  await expect(page.locator('#stat-health')).toHaveText('100/100');
  expect(await readState(page)).toMatchObject({ day: 6, health: 100, cash: 500, bank: 1050, debt: 5500 });
});

test('clinic: checkup is blocked at full health and without enough cash, and ends the run on day 30', async ({ page }) => {
  await page.evaluate(() => { state.health = 100; state.cash = 2000; updateUI(); });
  await page.locator('#nav-clinic').click();
  await expect(page.locator('#clinic-modal')).toBeVisible();
  await expect(page.locator('#clinic-heal-label')).toHaveText('HEALTH IS FULL');
  await expect(page.locator('#clinic-heal-btn')).toBeDisabled();
  await expect(page.locator('#clinic-note')).toHaveText('Your health is already full. No checkup needed.');
  await expect(page.locator('#clinic-cash-after')).toHaveText('$500');
  await page.locator('#clinic-modal [aria-label="Close Clinic"]').click();
  await expect(page.locator('#clinic-modal')).toBeHidden();

  await page.evaluate(() => { state.health = 40; state.cash = 1499; state.day = 2; updateUI(); });
  await page.locator('#nav-clinic').click();
  await expect(page.locator('#clinic-heal-label')).toHaveText('NOT ENOUGH CASH');
  await expect(page.locator('#clinic-heal-btn')).toBeDisabled();
  await expect(page.locator('#clinic-note')).toHaveText('You need $1,500 in cash for a checkup.');
  await expect(page.locator('#clinic-cash-after')).toHaveText('—');
  await page.evaluate(() => useClinic());
  expect(await readState(page)).toMatchObject({ day: 2, health: 40, cash: 1499 });
  await page.locator('#clinic-modal [aria-label="Close Clinic"]').click();

  // Day 30 uses the same rule as travel: the checkup spends the last day and
  // the run ends after it.
  await page.evaluate(() => { state.health = 40; state.cash = 2000; state.day = 30; updateUI(); });
  await page.locator('#nav-clinic').click();
  await expect(page.locator('#clinic-modal')).toBeVisible();
  await expect(page.locator('#clinic-heal-label')).toHaveText('FULL CHECKUP — $1,500 + 1 DAY');
  await expect(page.locator('#clinic-heal-btn')).toBeEnabled();
  await expect(page.locator('#clinic-note')).toHaveText('Today is the last day. The checkup heals you, spends the last day, and ends the run.');
  await page.locator('#clinic-heal-btn').click();
  await expect(page.locator('#clinic-modal')).toBeHidden();
  await expect(page.locator('#gameover-modal')).toBeVisible();
  await expect(page.locator('#gameover-title')).toHaveText('30 DAYS COMPLETED!');
  await expect(page.locator('#end-mode')).toHaveText('CLASSIC');
  expect(await readState(page)).toMatchObject({ day: 31, health: 100, maxHealth: 100, cash: 500, bank: 0, debt: 6050 });
  const history = await page.evaluate(() => JSON.parse(localStorage.getItem('drugWarsRunHistory')));
  expect(history.runs[0]).toMatchObject({ mode: 'classic', day: 30, result: 'survived' });
});
