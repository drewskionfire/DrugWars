const { test, expect } = require('@playwright/test');

test('intro credits type and fade, splash loads for about 5 seconds, then Enter Miami 1986 opens the game', async ({ page, baseURL }) => {
  test.setTimeout(45_000);
  const errors = [];
  const externalRequests = [];

  page.on('pageerror', error => errors.push(`pageerror: ${error.message}`));
  page.on('console', message => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`);
  });
  await page.route('**/*', route => {
    const url = route.request().url();
    if (url.startsWith(baseURL) || url.startsWith('data:')) return route.continue();
    externalRequests.push(url);
    return route.abort();
  });

  await page.goto('/');

  // Intro starts before the game is revealed.
  await expect(page.locator('#boot-screen')).toBeVisible();
  await expect(page.locator('#intro-screen')).toBeVisible();
  await expect(page.locator('#splash-screen')).toBeHidden();
  await expect(page.locator('#enter-miami-btn')).toBeHidden();
  const skipButton = page.locator('#skip-boot-btn');
  await expect(skipButton).toBeVisible();
  await expect(skipButton).toContainText('Skip intro');
  const skipBox = await skipButton.boundingBox();
  expect(skipBox).toBeTruthy();
  expect(skipBox.width).toBeLessThan(160);
  expect(skipBox.height).toBeLessThan(48);

  const introStyle = await page.evaluate(() => {
    const credits = document.getElementById('intro-credits');
    const style = getComputedStyle(credits);
    return {
      fontFamily: style.fontFamily,
      textAlign: style.textAlign,
      screenBackground: getComputedStyle(document.getElementById('intro-screen')).backgroundColor,
    };
  });
  expect(introStyle.fontFamily.toLowerCase()).toMatch(/mono|courier|consolas|menlo/);
  expect(introStyle.textAlign).toBe('center');

  // "Produced by" types out, pauses, and fades.
  await expect(page.locator('#intro-text-1')).toHaveText('Produced by', { timeout: 4000 });
  await expect(page.locator('#intro-line-1')).toHaveClass(/is-faded/, { timeout: 2500 });

  // "ONFiRe Studios" then types on the first line.
  await expect(page.locator('#intro-text-1')).toHaveText('ONFiRe Studios', { timeout: 5000 });
  await expect(page.locator('#intro-line-1')).not.toHaveClass(/is-faded/);

  // Second credit appears on the next line down and types out.
  await expect(page.locator('#intro-line-2')).toBeVisible({ timeout: 3000 });
  await expect(page.locator('#intro-text-2')).toHaveText('Powered by NerdyBirdy Integrated Systems 2026', { timeout: 6000 });
  const creditLayout = await page.evaluate(() => {
    const first = document.getElementById('intro-line-1').getBoundingClientRect();
    const second = document.getElementById('intro-line-2').getBoundingClientRect();
    return {
      firstLineText: document.getElementById('intro-text-1').textContent,
      firstBottom: first.bottom,
      secondTop: second.top,
    };
  });
  expect(creditLayout.firstLineText).toBe('ONFiRe Studios');
  expect(creditLayout.secondTop).toBeGreaterThanOrEqual(creditLayout.firstBottom - 1);

  // The credits fade out, then the splash screen pops up.
  await expect(page.locator('#intro-credits')).toHaveClass(/is-faded/, { timeout: 3000 });
  await expect(page.locator('#splash-screen')).toBeVisible({ timeout: 3000 });
  const splashShownAt = Date.now();
  await expect(page.locator('#intro-screen')).toBeHidden();
  await expect(skipButton).toBeVisible();

  const getMusicState = () => page.evaluate(() => {
    const music = document.getElementById('splash-music');
    const button = document.getElementById('splash-music-btn');
    const rect = button.getBoundingClientRect();
    return {
      paused: music.paused,
      currentTime: music.currentTime,
      volume: music.volume,
      loop: music.loop,
      preload: music.preload,
      src: music.getAttribute('src'),
      playingClass: button.classList.contains('is-playing'),
      blockedClass: button.classList.contains('is-blocked'),
      label: document.getElementById('splash-music-label').textContent,
      buttonVisible: rect.width > 0 && rect.height > 0,
    };
  });

  const splash = await page.evaluate(() => {
    const img = document.getElementById('splash-bg');
    const bar = document.getElementById('loading-bar-wrap').getBoundingClientRect();
    return {
      naturalWidth: img.naturalWidth,
      naturalHeight: img.naturalHeight,
      objectFit: getComputedStyle(img).objectFit,
      barTop: bar.top,
      barBottom: bar.bottom,
      viewportHeight: window.innerHeight,
      barVisible: !document.getElementById('loading-bar-wrap').classList.contains('hidden'),
      buttonHidden: document.getElementById('enter-miami-btn').classList.contains('hidden'),
    };
  });
  expect(splash.naturalWidth).toBe(736);
  expect(splash.naturalHeight).toBe(1104);
  expect(splash.objectFit).toBe('cover');
  expect(splash.barVisible).toBe(true);
  expect(splash.buttonHidden).toBe(true);
  expect(splash.barTop).toBeGreaterThan(splash.viewportHeight / 2);
  expect(splash.barBottom).toBeLessThanOrEqual(splash.viewportHeight + 1);

  // Loading gibberish flashes and the progress bar moves.
  const firstLog = await page.locator('#loading-log').textContent();
  await expect(page.locator('#loading-log')).not.toHaveText(firstLog, { timeout: 2000 });
  const initialPercent = await page.evaluate(() => parseFloat(document.getElementById('loading-bar-fill').style.width) || 0);
  await expect.poll(
    () => page.evaluate(() => parseFloat(document.getElementById('loading-bar-fill').style.width) || 0),
    { timeout: 2000 }
  ).toBeGreaterThan(initialPercent + 5);

  // Splash music: the 80s synthwave loop plays when allowed, or starts on the first tap.
  const initialMusic = await getMusicState();
  expect(initialMusic.src).toBe('./assets/splash-music.mp3');
  expect(initialMusic.loop).toBe(true);
  expect(initialMusic.preload).toBe('auto');
  expect(initialMusic.buttonVisible).toBe(true);
  await expect.poll(async () => {
    const music = await getMusicState();
    return music.playingClass || music.blockedClass;
  }, { timeout: 2000 }).toBe(true);
  const readyMusic = await getMusicState();
  if (readyMusic.paused) {
    expect(readyMusic.blockedClass).toBe(true);
    expect(readyMusic.label).toBe('TAP FOR SOUND');
    await page.locator('#splash-music-btn').click();
  } else {
    expect(readyMusic.playingClass).toBe(true);
  }
  await expect.poll(async () => {
    const music = await getMusicState();
    return !music.paused && music.currentTime > 0;
  }, { timeout: 4000 }).toBe(true);
  const playingMusic = await getMusicState();
  expect(playingMusic.playingClass).toBe(true);
  expect(playingMusic.blockedClass).toBe(false);
  expect(playingMusic.label).toBe('SYNTHWAVE FM 86');

  // Music pauses when the tab goes to the background and resumes when it returns.
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect.poll(async () => (await getMusicState()).paused, { timeout: 1000 }).toBe(true);
  const pausedMusic = await getMusicState();
  expect(pausedMusic.currentTime).toBeGreaterThan(0);
  await page.waitForTimeout(150);
  const stillPausedMusic = await getMusicState();
  expect(stillPausedMusic.paused).toBe(true);
  expect(Math.abs(stillPausedMusic.currentTime - pausedMusic.currentTime)).toBeLessThan(0.02);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect.poll(async () => {
    const music = await getMusicState();
    return !music.paused && music.currentTime > pausedMusic.currentTime;
  }, { timeout: 3000 }).toBe(true);

  // Bar fills for about 5 seconds, then turns into the Enter button.
  await expect(page.locator('#enter-miami-btn')).toBeVisible({ timeout: 7000 });
  const loadElapsed = Date.now() - splashShownAt;
  expect(loadElapsed).toBeGreaterThanOrEqual(4000);
  expect(loadElapsed).toBeLessThanOrEqual(6800);
  await expect(page.locator('#enter-miami-btn')).toHaveText('Enter Miami 1986');
  await expect(page.locator('#loading-bar-wrap')).toBeHidden();
  const finished = await page.evaluate(() => ({
    fill: document.getElementById('loading-bar-fill').style.width,
    percent: document.getElementById('loading-percent').textContent,
    log: document.getElementById('loading-log').textContent,
  }));
  expect(finished.fill).toBe('100%');
  expect(finished.percent).toBe('100%');
  expect(finished.log).toBe('> ALL ASSETS LOADED // READY TO DRIVE');

  // The sound control pauses and resumes the loop.
  await page.locator('#splash-music-btn').click();
  await expect.poll(async () => (await getMusicState()).paused, { timeout: 2000 }).toBe(true);
  const mutedMusic = await getMusicState();
  expect(mutedMusic.playingClass).toBe(false);
  expect(mutedMusic.label).toBe('SOUND OFF');
  await page.locator('#splash-music-btn').click();
  await expect.poll(async () => {
    const music = await getMusicState();
    return !music.paused && music.currentTime > 0;
  }, { timeout: 3000 }).toBe(true);

  // Enter button fades the music out, then loads the main game menu and starts the game.
  await page.evaluate(() => {
    const music = document.getElementById('splash-music');
    window.__splashMusicSamples = [];
    window.__splashMusicSampleTimer = setInterval(() => {
      window.__splashMusicSamples.push({ paused: music.paused, volume: music.volume });
    }, 15);
  });
  await page.locator('#enter-miami-btn').click();
  await expect.poll(async () => (await getMusicState()).paused, { timeout: 1500 }).toBe(true);
  const fade = await page.evaluate(() => {
    clearInterval(window.__splashMusicSampleTimer);
    const music = document.getElementById('splash-music');
    return {
      samples: window.__splashMusicSamples,
      volume: music.volume,
      currentTime: music.currentTime,
    };
  });
  expect(fade.volume).toBeCloseTo(0.55, 5);
  expect(fade.currentTime).toBe(0);
  expect(fade.samples.some(sample => sample.volume > 0.02 && sample.volume < 0.5)).toBe(true);
  const stoppedMusic = await getMusicState();
  expect(stoppedMusic.playingClass).toBe(false);
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#splash-screen')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
  await expect(page.locator('#current-location')).toHaveText('THE BRONX');
  await expect(page.locator('#stat-cash')).toHaveText('$2,000');
  await expect(page.locator('#stat-debt')).toHaveText('$5,500');
  await expect(page.locator('#stat-health')).toHaveText('100/100');
  await expect(page.locator('#stat-weapon')).toHaveText('No Weapon');
  await page.locator('#nav-market').click();
  await expect(page.locator('#street-market-modal')).toBeVisible();
  await expect(page.locator('#market-list > div')).toHaveCount(8);
  await page.locator('#street-market-modal [aria-label="Close Street Market"]').click();
  await expect(page.locator('#street-market-modal')).toBeHidden();

  expect(externalRequests).toEqual([]);
  expect(errors).toEqual([]);
});

test('Skip intro control skips boot from intro and loading, and reloads skip boot for the session', async ({ page }) => {
  test.setTimeout(30_000);
  await page.goto('/');
  const skipButton = page.locator('#skip-boot-btn');
  await expect(skipButton).toBeVisible();
  await expect(skipButton).toContainText('Skip intro');

  // The control stays available on the loading screen and skips straight into the game.
  await expect(page.locator('#splash-screen')).toBeVisible({ timeout: 12_000 });
  await expect(skipButton).toBeVisible();
  await skipButton.click();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
  await expect(page.locator('#current-location')).toHaveText('THE BRONX');
  expect(await page.evaluate(() => sessionStorage.getItem('drugWarsBootSkipped'))).toBe('1');
  await expect.poll(async () => page.evaluate(() => document.getElementById('splash-music').paused), { timeout: 1500 }).toBe(true);

  // A reload in the same browser session skips the boot sequence.
  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden({ timeout: 1500 });
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
  await expect(page.locator('#splash-music')).toHaveJSProperty('paused', true);

  // Without the session flag, the intro returns and its skip control also works.
  await page.evaluate(() => sessionStorage.removeItem('drugWarsBootSkipped'));
  await page.reload();
  await expect(page.locator('#boot-screen')).toBeVisible();
  await expect(page.locator('#intro-screen')).toBeVisible();
  await expect(skipButton).toBeVisible();
  await skipButton.click();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
  expect(await page.evaluate(() => sessionStorage.getItem('drugWarsBootSkipped'))).toBe('1');
});

async function holdAsset(page, pattern) {
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const state = { requested: false };
  await page.route(pattern, async route => {
    state.requested = true;
    await gate;
    await route.continue();
  });
  return {
    wasRequested: () => state.requested,
    release: () => release(),
  };
}

test('Enter Miami 1986 waits for slow splash music while the image is ready', async ({ page }) => {
  test.setTimeout(35_000);
  const musicGate = await holdAsset(page, '**/assets/splash-music.mp3');
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#intro-screen')).toBeVisible();
  await expect.poll(musicGate.wasRequested, { timeout: 2000 }).toBe(true);

  await expect(page.locator('#splash-screen')).toBeVisible({ timeout: 12_000 });
  const image = await page.evaluate(async () => {
    const img = document.getElementById('splash-bg');
    try { await img.decode(); } catch {}
    return { width: img.naturalWidth, height: img.naturalHeight };
  });
  expect(image).toEqual({ width: 736, height: 1104 });

  await expect(page.locator('#loading-percent')).toHaveText('100%', { timeout: 7000 });
  await expect(page.locator('#loading-log')).toHaveText('> finalizing assets // waiting for splash...');
  await expect(page.locator('#loading-bar-wrap')).toBeVisible();
  await expect(page.locator('#enter-miami-btn')).toBeHidden();
  const notReady = await page.evaluate(() => {
    const audio = document.getElementById('splash-music');
    return { readyState: audio.readyState, error: audio.error ? audio.error.code : null };
  });
  expect(notReady.error).toBeNull();
  expect(notReady.readyState).toBeLessThan(3);

  musicGate.release();
  await expect(page.locator('#enter-miami-btn')).toBeVisible({ timeout: 5000 });
  await expect(page.locator('#loading-bar-wrap')).toBeHidden();
  await expect(page.locator('#loading-log')).toHaveText('> ALL ASSETS LOADED // READY TO DRIVE');
  expect(await page.evaluate(() => document.getElementById('splash-music').readyState)).toBeGreaterThanOrEqual(3);
});

test('Enter Miami 1986 waits for a slow splash image while the music is ready', async ({ page }) => {
  test.setTimeout(35_000);
  const imageGate = await holdAsset(page, '**/assets/splash-bg.jpg');
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#intro-screen')).toBeVisible();
  await expect.poll(imageGate.wasRequested, { timeout: 2000 }).toBe(true);

  await expect(page.locator('#splash-screen')).toBeVisible({ timeout: 12_000 });
  await expect.poll(
    () => page.evaluate(() => document.getElementById('splash-music').readyState),
    { timeout: 3000 }
  ).toBeGreaterThanOrEqual(3);
  const imageBefore = await page.evaluate(() => {
    const img = document.getElementById('splash-bg');
    return { width: img.naturalWidth, complete: img.complete };
  });
  expect(imageBefore.width).toBe(0);

  await expect(page.locator('#loading-percent')).toHaveText('100%', { timeout: 7000 });
  await expect(page.locator('#loading-log')).toHaveText('> finalizing assets // waiting for splash...');
  await expect(page.locator('#loading-bar-wrap')).toBeVisible();
  await expect(page.locator('#enter-miami-btn')).toBeHidden();

  imageGate.release();
  await expect(page.locator('#enter-miami-btn')).toBeVisible({ timeout: 5000 });
  await expect(page.locator('#loading-bar-wrap')).toBeHidden();
  const imageAfter = await page.evaluate(async () => {
    const img = document.getElementById('splash-bg');
    try { await img.decode(); } catch {}
    return { width: img.naturalWidth, height: img.naturalHeight };
  });
  expect(imageAfter).toEqual({ width: 736, height: 1104 });
});
