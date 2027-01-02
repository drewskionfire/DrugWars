const fs = require('node:fs');
const path = require('node:path');
const { test, expect } = require('@playwright/test');

const swSource = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8');
const cacheName = swSource.match(/const CACHE_NAME = ['"]([^'"]+)['"];/)[1];

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    try {
      localStorage.setItem('drugWarsHowToSeen', '1');
    } catch {}
  });
});

test('installable app: manifest, icons, and phone metadata are served', async ({ page, baseURL }) => {
  await page.goto('/');
  const meta = await page.evaluate(() => ({
    manifest: document.querySelector('link[rel="manifest"]')?.getAttribute('href'),
    appleIcon: document.querySelector('link[rel="apple-touch-icon"]')?.getAttribute('href'),
    appleCapable: document.querySelector('meta[name="apple-mobile-web-app-capable"]')?.content,
    appleTitle: document.querySelector('meta[name="apple-mobile-web-app-title"]')?.content,
    theme: document.querySelector('meta[name="theme-color"]')?.content,
    ogTitle: document.querySelector('meta[property="og:title"]')?.content,
    ogImage: document.querySelector('meta[property="og:image"]')?.content,
    twitterCard: document.querySelector('meta[name="twitter:card"]')?.content,
    twitterImage: document.querySelector('meta[name="twitter:image"]')?.content,
  }));
  expect(meta).toEqual({
    manifest: './manifest.webmanifest',
    appleIcon: './assets/icons/apple-touch-icon-180.png',
    appleCapable: 'yes',
    appleTitle: 'Drug Wars: Miami 1986',
    theme: '#060913',
    ogTitle: 'Drug Wars: Miami 1986',
    ogImage: 'https://drug-wars-3nlt17.freebuff.site/assets/media/og-image.jpg',
    twitterCard: 'summary',
    twitterImage: 'https://drug-wars-3nlt17.freebuff.site/assets/media/og-image.jpg',
  });

  const ogImage = await page.evaluate(async () => {
    const res = await fetch('./assets/media/og-image.jpg');
    const url = URL.createObjectURL(await res.blob());
    const size = await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve([res.status, res.headers.get('content-type'), img.naturalWidth, img.naturalHeight]);
      img.onerror = () => reject(new Error('failed to load og-image.jpg'));
      img.src = url;
    });
    URL.revokeObjectURL(url);
    return size;
  });
  expect(ogImage).toEqual([200, 'image/jpeg', 1200, 1200]);

  const manifest = await page.evaluate(async () => {
    const res = await fetch(document.querySelector('link[rel="manifest"]').href);
    return { status: res.status, type: res.headers.get('content-type'), body: await res.json() };
  });
  expect(manifest.status).toBe(200);
  expect(manifest.type).toContain('manifest+json');
  expect(manifest.body).toMatchObject({
    name: 'Drug Wars: Miami 1986',
    short_name: 'Drug Wars: Miami 1986',
    display: 'standalone',
    start_url: './',
    scope: './',
    theme_color: '#060913',
    background_color: '#020604',
  });
  const icons = manifest.body.icons;
  expect(icons).toEqual(expect.arrayContaining([
    expect.objectContaining({ src: './assets/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' }),
    expect.objectContaining({ src: './assets/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' }),
    expect.objectContaining({ src: './assets/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }),
  ]));

  const sizes = await page.evaluate(async ({ iconList, appleSrc }) => {
    const load = async src => {
      const res = await fetch(src);
      const url = URL.createObjectURL(await res.blob());
      const size = await new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve([res.status, img.naturalWidth, img.naturalHeight]);
        img.onerror = () => reject(new Error(`failed to load ${src}`));
        img.src = url;
      });
      URL.revokeObjectURL(url);
      return size;
    };
    const out = {};
    for (const icon of iconList) out[icon.src] = await load(icon.src);
    out.apple = await load(appleSrc);
    return out;
  }, { iconList: icons, appleSrc: meta.appleIcon });

  expect(sizes['./assets/icons/icon-192.png']).toEqual([200, 192, 192]);
  expect(sizes['./assets/icons/icon-512.png']).toEqual([200, 512, 512]);
  expect(sizes['./assets/icons/icon-maskable-512.png']).toEqual([200, 512, 512]);
  expect(sizes.apple).toEqual([200, 180, 180]);

  const iconEdges = await page.evaluate(async ({ iconList, appleSrc }) => {
    const points = [[0, 0], [0.5, 0], [1, 0], [0, 0.5], [1, 0.5], [0, 1], [0.5, 1], [1, 1]];
    const sample = async src => {
      const img = new Image();
      img.src = src;
      await img.decode();
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);
      return points.map(([x, y]) => {
        const data = ctx.getImageData(Math.round(x * (canvas.width - 1)), Math.round(y * (canvas.height - 1)), 1, 1).data;
        return Math.round((data[0] + data[1] + data[2]) / 3);
      });
    };
    const out = {};
    for (const icon of iconList) out[icon.src] = await sample(icon.src);
    out.apple = await sample(appleSrc);
    return out;
  }, { iconList: icons, appleSrc: meta.appleIcon });

  for (const src of ['icon-192.png', 'icon-512.png', 'icon-maskable-512.png']) {
    for (const edge of iconEdges[`./assets/icons/${src}`]) {
      expect(edge, `${src} should use full-bleed art at the edge`).toBeLessThan(160);
    }
  }
  for (const edge of iconEdges.apple) {
    expect(edge, 'apple-touch-icon-180.png should use full-bleed art at the edge').toBeLessThan(160);
  }
});

