const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');

const SAVE_KEY = 'drugWarsSave';
const DRUG_ICON_FILES = {
  cocaine: 'cocaine',
  heroin: 'heroin',
  acid: 'acid',
  weed: 'weed',
  speed: 'speed',
  ludes: 'ludes',
  pcp: 'pcp',
  peyote: 'peyote',
  painkillers: 'painkillers',
  morphine: 'morphine',
  'crystal-meth': 'crystal-meth',
  flake: 'pure-flake',
  syrup: 'syrup',
  redrock: 'red-rock',
  moonshine: 'moonshine',
  sacrament: 'sacrament',
};
const NEW_DRUGS = ['painkillers', 'morphine', 'crystal-meth'];
const drugIconPath = id => `./assets/drug-icons/png/${DRUG_ICON_FILES[id]}.png`;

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
  await page.evaluate(raid => {
    let remaining = LOCATIONS.length * DRUG_DATA.length + 1;
    Math.random = () => (remaining-- > 0 ? 0.5 : raid);
  }, 0.99);
  await page.locator('#nav-travel').click();
  await expect(page.locator('#travel-modal')).toBeVisible();
  await page.locator('#travel-list > div')
    .filter({ has: page.locator(`span.font-bold.text-sm:text-is("${destination}")`) })
    .getByRole('button', { name: 'TRAVEL', exact: true })
    .click();
  await expect(page.locator('#travel-modal')).toBeHidden();
  await finishPostcardIfShown(page);
  await expect(page.locator('#police-modal')).toBeHidden();
}

test('new drugs have set values, highs, and sell in every city', async ({ page }) => {
  const info = await page.evaluate(() => ({
    drugs: DRUG_DATA.map(drug => ({
      id: drug.id,
      name: drug.name,
      icon: drug.icon,
      high: drug.high,
      miamiPrice: getStartingPrice('MIAMI', drug.id),
    })),
    availability: Object.fromEntries(DRUG_DATA.map(drug => [drug.id, LOCATION_NAMES.filter(loc => isDrugAvailableInLocation(drug.id, loc))])),
    helpText: getDrugAvailabilityHelpText(),
    locations: LOCATIONS,
    accounted: Object.fromEntries(LOCATION_NAMES.map(loc => [loc, getAccountedDrugsForLocation(loc).map(drug => drug.id)])),
  }));

  const byId = Object.fromEntries(info.drugs.map(drug => [drug.id, drug]));
  expect(byId.painkillers).toEqual({
    id: 'painkillers',
    name: 'PAINKILLERS',
    icon: './assets/drug-icons/png/painkillers.png',
    high: { days: 3, comeDownDays: 1, bonus: '+6 health each day', downside: '-10% fight odds', effects: { healthPerDay: 6, fightBonus: -0.10 } },
    miamiPrice: 260,
  });
  expect(byId.morphine).toEqual({
    id: 'morphine',
    name: 'MORPHINE',
    icon: './assets/drug-icons/png/morphine.png',
    high: { days: 3, comeDownDays: 1, bonus: '+10 health each day', downside: '-25% escape chance', effects: { healthPerDay: 10, escapeBonus: -0.25 } },
    miamiPrice: 4200,
  });
  expect(byId['crystal-meth']).toEqual({
    id: 'crystal-meth',
    name: 'CRYSTAL METH',
    icon: './assets/drug-icons/png/crystal-meth.png',
    high: { days: 3, comeDownDays: 1, bonus: '+20% escape chance, +15% fight odds', downside: '-8 health each day', effects: { escapeBonus: 0.20, fightBonus: 0.15, healthPerDay: -8 } },
    miamiPrice: 1250,
  });

  const allLocations = info.locations.map(loc => loc.name);
  for (const drug of info.drugs) {
    expect(info.availability[drug.id], `${drug.id} sells in every city`).toEqual(allLocations);
    for (const loc of info.locations) {
      expect(info.accounted[loc.name].includes(drug.id), `${drug.id} in ${loc.name}`).toBe(true);
    }
  }
  expect(info.helpText).toBe(`Every regular drug is sold in every city. Each state faction also sells its own exclusive drug in its state. Compare Prices shows today's buy price for every regular drug in all 30 cities, with arrows against your current city.`);
});

