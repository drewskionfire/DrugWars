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
    await expectGameMessage(page, 'Purchased .38 Special Revolver! Damage: 40.', 'success');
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

    // A second weapon in the same visit: 9mm Handgun ($2,200). Armor (+10%) and the coat (+5%) add to the odds.
    await page.locator('#weapon-btn-9mm').click();
    await expectGameMessage(page, 'Purchased 9mm Handgun! Damage: 55.', 'success');
    await expect(page.locator('#gun-modal')).toBeVisible();
    await expect(page.locator('#weapon-btn-38')).toHaveText('LOWER TIER');
    await expect(page.locator('#weapon-btn-9mm')).toHaveText('OWNED');
    // $2,500 left, Uzi costs $3,200, MAC 10 costs $3,900, the shotgun costs $4,500, the SXP costs $5,500, and the M16 costs $6,500: the disabled buttons show the shortfall.
    await expect(page.locator('#weapon-btn-uzi')).toHaveText('Need $700 more');
    await expect(page.locator('#weapon-btn-uzi')).toBeDisabled();
    await expect(page.locator('#weapon-btn-mac10')).toHaveText('Need $1,400 more');
    await expect(page.locator('#weapon-btn-mac10')).toBeDisabled();
    await expect(page.locator('#weapon-btn-shotgun')).toHaveText('Need $2,000 more');
    await expect(page.locator('#weapon-btn-shotgun')).toBeDisabled();
    await expect(page.locator('#weapon-btn-sxp')).toHaveText('Need $3,000 more');
    await expect(page.locator('#weapon-btn-sxp')).toBeDisabled();
    await expect(page.locator('#weapon-btn-m16')).toHaveText('Need $4,000 more');
    await expect(page.locator('#weapon-btn-m16')).toBeDisabled();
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
    await expectGameMessage(page, 'Purchased .38 Special Revolver! Damage: 40.', 'success');
    await expect(page.locator('#gun-modal')).toBeVisible();
    await expect(page.locator('#stat-cash')).toHaveText('$200');
    await expect(page.locator('#weapon-btn-38')).toHaveText('OWNED');
    await expect(page.locator('#weapon-btn-38')).toBeDisabled();
    await expect(page.locator('#weapon-btn-9mm')).toHaveText('Need $2,000 more');
    await expect(page.locator('#weapon-btn-9mm')).toBeDisabled();
    await expect(page.locator('#weapon-btn-mac10')).toHaveText('Need $3,700 more');
    await expect(page.locator('#weapon-btn-mac10')).toBeDisabled();
    await expect(page.locator('#weapon-btn-uzi')).toHaveText('Need $3,000 more');
    await expect(page.locator('#weapon-btn-uzi')).toBeDisabled();
    await expect(page.locator('#weapon-btn-shotgun')).toHaveText('Need $4,300 more');
    await expect(page.locator('#weapon-btn-shotgun')).toBeDisabled();
    await expect(page.locator('#weapon-btn-sxp')).toHaveText('Need $5,300 more');
    await expect(page.locator('#weapon-btn-sxp')).toBeDisabled();
    await expect(page.locator('#weapon-btn-m16')).toHaveText('Need $6,300 more');
    await expect(page.locator('#weapon-btn-m16')).toBeDisabled();
    await expect(page.locator('#armor-btn')).toHaveText('Need $1,300 more');
    await expect(page.locator('#armor-btn')).toBeDisabled();
    await expect(page.locator('#coat-btn')).toHaveText('Need $2,800 more');
    await expect(page.locator('#coat-btn')).toBeDisabled();
    await expect(page.locator('#scent-spray-btn')).toBeEnabled();
  });

  test('weapon cards show the damage of each gun and disabled BUY buttons show the cash shortfall', async ({ page }) => {
    await page.evaluate(() => {
      state.cash = 1000;
      updateUI();
      saveGame();
    });
    await page.locator('#nav-guns').click();
    await expect(page.locator('#gun-modal')).toBeVisible();

    // Each weapon card shows the damage that gun deals.
    await expect(page.locator('#weapon-damage-38')).toHaveText('Damage: 40');
    await expect(page.locator('#weapon-damage-9mm')).toHaveText('Damage: 55');
    await expect(page.locator('#weapon-damage-uzi')).toHaveText('Damage: 65');
    await expect(page.locator('#weapon-damage-mac10')).toHaveText('Damage: 70');
    await expect(page.locator('#weapon-damage-shotgun')).toHaveText('Damage: 75');
    await expect(page.locator('#weapon-damage-sxp')).toHaveText('Damage: 90');
    await expect(page.locator('#weapon-damage-m16')).toHaveText('Damage: 100');
    const shotgunCard = page.locator('#gun-modal .card-3d').filter({ has: page.locator('#weapon-btn-shotgun') });
    await expect(shotgunCard).toContainText('Damage: 75');
    const sxpCard = page.locator('#gun-modal .card-3d').filter({ has: page.locator('#weapon-btn-sxp') });
    await expect(sxpCard).toContainText('Damage: 90');
    const m16Card = page.locator('#gun-modal .card-3d').filter({ has: page.locator('#weapon-btn-m16') });
    await expect(m16Card).toContainText('Damage: 100');

    // The armor card shows +10% fight odds and the coat card shows +5% fight odds.
    await expect(page.locator('#armor-odds')).toHaveText('Fight odds: 15% → 25%');
    await expect(page.locator('#coat-odds')).toHaveText('Fight odds: 15% → 20%');
    const armorCard = page.locator('#gun-modal .card-3d').filter({ has: page.locator('#armor-btn') });
    await expect(armorCard).toContainText('Fight odds: 15% → 25%');
    const coatCard = page.locator('#gun-modal .card-3d').filter({ has: page.locator('#coat-btn') });
    await expect(coatCard).toContainText('Fight odds: 15% → 20%');

    // Disabled BUY buttons say how much cash the player still needs.
    await expect(page.locator('#weapon-btn-38')).toHaveText('BUY');
    await expect(page.locator('#weapon-btn-38')).toBeEnabled();
    await expect(page.locator('#weapon-btn-9mm')).toHaveText('Need $1,200 more');
    await expect(page.locator('#weapon-btn-9mm')).toBeDisabled();
    await expect(page.locator('#weapon-btn-uzi')).toHaveText('Need $2,200 more');
    await expect(page.locator('#weapon-btn-uzi')).toBeDisabled();
    await expect(page.locator('#weapon-btn-mac10')).toHaveText('Need $2,900 more');
    await expect(page.locator('#weapon-btn-mac10')).toBeDisabled();
    await expect(page.locator('#weapon-btn-shotgun')).toHaveText('Need $3,500 more');
    await expect(page.locator('#weapon-btn-shotgun')).toBeDisabled();
    await expect(page.locator('#weapon-btn-sxp')).toHaveText('Need $4,500 more');
    await expect(page.locator('#weapon-btn-sxp')).toBeDisabled();
    await expect(page.locator('#weapon-btn-m16')).toHaveText('Need $5,500 more');
    await expect(page.locator('#weapon-btn-m16')).toBeDisabled();
    await expect(page.locator('#armor-btn')).toHaveText('Need $500 more');
    await expect(page.locator('#armor-btn')).toBeDisabled();
    await expect(page.locator('#coat-btn')).toHaveText('Need $2,000 more');
    await expect(page.locator('#coat-btn')).toBeDisabled();
    await expect(page.locator('#scent-spray-btn')).toHaveText('BUY 1');
    await expect(page.locator('#scent-spray-btn')).toBeEnabled();

    // Below the scent spray price, its button also shows the shortfall.
    await page.evaluate(() => {
      state.cash = 60;
      updateUI();
    });
    await expect(page.locator('#scent-spray-btn')).toHaveText('Need $40 more');
    await expect(page.locator('#scent-spray-btn')).toBeDisabled();

    // With enough cash the affordable buttons go back to BUY.
    await page.evaluate(() => {
      state.cash = 10000;
      updateUI();
    });
    await expect(page.locator('#weapon-btn-38')).toHaveText('BUY');
    await expect(page.locator('#weapon-btn-9mm')).toHaveText('BUY');
    await expect(page.locator('#weapon-btn-uzi')).toHaveText('BUY');
    await expect(page.locator('#weapon-btn-mac10')).toHaveText('BUY');
    await expect(page.locator('#weapon-btn-shotgun')).toHaveText('BUY');
    await expect(page.locator('#weapon-btn-sxp')).toHaveText('BUY');
    await expect(page.locator('#weapon-btn-m16')).toHaveText('BUY');
    await expect(page.locator('#armor-btn')).toHaveText('BUY');
    await expect(page.locator('#coat-btn')).toHaveText('BUY');
    await expect(page.locator('#scent-spray-btn')).toHaveText('BUY 1');
    await expect(page.locator('#scent-spray-btn')).toBeEnabled();

    // After buying the .38 Special, gun damage stays the same and the gear odds lines move up.
    await page.locator('#weapon-btn-38').click();
    await expectGameMessage(page, 'Purchased .38 Special Revolver! Damage: 40.', 'success');
    await expect(page.locator('#weapon-damage-38')).toHaveText('Damage: 40');
    await expect(page.locator('#weapon-damage-9mm')).toHaveText('Damage: 55');
    await expect(page.locator('#weapon-damage-uzi')).toHaveText('Damage: 65');
    await expect(page.locator('#weapon-damage-mac10')).toHaveText('Damage: 70');
    await expect(page.locator('#weapon-damage-shotgun')).toHaveText('Damage: 75');
    await expect(page.locator('#weapon-damage-sxp')).toHaveText('Damage: 90');
    await expect(page.locator('#weapon-damage-m16')).toHaveText('Damage: 100');
    await expect(page.locator('#weapon-btn-38')).toHaveText('OWNED');
    await expect(page.locator('#stat-cash')).toHaveText('$9,200');
    await expect(page.locator('#armor-odds')).toHaveText('Fight odds: 40% → 50%');
    await expect(page.locator('#coat-odds')).toHaveText('Fight odds: 40% → 45%');

    // Armor adds +10% fight odds: the armor and coat cards move up.
    await page.locator('#armor-btn').click();
    await expect(page.locator('#stat-cash')).toHaveText('$7,700');
    await expect(page.locator('#armor-btn')).toHaveText('OWNED');
    await expect(page.locator('#armor-odds')).toHaveText('Fight odds: 50% → 50%');
    await expect(page.locator('#coat-odds')).toHaveText('Fight odds: 50% → 55%');

    // The full coat adds +5% fight odds: after the buy the coat card shows no change.
    await page.locator('#coat-btn').click();
    await expect(page.locator('#stat-cash')).toHaveText('$4,700');
    await expect(page.locator('#coat-btn')).toHaveText('MAXED');
    await expect(page.locator('#coat-odds')).toHaveText('Fight odds: 55% → 55%');
    await expect(page.locator('#armor-odds')).toHaveText('Fight odds: 55% → 55%');

    // HEAVY HITTER: the shortfall uses the discounted gun price, and the perk adds +5% odds on top of the gear.
    await page.evaluate(() => {
      state.respect = 300;
      state.cash = 1000;
      updateUI();
    });
    await expect(page.locator('#armor-odds')).toHaveText('Fight odds: 60% → 60%');
    await expect(page.locator('#coat-odds')).toHaveText('Fight odds: 60% → 60%');
    await expect(page.locator('#weapon-btn-9mm')).toHaveText('Need $760 more');
    await expect(page.locator('#weapon-btn-9mm')).toBeDisabled();
    await expect(page.locator('#weapon-btn-uzi')).toHaveText('Need $1,560 more');
    await expect(page.locator('#weapon-btn-uzi')).toBeDisabled();
    await expect(page.locator('#weapon-btn-mac10')).toHaveText('Need $2,120 more');
    await expect(page.locator('#weapon-btn-mac10')).toBeDisabled();
    await expect(page.locator('#weapon-btn-shotgun')).toHaveText('Need $2,600 more');
    await expect(page.locator('#weapon-btn-shotgun')).toBeDisabled();
    await expect(page.locator('#weapon-btn-sxp')).toHaveText('Need $3,400 more');
    await expect(page.locator('#weapon-btn-sxp')).toBeDisabled();
    await expect(page.locator('#weapon-btn-m16')).toHaveText('Need $4,200 more');
    await expect(page.locator('#weapon-btn-m16')).toBeDisabled();
  });

  test('gun damage sets the police fight outcome', async ({ page }) => {
    // 9mm Handgun deals 55 damage: a roll of 54 wins the fight.
    await page.evaluate(() => {
      state.weapon = '9mm Handgun';
      state.inventory.cocaine = 1;
      state.costBasis.cocaine = 0;
      updateUI();
      triggerPoliceRaid();
      Math.random = () => 0.54;
    });
    await expect(page.locator('#police-modal')).toBeVisible();
    await expect(page.locator('#police-weapon')).toHaveText('9mm Handgun');
    await page.locator('#police-modal button').filter({ hasText: 'FIGHT BACK' }).click();
    await expectGameMessage(page, 'With your 9mm Handgun, you outgunned the patrol and escaped into the city!', 'success');
    await expect(page.locator('#police-modal')).toBeHidden();

    // .38 Special deals 40 damage: the same roll of 54 loses the fight.
    await page.evaluate(() => {
      state.weapon = '.38 Special';
      state.health = 100;
      state.cash = 2000;
      updateUI();
      triggerPoliceRaid();
      Math.random = () => 0.54;
    });
    await expect(page.locator('#police-modal')).toBeVisible();
    await expect(page.locator('#police-weapon')).toHaveText('.38 Special');
    await page.locator('#police-modal button').filter({ hasText: 'FIGHT BACK' }).click();
    await expectGameMessage(page, 'You were outgunned! Caught 41 damage, lost $1,600, and lost some inventory!', 'danger');
    await expect(page.locator('#police-modal')).toBeHidden();
  });

  test('buying the Uzi makes it the owned weapon and keeps the MAC 10 and shotgun as the next tiers', async ({ page }) => {
    await page.evaluate(() => {
      state.cash = 5000;
      updateUI();
      saveGame();
    });
    await page.locator('#nav-guns').click();
    await expect(page.locator('#gun-modal')).toBeVisible();
    await expect(page.locator('#weapon-btn-uzi')).toHaveText('BUY');
    await page.locator('#weapon-btn-uzi').click();
    await expectGameMessage(page, 'Purchased Uzi! Damage: 65.', 'success');
    await expect(page.locator('#gun-modal')).toBeVisible();
    await expect(page.locator('#weapon-btn-38')).toHaveText('LOWER TIER');
    await expect(page.locator('#weapon-btn-9mm')).toHaveText('LOWER TIER');
    await expect(page.locator('#weapon-btn-uzi')).toHaveText('OWNED');
    await expect(page.locator('#weapon-btn-uzi')).toBeDisabled();
    // $1,800 left, MAC 10 costs $3,900, the shotgun costs $4,500, the SXP costs $5,500, and the M16 costs $6,500: the disabled buttons show the shortfall.
    await expect(page.locator('#weapon-btn-mac10')).toHaveText('Need $2,100 more');
    await expect(page.locator('#weapon-btn-mac10')).toBeDisabled();
    await expect(page.locator('#weapon-btn-shotgun')).toHaveText('Need $2,700 more');
    await expect(page.locator('#weapon-btn-shotgun')).toBeDisabled();
    await expect(page.locator('#weapon-btn-sxp')).toHaveText('Need $3,700 more');
    await expect(page.locator('#weapon-btn-sxp')).toBeDisabled();
    await expect(page.locator('#weapon-btn-m16')).toHaveText('Need $4,700 more');
    await expect(page.locator('#weapon-btn-m16')).toBeDisabled();
    await expect(page.locator('#stat-weapon')).toHaveText('Uzi');
    await expect(page.locator('#stat-cash')).toHaveText('$1,800');
    const saved = await page.evaluate(() => ({ cash: state.cash, weapon: state.weapon }));
    expect(saved).toEqual({ cash: 1800, weapon: 'Uzi' });
  });

  test('buying the MAC 10 makes it the owned weapon and keeps the shotgun as the next tier', async ({ page }) => {
    await page.evaluate(() => {
      state.cash = 5000;
      updateUI();
      saveGame();
    });
    await page.locator('#nav-guns').click();
    await expect(page.locator('#gun-modal')).toBeVisible();
    await expect(page.locator('#weapon-btn-mac10')).toHaveText('BUY');
    await page.locator('#weapon-btn-mac10').click();
    await expectGameMessage(page, 'Purchased MAC 10! Damage: 70.', 'success');
    await expect(page.locator('#gun-modal')).toBeVisible();
    await expect(page.locator('#weapon-btn-38')).toHaveText('LOWER TIER');
    await expect(page.locator('#weapon-btn-9mm')).toHaveText('LOWER TIER');
    await expect(page.locator('#weapon-btn-uzi')).toHaveText('LOWER TIER');
    await expect(page.locator('#weapon-btn-mac10')).toHaveText('OWNED');
    await expect(page.locator('#weapon-btn-mac10')).toBeDisabled();
    // $1,100 left, shotgun costs $4,500, the SXP costs $5,500, and the M16 costs $6,500: the disabled buttons show the shortfall.
    await expect(page.locator('#weapon-btn-shotgun')).toHaveText('Need $3,400 more');
    await expect(page.locator('#weapon-btn-shotgun')).toBeDisabled();
    await expect(page.locator('#weapon-btn-sxp')).toHaveText('Need $4,400 more');
    await expect(page.locator('#weapon-btn-sxp')).toBeDisabled();
    await expect(page.locator('#weapon-btn-m16')).toHaveText('Need $5,400 more');
    await expect(page.locator('#weapon-btn-m16')).toBeDisabled();
    await expect(page.locator('#stat-weapon')).toHaveText('MAC 10');
    await expect(page.locator('#stat-cash')).toHaveText('$1,100');
    const saved = await page.evaluate(() => ({ cash: state.cash, weapon: state.weapon }));
    expect(saved).toEqual({ cash: 1100, weapon: 'MAC 10' });
  });

  test('buying the SXP 20 Gauge Tactical Shotgun makes it the owned weapon and keeps the M16 as the next tier', async ({ page }) => {
    await page.evaluate(() => {
      state.cash = 6000;
      updateUI();
      saveGame();
    });
    await page.locator('#nav-guns').click();
    await expect(page.locator('#gun-modal')).toBeVisible();
    await expect(page.locator('#weapon-btn-sxp')).toHaveText('BUY');
    await page.locator('#weapon-btn-sxp').click();
    await expectGameMessage(page, 'Purchased SXP 20 Gauge Tactical Shotgun! Damage: 90.', 'success');
    await expect(page.locator('#gun-modal')).toBeVisible();
    await expect(page.locator('#weapon-btn-38')).toHaveText('LOWER TIER');
    await expect(page.locator('#weapon-btn-9mm')).toHaveText('LOWER TIER');
    await expect(page.locator('#weapon-btn-uzi')).toHaveText('LOWER TIER');
    await expect(page.locator('#weapon-btn-mac10')).toHaveText('LOWER TIER');
    await expect(page.locator('#weapon-btn-shotgun')).toHaveText('LOWER TIER');
    await expect(page.locator('#weapon-btn-sxp')).toHaveText('OWNED');
    await expect(page.locator('#weapon-btn-sxp')).toBeDisabled();
    // $500 left, the M16 costs $6,500: the disabled button shows the shortfall.
    await expect(page.locator('#weapon-btn-m16')).toHaveText('Need $6,000 more');
    await expect(page.locator('#weapon-btn-m16')).toBeDisabled();
    await expect(page.locator('#stat-weapon')).toHaveText('SXP 20 Gauge Tactical Shotgun');
    await expect(page.locator('#stat-cash')).toHaveText('$500');
    await expect(page.locator('#weapon-damage-sxp')).toHaveText('Damage: 90');
    const saved = await page.evaluate(() => ({ cash: state.cash, weapon: state.weapon }));
    expect(saved).toEqual({ cash: 500, weapon: 'SXP 20 Gauge Tactical Shotgun' });
  });

  test('buying the Colt M16 Rifle makes it the owned weapon and marks every other gun as a lower tier', async ({ page }) => {
    await page.evaluate(() => {
      state.cash = 7000;
      updateUI();
      saveGame();
    });
    await page.locator('#nav-guns').click();
    await expect(page.locator('#gun-modal')).toBeVisible();
    await expect(page.locator('#weapon-btn-m16')).toHaveText('BUY');
    await page.locator('#weapon-btn-m16').click();
    await expectGameMessage(page, 'Purchased Colt M16 Rifle! Damage: 100.', 'success');
    await expect(page.locator('#gun-modal')).toBeVisible();
    await expect(page.locator('#weapon-btn-38')).toHaveText('LOWER TIER');
    await expect(page.locator('#weapon-btn-9mm')).toHaveText('LOWER TIER');
    await expect(page.locator('#weapon-btn-uzi')).toHaveText('LOWER TIER');
    await expect(page.locator('#weapon-btn-mac10')).toHaveText('LOWER TIER');
    await expect(page.locator('#weapon-btn-shotgun')).toHaveText('LOWER TIER');
    await expect(page.locator('#weapon-btn-sxp')).toHaveText('LOWER TIER');
    await expect(page.locator('#weapon-btn-m16')).toHaveText('OWNED');
    await expect(page.locator('#weapon-btn-m16')).toBeDisabled();
    await expect(page.locator('#stat-weapon')).toHaveText('Colt M16 Rifle');
    await expect(page.locator('#stat-cash')).toHaveText('$500');
    await expect(page.locator('#weapon-damage-m16')).toHaveText('Damage: 100');
    const saved = await page.evaluate(() => ({ cash: state.cash, weapon: state.weapon }));
    expect(saved).toEqual({ cash: 500, weapon: 'Colt M16 Rifle' });
  });
});