test('install app button: uses the browser install prompt and hides after use', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => enterMiami());
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#install-app-btn')).toBeHidden();

  await page.evaluate(() => {
    window.__installPromptCalls = 0;
    const event = new Event('beforeinstallprompt', { cancelable: true });
    event.prompt = () => { window.__installPromptCalls += 1; };
    event.userChoice = Promise.resolve({ outcome: 'accepted' });
    window.dispatchEvent(event);
    window.__installPromptPrevented = event.defaultPrevented;
  });

  await expect(page.locator('#install-app-btn')).toBeVisible();
  expect(await page.evaluate(() => window.__installPromptPrevented)).toBe(true);
  await page.locator('#install-app-btn').click();
  expect(await page.evaluate(() => window.__installPromptCalls)).toBe(1);
  await expect(page.locator('#install-app-btn')).toBeHidden();

  await page.evaluate(() => window.dispatchEvent(new Event('appinstalled')));
  await expect(page.locator('#game-message-text')).toHaveText('Drug Wars: Miami 1986 was added to your home screen.');
});

test('install app button: iPhone Safari shows Add to Home Screen steps', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'userAgent', {
      configurable: true,
      get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
    });
  });
  await page.goto('/');
  await page.evaluate(() => enterMiami());
  await expect(page.locator('#install-app-btn')).toBeVisible();
  await page.locator('#install-app-btn').click();
  await expect(page.locator('#game-message-text')).toHaveText('To install, tap Share in Safari, then tap Add to Home Screen.');
});

test('how to play explains how to install the app on a phone', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => enterMiami());
  await page.locator('#help-btn').click();
  await expect(page.locator('#howto-modal')).toBeVisible();
  await expect(page.locator('#howto-install-text')).toContainText('Add to Home Screen');
  await expect(page.locator('#howto-install-text')).toContainText('works offline');
  await page.locator('#howto-start-btn').click();
  await expect(page.locator('#howto-modal')).toBeHidden();
});

test('service worker: caches the app and the game loads offline', async ({ page, context, baseURL }) => {
  await page.goto('/');
  await page.evaluate(() => enterMiami());
  await expect(page.locator('#boot-screen')).toBeHidden();

  const sw = await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.ready;
    return { scope: registration.scope, active: !!registration.active, script: registration.active?.scriptURL || '' };
  });
  expect(sw.active).toBe(true);
  expect(sw.scope).toBe(`${baseURL}/`);
  expect(sw.script).toMatch(/\/sw\.js$/);

  // The worker takes control on the next visit, so reload once while online.
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller), { timeout: 10000 }).toBe(true);

  const cached = await page.evaluate(async () => {
    const keys = await caches.keys();
    const cache = await caches.open(keys[0]);
    const reqs = await cache.keys();
    return { keys, urls: reqs.map(req => new URL(req.url).pathname) };
  });
  expect(cached.keys).toEqual([cacheName]);
  expect(cached.urls).toEqual(expect.arrayContaining([
    '/index.html',
    '/js/data.js',
    '/js/rules.js',
    '/js/saves.js',
    '/js/prices.js',
    '/js/jobs.js',
    '/js/market.js',
    '/js/travel.js',
    '/js/services.js',
    '/js/factions.js',
    '/js/traphouse.js',
    '/js/boot.js',
    '/styles.css',
    '/manifest.webmanifest',
    '/assets/avatars/avatar-neutral-128.png',
    '/assets/avatars/avatar-bruised-128.png',
    '/assets/icons/icon-192.png',
    '/assets/rehab-icons/ranch.jpg',
    '/assets/rehab-icons/acres.jpg',
    '/assets/rehab-icons/island.jpg',
    '/assets/media/clinic.jpg',
    '/assets/media/bank.jpg',
    '/assets/media/market.jpg',
  ]));

  await page.evaluate(() => sessionStorage.setItem('drugWarsBootSkipped', '1'));
  await context.setOffline(true);
  try {
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('#boot-screen')).toBeHidden();
    await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
    await expect(page.locator('#current-location')).toHaveText('MIAMI');
    await expect(page.locator('#player-avatar')).toHaveAttribute('alt', 'Player avatar: neutral');
    await expect.poll(() => page.evaluate(() => {
      const img = document.getElementById('player-avatar');
      return img.complete && img.naturalWidth === 128 && img.naturalHeight === 128;
    })).toBe(true);
    expect(await page.evaluate(() => navigator.onLine)).toBe(false);
  } finally {
    await context.setOffline(false);
  }
});

test('update prompt: a new service worker shows the reload banner and reload keeps the run', async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('drugWarsBootSkipped', '1'));
  await page.goto('/');
  await page.evaluate(() => enterMiami());
  await expect(page.locator('#boot-screen')).toBeHidden();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller), { timeout: 10000 }).toBe(true);
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
  await expect(page.locator('#update-banner')).toBeHidden();

  await page.evaluate(() => {
    state.cash = 4321;
    navigator.serviceWorker.dispatchEvent(new Event('controllerchange'));
  });
  await expect(page.locator('#update-banner')).toBeVisible();
  await expect(page.locator('#update-banner-text')).toHaveText('A new version of Drug Wars is ready.');
  await expect(page.locator('#update-reload-btn')).toHaveText('Reload to update');

  await Promise.all([page.waitForEvent('load'), page.locator('#update-reload-btn').click()]);
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#stat-cash')).toHaveText('$4,321');
  await expect(page.locator('#update-banner')).toBeHidden();
});
