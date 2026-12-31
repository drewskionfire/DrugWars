const { test, expect } = require('@playwright/test');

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

async function pickDestination(page, destination) {
  await page.locator('#nav-travel').click();
  await expect(page.locator('#travel-modal')).toBeVisible();
  await page.locator('#travel-list > div')
    .filter({ hasText: destination })
    .getByRole('button', { name: 'TRAVEL', exact: true })
    .click();
  await expect(page.locator('#travel-modal')).toBeHidden();
}

async function readTravel(page) {
  return page.evaluate(() => ({
    day: state.day,
    location: state.location,
    cash: state.cash,
    health: state.health,
  }));
}

test('cross-state travel shows the Georgia postcard and holds travel until Done', async ({ page }) => {
  await page.evaluate(() => {
    window.__travelComplete = [];
    window.addEventListener('travel:complete', event => window.__travelComplete.push(event.detail));
  });
  await pickDestination(page, 'ATLANTA');

  const postcard = page.locator('#travel-postcard-modal');
  await expect(postcard).toBeVisible();
  const frame = page.locator('#travel-postcard-frame');

  // The loader starts at 0% with EN ROUTE TO GEORGIA... and Done is not shown yet.
  const start = await page.evaluate(() => ({
    label: document.querySelector('#travel-postcard-frame .tl-label').textContent,
    pct: Number(document.querySelector('#travel-postcard-frame .tl-loader-shell').getAttribute('aria-valuenow')),
    doneDisplay: getComputedStyle(document.querySelector('#travel-postcard-frame .tl-done-btn')).display,
    day: state.day,
    location: state.location,
    events: window.__travelComplete.length,
  }));
  expect(start.label).toBe('EN ROUTE TO GEORGIA...');
  expect(start.pct).toBeLessThan(100);
  expect(start.doneDisplay).toBe('none');
  expect({ day: start.day, location: start.location, events: start.events }).toEqual({ day: 1, location: 'MIAMI', events: 0 });

  // The Georgia postcard image loads inside the postcard frame.
  await expect.poll(() => page.evaluate(() => {
    const img = document.getElementById('travel-postcard-img');
    return img.complete && img.naturalWidth > 0 && !img.classList.contains('hidden');
  })).toBe(true);
  await expect(page.locator('#travel-postcard-img')).toHaveAttribute('alt', 'Greetings from GEORGIA postcard');

  // The bar fills, holds full for a second, then Done replaces it.
  await expect(frame.locator('.tl-done-btn')).toBeVisible({ timeout: 5000 });
  await expect(frame.locator('.tl-label')).toHaveText('ARRIVING...');
  await expect(frame.locator('.tl-loader-fill')).toHaveClass(/is-full/);

  // Travel still has not run: still day 1 in Miami, and no travel:complete event yet.
  expect(await readTravel(page)).toEqual({ day: 1, location: 'MIAMI', cash: 2000, health: 100 });
  expect(await page.evaluate(() => window.__travelComplete)).toEqual([]);

  await frame.locator('.tl-done-btn').click();
  await expect(postcard).toBeHidden();
  await expect.poll(() => page.evaluate(() => document.querySelectorAll('#travel-postcard-frame .tl-action-anchor').length)).toBe(0);
  await expect(page.locator('#current-location')).toHaveText('ATLANTA');
  await expect(page.locator('#day-text')).toHaveText('DAY 2 / 30');
  expect(await readTravel(page)).toEqual({ day: 2, location: 'ATLANTA', cash: 2000, health: 100 });
  const events = await page.evaluate(() => window.__travelComplete);
  expect(events).toHaveLength(1);
  expect(events[0]).toMatchObject({ destination: 'GEORGIA', triggerEncounters: true });
  expect(typeof events[0].timestamp).toBe('number');
});

test('cross-state travel to Florida shows the Florida postcard image', async ({ page }) => {
  // Go to Georgia first, then return to Florida so travel crosses a state line.
  await pickDestination(page, 'ATLANTA');
  await page.locator('#travel-postcard-modal .tl-done-btn').click();
  await expect(page.locator('#travel-postcard-modal')).toBeHidden();
  await expect(page.locator('#current-location')).toHaveText('ATLANTA');

  await pickDestination(page, 'MIAMI');
  const postcard = page.locator('#travel-postcard-modal');
  await expect(postcard).toBeVisible();
  await expect.poll(() => page.evaluate(() => {
    const img = document.getElementById('travel-postcard-img');
    return img.complete && img.naturalWidth === 1248 && img.naturalHeight === 832 && !img.classList.contains('hidden');
  })).toBe(true);
  await expect(page.locator('#travel-postcard-img')).toHaveAttribute('src', './assets/media/florida-postcard.jpg');
  await expect(page.locator('#travel-postcard-img')).toHaveAttribute('alt', 'Greetings from FLORIDA postcard');
  await expect(page.locator('#travel-postcard-fallback')).toBeHidden();

  await postcard.locator('.tl-done-btn').click();
  await expect(postcard).toBeHidden();
  await expect(page.locator('#current-location')).toHaveText('MIAMI');
});

