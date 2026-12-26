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
  const startButton = page.locator('#start-boot-btn');
  await expect(startButton).toBeVisible();
  await expect(startButton).toContainText('Tap to start');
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

  // The intro waits for a tap so the music can start inside the tap gesture.
  await expect(page.locator('#intro-credits')).toBeHidden();
  await expect(page.locator('#intro-text-1')).toHaveText('');
  await page.waitForTimeout(500);
  await expect(page.locator('#intro-text-1')).toHaveText('');
  await startButton.click();
  await expect(startButton).toBeHidden();
  await expect(page.locator('#intro-credits')).toBeVisible();
  await expect(page.locator('#intro-text-1')).not.toHaveText('', { timeout: 2000 });

  // The tap starts the music at once and it keeps playing through the intro.
  await expect.poll(async () => page.evaluate(() => {
    const music = document.getElementById('splash-music');
    return !music.paused && !music.muted && music.currentTime > 0;
  }), { timeout: 3000 }).toBe(true);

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

  const getVideoState = () => page.evaluate(() => {
    const video = document.getElementById('splash-video');
    return {
      paused: video.paused,
      currentTime: video.currentTime,
      loop: video.loop,
      muted: video.muted,
      autoplay: video.autoplay,
      playsInline: video.playsInline,
      preload: video.preload,
      src: video.getAttribute('src'),
    };
  });
  const getMusicState = () => page.evaluate(() => {
    const music = document.getElementById('splash-music');
    return {
      paused: music.paused,
      muted: music.muted,
      currentTime: music.currentTime,
      volume: music.volume,
      loop: music.loop,
      preload: music.preload,
      src: music.getAttribute('src'),
    };
  });
  await expect(page.locator('#splash-music-btn')).toHaveCount(0);

  const splash = await page.evaluate(() => {
    const video = document.getElementById('splash-video');
    const bar = document.getElementById('loading-bar-wrap').getBoundingClientRect();
    return {
      videoWidth: video.videoWidth,
      videoHeight: video.videoHeight,
      objectFit: getComputedStyle(video).objectFit,
      barTop: bar.top,
      barBottom: bar.bottom,
      viewportHeight: window.innerHeight,
      barVisible: !document.getElementById('loading-bar-wrap').classList.contains('hidden'),
      buttonHidden: document.getElementById('enter-miami-btn').classList.contains('hidden'),
    };
  });
  expect(splash.videoWidth).toBe(1080);
  expect(splash.videoHeight).toBe(1920);
  expect(splash.objectFit).toBe('contain');
  expect(splash.barVisible).toBe(true);
  expect(splash.buttonHidden).toBe(true);
  expect(splash.barTop).toBeGreaterThan(splash.viewportHeight / 2);
  expect(splash.barBottom).toBeLessThanOrEqual(splash.viewportHeight + 1);

  // The splash video starts looping right away.
  const initialVideo = await getVideoState();
  expect(initialVideo.src).toBe('./assets/media/splash-video.mp4');
  expect(initialVideo.loop).toBe(true);
  expect(initialVideo.muted).toBe(true);
  expect(initialVideo.autoplay).toBe(true);
  expect(initialVideo.playsInline).toBe(true);
  expect(initialVideo.preload).toBe('none');
  await expect.poll(async () => {
    const video = await getVideoState();
    return !video.paused && video.currentTime > 0;
  }, { timeout: 4000 }).toBe(true);

  // Loading gibberish flashes and the progress bar moves.
  const firstLog = await page.locator('#loading-log').textContent();
  await expect(page.locator('#loading-log')).not.toHaveText(firstLog, { timeout: 2000 });
  const initialPercent = await page.evaluate(() => parseFloat(document.getElementById('loading-bar-fill').style.width) || 0);
  await expect.poll(
    () => page.evaluate(() => parseFloat(document.getElementById('loading-bar-fill').style.width) || 0),
    { timeout: 2000 }
  ).toBeGreaterThan(initialPercent + 5);

  // Splash music: the loop started by the tap keeps playing on the loading screen.
  const initialMusic = await getMusicState();
  expect(initialMusic.src).toBe('./assets/media/splash-music.mp3');
  expect(initialMusic.loop).toBe(true);
  expect(initialMusic.preload).toBe('none');
  await expect.poll(
    () => page.evaluate(() => bootMusicState === 'playing' || bootMusicState === 'blocked'),
    { timeout: 2000 }
  ).toBe(true);
  const readyMusic = await getMusicState();
  if (readyMusic.paused) {
    expect(await page.evaluate(() => bootMusicState)).toBe('blocked');
    await page.locator('#splash-video').click({ position: { x: 120, y: 160 } });
  }
  await expect.poll(async () => {
    const music = await getMusicState();
    return !music.paused && !music.muted && music.currentTime > 0;
  }, { timeout: 4000 }).toBe(true);
  const playingMusic = await getMusicState();
  expect(playingMusic.volume).toBeCloseTo(0.55, 5);
  expect(playingMusic.loop).toBe(true);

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

  // The splash video keeps looping until the start button is pressed.
  const beforeStart = await getVideoState();
  expect(beforeStart.loop).toBe(true);
  expect(beforeStart.paused).toBe(false);
  const finished = await page.evaluate(() => ({
    fill: document.getElementById('loading-bar-fill').style.width,
    percent: document.getElementById('loading-percent').textContent,
    log: document.getElementById('loading-log').textContent,
  }));
  expect(finished.fill).toBe('100%');
  expect(finished.percent).toBe('100%');
  expect(finished.log).toBe('> ALL ASSETS LOADED // READY TO DRIVE');

  // Enter button fades the music out, then loads the main game menu and starts the game.
  await page.evaluate(() => {
    const music = document.getElementById('splash-music');
    const descriptor = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'volume');
    window.__splashMusicVolumes = [];
    Object.defineProperty(music, 'volume', {
      configurable: true,
      get() { return descriptor.get.call(this); },
      set(value) {
        window.__splashMusicVolumes.push(value);
        descriptor.set.call(this, value);
      },
    });
  });
  await page.locator('#enter-miami-btn').click();
  // During the Christmas teaser window, Enter Miami shows the Santa teaser first.
  if (await page.locator('#santa-teaser-modal').isVisible()) {
    await page.locator('#santa-teaser-close').click();
    await expect(page.locator('#santa-teaser-modal')).toBeHidden();
  }
  await expect.poll(async () => (await getMusicState()).paused, { timeout: 1500 }).toBe(true);
  const fade = await page.evaluate(() => {
    const music = document.getElementById('splash-music');
    return {
      volumes: window.__splashMusicVolumes,
      volume: music.volume,
      currentTime: music.currentTime,
    };
  });
  expect(fade.volume).toBeCloseTo(0.55, 5);
  expect(fade.currentTime).toBe(0);
  expect(fade.volumes.some(volume => volume > 0.02 && volume < 0.5), `volume writes: ${JSON.stringify(fade.volumes)}`).toBe(true);
  const stoppedMusic = await getMusicState();
  expect(stoppedMusic.paused).toBe(true);
  await expect.poll(async () => (await getVideoState()).paused, { timeout: 1500 }).toBe(true);
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#splash-screen')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
  await expect(page.locator('#current-location')).toHaveText('MIAMI');
  await expect(page.locator('#stat-cash')).toHaveText('$2,000');
  await expect(page.locator('#stat-debt')).toHaveText('$5,500');
  await expect(page.locator('#stat-health')).toHaveText('100/100');
  await expect(page.locator('#stat-weapon')).toHaveText('No Weapon');
  await page.locator('#howto-start-btn').click();
  await expect(page.locator('#howto-modal')).toBeHidden();
  await page.locator('#nav-market').click();
  await expect(page.locator('#street-market-modal')).toBeVisible();
  await expect(page.locator('#market-list > div')).toHaveCount(12);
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

  // The tap starts the intro, then the control skips from the loading screen straight into the game.
  await expect(page.locator('#start-boot-btn')).toBeVisible();
  await page.locator('#start-boot-btn').click();
  await expect(page.locator('#splash-screen')).toBeVisible({ timeout: 12_000 });
  await expect(skipButton).toBeVisible();
  await skipButton.click();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
  await expect(page.locator('#current-location')).toHaveText('MIAMI');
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
  await expect(page.locator('#start-boot-btn')).toBeVisible();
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

