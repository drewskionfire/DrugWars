const { test, expect } = require('@playwright/test');

const SAVE_KEY = 'drugWarsSave';
const NEW_DRUGS = ['painkillers', 'morphine', 'crystal-meth'];
const EXPECTED_AVAILABILITY = {
  painkillers: {
    FL: ['MIAMI', 'FT. LAUDERDALE', 'WEST PALM BEACH', 'TALLAHASSEE', 'JACKSONVILLE', 'GAINESVILLE'],
    GA: ['ATLANTA', 'SAVANNAH'],
    TX: ['DALLAS', 'HOUSTON', 'AUSTIN'],
  },
  morphine: {
    FL: ['MIAMI', 'FT. LAUDERDALE', 'JACKSONVILLE'],
    GA: ['ATLANTA'],
    TX: ['DALLAS', 'HOUSTON', 'AUSTIN'],
  },
  'crystal-meth': {
    FL: ['PALM BAY', 'LAKE CITY', 'GAINESVILLE', 'PANAMA CITY'],
    GA: ['SAVANNAH'],
    TX: ['AUSTIN'],
  },
};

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

  await page.addInitScript(() => {
    Math.random = () => 0.5;
    try {
      sessionStorage.setItem('drugWarsBootSkipped', '1');
      localStorage.setItem('drugWarsHowToSeen', '1');
    } catch {}
  });

  await page.goto('/');
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
});

test.afterEach(async ({ page }) => {
  expect(page._dialogs, 'unexpected browser dialog').toEqual([]);
  expect(page._errors, 'browser errors').toEqual([]);
});

async function marketCardNames(page) {
  return page.locator('#market-list > div .font-bold.text-xs').allTextContents();
}

async function openCompare(page) {
  await page.getByRole('button', { name: 'Compare Prices' }).click();
  await expect(page.locator('#price-compare-modal')).toBeVisible();
}

async function closeCompare(page) {
  await page.locator('#price-compare-modal [aria-label="Close Price Comparison"]').click();
  await expect(page.locator('#price-compare-modal')).toBeHidden();
}

async function closeMarket(page) {
  await page.locator('#street-market-modal [aria-label="Close Street Market"]').click();
  await expect(page.locator('#street-market-modal')).toBeHidden();
}

async function travelTo(page, destination) {
  await page.evaluate(raid => {
    let remaining = LOCATIONS.length * DRUG_DATA.length + 1;
    Math.random = () => (remaining-- > 0 ? 0.5 : raid);
  }, 0.99);
  await page.locator('#nav-travel').click();
  await expect(page.locator('#travel-modal')).toBeVisible();
  await page.locator('#travel-list > div')
    .filter({ hasText: destination })
    .getByRole('button', { name: 'TRAVEL', exact: true })
    .click();
  await expect(page.locator('#travel-modal')).toBeHidden();
  await expect(page.locator('#police-modal')).toBeHidden();
}

