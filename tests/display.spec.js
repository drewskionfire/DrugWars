const { test, expect } = require('@playwright/test');

const SAVE_KEY = 'drugWarsSave';
const LARGE_TEXT_KEY = 'drugWarsLargeText';
const REDUCED_MOTION_KEY = 'drugWarsReducedMotion';
const GUIDE_FOLDED_KEY = 'drugWarsGuideFolded';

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

async function openPage(page, { howToSeen = false } = {}) {
  await page.addInitScript(({ seen }) => {
    Math.random = () => 0.5;
    try {
      sessionStorage.setItem('drugWarsBootSkipped', '1');
      if (seen) localStorage.setItem('drugWarsHowToSeen', '1');
    } catch {}
  }, { seen: howToSeen });
  await page.goto('/');
  await expect(page.locator('#boot-screen')).toBeHidden();
}

function getFontSizes(page) {
  return page.evaluate(() => {
    const size = selector => {
      const el = document.querySelector(selector);
      return el ? getComputedStyle(el).fontSize : null;
    };
    return {
      small9: size('#stat-mode'),
      small10: size('#guide-title'),
      small11: size('#game-message-text'),
      xs: size('#day-text'),
      sm: size('#current-location'),
    };
  });
}

test('larger text option makes small labels bigger, saves the choice, and can be turned off', async ({ page }) => {
  await openPage(page);
  const modal = page.locator('#howto-modal');
  const toggle = page.locator('#text-size-toggle');
  await expect(modal).toBeVisible();
  await expect(toggle).toHaveText('LARGE TEXT: OFF');
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('#reduce-motion-toggle')).toHaveText('REDUCED MOTION: OFF');
  await expect(page.locator('#howto-display-text')).toContainText('Tap LARGE TEXT or REDUCED MOTION at the top of this panel to make the small labels bigger or cut screen motion.');
  await expect(page.locator('#howto-display-text')).toContainText('tap the arrow on FIRST RUN GOALS to fold the goal list, and tap it again to show the list.');
  await expect(page.locator('#howto-display-text')).toContainText('All three settings stay on this device.');
  expect(await page.evaluate(() => document.documentElement.classList.contains('large-text'))).toBe(false);
  await page.locator('#howto-start-btn').click();
  await expect(modal).toBeHidden();

  expect(await getFontSizes(page)).toEqual({ small9: '9px', small10: '10px', small11: '11px', xs: '12px', sm: '14px' });

  await page.locator('#help-btn').click();
  await expect(modal).toBeVisible();
  await toggle.click();
  await expect(toggle).toHaveText('LARGE TEXT: ON');
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(key => localStorage.getItem(key), LARGE_TEXT_KEY)).toBe('1');
  expect(await page.evaluate(() => document.documentElement.classList.contains('large-text'))).toBe(true);
  expect(await page.evaluate(() => document.getElementById('text-size-note').textContent)).toBe('Large text is on.');
  await page.locator('#howto-start-btn').click();
  await expect(modal).toBeHidden();
  expect(await getFontSizes(page)).toEqual({ small9: '11px', small10: '12px', small11: '13px', xs: '13px', sm: '15px' });

  // The run and the text size survive a reload.
  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
  expect(await page.evaluate(() => document.documentElement.classList.contains('large-text'))).toBe(true);
  expect(await getFontSizes(page)).toEqual({ small9: '11px', small10: '12px', small11: '13px', xs: '13px', sm: '15px' });

  // The toggle starts on in How to Play and turns large text off again.
  await page.locator('#help-btn').click();
  await expect(modal).toBeVisible();
  await expect(toggle).toHaveText('LARGE TEXT: ON');
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await toggle.click();
  await expect(toggle).toHaveText('LARGE TEXT: OFF');
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  expect(await page.evaluate(key => localStorage.getItem(key), LARGE_TEXT_KEY)).toBe('0');
  expect(await page.evaluate(() => document.documentElement.classList.contains('large-text'))).toBe(false);
  expect(await page.evaluate(() => document.getElementById('text-size-note').textContent)).toBe('Make small labels easier to read.');
  await page.locator('#howto-start-btn').click();
  await expect(modal).toBeHidden();
  expect(await getFontSizes(page)).toEqual({ small9: '9px', small10: '10px', small11: '11px', xs: '12px', sm: '14px' });
});

