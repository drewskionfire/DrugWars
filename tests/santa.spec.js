const { test, expect } = require('@playwright/test');

const SAVE_KEY = 'drugWarsSave';

async function freezeDate(page, iso) {
  await page.addInitScript(({ fixed }) => {
    const RealDate = Date;
    const fixedMs = new RealDate(fixed).getTime();
    class FixedDate extends RealDate {
      constructor(...args) {
        if (args.length === 0) super(fixedMs);
        else super(...args);
      }
      static now() {
        return fixedMs;
      }
    }
    window.Date = FixedDate;
  }, { fixed: iso });
}

async function prepareMenu(page, iso, { skipBoot = true, random = 0.99 } = {}) {
  await freezeDate(page, iso);
  await page.addInitScript(({ skip, roll }) => {
    Math.random = () => roll;
    try {
      localStorage.setItem('drugWarsHowToSeen', '1');
      if (skip) sessionStorage.setItem('drugWarsBootSkipped', '1');
    } catch {}
  }, { skip: skipBoot, roll: random });
}

test('naughty phase: Enter Miami shows the Santa teaser with jingle bells, then Coal and the bad bad man bonus', async ({ page }) => {
  test.setTimeout(45_000);
  await prepareMenu(page, '2026-12-26T02:00:00Z', { skipBoot: false });

  await page.goto('/');
  await expect(page.locator('#enter-miami-btn')).toBeVisible({ timeout: 25_000 });
  await page.locator('#enter-miami-btn').click();

  const teaser = page.locator('#santa-teaser-modal');
  await expect(teaser).toBeVisible();
  await expect(page.locator('#boot-screen')).toBeVisible();
  await expect.poll(() => page.evaluate(() => {
    const img = document.getElementById('santa-teaser-img');
    return img.complete && img.naturalWidth;
  })).toBe(1024);
  const closeBox = await page.locator('#santa-teaser-close').boundingBox();
  const teaserBox = await teaser.boundingBox();
  expect(closeBox.x + closeBox.width / 2).toBeGreaterThan(teaserBox.x + teaserBox.width / 2);
  expect(closeBox.y).toBeLessThan(teaserBox.y + teaserBox.height / 2);

  // Jingle bells play while the teaser is on screen. The main menu music waits.
  await expect.poll(() => page.evaluate(() => {
    const jingle = document.getElementById('santa-jingle');
    return !jingle.paused && jingle.currentTime > 0;
  }), { timeout: 3000 }).toBe(true);
  expect(await page.evaluate(() => document.getElementById('santa-music').paused)).toBe(true);

  await page.locator('#santa-teaser-close').click();
  await expect(teaser).toBeHidden();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
  expect(await isJinglePaused(page)).toBe(true);

  // Main menu theme: snow, hats, music, and the Trap House label.
  await expect(page.locator('#snow-layer')).toBeVisible();
  await expect.poll(() => page.locator('#snow-layer .snowflake').count()).toBeGreaterThan(10);
  expect(await page.evaluate(() => getComputedStyle(document.getElementById('snow-layer')).pointerEvents)).toBe('none');
  await expect(page.locator('#player-santa-hat')).toBeVisible();
  await expect(page.locator('#trap-santa-hat')).toHaveClass(/^(?!.*hidden)/);
  await expect(page.locator('#trap-house-event-label')).toHaveText('Look for Santa');
  await expect(page.locator('#trap-house-event-label')).toBeVisible();
  await expect.poll(() => page.evaluate(() => {
    const music = document.getElementById('santa-music');
    return !music.paused && music.loop && music.currentTime > 0;
  }), { timeout: 3000 }).toBe(true);

  // Opening the Trap House shows a gift at a random spot near the top.
  await page.locator('#trap-house-btn').click();
  const trapModal = page.locator('#trap-house-modal');
  await expect(trapModal).toBeVisible();
  await expect(page.locator('#trap-santa-hat')).toBeVisible();
  const gift = page.locator('#santa-gift-btn');
  await expect(gift).toBeVisible();
  const giftBox = await gift.boundingBox();
  const modalBox = await trapModal.boundingBox();
  expect(giftBox.x).toBeGreaterThanOrEqual(modalBox.x);
  expect(giftBox.y).toBeGreaterThanOrEqual(modalBox.y);
  expect(giftBox.x + giftBox.width).toBeLessThanOrEqual(modalBox.x + modalBox.width);
  expect(giftBox.y + giftBox.height).toBeLessThanOrEqual(modalBox.y + modalBox.height);

  await gift.click();
  const result = page.locator('#santa-gift-modal');
  await expect(result).toBeVisible();
  await expect(page.locator('#santa-gift-title')).toHaveText('Naughty, naughty! looks like Coal for you!');
  await expect(page.locator('#santa-gift-text')).toContainText('COAL');
  await expect(page.locator('#santa-gift-text')).toContainText("You're a bad, bad man");
  expect(await page.evaluate(() => ({
    cash: state.cash,
    coal: state.coal,
    claim: state.santaClaim,
    slots: getUsedSlots(),
  }))).toEqual({ cash: 7000, coal: true, claim: 'coal', slots: 0 });

  await page.locator('#santa-gift-ok').click();
  await expect(result).toBeHidden();
  await expect(gift).toBeHidden();
  await expect(page.locator('#trap-inventory-coal')).toBeVisible();
  await expect(page.locator('#trap-inventory-coal')).toContainText('COAL');
  await expect(page.locator('#trap-inventory-coal')).toContainText('You\'re a bad, bad man');
  await expect(page.locator('#trap-coat')).toHaveText('0 / 100');

  // Coal does not count as a drug for coat slots, and it boosts weapons and armor by 20%.
  const bonus = await page.evaluate(() => {
    const noWeapon = getPoliceFightOdds();
    state.weapon = '.38 Special';
    const odds38 = getPoliceFightOdds();
    state.weapon = '9mm Handgun';
    const odds9mm = getPoliceFightOdds();
    state.weapon = 'Shotgun';
    const oddsShotgun = getPoliceFightOdds();
    state.weapon = 'No Weapon';
    state.cash = 5000;
    buyArmor();
    return { noWeapon, odds38, odds9mm, oddsShotgun, armorBonus: getArmorHealthBonus(), maxHealth: state.maxHealth };
  });
  expect(bonus.noWeapon).toBeCloseTo(0.15, 5);
  expect(bonus.odds38).toBeCloseTo(0.48, 5);
  expect(bonus.odds9mm).toBeCloseTo(0.66, 5);
  expect(bonus.oddsShotgun).toBeCloseTo(0.9, 5);
  expect(bonus.armorBonus).toBe(60);
  expect(bonus.maxHealth).toBe(160);

  // The coal, money, and claimed gift survive a reload.
  const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), SAVE_KEY);
  expect(saved).toMatchObject({ coal: true, santaClaim: 'coal' });
  await page.evaluate(() => sessionStorage.setItem('drugWarsBootSkipped', '1'));
  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  expect(await page.evaluate(() => ({ cash: state.cash, coal: state.coal, claim: state.santaClaim, maxHealth: state.maxHealth, armor: state.hasArmor })))
    .toMatchObject({ coal: true, claim: 'coal' });
  await page.locator('#trap-house-btn').click();
  await expect(page.locator('#santa-gift-btn')).toBeHidden();
  await expect(page.locator('#trap-inventory-coal')).toBeVisible();
});

