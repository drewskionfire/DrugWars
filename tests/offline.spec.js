const { test, expect } = require('@playwright/test');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const rootDir = path.resolve(__dirname, '..');
const standaloneFile = path.join(rootDir, 'dist', 'drug-wars-standalone.html');

async function readFontStatuses(page) {
  return page.evaluate(async () => {
    await document.fonts.ready;
    return [...document.fonts].map(face => ({
      family: face.family.replace(/["']/g, ''),
      weight: face.weight,
      status: face.status,
    }));
  });
}

function expectLocalFontsLoaded(fonts) {
  const inter = fonts.find(face => face.family === 'Inter');
  const oswald = fonts.find(face => face.family === 'Oswald');
  expect(inter, 'Inter @font-face should exist').toBeTruthy();
  expect(oswald, 'Oswald @font-face should exist').toBeTruthy();
  expect(inter.status).toBe('loaded');
  expect(oswald.status).not.toBe('error');
}

test('source app loads its fonts locally and makes no external network requests', async ({ page, baseURL }) => {
  const externalRequests = [];
  const errors = [];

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
  await expect(page.locator('#boot-screen')).toBeVisible();
  await expect(page.locator('#intro-screen')).toBeVisible();
  const splashVideo = await page.evaluate(async () => {
    const video = document.getElementById('splash-video');
    if (video.readyState < 1) {
      await new Promise(resolve => {
        video.addEventListener('loadedmetadata', resolve, { once: true });
        video.addEventListener('error', resolve, { once: true });
        setTimeout(resolve, 15000);
      });
    }
    return {
      src: video.getAttribute('src'),
      width: video.videoWidth,
      height: video.videoHeight,
      loop: video.loop,
      muted: video.muted,
      autoplay: video.autoplay,
      playsInline: video.playsInline,
      preload: video.preload,
      errorCode: video.error ? video.error.code : null,
    };
  });
  expect(splashVideo).toEqual({ src: './assets/media/splash-video.mp4', width: 1080, height: 1920, loop: true, muted: true, autoplay: true, playsInline: true, preload: 'none', errorCode: null });
  const splashAudio = await page.evaluate(() => {
    const audio = document.getElementById('splash-music');
    return {
      src: audio.getAttribute('src'),
      loop: audio.loop,
      preload: audio.preload,
      hasSoundButton: Boolean(document.getElementById('splash-music-btn')),
    };
  });
  expect(splashAudio).toEqual({ src: './assets/media/splash-music.mp3', loop: true, preload: 'none', hasSoundButton: false });
  const appBackground = await page.evaluate(async () => {
    const img = document.getElementById('app-backdrop-bg');
    const backdrop = document.getElementById('app-backdrop');
    try { await img.decode(); } catch {}
    return {
      src: img.getAttribute('src'),
      width: img.naturalWidth,
      height: img.naturalHeight,
      position: getComputedStyle(backdrop).position,
      gameZ: getComputedStyle(document.getElementById('game-container')).zIndex,
    };
  });
  expect(appBackground).toEqual({ src: './assets/media/main-app-bg.jpg', width: 1920, height: 1080, position: 'fixed', gameZ: '10' });

  await page.evaluate(() => enterMiami());
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
  expectLocalFontsLoaded(await readFontStatuses(page));

  const style = await page.evaluate(() => ({
    body: getComputedStyle(document.body).fontFamily,
    header: getComputedStyle(document.querySelector('.header-title')).fontFamily,
    sheets: [...document.styleSheets].map(sheet => sheet.href),
    scripts: [...document.scripts].map(script => script.src),
    origin: location.origin,
  }));
  expect(style.body).toContain('Inter');
  expect(style.header).toContain('Inter');
  expect(style.sheets.every(href => !href || href.startsWith(style.origin))).toBe(true);
  expect(style.scripts.every(src => src.startsWith(style.origin))).toBe(true);

  const translucency = await page.evaluate(() => {
    const alphaOf = id => {
      const parts = getComputedStyle(document.getElementById(id)).backgroundColor.match(/[\d.]+/g) || [];
      return parts.length >= 4 ? Number(parts[3]) : 1;
    };
    return {
      shell: alphaOf('game-container'),
      playSpace: alphaOf('main-play-space'),
      header: alphaOf('app-header'),
      stats: alphaOf('stats-panel'),
      bottomNav: alphaOf('bottom-nav'),
    };
  });
  expect(translucency.shell).toBe(0);
  expect(translucency.playSpace).toBe(0);
  expect(translucency.header).toBeGreaterThan(0);
  expect(translucency.header).toBeLessThan(1);
  expect(translucency.stats).toBeGreaterThan(0);
  expect(translucency.stats).toBeLessThan(translucency.header);
  expect(translucency.bottomNav).toBeGreaterThan(0);
  expect(translucency.bottomNav).toBeLessThan(1);
  expect(externalRequests).toEqual([]);
  expect(errors).toEqual([]);
});

test('single-file export works from file:// with no network and keeps gameplay working', async ({ page }) => {
  execFileSync(process.execPath, [path.join(rootDir, 'scripts', 'build-standalone.mjs')], { cwd: rootDir });

  const html = fs.readFileSync(standaloneFile, 'utf8');
  expect(html).not.toContain('fonts.googleapis.com');
  expect(html).not.toContain('fonts.gstatic.com');
  expect(html).not.toContain('href="./styles.css"');
  expect(html).not.toContain('src="./js/');
  expect(html).not.toContain('src="./assets/media/main-app-bg.jpg"');
  expect(html).not.toContain('src="./assets/media/splash-video.mp4"');
  expect(html).not.toContain('src="./assets/media/splash-music.mp3"');
  expect(html).toContain('data:font/woff2;base64,');
  expect(html).toContain('data:image/jpeg;base64,');
  expect(html).toContain('data:image/svg+xml;base64,');
  expect(html).not.toContain('./assets/drug-icons/');
  expect(html).toContain('data:video/mp4;base64,');
  expect(html).toContain('data:audio/mpeg;base64,');

  const externalRequests = [];
  const errors = [];
  page.on('pageerror', error => errors.push(`pageerror: ${error.message}`));
  page.on('console', message => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`);
  });
  page.on('request', request => {
    if (/^https?:/i.test(request.url())) externalRequests.push(request.url());
  });
  await page.route(/^https?:\/\//i, route => {
    externalRequests.push(route.request().url());
    return route.abort();
  });

  await page.goto(pathToFileURL(standaloneFile).href);
  await expect(page.locator('#boot-screen')).toBeVisible();
  await expect(page.locator('#intro-screen')).toBeVisible();
  const embeddedSplash = await page.evaluate(async () => {
    const video = document.getElementById('splash-video');
    if (video.readyState < 1) {
      await new Promise(resolve => {
        video.addEventListener('loadedmetadata', resolve, { once: true });
        video.addEventListener('error', resolve, { once: true });
        setTimeout(resolve, 15000);
      });
    }
    return {
      src: video.getAttribute('src'),
      width: video.videoWidth,
      height: video.videoHeight,
      readyState: video.readyState,
      errorCode: video.error ? video.error.code : null,
    };
  });
  expect(embeddedSplash.src.startsWith('data:video/mp4;base64,')).toBe(true);
  expect(embeddedSplash.errorCode, `video error ${embeddedSplash.errorCode}, readyState ${embeddedSplash.readyState}`).toBeNull();
  expect(embeddedSplash.width).toBe(1080);
  expect(embeddedSplash.height).toBe(1920);
  expect(embeddedSplash.errorCode).toBeNull();
  const embeddedAppBackground = await page.evaluate(async () => {
    const img = document.getElementById('app-backdrop-bg');
    try { await img.decode(); } catch {}
    return { src: img.getAttribute('src'), width: img.naturalWidth, height: img.naturalHeight };
  });
  expect(embeddedAppBackground.src.startsWith('data:image/jpeg;base64,')).toBe(true);
  expect(embeddedAppBackground.width).toBe(1920);
  expect(embeddedAppBackground.height).toBe(1080);
  const embeddedAudio = await page.evaluate(async () => {
    const audio = document.getElementById('splash-music');
    if (audio.readyState < 1) {
      audio.load();
      await new Promise(resolve => {
        audio.addEventListener('loadedmetadata', resolve, { once: true });
        audio.addEventListener('error', resolve, { once: true });
        setTimeout(resolve, 15000);
      });
    }
    return {
      src: audio.getAttribute('src'),
      loop: audio.loop,
      readyState: audio.readyState,
      duration: audio.duration,
      errorCode: audio.error ? audio.error.code : null,
    };
  });
  expect(embeddedAudio.src.startsWith('data:audio/mpeg;base64,')).toBe(true);
  expect(embeddedAudio.loop).toBe(true);
  expect(embeddedAudio.errorCode).toBeNull();
  expect(embeddedAudio.readyState).toBeGreaterThanOrEqual(1);
  expect(embeddedAudio.duration).toBeGreaterThan(15);

  await page.evaluate(() => enterMiami());
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
  expectLocalFontsLoaded(await readFontStatuses(page));

  // Regression: inlining the game scripts must keep the dollar sign in money formatting.
  await expect(page.locator('#stat-cash')).toHaveText('$2,000');
  expect(await page.evaluate(() => formatMoney(5000))).toBe('$5,000');

  await page.locator('#howto-start-btn').click();
  await expect(page.locator('#howto-modal')).toBeHidden();

  // Run one real trade to prove the inlined script and styles work from a local file.
  await page.evaluate(() => { Math.random = () => 0.99; });
  const cashBefore = await page.evaluate(() => state.cash);
  await page.locator('#nav-market').click();
  await expect(page.locator('#street-market-modal')).toBeVisible();
  const iconStatus = await page.locator('#market-list [data-drug-icon="weed"]').evaluate(async img => {
    if (!img.complete) await new Promise(resolve => { img.addEventListener('load', resolve, { once: true }); img.addEventListener('error', resolve, { once: true }); });
    return { src: img.getAttribute('src'), complete: img.complete, width: img.naturalWidth };
  });
  expect(iconStatus.src.startsWith('data:image/png;base64,')).toBe(true);
  expect(iconStatus.complete).toBe(true);
  expect(iconStatus.width).toBe(512);
  await page.locator('#market-list > div').filter({ hasText: 'LUDES' }).getByRole('button', { name: 'BUY', exact: true }).click();
  await page.locator('#trade-modal button').filter({ hasText: /^MAX$/ }).click();
  await expect(page.locator('#modal-action-btn')).toBeEnabled();
  await page.locator('#modal-action-btn').click();
  await expect(page.locator('#trade-modal')).toBeHidden();
  const afterTrade = await page.evaluate(() => ({
    cash: state.cash,
    slots: Object.values(state.inventory).reduce((sum, amount) => sum + amount, 0),
  }));
  expect(afterTrade.slots).toBeGreaterThan(0);
  expect(afterTrade.cash).toBeLessThan(cashBefore);

  expect(externalRequests).toEqual([]);
  expect(errors).toEqual([]);
});
