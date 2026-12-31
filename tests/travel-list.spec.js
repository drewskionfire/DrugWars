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

test('travel list groups city cards under state headings and state jump buttons', async ({ page }) => {
  await page.locator('#nav-travel').click();
  await expect(page.locator('#travel-modal')).toBeVisible();

  await expect(page.locator('#travel-state-tabs button')).toHaveText(['FLORIDA', 'GEORGIA', 'TEXAS', 'ALABAMA', 'UTAH']);
  await expect(page.locator('#travel-state-tabs button[aria-current="true"]')).toHaveText(['FLORIDA']);
  await expect(page.locator('#travel-list > div')).toHaveCount(30);

  const groups = await page.evaluate(() => {
    const result = [];
    for (const child of document.getElementById('travel-list').children) {
      if (child.tagName === 'H4') {
        result.push({ state: child.dataset.state, heading: child.innerText.replace(/\s+/g, ' ').trim(), cities: [] });
      } else if (child.tagName === 'DIV') {
        result[result.length - 1].cities.push(child.querySelector('span.font-bold.text-sm').textContent);
      }
    }
    return result;
  });

  expect(groups).toEqual([
    {
      state: 'FL',
      heading: 'FLORIDA 10 CITIES',
      cities: ['MIAMI', 'FT. LAUDERDALE', 'WEST PALM BEACH', 'KEY LARGO', 'PALM BAY', 'LAKE CITY', 'TALLAHASSEE', 'JACKSONVILLE', 'GAINESVILLE', 'PANAMA CITY'],
    },
    { state: 'GA', heading: 'GEORGIA 2 CITIES', cities: ['ATLANTA', 'SAVANNAH'] },
    { state: 'TX', heading: 'TEXAS 3 CITIES', cities: ['DALLAS', 'HOUSTON', 'AUSTIN'] },
    {
      state: 'AL',
      heading: 'ALABAMA 10 CITIES',
      cities: ['HUNTSVILLE', 'MOBILE', 'BIRMINGHAM', 'MONTGOMERY', 'ANNISTON', 'SELMA', 'TALLADEGA', 'TUSKEGEE', 'FAIRFIELD', 'BESSEMER'],
    },
    {
      state: 'UT',
      heading: 'UTAH 5 CITIES',
      cities: ['SALT LAKE CITY', 'OGDEN', 'MURRAY', 'LOGAN', 'WEST VALLEY CITY'],
    },
  ]);
});

test('tapping the TEXAS jump button brings Dallas into view on a phone and starts travel', async ({ page }) => {
  await page.locator('#nav-travel').click();
  await expect(page.locator('#travel-modal')).toBeVisible();

  const list = page.locator('#travel-list');
  const texasHeading = page.locator('#travel-state-TX');
  const dallasRow = page.locator('#travel-list > div').filter({ hasText: 'DALLAS' });
  expect(await list.evaluate(el => el.scrollTop)).toBe(0);
  await expect(dallasRow).not.toBeInViewport();

  await page.locator('#travel-state-tabs').getByRole('button', { name: 'TEXAS', exact: true }).click();
  await expect.poll(() => list.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
  await expect(texasHeading).toBeInViewport();
  await expect(dallasRow).toBeInViewport();
  await expect(page.locator('#travel-state-tabs button[aria-current="true"]')).toHaveText(['TEXAS']);

  await dallasRow.getByRole('button', { name: 'TRAVEL', exact: true }).click();
  const postcard = page.locator('#travel-postcard-modal');
  await expect(postcard).toBeVisible();
  await expect(page.locator('#travel-postcard-frame .tl-label')).toHaveText('EN ROUTE TO TEXAS...');
  await postcard.locator('.tl-done-btn').click();
  await expect(postcard).toBeHidden();
  await expect(page.locator('#current-location')).toHaveText('DALLAS');
  await expect(page.locator('#day-text')).toHaveText('DAY 2 / 30');
});
