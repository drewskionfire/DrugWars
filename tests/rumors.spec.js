const { test, expect } = require('@playwright/test');

const SAVE_KEY = 'drugWarsSave';
const VALID_RUMOR = { drugId: 'weed', city: 'MIAMI', kind: 'cheap' };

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

async function openGame(page, roll = 0.99) {
  await page.addInitScript(randomRoll => {
    Math.random = () => randomRoll;
    try {
      sessionStorage.setItem('drugWarsBootSkipped', '1');
      localStorage.setItem('drugWarsHowToSeen', '1');
    } catch {}
  }, roll);
  await page.goto('/');
  await expect(page.locator('#boot-screen')).toBeHidden();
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

function getTickerRumorLines(page) {
  return page.locator('#ticker-text [data-rumor]').allTextContents();
}

test('the ticker shows one or two rumors each day, saves them, and keeps them across reload', async ({ page }) => {
  // Roll 0.4 gives no event, two rumors, and true cheap claims.
  await openGame(page, 0.4);

  const day1 = await page.evaluate(() => ({
    rumors: state.rumors.map(rumor => ({ ...rumor })),
    texts: state.rumors.map(getRumorText),
    saved: JSON.parse(localStorage.getItem('drugWarsSave')),
  }));
  expect(day1.rumors).toHaveLength(2);
  expect(day1.rumors[0].drugId).not.toBe(day1.rumors[1].drugId);
  for (const rumor of day1.rumors) {
    expect(rumor.drugId).not.toMatch(/^(flake|syrup|redrock|moonshine|sacrament)$/);
    expect(['cheap', 'high']).toContain(rumor.kind);
  }
  expect(day1.saved.version).toBe(3);
  expect(day1.saved.rumors).toEqual(day1.rumors);

  const block = page.locator('#ticker-text [data-rumor-block]');
  await expect(block).toBeVisible();
  await expect(block).toContainText('Rumor mill — Day 1');
  const lines = await getTickerRumorLines(page);
  expect(lines).toEqual(day1.texts.map(text => `• ${text}`));
  for (const line of lines) {
    expect(line).toMatch(/^• Word is [A-Z ()-]+ (is cheap in|pays well in) [A-Z. ]+\.$/);
  }

  // Reload resumes the same day and shows the same rumors.
  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
  await expect(page.locator('#ticker-text')).toContainText('Run restored — Day 1 of 30 in MIAMI');
  expect(await page.evaluate(() => state.rumors)).toEqual(day1.rumors);
  expect(await getTickerRumorLines(page)).toEqual(day1.texts.map(text => `• ${text}`));

  // A new day rolls new rumors and updates the ticker label.
  await travelTo(page, 'FT. LAUDERDALE');
  await expect(page.locator('#day-text')).toHaveText('DAY 2 / 30');
  await expect(block).toContainText('Rumor mill — Day 2');
  const day2 = await page.evaluate(() => ({
    rumors: state.rumors.map(rumor => ({ ...rumor })),
    texts: state.rumors.map(getRumorText),
    saved: JSON.parse(localStorage.getItem('drugWarsSave')).rumors,
  }));
  expect(day2.rumors.length).toBeGreaterThanOrEqual(1);
  expect(day2.rumors.length).toBeLessThanOrEqual(2);
  expect(day2.saved).toEqual(day2.rumors);
  expect(await getTickerRumorLines(page)).toEqual(day2.texts.map(text => `• ${text}`));

  // A day can carry one rumor or two, and the set changes across days.
  const spread = await page.evaluate(() => {
    const original = Math.random;
    const kinds = [];
    for (const roll of [0.4, 0.6, 0.99]) {
      Math.random = () => roll;
      generatePrices();
      kinds.push({ count: state.rumors.length, true: state.rumors.map(isRumorTrue) });
    }
    let seed = 0x51ee7;
    const nextRoll = () => {
      seed = (seed + 0x6D2B79F5) >>> 0;
      let value = seed;
      value = Math.imul(value ^ (value >>> 15), value | 1);
      value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
      return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
    Math.random = () => nextRoll();
    const seen = new Set();
    for (let i = 0; i < 12; i += 1) {
      generatePrices();
      seen.add(state.rumors.map(rumor => `${rumor.kind}:${rumor.drugId}:${rumor.city}`).join('|'));
    }
    Math.random = original;
    return { kinds, uniqueDays: seen.size };
  });
  expect(spread.kinds[0]).toEqual({ count: 2, true: [true, true] });
  expect(spread.kinds[1]).toEqual({ count: 1, true: [true] });
  expect(spread.kinds[2]).toEqual({ count: 1, true: [false] });
  expect(spread.uniqueDays).toBeGreaterThan(3);
});

test('rumors mostly tell the truth, and false rumors point away from the real market leader', async ({ page }) => {
  await openGame(page, 0.99);

  const report = await page.evaluate(() => {
    const original = Math.random;
    let seed = 0x1234abcd;
    const nextRoll = () => {
      seed = (seed + 0x6D2B79F5) >>> 0;
      let value = seed;
      value = Math.imul(value ^ (value >>> 15), value | 1);
      value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
      return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
    Math.random = () => nextRoll();
    state.mode = 'classic';
    state.respect = 0;
    const days = 120;
    const summary = { days: 0, rumorCount: 0, trueCount: 0, falseCount: 0, oneRumorDays: 0, twoRumorDays: 0, problems: [] };
    for (let day = 0; day < days; day += 1) {
      generatePrices();
      const today = state.rumors;
      summary.days += 1;
      if (today.length === 1) summary.oneRumorDays += 1;
      else if (today.length === 2) summary.twoRumorDays += 1;
      else summary.problems.push(`day ${day}: ${today.length} rumors`);
      if (today.length === 2 && today[0].drugId === today[1].drugId) {
        summary.problems.push(`day ${day}: duplicate drug ${today[0].drugId}`);
      }
      for (const rumor of today) {
        summary.rumorCount += 1;
        const drug = DRUG_DATA.find(item => item.id === rumor.drugId);
        if (!drug) summary.problems.push(`day ${day}: bad drug ${rumor.drugId}`);
        if (!LOCATION_NAMES.includes(rumor.city)) summary.problems.push(`day ${day}: bad city ${rumor.city}`);
        if (!isDrugAvailableInLocation(rumor.drugId, rumor.city)) {
          summary.problems.push(`day ${day}: ${rumor.city} does not sell ${rumor.drugId}`);
        }
        if (!['cheap', 'high'].includes(rumor.kind)) summary.problems.push(`day ${day}: bad kind ${rumor.kind}`);
        if (!drug || !LOCATION_NAMES.includes(rumor.city)) continue;
        // Check the claim against the market without using isRumorTrue.
        const prices = LOCATION_NAMES
          .filter(loc => isDrugAvailableInLocation(rumor.drugId, loc))
          .map(loc => state.locationPrices[loc][rumor.drugId]);
        const cityPrice = state.locationPrices[rumor.city][rumor.drugId];
        const claimIsTrue = rumor.kind === 'cheap'
          ? cityPrice === Math.min(...prices)
          : cityPrice === Math.max(...prices);
        if (claimIsTrue !== isRumorTrue(rumor)) {
          summary.problems.push(`day ${day}: truth mismatch ${JSON.stringify(rumor)}`);
        }
        if (claimIsTrue) summary.trueCount += 1;
        else summary.falseCount += 1;
      }
    }
    Math.random = original;
    return summary;
  });

  expect(report.problems).toEqual([]);
  expect(report.days).toBe(120);
  expect(report.oneRumorDays).toBeGreaterThan(20);
  expect(report.twoRumorDays).toBeGreaterThan(20);
  expect(report.rumorCount).toBe(report.trueCount + report.falseCount);
  expect(report.falseCount).toBeGreaterThan(5);
  expect(report.trueCount).toBeGreaterThan(report.falseCount);
  const trueRate = report.trueCount / report.rumorCount;
  expect(trueRate).toBeGreaterThan(0.55);
  expect(trueRate).toBeLessThan(0.9);
});

test('a true cheap rumor names the real lowest-price city, and an event day still shows rumors', async ({ page }) => {
  // Roll 0 always picks the first event (cheap acid in Gainesville) and two
  // true cheap rumors: cocaine at its lowest price city, Savannah, and then
  // heroin at its lowest price city, Key Largo.
  await openGame(page, 0);

  const info = await page.evaluate(() => {
    const drug = DRUG_DATA.find(item => item.id === 'cocaine');
    const prices = Object.fromEntries(
      LOCATION_NAMES
        .filter(loc => isDrugAvailableInLocation(drug.id, loc))
        .map(loc => [loc, state.locationPrices[loc][drug.id]])
    );
    const lowest = Math.min(...Object.values(prices));
    return {
      event: state.currentEvent ? state.currentEvent.msg : null,
      rumors: state.rumors.map(rumor => ({ ...rumor })),
      texts: state.rumors.map(getRumorText),
      truth: state.rumors.map(isRumorTrue),
      lowestCities: Object.keys(prices).filter(loc => prices[loc] === lowest).sort(),
      lowest,
    };
  });
  expect(info.event).toBe('CHEAP ACID IN GAINESVILLE!');
  expect(info.rumors).toEqual([
    { drugId: 'cocaine', city: 'SAVANNAH', kind: 'cheap' },
    { drugId: 'heroin', city: 'KEY LARGO', kind: 'cheap' }
  ]);
  expect(info.texts).toEqual([
    'Word is COCAINE is cheap in SAVANNAH.',
    'Word is HEROIN is cheap in KEY LARGO.'
  ]);
  expect(info.truth).toEqual([true, true]);
  expect(info.lowestCities).toContain('SAVANNAH');

  await expect(page.locator('#ticker-text')).toContainText('[EVENT] CHEAP ACID IN GAINESVILLE!');
  await expect(page.locator('#ticker-text [data-rumor-block]')).toBeVisible();
  const expectedLines = ['• Word is COCAINE is cheap in SAVANNAH.', '• Word is HEROIN is cheap in KEY LARGO.'];
  expect(await getTickerRumorLines(page)).toEqual(expectedLines);

  await page.getByRole('button', { name: 'Compare Prices' }).click();
  await expect(page.locator('#price-compare-modal')).toBeVisible();
  const radar = page.locator('#price-compare-rumors');
  await expect(radar).toBeVisible();
  await expect(radar).toContainText("Today's rumors — may be wrong (Day 1)");
  expect(await radar.locator('[data-rumor]').allTextContents()).toEqual(expectedLines);
});

test('the Price Radar shows the day rumors, How to Play explains them, and old saves stay valid', async ({ page }) => {
  await openGame(page, 0.4);
  const day1 = await page.evaluate(() => ({
    rumors: state.rumors.map(rumor => ({ ...rumor })),
    texts: state.rumors.map(getRumorText),
  }));
  expect(day1.rumors).toHaveLength(2);

  await page.getByRole('button', { name: 'Compare Prices' }).click();
  await expect(page.locator('#price-compare-modal')).toBeVisible();
  const radar = page.locator('#price-compare-rumors');
  await expect(radar).toBeVisible();
  await expect(radar).toContainText("Today's rumors — may be wrong (Day 1)");
  expect(await radar.locator('[data-rumor]').allTextContents()).toEqual(day1.texts.map(text => `• ${text}`));
  await expect(radar).toContainText('Check the city prices below before you travel.');
  await page.locator('#price-compare-modal [aria-label="Close Price Comparison"]').click();
  await expect(page.locator('#price-compare-modal')).toBeHidden();

  await page.locator('button[aria-label="How to Play"]').click();
  await expect(page.locator('#howto-modal')).toBeVisible();
  const help = page.locator('#howto-rumors-text');
  await expect(help).toBeVisible();
  await expect(help).toContainText('The news ticker carries one or two rumors each day, like "Word is WEED is cheap in ATLANTA."');
  await expect(help).toContainText('Most rumors are true, but some are wrong.');
  await expect(help).toContainText('A cheap rumor is true when that city has the lowest price for the drug that day.');
  await expect(help).toContainText('A pays well rumor is true when that city has the highest price that day.');
  await expect(help).toContainText('Check the PRICE RADAR before you spend a day on a trip.');
  await expect(help).toContainText('Rumors never name faction drugs.');
  await page.locator('#howto-start-btn').click();
  await expect(page.locator('#howto-modal')).toBeHidden();

  const checks = await page.evaluate(() => {
    const base = JSON.parse(localStorage.getItem('drugWarsSave'));
    const withRumors = rumors => JSON.stringify({ ...base, rumors });
    const valid = { drugId: 'weed', city: 'MIAMI', kind: 'cheap' };
    const backup = save => encodeBackupCode({
      app: BACKUP_APP,
      version: BACKUP_VERSION,
      exportedAt: new Date(0).toISOString(),
      save,
      history: null,
      career: null,
    });
    const badSave = { ...base, rumors: [{ drugId: 'nope', city: 'MIAMI', kind: 'cheap' }] };
    const parsedValid = parseSavedGame(withRumors([valid]));
    const newDrugValid = parseSavedGame(withRumors([{ drugId: 'crystal-meth', city: 'MIAMI', kind: 'cheap' }]));
    return {
      storedVersion: base.version,
      storedRumors: base.rumors,
      valid: parsedValid ? parsedValid.rumors : null,
      badDrug: parseSavedGame(withRumors([{ drugId: 'nope', city: 'MIAMI', kind: 'cheap' }])),
      factionDrug: parseSavedGame(withRumors([{ drugId: 'flake', city: 'MIAMI', kind: 'cheap' }])),
      badKind: parseSavedGame(withRumors([{ drugId: 'weed', city: 'MIAMI', kind: 'best' }])),
      newDrugRumor: newDrugValid ? newDrugValid.rumors : null,
      unknownCity: parseSavedGame(withRumors([{ drugId: 'weed', city: 'NOPE', kind: 'cheap' }])),
      notArray: parseSavedGame(withRumors('weed')),
      tooMany: parseSavedGame(withRumors([
        valid,
        { drugId: 'heroin', city: 'MIAMI', kind: 'high' },
        { drugId: 'ludes', city: 'MIAMI', kind: 'cheap' }
      ])),
      backupRejectsBadRumors: decodeBackupCode(backup(badSave)),
      backupAcceptsGoodRumors: Boolean(decodeBackupCode(backup({ ...base, rumors: [valid] }))),
    };
  });
  expect(checks.storedVersion).toBe(3);
  expect(checks.storedRumors).toEqual(day1.rumors);
  expect(checks.valid).toEqual([VALID_RUMOR]);
  expect(checks.badDrug).toBeNull();
  expect(checks.factionDrug).toBeNull();
  expect(checks.badKind).toBeNull();
  expect(checks.newDrugRumor).toEqual([{ drugId: 'crystal-meth', city: 'MIAMI', kind: 'cheap' }]);
  expect(checks.unknownCity).toBeNull();
  expect(checks.notArray).toBeNull();
  expect(checks.tooMany).toBeNull();
  expect(checks.backupRejectsBadRumors).toBeNull();
  expect(checks.backupAcceptsGoodRumors).toBe(true);

  // An older v3 save with no rumors loads without rumors until the next day.
  await page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem('drugWarsSave'));
    delete saved.rumors;
    localStorage.setItem('drugWarsSave', JSON.stringify(saved));
  });
  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
  await expect(page.locator('#ticker-text')).toContainText('Run restored — Day 1 of 30 in MIAMI');
  await expect(page.locator('#ticker-text [data-rumor-block]')).toHaveCount(0);
  expect(await page.evaluate(() => state.rumors)).toEqual([]);
  await page.getByRole('button', { name: 'Compare Prices' }).click();
  await expect(page.locator('#price-compare-modal')).toBeVisible();
  await expect(page.locator('#price-compare-rumors')).toBeHidden();
  await page.locator('#price-compare-modal [aria-label="Close Price Comparison"]').click();

  await travelTo(page, 'FT. LAUDERDALE');
  await expect(page.locator('#day-text')).toHaveText('DAY 2 / 30');
  await expect(page.locator('#ticker-text [data-rumor-block]')).toBeVisible();
  const day2 = await page.evaluate(() => ({ count: state.rumors.length, saved: JSON.parse(localStorage.getItem('drugWarsSave')).rumors }));
  expect(day2.count).toBeGreaterThanOrEqual(1);
  expect(day2.saved).toHaveLength(day2.count);
});