test('cross-state travel to Alabama shows the Alabama postcard image', async ({ page }) => {
  await pickDestination(page, 'HUNTSVILLE');

  const postcard = page.locator('#travel-postcard-modal');
  await expect(postcard).toBeVisible();
  await expect(page.locator('#travel-postcard-frame .tl-label')).toHaveText('EN ROUTE TO ALABAMA...');
  await expect.poll(() => page.evaluate(() => {
    const img = document.getElementById('travel-postcard-img');
    return img.complete && img.naturalWidth === 1248 && img.naturalHeight === 832 && !img.classList.contains('hidden');
  })).toBe(true);
  await expect(page.locator('#travel-postcard-img')).toHaveAttribute('src', './assets/media/alabama-postcard.jpg');
  await expect(page.locator('#travel-postcard-img')).toHaveAttribute('alt', 'Greetings from ALABAMA postcard');
  await expect(page.locator('#travel-postcard-fallback')).toBeHidden();

  await postcard.locator('.tl-done-btn').click();
  await expect(postcard).toBeHidden();
  await expect(page.locator('#current-location')).toHaveText('HUNTSVILLE');
  await expect(page.locator('#day-text')).toHaveText('DAY 2 / 30');
});

test('cross-state travel to Texas shows the Texas postcard image', async ({ page }) => {
  await pickDestination(page, 'DALLAS');

  const postcard = page.locator('#travel-postcard-modal');
  await expect(postcard).toBeVisible();
  await expect(page.locator('#travel-postcard-frame .tl-label')).toHaveText('EN ROUTE TO TEXAS...');
  await expect.poll(() => page.evaluate(() => {
    const img = document.getElementById('travel-postcard-img');
    return img.complete && img.naturalWidth === 1248 && img.naturalHeight === 832 && !img.classList.contains('hidden');
  })).toBe(true);
  await expect(page.locator('#travel-postcard-img')).toHaveAttribute('src', './assets/media/texas-postcard.jpg');
  await expect(page.locator('#travel-postcard-img')).toHaveAttribute('alt', 'Greetings from TEXAS postcard');
  await expect(page.locator('#travel-postcard-fallback')).toBeHidden();

  await postcard.locator('.tl-done-btn').click();
  await expect(postcard).toBeHidden();
  await expect(page.locator('#current-location')).toHaveText('DALLAS');
  await expect(page.locator('#day-text')).toHaveText('DAY 2 / 30');
});

test('cross-state travel to Utah shows the Utah postcard image', async ({ page }) => {
  await pickDestination(page, 'SALT LAKE CITY');

  const postcard = page.locator('#travel-postcard-modal');
  await expect(postcard).toBeVisible();
  await expect(page.locator('#travel-postcard-frame .tl-label')).toHaveText('EN ROUTE TO UTAH...');
  await expect.poll(() => page.evaluate(() => {
    const img = document.getElementById('travel-postcard-img');
    return img.complete && img.naturalWidth === 1248 && img.naturalHeight === 832 && !img.classList.contains('hidden');
  })).toBe(true);
  await expect(page.locator('#travel-postcard-img')).toHaveAttribute('src', './assets/media/utah-postcard.jpg');
  await expect(page.locator('#travel-postcard-img')).toHaveAttribute('alt', 'Greetings from UTAH postcard');
  await expect(page.locator('#travel-postcard-fallback')).toBeHidden();

  await postcard.locator('.tl-done-btn').click();
  await expect(postcard).toBeHidden();
  await expect(page.locator('#current-location')).toHaveText('SALT LAKE CITY');
  await expect(page.locator('#day-text')).toHaveText('DAY 2 / 30');
});

test('travel inside the same state does not show a postcard', async ({ page }) => {
  await pickDestination(page, 'FT. LAUDERDALE');
  await expect(page.locator('#travel-postcard-modal')).toBeHidden();
  expect(await readTravel(page)).toEqual({ day: 2, location: 'FT. LAUDERDALE', cash: 2000, health: 100 });
});

test('cross-state travel with drugs shows the postcard after the shipping check', async ({ page }) => {
  await page.evaluate(() => {
    state.inventory.cocaine = 5;
    state.costBasis.cocaine = 1000;
    updateUI();
  });
  await pickDestination(page, 'ATLANTA');
  await expect(page.locator('#transit-modal')).toBeVisible();
  await expect(page.locator('#travel-postcard-modal')).toBeHidden();
  expect(await readTravel(page)).toEqual({ day: 1, location: 'MIAMI', cash: 2000, health: 100 });

  await page.getByRole('button', { name: 'STEALTH DELIVERY', exact: true }).click();
  await expect(page.locator('#transit-modal')).toBeHidden();
  const postcard = page.locator('#travel-postcard-modal');
  await expect(postcard).toBeVisible();
  expect(await readTravel(page)).toEqual({ day: 1, location: 'MIAMI', cash: 1400, health: 100 });

  await postcard.locator('.tl-done-btn').click();
  await expect(postcard).toBeHidden();
  expect(await page.evaluate(() => ({ day: state.day, location: state.location, cocaine: state.inventory.cocaine, cash: state.cash })))
    .toEqual({ day: 2, location: 'ATLANTA', cocaine: 5, cash: 1400 });
});