function isJinglePaused(page) {
  return page.evaluate(() => document.getElementById('santa-jingle').paused);
}

test('Coal bonus is granted once per player: reload, loaded save, backup import, and new run cannot grant it again', async ({ page }) => {
  test.setTimeout(60_000);
  await prepareMenu(page, '2026-12-26T02:00:00Z', { skipBoot: true });
  await page.goto('/');
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');

  // Buy armor ($1,500), then save a backup code from before the Coal claim.
  await page.evaluate(() => buyArmor());
  await expect.poll(() => page.evaluate(() => state.hasArmor)).toBe(true);
  expect(await page.evaluate(() => ({ cash: state.cash, maxHealth: state.maxHealth, health: state.health })))
    .toEqual({ cash: 500, maxHealth: 150, health: 150 });
  const backupBeforeCoal = await page.evaluate(() => buildBackupCode());

  // Claim Coal once: +$5,000 cash and +10 armor health.
  await page.locator('#trap-house-btn').click();
  await expect(page.locator('#trap-house-modal')).toBeVisible();
  await page.locator('#santa-gift-btn').click();
  await expect(page.locator('#santa-gift-modal')).toBeVisible();
  await page.locator('#santa-gift-ok').click();
  expect(await page.evaluate(() => ({
    cash: state.cash,
    maxHealth: state.maxHealth,
    health: state.health,
    coal: state.coal,
    claim: state.santaClaim,
    granted: hasCoalBonusBeenGranted(),
  }))).toEqual({ cash: 5500, maxHealth: 160, health: 160, coal: true, claim: 'coal', granted: true });

  // Reload a saved run that owns Coal but has no claim marker and no player
  // flag. Loading must not grant the cash or armor bonus again.
  await page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem('drugWarsSave'));
    delete saved.santaClaim;
    localStorage.removeItem('drugWarsCoalBonusGranted');
    localStorage.setItem('drugWarsSave', JSON.stringify(saved));
  });
  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
  expect(await page.evaluate(() => ({
    cash: state.cash,
    maxHealth: state.maxHealth,
    health: state.health,
    coal: state.coal,
    claim: state.santaClaim,
    granted: hasCoalBonusBeenGranted(),
  }))).toEqual({ cash: 5500, maxHealth: 160, health: 160, coal: true, claim: 'coal', granted: true });
  await page.locator('#trap-house-btn').click();
  await expect(page.locator('#trap-house-modal')).toBeVisible();
  await expect(page.locator('#santa-gift-btn')).toBeHidden();
  await page.evaluate(() => openSantaGift());
  await expect(page.locator('#santa-gift-modal')).toBeHidden();
  expect(await page.evaluate(() => ({ cash: state.cash, maxHealth: state.maxHealth, health: state.health })))
    .toEqual({ cash: 5500, maxHealth: 160, health: 160 });

  // Import the backup code from before the Coal claim. The restored run can
  // play on, but Coal and its bonus stay used up for this player.
  await page.evaluate(code => {
    document.getElementById('backup-code-input').value = code;
    importBackupCode();
  }, backupBeforeCoal);
  expect(await page.evaluate(() => ({
    cash: state.cash,
    maxHealth: state.maxHealth,
    health: state.health,
    hasArmor: state.hasArmor,
    coal: state.coal,
    claim: state.santaClaim,
    granted: hasCoalBonusBeenGranted(),
  }))).toEqual({ cash: 500, maxHealth: 150, health: 150, hasArmor: true, coal: false, claim: null, granted: true });
  await page.locator('#trap-house-btn').click();
  await expect(page.locator('#trap-house-modal')).toBeVisible();
  await expect(page.locator('#santa-gift-btn')).toBeHidden();
  await page.evaluate(() => openSantaGift());
  await expect(page.locator('#santa-gift-modal')).toBeHidden();
  expect(await page.evaluate(() => ({ cash: state.cash, maxHealth: state.maxHealth, health: state.health, coal: state.coal })))
    .toEqual({ cash: 500, maxHealth: 150, health: 150, coal: false });

  // A new run during the naughty phase cannot claim Coal a second time.
  await page.evaluate(() => initGame());
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
  await page.locator('#trap-house-btn').click();
  await expect(page.locator('#trap-house-modal')).toBeVisible();
  await expect(page.locator('#santa-gift-btn')).toBeHidden();
  await page.evaluate(() => openSantaGift());
  await expect(page.locator('#santa-gift-modal')).toBeHidden();
  expect(await page.evaluate(() => ({
    cash: state.cash,
    maxHealth: state.maxHealth,
    health: state.health,
    coal: state.coal,
    claim: state.santaClaim,
  }))).toEqual({ cash: 2000, maxHealth: 100, health: 100, coal: false, claim: null });
});