test('new drugs have set values, highs, and availability by city and state', async ({ page }) => {
  const info = await page.evaluate(() => ({
    drugs: DRUG_DATA.map(drug => ({
      id: drug.id,
      name: drug.name,
      icon: drug.icon,
      high: drug.high,
      miamiPrice: getStartingPrice('MIAMI', drug.id),
    })),
    availability: DRUG_AVAILABILITY,
    helpText: getDrugAvailabilityHelpText(),
    locations: LOCATIONS,
    accounted: Object.fromEntries(LOCATION_NAMES.map(loc => [loc, getAccountedDrugsForLocation(loc).map(drug => drug.id)])),
  }));

  const byId = Object.fromEntries(info.drugs.map(drug => [drug.id, drug]));
  expect(byId.painkillers).toEqual({
    id: 'painkillers',
    name: 'PAINKILLERS',
    icon: './assets/drug-icons/painkillers.svg',
    high: { days: 3, bonus: '+5 health each day', downside: '-10% escape chance', effects: { healthPerDay: 5, escapeBonus: -0.10 } },
    miamiPrice: 260,
  });
  expect(byId.morphine).toEqual({
    id: 'morphine',
    name: 'MORPHINE',
    icon: './assets/drug-icons/morphine.svg',
    high: { days: 3, bonus: '+8 health each day', downside: '-20% escape chance', effects: { healthPerDay: 8, escapeBonus: -0.20 } },
    miamiPrice: 4200,
  });
  expect(byId['crystal-meth']).toEqual({
    id: 'crystal-meth',
    name: 'CRYSTAL METH',
    icon: './assets/drug-icons/crystal-meth.svg',
    high: { days: 3, bonus: '+15% escape chance, +10% fight odds', downside: '-6 health each day', effects: { escapeBonus: 0.15, fightBonus: 0.10, healthPerDay: -6 } },
    miamiPrice: 1250,
  });

  const flatAvailability = Object.fromEntries(Object.entries(EXPECTED_AVAILABILITY)
    .map(([drugId, states]) => [drugId, Object.values(states).flat()]));
  expect(info.availability).toEqual(flatAvailability);
  for (const [drugId, cities] of Object.entries(flatAvailability)) {
    for (const loc of info.locations) {
      const shouldSell = cities.includes(loc.name);
      expect(info.accounted[loc.name].includes(drugId), `${drugId} in ${loc.name}`).toBe(shouldSell);
    }
  }

  // The How to Play text is built from the availability data, grouped by state.
  const drugNames = { painkillers: 'PAINKILLERS', morphine: 'MORPHINE', 'crystal-meth': 'CRYSTAL METH' };
  const stateNames = { FL: 'FLORIDA', GA: 'GEORGIA', TX: 'TEXAS' };
  const stateParts = Object.entries(EXPECTED_AVAILABILITY).map(([drugId, states]) => {
    const parts = Object.entries(states).map(([code, cities]) => `${stateNames[code]} (${cities.join(', ')})`);
    return `${drugNames[drugId]}: ${parts.slice(0, -1).join(', ')}, and ${parts[parts.length - 1]}`;
  });
  expect(info.helpText).toContain(`${stateParts.join('. ')}. Compare Prices shows Not sold here for cities that do not sell that drug, and No price yet for cities where you have not checked the price.`);
});