test('market sells every regular drug in every city and Compare Prices shows all city prices', async ({ page }) => {
  await page.locator('#nav-market').click();
  await expect(page.locator('#street-market-modal')).toBeVisible();
  let names = await marketCardNames(page);
  expect(names).toContain('PAINKILLERS');
  expect(names).toContain('MORPHINE');
  expect(names).toContain('CRYSTAL METH');
  await expect(page.locator('#market-list > div')).toHaveCount(12);
  await expect(page.locator('#market-list > div').filter({ hasText: 'PAINKILLERS' })).toContainText('$260');
  await expect(page.locator('#market-list > div').filter({ hasText: 'MORPHINE' })).toContainText('$4,200');
  await expect(page.locator('#market-list > div').filter({ hasText: 'CRYSTAL METH' })).toContainText('$1,250');
  await closeMarket(page);

  await openCompare(page);
  await expect(page.locator('#price-comparison-list > div')).toHaveCount(11);
  const cards = page.locator('#price-comparison-list > div');
  for (let i = 0; i < 11; i += 1) {
    const card = cards.nth(i);
    await expect(card).toContainText('Here (MIAMI): $');
    await expect(card).not.toContainText('No price yet');
    await expect(card).not.toContainText('Not sold here');
    const rows = card.locator('.grid.grid-cols-2 > div');
    await expect(rows).toHaveCount(30);
    for (let j = 0; j < 30; j += 1) {
      await expect(rows.nth(j), `card ${i} row ${j}`).toContainText('$');
    }
  }

  const crystalCard = page.locator('#price-comparison-list > div').filter({ hasText: 'CRYSTAL METH' });
  await expect(crystalCard).toContainText('Here (MIAMI): $1,250');
  const crystalRows = crystalCard.locator('.grid.grid-cols-2 > div');
  await expect(crystalRows.nth(0)).toContainText('MIAMI');
  await expect(crystalRows.nth(0)).toContainText('$1,250');
  await expect(crystalRows.nth(8)).toContainText('GAINESVILLE');
  await expect(crystalRows.nth(8)).toContainText('$');
  await expect(crystalCard.locator('[title]')).not.toHaveCount(0);
  const painkillerCard = page.locator('#price-comparison-list > div').filter({ hasText: 'PAINKILLERS' });
  await expect(painkillerCard).toContainText('Here (MIAMI): $260');
  await closeCompare(page);

  await travelTo(page, 'LAKE CITY');
  await page.locator('#nav-market').click();
  await expect(page.locator('#street-market-modal')).toBeVisible();
  names = await marketCardNames(page);
  expect(names).toContain('CRYSTAL METH');
  expect(names).toContain('PAINKILLERS');
  expect(names).toContain('MORPHINE');
  await expect(page.locator('#market-list > div')).toHaveCount(12);
  await closeMarket(page);

  await openCompare(page);
  const lakeCrystal = page.locator('#price-comparison-list > div').filter({ hasText: 'CRYSTAL METH' });
  await expect(lakeCrystal).toContainText('Here (LAKE CITY): $');
  await expect(lakeCrystal.locator('.grid.grid-cols-2 > div').nth(0)).toContainText('$');
  const lakePainkillers = page.locator('#price-comparison-list > div').filter({ hasText: 'PAINKILLERS' });
  await expect(lakePainkillers).toContainText('Here (LAKE CITY): $');
  await expect(lakePainkillers).not.toContainText('Not sold here');
  await closeCompare(page);

  // Back in MIAMI, every drug compares against the current city in all 30 cities.
  await travelTo(page, 'MIAMI');
  await openCompare(page);
  const miamiCrystal = page.locator('#price-comparison-list > div').filter({ hasText: 'CRYSTAL METH' });
  await expect(miamiCrystal).toContainText('Here (MIAMI): $');
  await expect(miamiCrystal.locator('[title]')).not.toHaveCount(0);
  const miamiCocaine = page.locator('#price-comparison-list > div').filter({ hasText: 'COCAINE' });
  await expect(miamiCocaine.locator('[title="Lower than MIAMI"]')).not.toHaveCount(0);
  await closeCompare(page);
});