test('Christmas phase: Trap House says "See what Santa brought me!" and the gift gives 1000 units of a random drug', async ({ page }) => {
  // Dec 26, 2026 9:00 AM EST. Math.random = 0 picks the first drug (COCAINE).
  await prepareMenu(page, '2026-12-26T14:00:00Z', { skipBoot: true, random: 0 });

  await page.goto('/');
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
  await expect(page.locator('#snow-layer')).toBeVisible();
  await expect(page.locator('#player-santa-hat')).toBeVisible();
  await expect(page.locator('#trap-house-event-label')).toHaveText('See what Santa brought me!');
  await expect(page.locator('#santa-teaser-modal')).toBeHidden();

  await page.locator('#trap-house-btn').click();
  await expect(page.locator('#trap-house-modal')).toBeVisible();
  const gift = page.locator('#santa-gift-btn');
  await expect(gift).toBeVisible();
  const firstSpot = await gift.boundingBox();
  await gift.click();

  const result = page.locator('#santa-gift-modal');
  await expect(result).toBeVisible();
  await expect(page.locator('#santa-gift-title')).toHaveText('Merry Christmas ya filthy animal!');
  await expect(page.locator('#santa-gift-text')).toContainText('1,000 units of COCAINE');
  expect(await page.evaluate(() => ({
    claim: state.santaClaim,
    units: state.inventory.cocaine,
    cash: state.cash,
    slots: getUsedSlots(),
  }))).toEqual({ claim: 'gift', units: 1000, cash: 2000, slots: 1000 });

  await page.locator('#santa-gift-ok').click();
  await expect(result).toBeHidden();
  await expect(gift).toBeHidden();
  await expect(page.locator('#trap-inventory')).toContainText('COCAINE');
  await expect(page.locator('#trap-inventory')).toContainText('x1000');

  // Santa visits once: reopening the Trap House shows no gift.
  await page.locator('#trap-house-modal [aria-label="Close Trap House"]').click();
  await page.locator('#trap-house-btn').click();
  await expect(page.locator('#santa-gift-btn')).toBeHidden();
  expect(typeof firstSpot.x).toBe('number');
});

