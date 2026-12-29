const { test, expect } = require('@playwright/test');

async function expectGameMessage(page, expected, type = null) {
  await expect(page.locator('#game-message-card')).toBeVisible();
  await expect(page.locator('#game-message-text')).toHaveText(expected);
  if (type) await expect(page.locator('#game-message')).toHaveAttribute('data-type', type);
}

test.describe('gun shop stays open during a visit', () => {
  test.beforeEach(async ({ page }) => {
    page._errors = [];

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

    await page.addInitScript(() => {
      Math.random = () => 0.99;
      try {
        localStorage.setItem('drugWarsHowToSeen', '1');
      } catch {}
    });

    await page.goto('/');
    // Boot flow has its own tests; start the game menu directly for shop tests.
    await page.evaluate(() => enterMiami());
    await expect(page.locator('#boot-screen')).toBeHidden();
    await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
  });

  test.afterEach(async ({ page }) => {
    expect(page._errors, 'browser errors').toEqual([]);
  });

  test('weapon, armor, coat, and a second weapon can be bought in one visit without closing the shop', async ({ page }) => {
    await page.evaluate(() => {
      state.cash = 10000;
      updateUI();
      saveGame();
    });
    await page.locator('#nav-guns').click();
    await expect(page.locator('#gun-modal')).toBeVisible();

    // Weapon: .38 Special ($800). The shop stays open and the buttons change in place.
    await page.locator('#weapon-btn-38').click();
    await expectGameMessage(page, 'Purchased .38 Special Revolver! Fight odds: 15% → 40%.', 'success');
    await expect(page.locator('#gun-modal')).toBeVisible();
    await expect(page.locator('#weapon-btn-38')).toHaveText('OWNED');
    await expect(page.locator('#weapon-btn-38')).toBeDisabled();
    await expect(page.locator('#weapon-btn-9mm')).toHaveText('BUY');
    await expect(page.locator('#weapon-btn-9mm')).toBeEnabled();
    await expect(page.locator('#stat-weapon')).toHaveText('.38 Special');
    await expect(page.locator('#stat-cash')).toHaveText('$9,200');

    // Armor ($1,500): +50 max health.
    await page.locator('#armor-btn').click();
    await expectGameMessage(page, 'Body Armor equipped! Max health is now 150.', 'success');
    await expect(page.locator('#gun-modal')).toBeVisible();
    await expect(page.locator('#armor-btn')).toHaveText('OWNED');
    await expect(page.locator('#armor-btn')).toBeDisabled();
    await expect(page.locator('#stat-health')).toHaveText('150/150');
    await expect(page.locator('#stat-cash')).toHaveText('$7,700');

    // Coat ($3,000): +50 carry slots, up to 150.
    await page.locator('#coat-btn').click();
    await expectGameMessage(page, 'Trenchcoat reinforced! Carry capacity expanded to 150 slots.', 'success');
    await expect(page.locator('#gun-modal')).toBeVisible();
    await expect(page.locator('#coat-btn')).toHaveText('MAXED');
    await expect(page.locator('#coat-btn')).toBeDisabled();
    await expect(page.locator('#stat-coat')).toHaveText('0 / 150');
    await expect(page.locator('#stat-cash')).toHaveText('$4,700');

    // A second weapon in the same visit: 9mm Handgun ($2,200).
    await page.locator('#weapon-btn-9mm').click();
    await expectGameMessage(page, 'Purchased 9mm Handgun! Fight odds: 40% → 55%.', 'success');
    await expect(page.locator('#gun-modal')).toBeVisible();
    await expect(page.locator('#weapon-btn-38')).toHaveText('LOWER TIER');
    await expect(page.locator('#weapon-btn-9mm')).toHaveText('OWNED');
    await expect(page.locator('#weapon-btn-shotgun')).toHaveText('BUY');
    await expect(page.locator('#stat-weapon')).toHaveText('9mm Handgun');
    await expect(page.locator('#stat-cash')).toHaveText('$2,500');

    const saved = await page.evaluate(() => ({
      cash: state.cash,
      weapon: state.weapon,
      hasArmor: state.hasArmor,
      maxHealth: state.maxHealth,
      health: state.health,
      coatMax: state.coatMax,
    }));
    expect(saved).toEqual({
      cash: 2500,
      weapon: '9mm Handgun',
      hasArmor: true,
      maxHealth: 150,
      health: 150,
      coatMax: 150,
    });

    // The close button still closes the shop.
    await page.locator('#gun-modal button[aria-label="Close Gun Shop"]').click();
    await expect(page.locator('#gun-modal')).toBeHidden();
  });

  test('buttons that the player cannot afford stay disabled after a purchase', async ({ page }) => {
    await page.evaluate(() => {
      state.cash = 1000;
      updateUI();
      saveGame();
    });
    await page.locator('#nav-guns').click();
    await expect(page.locator('#gun-modal')).toBeVisible();
    await expect(page.locator('#weapon-btn-38')).toBeEnabled();
    await expect(page.locator('#weapon-btn-9mm')).toBeDisabled();
    await expect(page.locator('#armor-btn')).toBeDisabled();
    await expect(page.locator('#coat-btn')).toBeDisabled();

    await page.locator('#weapon-btn-38').click();
    await expectGameMessage(page, 'Purchased .38 Special Revolver! Fight odds: 15% → 40%.', 'success');
    await expect(page.locator('#gun-modal')).toBeVisible();
    await expect(page.locator('#stat-cash')).toHaveText('$200');
    await expect(page.locator('#weapon-btn-38')).toHaveText('OWNED');
    await expect(page.locator('#weapon-btn-38')).toBeDisabled();
    await expect(page.locator('#weapon-btn-9mm')).toBeDisabled();
    await expect(page.locator('#weapon-btn-shotgun')).toBeDisabled();
    await expect(page.locator('#armor-btn')).toBeDisabled();
    await expect(page.locator('#coat-btn')).toBeDisabled();
    await expect(page.locator('#scent-spray-btn')).toBeEnabled();
  });
});