test('first-run goals fold and open, keep progress, and remember the folded state', async ({ page }) => {
  await openPage(page);
  await page.locator('#howto-start-btn').click();
  await expect(page.locator('#howto-modal')).toBeHidden();

  const guide = page.locator('#first-run-guide');
  const body = page.locator('#guide-body');
  const toggle = page.locator('#guide-toggle-btn');
  await expect(guide).toBeVisible();
  await expect(body).toBeVisible();
  await expect(page.locator('#guide-goal-list [data-guide-goal]')).toHaveCount(4);
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(toggle).toHaveAttribute('aria-label', 'Fold first run goals');
  expect(await page.locator('#guide-toggle-icon').getAttribute('href')).toBe('#i-arrow-up');

  // Buy 2 WEED so the first goal is done before folding.
  await page.locator('#nav-market').click();
  await expect(page.locator('#street-market-modal')).toBeVisible();
  const card = page.locator('#market-list > div').filter({ hasText: 'WEED' });
  await card.getByRole('button', { name: 'BUY', exact: true }).click();
  await expect(page.locator('#trade-modal')).toBeVisible();
  await page.locator('#trade-qty').fill('2');
  await page.locator('#modal-action-btn').click();
  await expect(page.locator('#trade-modal')).toBeHidden();
  await page.locator('#street-market-modal [aria-label="Close Street Market"]').click();
  await expect(page.locator('#street-market-modal')).toBeHidden();
  const buyGoal = page.locator('#guide-goal-list [data-guide-goal="buy"]');
  await expect(buyGoal).toContainText('DONE');

  await toggle.click();
  await expect(body).toBeHidden();
  await expect(guide).toBeVisible();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(toggle).toHaveAttribute('aria-label', 'Show first run goals');
  expect(await page.locator('#guide-toggle-icon').getAttribute('href')).toBe('#i-arrow-down');
  expect(await page.evaluate(key => localStorage.getItem(key), GUIDE_FOLDED_KEY)).toBe('1');
  await expect(page.locator('#guide-day')).toHaveText('DAY 1 OF 3');
  await expect(buyGoal).toContainText('DONE');

  // The goal list stays folded after a reload and opens again on tap.
  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(guide).toBeVisible();
  await expect(body).toBeHidden();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(toggle).toHaveAttribute('aria-label', 'Show first run goals');
  await expect(buyGoal).toContainText('DONE');
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)).guide.bought, SAVE_KEY)).toBe(2);

  await toggle.click();
  await expect(body).toBeVisible();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(toggle).toHaveAttribute('aria-label', 'Fold first run goals');
  expect(await page.locator('#guide-toggle-icon').getAttribute('href')).toBe('#i-arrow-up');
  expect(await page.evaluate(key => localStorage.getItem(key), GUIDE_FOLDED_KEY)).toBe('0');
  await expect(page.locator('#guide-goal-list [data-guide-goal]')).toHaveCount(4);
});