test('a state postcard the player has seen before shows Skip and travel completes without Done', async ({ page }) => {
  await page.evaluate(() => {
    window.__travelComplete = [];
    window.addEventListener('travel:complete', event => window.__travelComplete.push(event.detail));
  });

  // First Georgia trip: full loader, no Skip button.
  await pickDestination(page, 'ATLANTA');
  const postcard = page.locator('#travel-postcard-modal');
  const frame = page.locator('#travel-postcard-frame');
  await expect(postcard).toBeVisible();
  await expect(frame.locator('.tl-skip-btn')).toBeHidden();
  await expect(frame.locator('.tl-done-btn')).toBeHidden();
  await frame.locator('.tl-done-btn').click({ timeout: 5000 });
  await expect(postcard).toBeHidden();
  await expect(page.locator('#current-location')).toHaveText('ATLANTA');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('drugWarsSeenPostcards')))).toEqual(['GA']);

  // Florida first visit uses the full loader and records Florida as seen.
  await pickDestination(page, 'MIAMI');
  await expect(postcard).toBeVisible();
  await frame.locator('.tl-done-btn').click({ timeout: 5000 });
  await expect(postcard).toBeHidden();
  await expect(page.locator('#current-location')).toHaveText('MIAMI');

  // Back to Georgia: Skip is shown at once and finishes travel.
  await pickDestination(page, 'ATLANTA');
  await expect(postcard).toBeVisible();
  await expect(frame.locator('.tl-skip-btn')).toBeVisible();
  await frame.locator('.tl-skip-btn').click();
  await expect(postcard).toBeHidden();
  await expect(page.locator('#current-location')).toHaveText('ATLANTA');
  await expect(page.locator('#day-text')).toHaveText('DAY 4 / 30');
  const events = await page.evaluate(() => window.__travelComplete);
  expect(events).toHaveLength(3);
  expect(events[2]).toMatchObject({ destination: 'GEORGIA', triggerEncounters: true });
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('drugWarsSeenPostcards')))).toEqual(['GA', 'FL']);
});

test('a repeat state postcard uses a shorter loader that finishes before the first-view loader', async ({ page }) => {
  await page.evaluate(() => localStorage.setItem('drugWarsSeenPostcards', JSON.stringify(['GA'])));
  const startedAt = Date.now();
  await pickDestination(page, 'ATLANTA');
  const postcard = page.locator('#travel-postcard-modal');
  const frame = page.locator('#travel-postcard-frame');
  await expect(postcard).toBeVisible();
  await expect(frame.locator('.tl-skip-btn')).toBeVisible();
  await expect(frame.locator('.tl-done-btn')).toBeVisible({ timeout: 1500 });
  expect(Date.now() - startedAt).toBeLessThan(2500);
  await expect(frame.locator('.tl-label')).toHaveText('ARRIVING...');
  await expect(frame.locator('.tl-loader-fill')).toHaveClass(/is-full/);
  await expect(frame.locator('.tl-skip-btn')).toBeHidden();
  await frame.locator('.tl-done-btn').click();
  await expect(postcard).toBeHidden();
  await expect(page.locator('#current-location')).toHaveText('ATLANTA');
});

test('the reduced motion option shows the postcard Done button at once', async ({ page }) => {
  await page.locator('#help-btn').click();
  const howto = page.locator('#howto-modal');
  await expect(howto).toBeVisible();
  await page.locator('#reduce-motion-toggle').click();
  await expect(page.locator('#reduce-motion-toggle')).toHaveText('REDUCED MOTION: ON');
  await page.locator('#howto-start-btn').click();
  await expect(howto).toBeHidden();

  await pickDestination(page, 'ATLANTA');
  const postcard = page.locator('#travel-postcard-modal');
  const frame = page.locator('#travel-postcard-frame');
  await expect(postcard).toBeVisible();
  await expect(frame.locator('.tl-done-btn')).toBeVisible({ timeout: 300 });
  await expect(frame.locator('.tl-loader-shell')).toBeHidden();
  await expect(frame.locator('.tl-skip-btn')).toBeHidden();
  await frame.locator('.tl-done-btn').click();
  await expect(postcard).toBeHidden();
  await expect(page.locator('#current-location')).toHaveText('ATLANTA');
  await expect(page.locator('#day-text')).toHaveText('DAY 2 / 30');
});

test('the system reduced-motion setting also shows the postcard Done button at once', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await pickDestination(page, 'ATLANTA');
  const postcard = page.locator('#travel-postcard-modal');
  const frame = page.locator('#travel-postcard-frame');
  await expect(postcard).toBeVisible();
  await expect(frame.locator('.tl-done-btn')).toBeVisible({ timeout: 300 });
  await expect(frame.locator('.tl-loader-shell')).toBeHidden();
  await frame.locator('.tl-done-btn').click();
  await expect(postcard).toBeHidden();
  await expect(page.locator('#current-location')).toHaveText('ATLANTA');
});