test('all drug artwork is stored as local SVG and PNG and every drug shows the right icon in the UI', async ({ page }) => {
  const iconDir = path.join(__dirname, '..', 'assets', 'drug-icons');
  const expectedSlugs = [...new Set(Object.values(DRUG_ICON_FILES))].sort();
  expect(fs.readdirSync(iconDir).sort()).toEqual(['png', 'svg']);
  expect(fs.readdirSync(path.join(iconDir, 'svg')).sort()).toEqual(expectedSlugs.map(slug => `${slug}.svg`));
  expect(fs.readdirSync(path.join(iconDir, 'png')).sort()).toEqual(expectedSlugs.map(slug => `${slug}.png`));

  const assets = await page.evaluate(async files => {
    const decode = async src => {
      const img = new Image();
      img.src = src;
      let loaded = true;
      try {
        await img.decode();
      } catch {
        loaded = false;
      }
      return { loaded, width: img.naturalWidth, height: img.naturalHeight };
    };
    const svg = [];
    const png = [];
    for (const [id, file] of Object.entries(files)) {
      const drug = findDrug(id);
      const pngPath = `./assets/drug-icons/png/${file}.png`;
      const iconPath = pngPath;
      const host = document.createElement('div');
      host.innerHTML = drug ? getDrugIconMarkup(drug, 'w-8 h-8') : '';
      const img = host.querySelector('img');
      svg.push({
        id,
        icon: drug ? drug.icon : null,
        expectedPath: iconPath,
        markupSrc: img ? img.getAttribute('src') : null,
        markupId: img ? img.getAttribute('data-drug-icon') : null,
        markupAlt: img ? img.getAttribute('alt') : null,
        ...(await decode(drug ? drug.icon : '')),
      });
      png.push({ id, file, expectedPath: pngPath, ...(await decode(pngPath)) });
    }
    return { svg, png };
  }, DRUG_ICON_FILES);

  expect(assets.svg).toHaveLength(16);
  const expectedSrcById = {};
  for (const image of assets.svg) {
    expect(image.icon, `${image.id} icon path`).toBe(image.expectedPath);
    expect(image.expectedPath).toBe(drugIconPath(image.id));
    expect(expectedSrcById[image.icon], `${image.id} icon is unique`).toBeUndefined();
    expectedSrcById[image.icon] = image.id;
    expect(image.markupSrc, `${image.id} icon markup src`).toBe(image.icon);
    expect(image.markupId, `${image.id} icon markup id`).toBe(image.id);
    expect(image.markupAlt).toBe('');
    expect(image.loaded, `${image.id} icon loads`).toBe(true);
    expect({ width: image.width, height: image.height }).toEqual({ width: 512, height: 512 });
  }

  expect(assets.png).toHaveLength(16);
  for (const image of assets.png) {
    expect(image.expectedPath, `${image.id} PNG path`).toBe(`./assets/drug-icons/png/${DRUG_ICON_FILES[image.id]}.png`);
    expect(image.loaded, `${image.id} PNG icon loads`).toBe(true);
    expect({ width: image.width, height: image.height }).toEqual({ width: 512, height: 512 });
  }

  const expectedByDrug = Object.fromEntries(assets.svg.map(image => [image.id, image.expectedPath]));
  const seenMarketIcons = new Map();
  const collectMarketIcons = async city => {
    await page.locator('#nav-market').click();
    await expect(page.locator('#street-market-modal')).toBeVisible();
    const icons = await page.locator('#market-list img[data-drug-icon]').evaluateAll(imgs => imgs.map(img => ({
      id: img.getAttribute('data-drug-icon'),
      src: img.getAttribute('src'),
      alt: img.getAttribute('alt'),
      complete: img.complete,
      width: img.naturalWidth,
      height: img.naturalHeight,
    })));
    for (const icon of icons) {
      expect(icon.src, `${icon.id} market icon in ${city}`).toBe(expectedByDrug[icon.id]);
      expect(icon.alt).toBe('');
      expect(icon.complete, `${icon.id} rendered icon in ${city}`).toBe(true);
      expect({ width: icon.width, height: icon.height }).toEqual({ width: 512, height: 512 });
      seenMarketIcons.set(icon.id, icon.src);
    }
    await closeMarket(page);
    return icons;
  };

  const miamiIcons = await collectMarketIcons('MIAMI');
  expect(miamiIcons).toHaveLength(12);
  expect(miamiIcons.find(icon => icon.id === 'flake').src).toBe('./assets/drug-icons/png/pure-flake.png');

  await openCompare(page);
  const compareIcons = await page.locator('#price-comparison-list img[data-drug-icon]').evaluateAll(imgs => imgs.map(img => ({
    id: img.getAttribute('data-drug-icon'),
    src: img.getAttribute('src'),
    complete: img.complete,
    width: img.naturalWidth,
  })));
  expect(compareIcons).toHaveLength(11);
  for (const icon of compareIcons) {
    expect(icon.src, `${icon.id} compare icon`).toBe(expectedByDrug[icon.id]);
    expect(icon.complete, `${icon.id} rendered compare icon`).toBe(true);
    expect(icon.width).toBe(512);
  }
  await closeCompare(page);

  await travelTo(page, 'LAKE CITY');
  const lakeCityIcons = await collectMarketIcons('LAKE CITY');
  expect(lakeCityIcons.find(icon => icon.id === 'crystal-meth')).toMatchObject({
    src: './assets/drug-icons/png/crystal-meth.png',
    complete: true,
    width: 512,
    height: 512,
  });

  await travelTo(page, 'ATLANTA');
  const atlantaIcons = await collectMarketIcons('ATLANTA');
  expect(atlantaIcons.find(icon => icon.id === 'syrup').src).toBe('./assets/drug-icons/png/syrup.png');

  await travelTo(page, 'DALLAS');
  const dallasIcons = await collectMarketIcons('DALLAS');
  expect(dallasIcons.find(icon => icon.id === 'redrock').src).toBe('./assets/drug-icons/png/red-rock.png');

  await travelTo(page, 'HUNTSVILLE');
  const huntsvilleIcons = await collectMarketIcons('HUNTSVILLE');
  expect(huntsvilleIcons.find(icon => icon.id === 'moonshine').src).toBe('./assets/drug-icons/png/moonshine.png');

  await travelTo(page, 'SALT LAKE CITY');
  const saltLakeIcons = await collectMarketIcons('SALT LAKE CITY');
  expect(saltLakeIcons.find(icon => icon.id === 'sacrament').src).toBe('./assets/drug-icons/png/sacrament.png');

  expect([...seenMarketIcons.keys()].sort()).toEqual(Object.keys(DRUG_ICON_FILES).sort());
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
  await expect(painkillers.locator('.grid.grid-cols-2 > div').nth(0)).toContainText('$260');
  await expect(painkillers).not.toContainText('No price yet');
  await closeCompare(page);
});