test('small phone (320px) fits the guide, fold button, stats, and bottom nav with large text', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await openPage(page);
  const modal = page.locator('#howto-modal');
  await expect(modal).toBeVisible();
  await page.locator('#text-size-toggle').click();
  await expect(page.locator('#text-size-toggle')).toHaveText('LARGE TEXT: ON');
  await page.locator('#howto-start-btn').click();
  await expect(modal).toBeHidden();

  const readOverflow = () => page.evaluate(() => {
    const viewport = window.innerWidth;
    const offenders = [];
    for (const el of document.querySelectorAll('#game-container *')) {
      if (el.closest('.hidden')) continue;
      const style = getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden') continue;
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      if (rect.right > viewport + 0.5 || rect.left < -0.5) {
        offenders.push(`${el.id || el.className || el.tagName}: ${Math.round(rect.left)}-${Math.round(rect.right)}`);
      }
    }
    return {
      viewport,
      docScrollWidth: document.documentElement.scrollWidth,
      offenders: offenders.slice(0, 8),
    };
  });

  const layout = await readOverflow();
  expect(layout.docScrollWidth).toBeLessThanOrEqual(layout.viewport);
  expect(layout.offenders).toEqual([]);

  const guide = page.locator('#first-run-guide');
  await expect(guide).toBeVisible();
  await expect(page.locator('#guide-goal-list [data-guide-goal]')).toHaveCount(4);
  const toggleBox = await page.locator('#guide-toggle-btn').boundingBox();
  expect(toggleBox.x).toBeGreaterThanOrEqual(0);
  expect(toggleBox.x + toggleBox.width).toBeLessThanOrEqual(320);
  expect(toggleBox.width).toBeGreaterThanOrEqual(24);
  expect(toggleBox.height).toBeGreaterThanOrEqual(24);

  // Folding works on the small screen and leaves no overflow.
  await page.locator('#guide-toggle-btn').click();
  await expect(page.locator('#guide-body')).toBeHidden();
  await expect(guide).toBeVisible();
  const folded = await readOverflow();
  expect(folded.docScrollWidth).toBeLessThanOrEqual(folded.viewport);
  expect(folded.offenders).toEqual([]);

  // The stats rows wrap instead of spilling out at 320px with large text.
  const vitalsFits = await page.evaluate(() => {
    const panel = document.getElementById('stats-panel');
    return panel.scrollWidth <= panel.clientWidth + 1;
  });
  expect(vitalsFits).toBe(true);
});

test('reduced motion option cuts transitions, saves the choice, and can be turned off', async ({ page }) => {
  await openPage(page);
  const modal = page.locator('#howto-modal');
  const toggle = page.locator('#reduce-motion-toggle');
  const helpTransition = () => page.evaluate(() => parseFloat(getComputedStyle(document.getElementById('help-btn')).transitionDuration));
  await expect(modal).toBeVisible();
  await expect(toggle).toHaveText('REDUCED MOTION: OFF');
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('#reduce-motion-note')).toHaveText('Cut screen motion and show the postcard loader at once.');
  expect(await page.evaluate(() => document.documentElement.classList.contains('reduce-motion'))).toBe(false);
  expect(await helpTransition()).toBeGreaterThan(0.01);

  await toggle.click();
  await expect(toggle).toHaveText('REDUCED MOTION: ON');
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(key => localStorage.getItem(key), REDUCED_MOTION_KEY)).toBe('1');
  expect(await page.evaluate(() => document.documentElement.classList.contains('reduce-motion'))).toBe(true);
  await expect(page.locator('#reduce-motion-note')).toHaveText('Reduced motion is on.');
  expect(await helpTransition()).toBeLessThan(0.01);

  // The option survives a reload and starts on in How to Play.
  await page.locator('#howto-start-btn').click();
  await expect(modal).toBeHidden();
  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.classList.contains('reduce-motion'))).toBe(true);
  await page.locator('#help-btn').click();
  await expect(modal).toBeVisible();
  await expect(toggle).toHaveText('REDUCED MOTION: ON');
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');

  await toggle.click();
  await expect(toggle).toHaveText('REDUCED MOTION: OFF');
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  expect(await page.evaluate(key => localStorage.getItem(key), REDUCED_MOTION_KEY)).toBe('0');
  expect(await page.evaluate(() => document.documentElement.classList.contains('reduce-motion'))).toBe(false);
  await expect(page.locator('#reduce-motion-note')).toHaveText('Cut screen motion and show the postcard loader at once.');
  expect(await helpTransition()).toBeGreaterThan(0.01);
});
