const { test, expect, freezeClock, CLOCK_ISO } = require('./helpers/clock');

const SAVE_KEY = 'drugWarsSave';
const CAREER_KEY = 'drugWarsCareer';

async function prepareMenu(page, iso, { skipBoot = true, random = 0.99 } = {}) {
  await freezeClock(page, iso);
  await page.addInitScript(({ skip, roll }) => {
    Math.random = () => roll;
    try {
      localStorage.setItem('drugWarsHowToSeen', '1');
      if (skip) sessionStorage.setItem('drugWarsBootSkipped', '1');
    } catch {}
  }, { skip: skipBoot, roll: random });
}

async function playNaughtyPathAndClaim(page) {
  await page.locator('#santa-gift-btn').click();
  await expect(page.locator('#santa-naughty-modal')).toBeVisible();
  const returnBtn = page.locator('#santa-naughty-return');
  await expect(returnBtn).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('#santa-naughty-gif')).toBeHidden();
  await expect(page.locator('#santa-naughty-end')).toBeVisible();
  await returnBtn.click();
  const dream = page.locator('#santa-dream-modal');
  await expect(dream).toBeVisible();
  await expect(page.locator('#santa-dream-title')).toHaveText('Did I dream that?');
  await page.locator('#santa-dream-claim-btn').click();
  await expect(dream).toBeHidden();
}

function getCareer(page) {
  return page.evaluate(key => JSON.parse(localStorage.getItem(key)), CAREER_KEY);
}

function isJinglePaused(page) {
  return page.evaluate(() => document.getElementById('santa-jingle').paused);
}

test('before the event starts the snow and Santa hats show, but event music, labels, and gift stay off', async ({ page }) => {
  // Dec 24, 2026 11:30 PM EST.
  await prepareMenu(page, CLOCK_ISO.santaBefore, { skipBoot: true });

  await page.goto('/');
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
  await expect(page.locator('#snow-layer')).toBeVisible();
  await expect.poll(() => page.locator('#snow-layer .snowflake').count()).toBeGreaterThan(10);
  await expect(page.locator('#player-santa-hat')).toBeVisible();
  await expect(page.locator('#trap-santa-hat')).toHaveClass(/^(?!.*hidden)/);
  await expect(page.locator('#trap-house-event-label')).toBeHidden();
  expect(await page.evaluate(() => ({
    phase: getSantaEventPhase(),
    theme: document.getElementById('game-container').dataset.christmasTheme,
    musicPaused: document.getElementById('santa-music').paused,
    jinglePaused: document.getElementById('santa-jingle').paused,
  }))).toEqual({ phase: 'off', theme: 'on', musicPaused: true, jinglePaused: true });

  await page.locator('#trap-house-btn').click();
  await expect(page.locator('#trap-house-modal')).toBeVisible();
  await expect(page.locator('#trap-santa-hat')).toBeVisible();
  await expect(page.locator('#santa-gift-btn')).toBeHidden();
});

test('teaser phase: Enter Miami shows the Santa teaser with jingle bells for all of Dec 25 until 10:00 PM EST', async ({ page }) => {
  test.setTimeout(45_000);
  // Dec 25, 2026 9:00 PM EST.
  await prepareMenu(page, CLOCK_ISO.santaTeaser, { skipBoot: false });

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

  // The naughty path is not live yet: no gift in the Trap House before 10:00 PM EST.
  await page.locator('#trap-house-btn').click();
  await expect(page.locator('#trap-house-modal')).toBeVisible();
  await expect(page.locator('#trap-santa-hat')).toBeVisible();
  await expect(page.locator('#santa-gift-btn')).toBeHidden();
});

