const CACHE_NAME = 'drug-wars-v3.27.0';

const CORE_ASSETS = [
    './',
    './index.html',
    './styles.css',
    './js/data.js',
    './js/rules.js',
    './js/saves.js',
    './js/prices.js',
    './js/jobs.js',
    './js/market.js',
    './js/travel.js',
    './js/services.js',
    './js/factions.js',
    './js/traphouse.js',
    './js/boot.js',
    './manifest.webmanifest',
    './favicon.svg',
    './assets/icons/icon-192.png',
    './assets/icons/icon-512.png',
    './assets/icons/icon-maskable-512.png',
    './assets/icons/apple-touch-icon-180.png',
    './assets/avatars/avatar-neutral-128.png',
    './assets/avatars/avatar-happy-128.png',
    './assets/avatars/avatar-worried-128.png',
    './assets/avatars/avatar-angry-128.png',
    './assets/avatars/avatar-dead-128.png',
    './assets/avatars/avatar-stoned-128.png',
    './assets/avatars/avatar-sick-128.png',
    './assets/avatars/avatar-shot-128.png',
    './assets/avatars/avatar-bruised-128.png',
    './assets/drug-icons/png/acid.png',
    './assets/drug-icons/png/cocaine.png',
    './assets/drug-icons/png/crystal-meth.png',
    './assets/drug-icons/png/heroin.png',
    './assets/drug-icons/png/ludes.png',
    './assets/drug-icons/png/moonshine.png',
    './assets/drug-icons/png/morphine.png',
    './assets/drug-icons/png/painkillers.png',
    './assets/drug-icons/png/pcp.png',
    './assets/drug-icons/png/peyote.png',
    './assets/drug-icons/png/pure-flake.png',
    './assets/drug-icons/png/red-rock.png',
    './assets/drug-icons/png/sacrament.png',
    './assets/drug-icons/png/speed.png',
    './assets/drug-icons/png/syrup.png',
    './assets/drug-icons/png/weed.png',
    './assets/rehab-icons/ranch.jpg',
    './assets/rehab-icons/acres.jpg',
    './assets/rehab-icons/island.jpg',
    './assets/weapon-icons/38-special.png',
    './assets/weapon-icons/9mm-handgun.png',
    './assets/weapon-icons/uzi.png',
    './assets/weapon-icons/mac-10.png',
    './assets/weapon-icons/12-gauge-shotgun.png',
    './assets/weapon-icons/sxp-20-gauge-tactical-shotgun.png',
    './assets/weapon-icons/colt-m16-rifle.png',
    './fonts/inter-latin.woff2',
    './fonts/oswald-latin.woff2',
    './assets/media/main-app-bg.jpg',
    './assets/media/gun-shop.jpg',
    './assets/media/clinic.jpg',
    './assets/media/bank.jpg',
    './assets/media/market.jpg',
    './assets/media/patriot-front-header.jpg',
    './assets/media/moe-loan-shark-header.jpg',
    './assets/media/florida-cartel-header.jpg',
    './assets/media/texas-outlaws-header.jpg',
    './assets/media/sunshine-harvest-header.jpg',
    './assets/media/ward-clan-header.jpg',
    './assets/media/alabama-postcard.jpg',
    './assets/media/florida-postcard.jpg',
    './assets/media/georgia-postcard.jpg',
    './assets/media/texas-postcard.jpg',
    './assets/media/utah-postcard.jpg',
    './assets/media/santa-teaser.jpg',
    './assets/media/santa-hat.svg',
    './assets/media/gift.svg',
    './assets/media/coal.jpg',
    './assets/media/santa-naughty.gif',
    './assets/media/santa-naughty-end.jpg',
    './assets/media/santa-claus-loop.mp3',
    './assets/media/jingle-bells-loop.mp3',
    './assets/media/newyear-splash.jpg'
];

self.addEventListener('install', event => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then(cache => cache.addAll(CORE_ASSETS))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', event => {
    event.waitUntil(
        caches.keys()
            .then(keys => Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key))))
    );
});

self.addEventListener('fetch', event => {
    const request = event.request;
    if (request.method !== 'GET') return;
    const url = new URL(request.url);
    if (url.origin !== self.location.origin) return;

    event.respondWith((async () => {
        const cache = await caches.open(CACHE_NAME);
        try {
            const response = await fetch(request);
            if (response && response.status === 200 && response.type === 'basic' && !request.headers.has('range')) {
                cache.put(request, response.clone()).catch(() => {});
            }
            return response;
        } catch (error) {
            const cached = await cache.match(request, { ignoreSearch: true });
            if (cached) return cached;
            if (request.mode === 'navigate') {
                const shell = await cache.match('./index.html') || await cache.match('./');
                if (shell) return shell;
            }
            throw error;
        }
    })());
});
