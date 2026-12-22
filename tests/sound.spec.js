const { test, expect } = require('@playwright/test');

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
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
});

test.afterEach(async ({ page }) => {
  expect(page._dialogs, 'unexpected browser dialog').toEqual([]);
  expect(page._errors, 'browser errors').toEqual([]);
});

async function readSoundState(page) {
  return page.evaluate(() => ({
    muted: gameSoundMuted,
    last: lastGameSound,
    count: gameSoundCount,
    stored: localStorage.getItem('drugWarsSoundMuted'),
    label: document.getElementById('sound-btn').getAttribute('aria-label'),
    icon: document.getElementById('sound-btn-icon').getAttribute('href'),
  }));
}

async function setRandom(page, value) {
  await page.evaluate(roll => { Math.random = () => roll; }, value);
}

async function travelTo(page, destination, raidRoll = 0.99) {
  await page.evaluate(({ raid }) => {
    let remaining = LOCATIONS.length * DRUG_DATA.length + 1;
    Math.random = () => (remaining-- > 0 ? 0.5 : raid);
  }, { raid: raidRoll });
  await page.locator('#nav-travel').click();
  await expect(page.locator('#travel-modal')).toBeVisible();
  await page.locator('#travel-list > div').filter({ hasText: destination }).getByRole('button', { name: 'TRAVEL', exact: true }).click();
  await expect(page.locator('#travel-modal')).toBeHidden();
}

async function trade(page, drugName, mode, qty = 1) {
  const card = page.locator('#market-list > div').filter({ hasText: drugName });
  await card.getByRole('button', { name: mode, exact: true }).click();
  await expect(page.locator('#trade-modal')).toBeVisible();
  await page.locator('#trade-qty').fill(String(qty));
  await expect(page.locator('#modal-action-btn')).toBeEnabled();
  await page.locator('#modal-action-btn').click();
  await expect(page.locator('#trade-modal')).toBeHidden();
}

async function expectSound(page, last, count) {
  expect(await readSoundState(page)).toMatchObject({ last, count });
}

test('game actions play sounds and the mute button stops them until unmuted', async ({ page }) => {
  expect(await readSoundState(page)).toMatchObject({
    muted: false, last: null, count: 0, stored: null, label: 'Mute sound', icon: '#i-volume-2',
  });

  await page.locator('#nav-market').click();
  await expect(page.locator('#street-market-modal')).toBeVisible();
  await expect.poll(() => page.evaluate(() => introKeyAudio && introKeyAudio.state), { timeout: 2000 }).toBe('running');

  await trade(page, 'WEED', 'BUY', 1);
  await expectSound(page, 'buy', 1);
  await trade(page, 'WEED', 'SELL', 1);
  await expectSound(page, 'sell', 2);
  await page.locator('#street-market-modal [aria-label="Close Street Market"]').click();
  await expect(page.locator('#street-market-modal')).toBeHidden();

  await travelTo(page, 'FT. LAUDERDALE');
  await expectSound(page, 'travel', 3);

  // A police raid on arrival uses the travel sound; getting caught plays the hurt sound.
  // Carry a drug so the arrival raid check runs.
  await page.evaluate(() => { state.inventory.weed = 1; state.costBasis.weed = 0; updateUI(); });
  await travelTo(page, 'WEST PALM BEACH', 0);
  await expect(page.locator('#police-modal')).toBeVisible();
  await expectSound(page, 'travel', 4);
  await setRandom(page, 0.999);
  await page.locator('#police-modal button').filter({ hasText: 'TRY TO RUN' }).click();
  await expect(page.locator('#police-modal')).toBeHidden();
  await expectSound(page, 'hurt', 5);

  // The message banner sits over the header, so dismiss it before using the sound button.
  await page.locator('#game-message-close').click();
  await page.locator('#sound-btn').click();
  expect(await readSoundState(page)).toMatchObject({
    muted: true, last: 'hurt', count: 5, stored: '1', label: 'Unmute sound', icon: '#i-volume-x',
  });

  await travelTo(page, 'KEY LARGO');
  await expectSound(page, 'hurt', 5);

  await page.locator('#sound-btn').click();
  expect(await readSoundState(page)).toMatchObject({
    muted: false, last: 'toggle', count: 6, stored: '0', label: 'Mute sound', icon: '#i-volume-2',
  });

  await travelTo(page, 'PALM BAY');
  await expectSound(page, 'travel', 7);
});

test('a saved mute setting stays on after reload and keeps splash and actions quiet', async ({ page }) => {
  await page.locator('#sound-btn').click();
  expect(await readSoundState(page)).toMatchObject({ muted: true, stored: '1' });

  await page.reload();
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
  expect(await readSoundState(page)).toMatchObject({
    muted: true, last: null, count: 0, stored: '1', label: 'Unmute sound', icon: '#i-volume-x',
  });

  const splash = await page.evaluate(() => {
    startSplashMusic();
    const music = document.getElementById('splash-music');
    return { paused: music.paused, state: bootMusicState, wanted: bootMusicWanted };
  });
  expect(splash).toEqual({ paused: true, state: 'off', wanted: false });

  await travelTo(page, 'FT. LAUDERDALE');
  await expectSound(page, null, 0);

  await page.locator('#sound-btn').click();
  expect(await readSoundState(page)).toMatchObject({
    muted: false, last: 'toggle', count: 1, stored: '0', label: 'Mute sound', icon: '#i-volume-2',
  });

  await travelTo(page, 'KEY LARGO');
  await expectSound(page, 'travel', 2);
});