test('naughty phase: the Trap House gift plays the GIF, freezes on its last frame, asks "Did I dream that?", then awards Coal, $5,000, and the achievement', async ({ page }) => {
  test.setTimeout(45_000);
  // Dec 25, 2026 10:30 PM EST.
  await prepareMenu(page, CLOCK_ISO.santaNaughty, { skipBoot: true });

  await page.goto('/');
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
  await expect(page.locator('#santa-teaser-modal')).toBeHidden();
  await expect(page.locator('#trap-house-event-label')).toHaveText('Look for Santa');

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

  // Tapping the gift plays the naughty animation. No reward is given yet.
  await gift.click();
  const naughty = page.locator('#santa-naughty-modal');
  const naughtyGif = page.locator('#santa-naughty-gif');
  const naughtyEnd = page.locator('#santa-naughty-end');
  const returnBtn = page.locator('#santa-naughty-return');
  await expect(naughty).toBeVisible();
  await expect(naughtyGif).toBeVisible();
  await expect(naughtyEnd).toBeHidden();
  await expect(returnBtn).toBeHidden();
  await expect(page.locator('#santa-gift-modal')).toBeHidden();
  expect(await page.evaluate(() => ({
    cash: state.cash,
    coal: state.coal,
    claim: state.santaClaim,
    slots: getUsedSlots(),
  }))).toEqual({ cash: 2000, coal: false, claim: null, slots: 0 });
  expect((await getCareer(page)).badges.bad_bad_man).toBeUndefined();

  // When the GIF ends, the final frame stays on screen and the return button appears.
  await expect(returnBtn).toBeVisible({ timeout: 15_000 });
  await expect(naughtyGif).toBeHidden();
  await expect(naughtyEnd).toBeVisible();
  await expect.poll(() => page.evaluate(() => {
    const img = document.getElementById('santa-naughty-end');
    return img.complete && img.naturalWidth;
  })).toBe(640);

  // The return button brings the player to the main screen with the "Did I dream that?" modal.
  await returnBtn.click();
  await expect(naughty).toBeHidden();
  await expect(trapModal).toBeHidden();
  await expect(page.locator('#main-play-space')).toBeVisible();
  const dream = page.locator('#santa-dream-modal');
  await expect(dream).toBeVisible();
  await expect(page.locator('#santa-dream-title')).toHaveText('Did I dream that?');
  const claimBtn = page.locator('#santa-dream-claim-btn');
  await expect(claimBtn).toHaveText('Your pocket feels heavier...');
  const btnBox = await claimBtn.boundingBox();
  const dialogBox = await page.locator('#santa-dream-modal > div').boundingBox();
  expect(Math.abs((btnBox.x + btnBox.width / 2) - (dialogBox.x + dialogBox.width / 2))).toBeLessThan(2);
  expect(dialogBox.y + dialogBox.height - (btnBox.y + btnBox.height)).toBeLessThan(32);
  expect(await page.evaluate(() => ({
    cash: state.cash,
    coal: state.coal,
    claim: state.santaClaim,
    slots: getUsedSlots(),
  }))).toEqual({ cash: 2000, coal: false, claim: null, slots: 0 });

  // Pressing "Your pocket feels heavier..." awards the Coal item, $5,000, and the achievement.
  await claimBtn.click();
  await expect(dream).toBeHidden();
  await expect(page.locator('#game-message-text')).toHaveText('Your pocket feels heavier... You got COAL, $5,000 cash, and the achievement "You\'re a bad, bad man!" (+20% to all weapons and armor).');
  expect(await page.evaluate(() => ({
    cash: state.cash,
    coal: state.coal,
    claim: state.santaClaim,
    slots: getUsedSlots(),
    badge: Boolean(loadCareerData().badges.bad_bad_man),
  }))).toEqual({ cash: 7000, coal: true, claim: 'coal', slots: 0, badge: true });

  // Coal shows in the Trap House inventory and the achievement shows in Career & Badges.
  await page.locator('#trap-house-btn').click();
  await expect(trapModal).toBeVisible();
  await expect(gift).toBeHidden();
  await expect(page.locator('#trap-inventory-coal')).toBeVisible();
  await expect(page.locator('#trap-inventory-coal')).toContainText('COAL');
  await expect(page.locator('#trap-inventory-coal')).toContainText('You\'re a bad, bad man');
  await expect(page.locator('#trap-coat')).toHaveText('0 / 100');
  await expect(page.locator('#trap-career-badges')).toHaveText('1 / 15 BADGES');
  await page.locator('#open-career-btn').click();
  await expect(page.locator('#career-modal')).toBeVisible();
  const badgeRow = page.locator('#career-badge-list [data-badge="bad_bad_man"]');
  await expect(badgeRow).toContainText('UNLOCKED');
  await expect(badgeRow).toContainText("YOU'RE A BAD, BAD MAN!");
  await expect(badgeRow).toContainText('+20% to all weapons and armor');
  await page.locator('#career-modal [aria-label="Close Career"]').click();
  await expect(trapModal).toBeVisible();
  await expect(page.locator('#trap-inventory-coal')).toBeVisible();
  await page.locator('#trap-house-modal [aria-label="Close Trap House"]').click();
  await expect(trapModal).toBeHidden();

  // Coal does not count as a drug for coat slots, and it boosts weapons and armor by 20%.
  const bonus = await page.evaluate(() => {
    const noWeapon = getPoliceFightOdds();
    state.weapon = '.38 Special';
    const odds38 = getPoliceFightOdds();
    state.weapon = '9mm Handgun';
    const odds9mm = getPoliceFightOdds();
    state.weapon = 'Uzi';
    const oddsUzi = getPoliceFightOdds();
    state.weapon = 'MAC 10';
    const oddsMac10 = getPoliceFightOdds();
    state.weapon = '12 Gauge Shotgun';
    const oddsShotgun = getPoliceFightOdds();
    state.weapon = 'SXP 20 Gauge Tactical Shotgun';
    const oddsSxp = getPoliceFightOdds();
    state.weapon = 'Colt M16 Rifle';
    const oddsM16 = getPoliceFightOdds();
    state.weapon = 'No Weapon';
    state.cash = 5000;
    buyArmor();
    return { noWeapon, odds38, odds9mm, oddsUzi, oddsMac10, oddsShotgun, oddsSxp, oddsM16, armorBonus: getArmorHealthBonus(), maxHealth: state.maxHealth };
  });
  expect(bonus.noWeapon).toBeCloseTo(0.15, 5);
  expect(bonus.odds38).toBeCloseTo(0.48, 5);
  expect(bonus.odds9mm).toBeCloseTo(0.66, 5);
  expect(bonus.oddsUzi).toBeCloseTo(0.78, 5);
  expect(bonus.oddsMac10).toBeCloseTo(0.84, 5);
  expect(bonus.oddsShotgun).toBeCloseTo(0.9, 5);
  // The SXP damage reaches 108 with Coal, which is clamped to the 95 damage cap.
  expect(bonus.oddsSxp).toBeCloseTo(0.95, 5);
  // The M16 reaches 100 damage with its own cap, so it wins every police fight.
  expect(bonus.oddsM16).toBeCloseTo(1, 5);
  expect(bonus.armorBonus).toBe(60);
  expect(bonus.maxHealth).toBe(160);

  // The coal, money, claim, and achievement survive a reload.
  const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), SAVE_KEY);
  expect(saved).toMatchObject({ coal: true, santaClaim: 'coal' });
  await page.evaluate(() => sessionStorage.setItem('drugWarsBootSkipped', '1'));
  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  expect(await page.evaluate(() => ({ cash: state.cash, coal: state.coal, claim: state.santaClaim, maxHealth: state.maxHealth, armor: state.hasArmor, badge: Boolean(loadCareerData().badges.bad_bad_man) })))
    .toMatchObject({ coal: true, claim: 'coal', badge: true });
  await page.locator('#trap-house-btn').click();
  await expect(page.locator('#santa-gift-btn')).toBeHidden();
  await expect(page.locator('#trap-inventory-coal')).toBeVisible();
});