test('market and Compare Prices show only local stock and mark missing cities', async ({ page }) => {
  await page.locator('#nav-market').click();
  await expect(page.locator('#street-market-modal')).toBeVisible();
  let names = await marketCardNames(page);
  expect(names).toContain('PAINKILLERS');
  expect(names).toContain('MORPHINE');
  expect(names).not.toContain('CRYSTAL METH');
  await expect(page.locator('#market-list > div').filter({ hasText: 'PAINKILLERS' })).toContainText('$260');
  await expect(page.locator('#market-list > div').filter({ hasText: 'MORPHINE' })).toContainText('$4,200');
  await closeMarket(page);

  await openCompare(page);
  await expect(page.locator('#price-comparison-list > div')).toHaveCount(11);
  const crystalCard = page.locator('#price-comparison-list > div').filter({ hasText: 'CRYSTAL METH' });
  await expect(crystalCard).toContainText('Here (MIAMI): Not sold here');
  const crystalRows = crystalCard.locator('.grid.grid-cols-2 > div');
  await expect(crystalRows.nth(0)).toContainText('Not sold here');
  await expect(crystalRows.nth(1)).toContainText('Not sold here');
  await expect(crystalRows.nth(8)).toContainText('No price yet');
  await expect(crystalRows.nth(8)).not.toContainText('Not sold here');

  const painkillerCard = page.locator('#price-comparison-list > div').filter({ hasText: 'PAINKILLERS' });
  await expect(painkillerCard).toContainText('Here (MIAMI): $260');
  await expect(painkillerCard.locator('.grid.grid-cols-2 > div').nth(8)).toContainText('No price yet');
  await closeCompare(page);

  await travelTo(page, 'LAKE CITY');
  await page.locator('#nav-market').click();
  await expect(page.locator('#street-market-modal')).toBeVisible();
  names = await marketCardNames(page);
  expect(names).toContain('CRYSTAL METH');
  expect(names).not.toContain('PAINKILLERS');
  expect(names).not.toContain('MORPHINE');
  await closeMarket(page);

  await openCompare(page);
  const lakeCrystal = page.locator('#price-comparison-list > div').filter({ hasText: 'CRYSTAL METH' });
  await expect(lakeCrystal).toContainText('Here (LAKE CITY): $');
  await expect(lakeCrystal.locator('.grid.grid-cols-2 > div').nth(0)).toContainText('Not sold here');
  const lakePainkillers = page.locator('#price-comparison-list > div').filter({ hasText: 'PAINKILLERS' });
  await expect(lakePainkillers).toContainText('Here (LAKE CITY): Not sold here');
  await expect(lakePainkillers.locator('[title]')).toHaveCount(0);
  await closeCompare(page);

  // Back in MIAMI, a drug not sold here shows no price arrows against visited cities.
  await travelTo(page, 'MIAMI');
  await openCompare(page);
  const miamiCrystal = page.locator('#price-comparison-list > div').filter({ hasText: 'CRYSTAL METH' });
  await expect(miamiCrystal).toContainText('Here (MIAMI): Not sold here');
  await expect(miamiCrystal.locator('[title]')).toHaveCount(0);
  await expect(miamiCrystal.locator('.grid.grid-cols-2 > div').nth(5)).toContainText('DAY 2');
  // A drug sold in both cities still compares against the current city.
  const miamiCocaine = page.locator('#price-comparison-list > div').filter({ hasText: 'COCAINE' });
  await expect(miamiCocaine.locator('[title="Lower than MIAMI"]')).not.toHaveCount(0);
  await closeCompare(page);
});

test('all drug artwork is local SVG and loads in the game UI', async ({ page }) => {
  const images = await page.evaluate(async () => {
    const drugs = getAllDrugs();
    const results = [];
    for (const drug of drugs) {
      const img = new Image();
      img.src = drug.icon;
      let loaded = true;
      try {
        await img.decode();
      } catch {
        loaded = false;
      }
      results.push({ id: drug.id, icon: drug.icon, loaded, width: img.naturalWidth, height: img.naturalHeight });
    }
    return results;
  });
  expect(images).toHaveLength(14);
  for (const image of images) {
    expect(image.icon, `${image.id} icon path`).toBe(`./assets/drug-icons/${image.id === 'flake' ? 'pure-flake' : image.id === 'redrock' ? 'red-rock' : image.id}.svg`);
    expect(image.loaded, `${image.id} icon loads`).toBe(true);
    expect({ width: image.width, height: image.height }).toEqual({ width: 512, height: 512 });
  }

  await page.locator('#nav-market').click();
  await expect(page.locator('#street-market-modal')).toBeVisible();
  const marketIcons = await page.locator('#market-list img[data-drug-icon]').evaluateAll(imgs => imgs.map(img => ({
    id: img.getAttribute('data-drug-icon'),
    src: img.getAttribute('src'),
    alt: img.getAttribute('alt'),
    complete: img.complete,
    width: img.naturalWidth,
  })));
  expect(marketIcons).toHaveLength(11);
  for (const icon of marketIcons) {
    expect(icon.src).toMatch(/^\.\/assets\/drug-icons\/.+\.svg$/);
    expect(icon.alt).toBe('');
    expect(icon.complete, `${icon.id} rendered icon`).toBe(true);
    expect(icon.width).toBe(512);
  }
  await closeMarket(page);

  await openCompare(page);
  await expect(page.locator('#price-comparison-list img[data-drug-icon]')).toHaveCount(11);
  await closeCompare(page);
});