test('Enter Miami 1986 waits for slow splash music while the video is ready', async ({ page }) => {
  test.setTimeout(35_000);
  const musicGate = await holdAsset(page, '**/assets/media/splash-music.mp3');
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#intro-screen')).toBeVisible();
  await page.locator('#start-boot-btn').click();
  await expect(page.locator('#splash-screen')).toBeVisible({ timeout: 12_000 });
  await expect.poll(musicGate.wasRequested, { timeout: 5000 }).toBe(true);
  await expect.poll(() => page.evaluate(() => document.getElementById('splash-video').readyState), { timeout: 4000 }).toBeGreaterThanOrEqual(3);
  const video = await page.evaluate(() => {
    const el = document.getElementById('splash-video');
    return { width: el.videoWidth, height: el.videoHeight };
  });
  expect(video).toEqual({ width: 1080, height: 1920 });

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

test('Enter Miami 1986 waits for a slow splash video while the music is ready', async ({ page }) => {
  test.setTimeout(35_000);
  const videoGate = await holdAsset(page, '**/assets/media/splash-video.mp4');
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#intro-screen')).toBeVisible();
  await page.locator('#start-boot-btn').click();
  await expect(page.locator('#splash-screen')).toBeVisible({ timeout: 12_000 });
  await expect.poll(videoGate.wasRequested, { timeout: 5000 }).toBe(true);
  await expect.poll(
    () => page.evaluate(() => document.getElementById('splash-music').readyState),
    { timeout: 3000 }
  ).toBeGreaterThanOrEqual(3);
  const videoBefore = await page.evaluate(() => {
    const video = document.getElementById('splash-video');
    return { width: video.videoWidth, readyState: video.readyState };
  });
  expect(videoBefore.width).toBe(0);
  expect(videoBefore.readyState).toBeLessThan(3);

  await expect(page.locator('#loading-percent')).toHaveText('100%', { timeout: 7000 });
  await expect(page.locator('#loading-log')).toHaveText('> finalizing assets // waiting for splash...');
  await expect(page.locator('#loading-bar-wrap')).toBeVisible();
  await expect(page.locator('#enter-miami-btn')).toBeHidden();

  videoGate.release();
  await expect(page.locator('#enter-miami-btn')).toBeVisible({ timeout: 5000 });
  await expect(page.locator('#loading-bar-wrap')).toBeHidden();
  await expect.poll(() => page.evaluate(() => document.getElementById('splash-video').readyState), { timeout: 4000 }).toBeGreaterThanOrEqual(3);
  const videoAfter = await page.evaluate(() => {
    const video = document.getElementById('splash-video');
    return { width: video.videoWidth, height: video.videoHeight };
  });
  expect(videoAfter).toEqual({ width: 1080, height: 1920 });
});

test('Try again retries failed splash video and music without reloading the page', async ({ page }) => {
  test.setTimeout(35_000);
  let videoRequests = 0;
  let musicRequests = 0;
  let mainNavigations = 0;
  let releaseRetry;
  const retryGate = new Promise(resolve => { releaseRetry = resolve; });
  page.on('framenavigated', frame => {
    if (frame === page.mainFrame()) mainNavigations += 1;
  });
  await page.route('**/assets/media/splash-video.mp4', async route => {
    videoRequests += 1;
    if (videoRequests === 1) return route.abort();
    await retryGate;
    return route.continue();
  });
  await page.route('**/assets/media/splash-music.mp3', async route => {
    musicRequests += 1;
    if (musicRequests === 1) return route.abort();
    await retryGate;
    return route.continue();
  });

  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#intro-screen')).toBeVisible();
  await page.locator('#start-boot-btn').click();
  await expect(page.locator('#splash-screen')).toBeVisible({ timeout: 12_000 });
  const retryButton = page.locator('#retry-splash-btn');
  await expect(retryButton).toBeVisible({ timeout: 7000 });
  await expect(retryButton).toHaveText('Try again');
  await expect(page.locator('#loading-percent')).toHaveText('ERROR');
  await expect(page.locator('#loading-log')).toHaveText('> asset load failed // tap try again');
  await expect(page.locator('#splash-video')).toBeHidden();
  await expect(page.locator('#loading-bar-wrap')).toBeVisible();
  await expect(page.locator('#enter-miami-btn')).toBeHidden();
  expect(videoRequests).toBe(1);
  expect(musicRequests).toBe(1);

  const navigationsBeforeRetry = mainNavigations;
  await page.evaluate(() => { window.__retryMarker = 'kept'; });
  await retryButton.click();
  await expect(retryButton).toBeHidden();
  await expect(page.locator('#loading-bar-wrap')).toBeVisible();
  await expect(page.locator('#loading-percent')).toHaveText('0%');
  await expect(page.locator('#loading-log')).toHaveText('> retrying asset load...');
  await expect(page.locator('#enter-miami-btn')).toBeHidden();
  await expect.poll(() => videoRequests).toBe(2);
  await expect.poll(() => musicRequests).toBe(2);

  releaseRetry();
  await expect(page.locator('#enter-miami-btn')).toBeVisible({ timeout: 5000 });
  await expect(retryButton).toBeHidden();
  await expect(page.locator('#splash-video')).toBeVisible();
  await expect(page.locator('#loading-bar-wrap')).toBeHidden();
  await expect(page.locator('#loading-log')).toHaveText('> ALL ASSETS LOADED // READY TO DRIVE');
  const ready = await page.evaluate(async () => {
    const video = document.getElementById('splash-video');
    const audio = document.getElementById('splash-music');
    return {
      videoWidth: video.videoWidth,
      videoHeight: video.videoHeight,
      videoError: video.error ? video.error.code : null,
      audioReadyState: audio.readyState,
      audioError: audio.error ? audio.error.code : null,
      marker: window.__retryMarker,
    };
  });
  expect(ready.videoWidth).toBe(1080);
  expect(ready.videoHeight).toBe(1920);
  expect(ready.videoError).toBeNull();
  expect(ready.audioReadyState).toBeGreaterThanOrEqual(3);
  expect(ready.audioError).toBeNull();
  expect(ready.marker).toBe('kept');
  expect(mainNavigations).toBe(navigationsBeforeRetry);

  await expect.poll(
    () => page.evaluate(() => bootMusicState === 'playing' || bootMusicState === 'blocked'),
    { timeout: 2000 }
  ).toBe(true);
  if (await page.evaluate(() => document.getElementById('splash-music').paused)) {
    expect(await page.evaluate(() => bootMusicState)).toBe('blocked');
    await page.locator('#splash-video').click({ position: { x: 120, y: 160 } });
  }
  await expect.poll(async () => {
    const music = await getMusicStateForRetry(page);
    return !music.paused && music.currentTime > 0;
  }, { timeout: 3000 }).toBe(true);
});

function getMusicStateForRetry(page) {
  return page.evaluate(() => {
    const music = document.getElementById('splash-music');
    return { paused: music.paused, currentTime: music.currentTime };
  });
}

test('Tap to start plays the splash music during the intro and keeps it playing on the loading screen', async ({ page }) => {
  test.setTimeout(35_000);
  await page.addInitScript(() => {
    let gestureActive = false;
    let unlocked = false;
    const originalPlay = HTMLMediaElement.prototype.play;
    document.addEventListener('pointerdown', () => {
      gestureActive = true;
      setTimeout(() => { gestureActive = false; }, 0);
    }, true);
    HTMLMediaElement.prototype.play = function(...args) {
      if (!gestureActive && !unlocked) {
        return Promise.reject(new DOMException('Autoplay blocked', 'NotAllowedError'));
      }
      const result = originalPlay.apply(this, args);
      if (gestureActive && this.id === 'splash-music') unlocked = true;
      return result;
    };
  });

  await page.goto('/');
  await expect(page.locator('#start-boot-btn')).toBeVisible();
  await expect(page.locator('#intro-credits')).toBeHidden();

  // With no tap, the intro waits and the music stays off.
  await page.waitForTimeout(600);
  expect(await page.evaluate(() => {
    const music = document.getElementById('splash-music');
    return { paused: music.paused, state: bootMusicState, introStarted: bootIntroStarted };
  })).toEqual({ paused: true, state: 'off', introStarted: false });

  // The tap starts the music unmuted inside the gesture, so it plays during the intro.
  await page.locator('#start-boot-btn').click();
  await expect.poll(() => page.evaluate(() => {
    const music = document.getElementById('splash-music');
    return !music.paused && !music.muted && music.currentTime > 0 && bootMusicState === 'playing';
  }), { timeout: 3000 }).toBe(true);
  const introMusic = await page.evaluate(() => {
    const music = document.getElementById('splash-music');
    return { paused: music.paused, muted: music.muted, currentTime: music.currentTime, state: bootMusicState };
  });
  expect(introMusic.paused).toBe(false);
  expect(introMusic.muted).toBe(false);
  expect(introMusic.state).toBe('playing');

  // When the loading screen opens, the same loop keeps playing and is never reloaded.
  await expect(page.locator('#splash-screen')).toBeVisible({ timeout: 12_000 });
  await expect.poll(() => page.evaluate(() => {
    const music = document.getElementById('splash-music');
    return !music.paused && !music.muted && music.currentTime > 0 && bootMusicState === 'playing';
  }), { timeout: 3000 }).toBe(true);
  const splashMusic = await page.evaluate(() => {
    const music = document.getElementById('splash-music');
    return { paused: music.paused, muted: music.muted, currentTime: music.currentTime, state: bootMusicState };
  });
  expect(splashMusic.paused).toBe(false);
  expect(splashMusic.muted).toBe(false);
  expect(splashMusic.state).toBe('playing');

  await expect(page.locator('#loading-percent')).toHaveText('100%', { timeout: 7000 });
  const loadingMusic = await page.evaluate(() => {
    const music = document.getElementById('splash-music');
    return { paused: music.paused, muted: music.muted, currentTime: music.currentTime };
  });
  expect(loadingMusic.paused).toBe(false);
  expect(loadingMusic.muted).toBe(false);
  expect(loadingMusic.currentTime).toBeGreaterThan(introMusic.currentTime);
  await expect(page.locator('#enter-miami-btn')).toBeVisible({ timeout: 3000 });
});