test('Coal bonus is granted once per player: reload, loaded save, backup import, and new run cannot grant it again', async ({ page }) => {
  test.setTimeout(75_000);
  // Dec 25, 2026 10:30 PM EST (naughty phase).
  await prepareMenu(page, CLOCK_ISO.santaNaughty, { skipBoot: true });
  await page.goto('/');
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');

  // Buy armor ($1,500), then save a backup code from before the Coal claim.
  await page.evaluate(() => buyArmor());
  await expect.poll(() => page.evaluate(() => state.hasArmor)).toBe(true);
  expect(await page.evaluate(() => ({ cash: state.cash, maxHealth: state.maxHealth, health: state.health })))
    .toEqual({ cash: 500, maxHealth: 150, health: 150 });
  const backupBeforeCoal = await page.evaluate(() => buildBackupCode());

  // Claim Coal once: +$5,000 cash, +10 armor health, and the achievement.
  await page.locator('#trap-house-btn').click();
  await expect(page.locator('#trap-house-modal')).toBeVisible();
  await playNaughtyPathAndClaim(page);
  expect(await page.evaluate(() => ({
    cash: state.cash,
    maxHealth: state.maxHealth,
    health: state.health,
    coal: state.coal,
    claim: state.santaClaim,
    granted: hasCoalBonusBeenGranted(),
    badge: Boolean(loadCareerData().badges.bad_bad_man),
  }))).toEqual({ cash: 5500, maxHealth: 160, health: 160, coal: true, claim: 'coal', granted: true, badge: true });

  // Reload a saved run that owns Coal but has no claim marker, no player flag,
  // and no achievement badge. Loading must not grant the cash or armor bonus
  // again, and it restores the achievement for the saved Coal item.
  await page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem('drugWarsSave'));
    delete saved.santaClaim;
    localStorage.removeItem('drugWarsCoalBonusGranted');
    localStorage.setItem('drugWarsSave', JSON.stringify(saved));
    const career = JSON.parse(localStorage.getItem('drugWarsCareer'));
    delete career.badges.bad_bad_man;
    localStorage.setItem('drugWarsCareer', JSON.stringify(career));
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
    badge: Boolean(loadCareerData().badges.bad_bad_man),
  }))).toEqual({ cash: 5500, maxHealth: 160, health: 160, coal: true, claim: 'coal', granted: true, badge: true });
  await page.locator('#trap-house-btn').click();
  await expect(page.locator('#trap-house-modal')).toBeVisible();
  await expect(page.locator('#santa-gift-btn')).toBeHidden();
  await page.evaluate(() => openSantaGift());
  await expect(page.locator('#santa-naughty-modal')).toBeHidden();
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
  await expect(page.locator('#santa-naughty-modal')).toBeHidden();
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
  await expect(page.locator('#santa-naughty-modal')).toBeHidden();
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
  await prepareMenu(page, CLOCK_ISO.santaChristmas, { skipBoot: true, random: 0 });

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
  // Dec 27, 2026 12:30 PM EST (the event ended at noon).
  await prepareMenu(page, CLOCK_ISO.santaEnded, { skipBoot: true });

  await page.goto('/');
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#snow-layer')).toBeHidden();
  await expect(page.locator('#player-santa-hat')).toBeHidden();
  await expect(page.locator('#trap-santa-hat')).toBeHidden();
  await expect(page.locator('#trap-house-event-label')).toBeHidden();
  await expect(page.locator('#santa-naughty-modal')).toBeHidden();
  await expect(page.locator('#santa-dream-modal')).toBeHidden();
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