test('after the event window the Christmas theme, music, labels, and gift are off', async ({ page }) => {
  // Dec 27, 2026 3:00 AM EST (the 30 hours are over).
  await prepareMenu(page, '2026-12-27T08:00:00Z', { skipBoot: true });

  await page.goto('/');
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#snow-layer')).toBeHidden();
  await expect(page.locator('#player-santa-hat')).toBeHidden();
  await expect(page.locator('#trap-santa-hat')).toBeHidden();
  await expect(page.locator('#trap-house-event-label')).toBeHidden();
  expect(await page.evaluate(() => ({
    phase: getSantaEventPhase(),
    theme: document.getElementById('game-container').dataset.christmasTheme,
    musicPaused: document.getElementById('santa-music').paused,
    jinglePaused: document.getElementById('santa-jingle').paused,
  }))).toEqual({ phase: 'ended', theme: 'off', musicPaused: true, jinglePaused: true });

  await page.locator('#trap-house-btn').click();
  await expect(page.locator('#trap-house-modal')).toBeVisible();
  await expect(page.locator('#santa-gift-btn')).toBeHidden();
});

test('event times are pinned to 8:00 PM EST Dec 25, midnight Dec 26, and 30 hours', async ({ page }) => {
  await prepareMenu(page, '2026-12-26T02:00:00Z');
  await page.goto('/');
  await expect(page.locator('#boot-screen')).toBeHidden();
  const phases = await page.evaluate(() => ({
    beforeStart: getSantaEventPhase(Date.UTC(2026, 11, 26, 0, 59, 59)), // 7:59:59 PM EST Dec 25
    startNaughty: getSantaEventPhase(Date.UTC(2026, 11, 26, 1, 0, 0)), // 8:00 PM EST Dec 25
    beforeMidnight: getSantaEventPhase(Date.UTC(2026, 11, 26, 4, 59, 59)), // 11:59:59 PM EST Dec 25
    midnightChristmas: getSantaEventPhase(Date.UTC(2026, 11, 26, 5, 0, 0)), // 12:00 AM EST Dec 26
    beforeEnd: getSantaEventPhase(Date.UTC(2026, 11, 27, 6, 59, 59)), // 1:59:59 AM EST Dec 27
    atEnd: getSantaEventPhase(Date.UTC(2026, 11, 27, 7, 0, 0)), // 2:00 AM EST Dec 27
  }));
  expect(phases).toEqual({
    beforeStart: 'off',
    startNaughty: 'naughty',
    beforeMidnight: 'naughty',
    midnightChristmas: 'christmas',
    beforeEnd: 'christmas',
    atEnd: 'ended',
  });
});