test('an older version 3 save without the new drugs loads and fills start prices', async ({ page }) => {
  await page.evaluate(() => {
    state.day = 3;
    state.location = 'FT. LAUDERDALE';
    state.cash = 12345;
    state.respect = 12;
    state.inventory = { ...state.inventory, ludes: 2 };
    state.costBasis = { ...state.costBasis, ludes: 70 };
    generatePrices();
    state.prices = { ...state.locationPrices['FT. LAUDERDALE'] };
    state.priceNotebook = {
      MIAMI: {
        day: 2,
        prices: Object.fromEntries(DRUG_DATA.slice(0, 8).map(drug => [drug.id, state.locationPrices.MIAMI[drug.id] || 1])),
        sellPrices: { ludes: 40 },
        sellPricesBase: true,
      },
    };
    saveGame();
  });

  const saved = await page.evaluate(key => {
    const raw = JSON.parse(localStorage.getItem(key));
    raw.locationPrices['FT. LAUDERDALE'].ludes = 777;
    for (const prices of Object.values(raw.locationPrices)) {
      delete prices.painkillers;
      delete prices.morphine;
      delete prices['crystal-meth'];
    }
    for (const drugId of ['painkillers', 'morphine', 'crystal-meth']) {
      delete raw.inventory[drugId];
      delete raw.costBasis[drugId];
      delete raw.priceNotebook.MIAMI.prices[drugId];
      delete raw.priceNotebook.MIAMI.sellPrices[drugId];
    }
    localStorage.setItem(key, JSON.stringify(raw));
    return raw;
  }, SAVE_KEY);
  expect(saved.version).toBe(3);
  expect(saved.locationPrices.MIAMI.painkillers).toBeUndefined();

  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 3 / 30');
  await expect(page.locator('#current-location')).toHaveText('FT. LAUDERDALE');
  const loaded = await page.evaluate(() => ({
    cash: state.cash,
    respect: state.respect,
    ludes: state.inventory.ludes,
    painkillers: state.inventory.painkillers,
    morphine: state.inventory.morphine,
    crystalMeth: state.inventory['crystal-meth'],
    painkillerBasis: state.costBasis.painkillers,
    miamiPainkillers: state.locationPrices.MIAMI.painkillers,
    miamiMorphine: state.locationPrices.MIAMI.morphine,
    miamiCrystal: state.locationPrices.MIAMI['crystal-meth'],
    ftlLudes: state.locationPrices['FT. LAUDERDALE'].ludes,
    ftlCrystal: state.locationPrices['FT. LAUDERDALE']['crystal-meth'],
    houstonMorphine: state.locationPrices.HOUSTON.morphine,
    miamiNotebookHasNewDrugs: Object.keys(state.priceNotebook.MIAMI.prices).some(id => ['painkillers', 'morphine', 'crystal-meth'].includes(id)),
    miamiNotebookLudes: state.priceNotebook.MIAMI.prices.ludes,
  }));
  expect(loaded).toEqual({
    cash: 12345,
    respect: 12,
    ludes: 2,
    painkillers: 0,
    morphine: 0,
    crystalMeth: 0,
    painkillerBasis: 0,
    miamiPainkillers: 260,
    miamiMorphine: 4200,
    miamiCrystal: 1250,
    ftlLudes: 777,
    ftlCrystal: 1280,
    houstonMorphine: 3920,
    miamiNotebookHasNewDrugs: false,
    miamiNotebookLudes: saved.priceNotebook.MIAMI.prices.ludes,
  });

  await openCompare(page);
  const painkillers = page.locator('#price-comparison-list > div').filter({ hasText: 'PAINKILLERS' });
  await expect(painkillers).toContainText('Here (FT. LAUDERDALE): $265');
  await expect(painkillers.locator('.grid.grid-cols-2 > div').nth(0)).toContainText('No price yet');
  await closeCompare(page);
});