test('New Year greeting appears after login and hides on input without claiming', async ({ page }) => {
  await prepareMenu(page, CLOCK_ISO.newYearActive, { skipBoot: true, random: 0 });
  await page.goto('/');
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');

  // The greeting opens by itself after a short delay.
  const modal = page.locator('#newyear-gift-modal');
  await expect(modal).toBeVisible({ timeout: 4000 });
  await expect(page.locator('#newyear-gift-title')).toHaveText('Happy New Year!');
  await expect(page.locator('#newyear-gift-text')).toContainText('5,000 grams of COCAINE');
  expect(await page.evaluate(() => ({
    claim: state.newYearClaim,
    prize: state.newYearPrize,
    units: state.inventory.cocaine,
  }))).toEqual({ claim: null, prize: 'cocaine', units: 0 });

  // A key press hides the greeting, and it does not come back by itself.
  await page.keyboard.press('Escape');
  await expect(modal).toBeHidden();
  await page.waitForTimeout(2000);
  await expect(modal).toBeHidden();
  expect(await page.evaluate(() => ({ claim: state.newYearClaim, units: state.inventory.cocaine })))
    .toEqual({ claim: null, units: 0 });
});

test('New Year gift unlocks "New Year, Same Hustle" and gives 100 scent sprays once', async ({ page }) => {
  // Jan 2, 2027 10:00 AM EST. Math.random = 0 picks the COCAINE prize.
  await prepareMenu(page, CLOCK_ISO.newYearActive, { skipBoot: true, random: 0 });
  await page.goto('/');
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');

  // Claim the New Year gift: prize, achievement, and 100 scent sprays.
  await page.evaluate(() => showNewYearGift());
  const modal = page.locator('#newyear-gift-modal');
  await expect(modal).toBeVisible();
  await page.locator('#newyear-claim-btn').click();
  await expect(modal).toBeHidden();
  await expect(page.locator('#game-message-text')).toHaveText('You got the achievement "New Year, Same Hustle" and 100 scent sprays.');
  expect(await page.evaluate(() => ({
    claim: state.newYearClaim,
    scentSpray: state.scentSpray,
    badge: Boolean(loadCareerData().badges.new_year_same_hustle),
  }))).toEqual({ claim: 'gift', scentSpray: 100, badge: true });

  // The achievement shows in Career & Badges.
  await page.locator('#trap-house-btn').click();
  await expect(page.locator('#trap-house-modal')).toBeVisible();
  await expect(page.locator('#trap-career-badges')).toHaveText('1 / 15 BADGES');
  await page.locator('#open-career-btn').click();
  await expect(page.locator('#career-modal')).toBeVisible();
  const badgeRow = page.locator('#career-badge-list [data-badge="new_year_same_hustle"]');
  await expect(badgeRow).toContainText('UNLOCKED');
  await expect(badgeRow).toContainText('New Year, Same Hustle');
  await expect(badgeRow).toContainText('100 scent sprays for travel');
  await page.locator('#career-modal [aria-label="Close Career"]').click();
  await page.locator('#trap-house-modal [aria-label="Close Trap House"]').click();
  await expect(page.locator('#trap-house-modal')).toBeHidden();

  // The sprays and achievement survive a reload, and the gift cannot be claimed again.
  await page.evaluate(() => sessionStorage.setItem('drugWarsBootSkipped', '1'));
  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  expect(await page.evaluate(() => ({
    claim: state.newYearClaim,
    prize: state.newYearPrize,
    cash: state.cash,
    bank: state.bank,
    units: state.inventory.cocaine,
    scentSpray: state.scentSpray,
    badge: Boolean(loadCareerData().badges.new_year_same_hustle),
  }))).toEqual({ claim: 'gift', prize: 'cocaine', cash: 2000, bank: 10000, units: 5000, scentSpray: 100, badge: true });
  await page.evaluate(() => claimNewYearGift());
  expect(await page.evaluate(() => ({
    bank: state.bank,
    units: state.inventory.cocaine,
    scentSpray: state.scentSpray,
  }))).toEqual({ bank: 10000, units: 5000, scentSpray: 100 });
  await page.waitForTimeout(2000);
  await expect(page.locator('#newyear-gift-modal')).toBeHidden();

  // A new run can claim the gift again, but it cannot grant the 100 sprays again.
  await page.evaluate(() => initGame());
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
  await page.evaluate(() => showNewYearGift());
  await expect(page.locator('#newyear-gift-modal')).toBeVisible();
  await page.locator('#newyear-claim-btn').click();
  await expect(page.locator('#newyear-gift-modal')).toBeHidden();
  expect(await page.evaluate(() => ({
    scentSpray: state.scentSpray,
    badge: Boolean(loadCareerData().badges.new_year_same_hustle),
  }))).toEqual({ scentSpray: 0, badge: true });
});

test('RESTART shows as an event prize with a description in the Trap House stash', async ({ page }) => {
  // Jan 2, 2027 10:00 AM EST. Math.random = 0.6 picks the RESTART prize.
  await prepareMenu(page, CLOCK_ISO.newYearActive, { skipBoot: true, random: 0.6 });
  await page.goto('/');
  await expect(page.locator('#boot-screen')).toBeHidden();
  await page.evaluate(() => showNewYearGift());
  await expect(page.locator('#newyear-gift-modal')).toBeVisible();
  await expect(page.locator('#newyear-gift-text')).toContainText('5,000 grams of RESTART');
  await page.locator('#newyear-claim-btn').click();
  await expect(page.locator('#newyear-gift-modal')).toBeHidden();

  // The Trap House inventory marks RESTART as an event prize and explains it.
  await page.locator('#trap-house-btn').click();
  await expect(page.locator('#trap-house-modal')).toBeVisible();
  const restartRow = page.locator('#trap-inventory-restart');
  await expect(restartRow).toContainText('RESTART');
  await expect(restartRow).toContainText('x5000');
  await expect(restartRow).toContainText('EVENT PRIZE');
  await expect(restartRow).toContainText('Use TEST YOUR STASH to clear your high, come-down, and addiction.');

  // TEST YOUR STASH shows the same badge and use text.
  await page.locator('#test-stash-btn').click();
  const testerRow = page.locator('#stash-tester [data-stash-drug="restart"]');
  await expect(testerRow).toBeVisible();
  await expect(testerRow).toContainText('EVENT PRIZE');
  await expect(testerRow).toContainText('Event prize. No day passes. No cash cost.');
});

test('New Year event is off before Jan 2, active on Jan 2, and ended on Jan 3', async ({ page }) => {
  await prepareMenu(page, CLOCK_ISO.newYearActive, { skipBoot: true });
  await page.goto('/');
  await expect(page.locator('#boot-screen')).toBeHidden();
  const phases = await page.evaluate(() => ({
    beforeStart: getNewYearEventPhase(Date.UTC(2027, 0, 2, 4, 59, 59)), // 11:59:59 PM EST Jan 1
    atStart: getNewYearEventPhase(Date.UTC(2027, 0, 2, 5, 0, 0)), // 12:00 AM EST Jan 2
    beforeEnd: getNewYearEventPhase(Date.UTC(2027, 0, 3, 4, 59, 59)), // 11:59:59 PM EST Jan 2
    atEnd: getNewYearEventPhase(Date.UTC(2027, 0, 3, 5, 0, 0)), // 12:00 AM EST Jan 3
  }));
  expect(phases).toEqual({ beforeStart: 'off', atStart: 'active', beforeEnd: 'active', atEnd: 'ended' });
});

test('outside the New Year window there is no greeting and no gift', async ({ page }) => {
  await prepareMenu(page, CLOCK_ISO.newYearEve, { skipBoot: true, random: 0 });
  await page.goto('/');
  await expect(page.locator('#boot-screen')).toBeHidden();
  await page.waitForTimeout(2000);
  await expect(page.locator('#newyear-gift-modal')).toBeHidden();
  await page.evaluate(() => showNewYearGift());
  await expect(page.locator('#newyear-gift-modal')).toBeHidden();
  await page.evaluate(() => claimNewYearGift());
  expect(await page.evaluate(() => ({
    claim: state.newYearClaim,
    prize: state.newYearPrize,
    units: state.inventory.cocaine,
    bank: state.bank,
  }))).toEqual({ claim: null, prize: null, units: 0, bank: 0 });
});

test('both holidays run on the shared event registry and report the active event', async ({ page }) => {
  await prepareMenu(page, CLOCK_ISO.santaChristmas, { skipBoot: true });
  await page.goto('/');
  await expect(page.locator('#boot-screen')).toBeHidden();
  const info = await page.evaluate(() => ({
    ids: getHolidayEventIds(),
    santaActive: getActiveHolidayEvent(Date.UTC(2026, 11, 26, 14, 0, 0)),
    newYearActive: getActiveHolidayEvent(Date.UTC(2027, 0, 2, 15, 0, 0)),
    noneActive: getActiveHolidayEvent(Date.UTC(2026, 5, 15, 12, 0, 0)),
    santaPhases: getHolidayEvent('santa').phases.map(phase => phase.id),
    newYearPhases: getHolidayEvent('newYear').phases.map(phase => phase.id),
    newYearBefore: getHolidayEventPhase('newYear', Date.UTC(2027, 0, 2, 4, 59, 59)),
  }));
  expect(info).toEqual({
    ids: ['santa', 'newYear'],
    santaActive: 'santa',
    newYearActive: 'newYear',
    noneActive: null,
    santaPhases: ['teaser', 'naughty', 'christmas'],
    newYearPhases: ['active'],
    newYearBefore: 'off',
  });
});

test('event times are pinned to midnight Dec 25, 10:00 PM EST Dec 25, midnight Dec 26, and noon Dec 27', async ({ page }) => {
  await prepareMenu(page, '2026-12-26T02:00:00Z');
  await page.goto('/');
  await expect(page.locator('#boot-screen')).toBeHidden();
  const phases = await page.evaluate(() => ({
    beforeStart: getSantaEventPhase(Date.UTC(2026, 11, 25, 4, 59, 59)), // 11:59:59 PM EST Dec 24
    startTeaser: getSantaEventPhase(Date.UTC(2026, 11, 25, 5, 0, 0)), // 12:00 AM EST Dec 25
    beforeEvent: getSantaEventPhase(Date.UTC(2026, 11, 26, 2, 59, 59)), // 9:59:59 PM EST Dec 25
    startNaughty: getSantaEventPhase(Date.UTC(2026, 11, 26, 3, 0, 0)), // 10:00 PM EST Dec 25
    beforeMidnight: getSantaEventPhase(Date.UTC(2026, 11, 26, 4, 59, 59)), // 11:59:59 PM EST Dec 25
    midnightChristmas: getSantaEventPhase(Date.UTC(2026, 11, 26, 5, 0, 0)), // 12:00 AM EST Dec 26
    beforeEnd: getSantaEventPhase(Date.UTC(2026, 11, 27, 16, 59, 59)), // 11:59:59 AM EST Dec 27
    atEnd: getSantaEventPhase(Date.UTC(2026, 11, 27, 17, 0, 0)), // 12:00 PM EST Dec 27
  }));
  expect(phases).toEqual({
    beforeStart: 'off',
    startTeaser: 'teaser',
    beforeEvent: 'teaser',
    startNaughty: 'naughty',
    beforeMidnight: 'naughty',
    midnightChristmas: 'christmas',
    beforeEnd: 'christmas',
    atEnd: 'ended',
  });
});
