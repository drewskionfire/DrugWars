import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readText = relativePath => fs.readFileSync(path.join(root, relativePath), 'utf8');
const readBase64 = relativePath => fs.readFileSync(path.join(root, relativePath)).toString('base64');

function replaceOnce(source, search, replacement, label) {
    if (!source.includes(search)) {
        throw new Error(`Could not find ${label}`);
    }
    // Use a function so `$` sequences in the replacement (such as `$$` in
    // game script money formatting) are inserted literally.
    return source.replace(search, () => replacement);
}

let html = readText('index.html');
const css = readText('styles.css');
const JS_FILES = ['data','rules','saves','prices','jobs','market','travel','services','factions','traphouse','boot'].map(name => `js/${name}.js`);
let js = JS_FILES.map(readText).join('\n');

const fontDataUrls = new Map();
const inlinedCss = css.replace(/url\((['"]?)(\.\/)?fonts\/([^)'"]+)\1\)/g, (match, quote, dot, filename) => {
    const fontPath = path.join(root, 'fonts', filename);
    if (!fs.existsSync(fontPath)) {
        throw new Error(`Missing font file: fonts/${filename}`);
    }
    if (!fontDataUrls.has(filename)) {
        fontDataUrls.set(filename, `data:font/woff2;base64,${readBase64(path.join('fonts', filename))}`);
    }
    return `url("${fontDataUrls.get(filename)}")`;
});

if (fontDataUrls.size === 0 || /url\([^)]*fonts\//.test(inlinedCss)) {
    throw new Error('Font URLs were not fully embedded from styles.css');
}
if (/<\/script/i.test(js)) {
    throw new Error('The game scripts contain a closing script tag and cannot be inlined safely');
}

const faviconDataUrl = `data:image/svg+xml;base64,${readBase64('favicon.svg')}`;
html = replaceOnce(
    html,
    '<link rel="icon" href="./favicon.svg" type="image/svg+xml">',
    `<link rel="icon" href="${faviconDataUrl}" type="image/svg+xml">`,
    'favicon link in index.html'
);
html = replaceOnce(
    html,
    '    <link rel="manifest" href="./manifest.webmanifest">\n',
    '',
    'manifest link in index.html'
);
html = replaceOnce(
    html,
    '    <link rel="apple-touch-icon" href="./assets/icons/apple-touch-icon-180.png">\n',
    '',
    'apple-touch-icon link in index.html'
);

const appBackgroundDataUrl = `data:image/jpeg;base64,${readBase64('assets/media/main-app-bg.jpg')}`;
html = replaceOnce(
    html,
    '<img id="app-backdrop-bg" src="./assets/media/main-app-bg.jpg"',
    `<img id="app-backdrop-bg" src="${appBackgroundDataUrl}"`,
    'main app background image in index.html'
);

const gunShopDataUrl = `data:image/jpeg;base64,${readBase64('assets/media/gun-shop.jpg')}`;
html = replaceOnce(
    html,
    'src="./assets/media/gun-shop.jpg"',
    `src="${gunShopDataUrl}"`,
    'gun shop banner image in index.html'
);

const patriotFrontHeaderDataUrl = `data:image/jpeg;base64,${readBase64('assets/media/patriot-front-header.jpg')}`;
js = replaceOnce(
    js,
    "'./assets/media/patriot-front-header.jpg'",
    `'${patriotFrontHeaderDataUrl}'`,
    'Patriot Front faction header image in game.js'
);

const floridaCartelHeaderDataUrl = `data:image/jpeg;base64,${readBase64('assets/media/florida-cartel-header.jpg')}`;
js = replaceOnce(
    js,
    "'./assets/media/florida-cartel-header.jpg'",
    `'${floridaCartelHeaderDataUrl}'`,
    'Florida Cartel faction header image in game.js'
);

const texasOutlawsHeaderDataUrl = `data:image/jpeg;base64,${readBase64('assets/media/texas-outlaws-header.jpg')}`;
js = replaceOnce(
    js,
    "'./assets/media/texas-outlaws-header.jpg'",
    `'${texasOutlawsHeaderDataUrl}'`,
    'Texas Outlaws faction header image in game.js'
);

const sunshineHarvestHeaderDataUrl = `data:image/jpeg;base64,${readBase64('assets/media/sunshine-harvest-header.jpg')}`;
js = replaceOnce(
    js,
    "'./assets/media/sunshine-harvest-header.jpg'",
    `'${sunshineHarvestHeaderDataUrl}'`,
    'Sunshine Harvest Ministries faction header image in game.js'
);

const wardClanHeaderDataUrl = `data:image/jpeg;base64,${readBase64('assets/media/ward-clan-header.jpg')}`;
js = replaceOnce(
    js,
    "'./assets/media/ward-clan-header.jpg'",
    `'${wardClanHeaderDataUrl}'`,
    'Ward Clan faction header image in game.js'
);

const newYearSplashDataUrl = `data:image/jpeg;base64,${readBase64('assets/media/newyear-splash.jpg')}`;
js = replaceOnce(
    js,
    "'./assets/media/newyear-splash.jpg'",
    `'${newYearSplashDataUrl}'`,
    'New Year splash image in game.js'
);

const sharkHeaderDataUrl = `data:image/jpeg;base64,${readBase64('assets/media/moe-loan-shark-header.jpg')}`;
html = replaceOnce(
    html,
    'src="./assets/media/moe-loan-shark-header.jpg"',
    `src="${sharkHeaderDataUrl}"`,
    'Loan Shark header image in index.html'
);

const clinicDataUrl = `data:image/jpeg;base64,${readBase64('assets/media/clinic.jpg')}`;
html = replaceOnce(
    html,
    'src="./assets/media/clinic.jpg"',
    `src="${clinicDataUrl}"`,
    'clinic banner image in index.html'
);

const bankDataUrl = `data:image/jpeg;base64,${readBase64('assets/media/bank.jpg')}`;
html = replaceOnce(
    html,
    'src="./assets/media/bank.jpg"',
    `src="${bankDataUrl}"`,
    'bank banner image in index.html'
);

const marketDataUrl = `data:image/jpeg;base64,${readBase64('assets/media/market.jpg')}`;
html = replaceOnce(
    html,
    'src="./assets/media/market.jpg"',
    `src="${marketDataUrl}"`,
    'market banner image in index.html'
);

const weaponIcon38DataUrl = `data:image/png;base64,${readBase64('assets/weapon-icons/38-special.png')}`;
html = replaceOnce(
    html,
    'src="./assets/weapon-icons/38-special.png"',
    `src="${weaponIcon38DataUrl}"`,
    '38 Special weapon icon in index.html'
);

const weaponIcon9mmDataUrl = `data:image/png;base64,${readBase64('assets/weapon-icons/9mm-handgun.png')}`;
html = replaceOnce(
    html,
    'src="./assets/weapon-icons/9mm-handgun.png"',
    `src="${weaponIcon9mmDataUrl}"`,
    '9mm Handgun weapon icon in index.html'
);

const weaponIconUziDataUrl = `data:image/png;base64,${readBase64('assets/weapon-icons/uzi.png')}`;
html = replaceOnce(
    html,
    'src="./assets/weapon-icons/uzi.png"',
    `src="${weaponIconUziDataUrl}"`,
    'Uzi weapon icon in index.html'
);

const weaponIconMac10DataUrl = `data:image/png;base64,${readBase64('assets/weapon-icons/mac-10.png')}`;
html = replaceOnce(
    html,
    'src="./assets/weapon-icons/mac-10.png"',
    `src="${weaponIconMac10DataUrl}"`,
    'MAC 10 weapon icon in index.html'
);

const weaponIconShotgunDataUrl = `data:image/png;base64,${readBase64('assets/weapon-icons/12-gauge-shotgun.png')}`;
html = replaceOnce(
    html,
    'src="./assets/weapon-icons/12-gauge-shotgun.png"',
    `src="${weaponIconShotgunDataUrl}"`,
    '12 Gauge Shotgun weapon icon in index.html'
);

const weaponIconSxpDataUrl = `data:image/png;base64,${readBase64('assets/weapon-icons/sxp-20-gauge-tactical-shotgun.png')}`;
html = replaceOnce(
    html,
    'src="./assets/weapon-icons/sxp-20-gauge-tactical-shotgun.png"',
    `src="${weaponIconSxpDataUrl}"`,
    'SXP 20 Gauge Tactical Shotgun weapon icon in index.html'
);

const weaponIconM16DataUrl = `data:image/png;base64,${readBase64('assets/weapon-icons/colt-m16-rifle.png')}`;
html = replaceOnce(
    html,
    'src="./assets/weapon-icons/colt-m16-rifle.png"',
    `src="${weaponIconM16DataUrl}"`,
    'Colt M16 Rifle weapon icon in index.html'
);

const avatarNeutralDataUrl = `data:image/png;base64,${readBase64('assets/avatars/avatar-neutral-128.png')}`;
const avatarHappyDataUrl = `data:image/png;base64,${readBase64('assets/avatars/avatar-happy-128.png')}`;
const avatarWorriedDataUrl = `data:image/png;base64,${readBase64('assets/avatars/avatar-worried-128.png')}`;
const avatarAngryDataUrl = `data:image/png;base64,${readBase64('assets/avatars/avatar-angry-128.png')}`;
const avatarDeadDataUrl = `data:image/png;base64,${readBase64('assets/avatars/avatar-dead-128.png')}`;
const avatarStonedDataUrl = `data:image/png;base64,${readBase64('assets/avatars/avatar-stoned-128.png')}`;
const avatarSickDataUrl = `data:image/png;base64,${readBase64('assets/avatars/avatar-sick-128.png')}`;
const avatarShotDataUrl = `data:image/png;base64,${readBase64('assets/avatars/avatar-shot-128.png')}`;
const avatarBruisedDataUrl = `data:image/png;base64,${readBase64('assets/avatars/avatar-bruised-128.png')}`;
html = replaceOnce(
    html,
    'src="./assets/avatars/avatar-neutral-128.png"',
    `src="${avatarNeutralDataUrl}"`,
    'neutral avatar in index.html'
);
js = replaceOnce(
    js,
    "'./assets/avatars/avatar-happy-128.png'",
    `'${avatarHappyDataUrl}'`,
    'happy avatar in game.js'
);
js = replaceOnce(
    js,
    "'./assets/avatars/avatar-worried-128.png'",
    `'${avatarWorriedDataUrl}'`,
    'worried avatar in game.js'
);
js = replaceOnce(
    js,
    "'./assets/avatars/avatar-angry-128.png'",
    `'${avatarAngryDataUrl}'`,
    'angry avatar in game.js'
);
js = replaceOnce(
    js,
    "'./assets/avatars/avatar-dead-128.png'",
    `'${avatarDeadDataUrl}'`,
    'dead avatar in game.js'
);
js = replaceOnce(
    js,
    "'./assets/avatars/avatar-stoned-128.png'",
    `'${avatarStonedDataUrl}'`,
    'stoned avatar in game.js'
);
js = replaceOnce(
    js,
    "'./assets/avatars/avatar-sick-128.png'",
    `'${avatarSickDataUrl}'`,
    'sick avatar in game.js'
);
js = replaceOnce(
    js,
    "'./assets/avatars/avatar-shot-128.png'",
    `'${avatarShotDataUrl}'`,
    'shot avatar in game.js'
);
js = replaceOnce(
    js,
    "'./assets/avatars/avatar-bruised-128.png'",
    `'${avatarBruisedDataUrl}'`,
    'bruised avatar in game.js'
);

const drugIconMimeTypes = {
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.webp': 'image/webp'
};
const drugIconDataUrls = new Map();
js = js.replace(/'(\.\/assets\/drug-icons\/[^']+)'/g, (match, iconPath) => {
    const iconFile = path.join(root, iconPath);
    if (!fs.existsSync(iconFile)) {
        throw new Error(`Missing drug icon file: ${iconPath}`);
    }
    const mimeType = drugIconMimeTypes[path.extname(iconPath).toLowerCase()];
    if (!mimeType) {
        throw new Error(`Unsupported drug icon file type: ${iconPath}`);
    }
    if (!drugIconDataUrls.has(iconPath)) {
        drugIconDataUrls.set(iconPath, `data:${mimeType};base64,${readBase64(iconPath)}`);
    }
    return `'${drugIconDataUrls.get(iconPath)}'`;
});

if (drugIconDataUrls.size === 0 || js.includes('./assets/drug-icons/')) {
    throw new Error('Drug icon URLs were not fully embedded from game.js');
}

const rehabIconMimeTypes = {
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.webp': 'image/webp'
};
const rehabIconDataUrls = new Map();
js = js.replace(/'(\.\/assets\/rehab-icons\/[^']+)'/g, (match, iconPath) => {
    const iconFile = path.join(root, iconPath);
    if (!fs.existsSync(iconFile)) {
        throw new Error(`Missing rehab icon file: ${iconPath}`);
    }
    const mimeType = rehabIconMimeTypes[path.extname(iconPath).toLowerCase()];
    if (!mimeType) {
        throw new Error(`Unsupported rehab icon file type: ${iconPath}`);
    }
    if (!rehabIconDataUrls.has(iconPath)) {
        rehabIconDataUrls.set(iconPath, `data:${mimeType};base64,${readBase64(iconPath)}`);
    }
    return `'${rehabIconDataUrls.get(iconPath)}'`;
});

if (rehabIconDataUrls.size === 0 || js.includes('./assets/rehab-icons/')) {
    throw new Error('Rehab icon URLs were not fully embedded from game.js');
}

// State postcard images are optional: only embed them when the file exists.
// A missing postcard falls back to the state-name card in the game.
js = js.replace(/'(\.\/assets\/media\/[a-z-]+-postcard\.(?:jpg|png))'/g, (match, imagePath) => {
    const imageFile = path.join(root, imagePath);
    if (!fs.existsSync(imageFile)) return match;
    const mime = imagePath.endsWith('.png') ? 'image/png' : 'image/jpeg';
    return `'data:${mime};base64,${readBase64(imagePath)}'`;
});

const splashVideoDataUrl = `data:video/mp4;base64,${readBase64('assets/media/splash-video.mp4')}`;
html = replaceOnce(
    html,
    '<video id="splash-video" src="./assets/media/splash-video.mp4"',
    `<video id="splash-video" src="${splashVideoDataUrl}"`,
    'splash background video in index.html'
);

const splashMusicDataUrl = `data:audio/mpeg;base64,${readBase64('assets/media/splash-music.mp3')}`;
html = replaceOnce(
    html,
    '<audio id="splash-music" src="./assets/media/splash-music.mp3"',
    `<audio id="splash-music" src="${splashMusicDataUrl}"`,
    'splash music audio in index.html'
);
// Christmas event assets: teaser image, hat, gift, coal, naughty-path media, and both audio loops.
const santaTeaserDataUrl = `data:image/jpeg;base64,${readBase64('assets/media/santa-teaser.jpg')}`;
html = replaceOnce(
    html,
    'src="./assets/media/santa-teaser.jpg"',
    `src="${santaTeaserDataUrl}"`,
    'Santa teaser image in index.html'
);
const santaHatDataUrl = `data:image/svg+xml;base64,${readBase64('assets/media/santa-hat.svg')}`;
if (!html.includes('src="./assets/media/santa-hat.svg"')) {
    throw new Error('Could not find Santa hat images in index.html');
}
html = html.split('src="./assets/media/santa-hat.svg"').join(`src="${santaHatDataUrl}"`);
const giftIconDataUrl = `data:image/svg+xml;base64,${readBase64('assets/media/gift.svg')}`;
if (!html.includes('src="./assets/media/gift.svg"')) {
    throw new Error('Could not find gift icons in index.html');
}
html = html.split('src="./assets/media/gift.svg"').join(`src="${giftIconDataUrl}"`);
const coalIconDataUrl = `data:image/jpeg;base64,${readBase64('assets/media/coal.jpg')}`;
js = replaceOnce(
    js,
    "'./assets/media/coal.jpg'",
    `'${coalIconDataUrl}'`,
    'coal icon in game.js'
);
const santaNaughtyGifDataUrl = `data:image/gif;base64,${readBase64('assets/media/santa-naughty.gif')}`;
js = replaceOnce(
    js,
    "'./assets/media/santa-naughty.gif'",
    `'${santaNaughtyGifDataUrl}'`,
    'Santa naughty GIF in game.js'
);
const santaNaughtyEndDataUrl = `data:image/jpeg;base64,${readBase64('assets/media/santa-naughty-end.jpg')}`;
js = replaceOnce(
    js,
    "'./assets/media/santa-naughty-end.jpg'",
    `'${santaNaughtyEndDataUrl}'`,
    'Santa naughty final frame in game.js'
);
const santaMusicDataUrl = `data:audio/mpeg;base64,${readBase64('assets/media/santa-claus-loop.mp3')}`;
html = replaceOnce(
    html,
    '<audio id="santa-music" src="./assets/media/santa-claus-loop.mp3"',
    `<audio id="santa-music" src="${santaMusicDataUrl}"`,
    'Santa music loop in index.html'
);
const jingleAudioDataUrl = `data:audio/mpeg;base64,${readBase64('assets/media/jingle-bells-loop.mp3')}`;
html = replaceOnce(
    html,
    '<audio id="santa-jingle" src="./assets/media/jingle-bells-loop.mp3"',
    `<audio id="santa-jingle" src="${jingleAudioDataUrl}"`,
    'jingle bells loop in index.html'
);

html = replaceOnce(
    html,
    '<link rel="stylesheet" href="./styles.css">',
    `<style>\n${inlinedCss}\n</style>`,
    'stylesheet link in index.html'
);
html = replaceOnce(
    html,
    `    <script src="./js/data.js"></script>\n    <script src="./js/rules.js"></script>\n    <script src="./js/saves.js"></script>\n    <script src="./js/prices.js"></script>\n    <script src="./js/jobs.js"></script>\n    <script src="./js/market.js"></script>\n    <script src="./js/travel.js"></script>\n    <script src="./js/services.js"></script>\n    <script src="./js/factions.js"></script>\n    <script src="./js/traphouse.js"></script>\n    <script src="./js/boot.js"></script>`,
    `<script>\n${js}\n</script>`,
    'game script tags in index.html'
);

for (const leftover of ['fonts.googleapis.com', 'fonts.gstatic.com', 'href="./styles.css"', 'src="./js/', 'href="./favicon.svg"', 'src="./assets/media/main-app-bg.jpg"', 'src="./assets/media/gun-shop.jpg"', 'src="./assets/media/clinic.jpg"', 'src="./assets/media/moe-loan-shark-header.jpg"', 'src="./assets/media/bank.jpg"', 'src="./assets/media/market.jpg"', 'src="./assets/weapon-icons/38-special.png"', 'src="./assets/weapon-icons/9mm-handgun.png"', 'src="./assets/weapon-icons/uzi.png"', 'src="./assets/weapon-icons/mac-10.png"', 'src="./assets/weapon-icons/12-gauge-shotgun.png"', 'src="./assets/weapon-icons/sxp-20-gauge-tactical-shotgun.png"', 'src="./assets/weapon-icons/colt-m16-rifle.png"', 'src="./assets/avatars/avatar-neutral-128.png"', './assets/avatars/avatar-neutral-128.png', './assets/avatars/avatar-happy-128.png', './assets/avatars/avatar-worried-128.png', './assets/avatars/avatar-angry-128.png', './assets/avatars/avatar-dead-128.png', './assets/avatars/avatar-stoned-128.png', './assets/avatars/avatar-sick-128.png', './assets/avatars/avatar-shot-128.png', 'src="./assets/media/splash-video.mp4"',     'src="./assets/media/splash-music.mp3"', './assets/media/alabama-postcard.jpg', './assets/media/florida-postcard.jpg', './assets/media/georgia-postcard.jpg',     './assets/media/texas-postcard.jpg', './assets/media/patriot-front-header.jpg', './assets/media/florida-cartel-header.jpg', './assets/media/texas-outlaws-header.jpg', './assets/media/sunshine-harvest-header.jpg', './assets/media/ward-clan-header.jpg', './assets/media/utah-postcard.jpg', './assets/drug-icons/', './assets/rehab-icons/']) {
    if (html.includes(leftover)) {
        throw new Error(`Standalone HTML still contains reference: ${leftover}`);
    }
}

for (const leftover of ['./assets/media/santa-teaser.jpg', './assets/media/santa-hat.svg', './assets/media/gift.svg', './assets/media/coal.jpg', './assets/media/santa-naughty.gif', './assets/media/santa-naughty-end.jpg', './assets/media/santa-claus-loop.mp3', './assets/media/jingle-bells-loop.mp3']) {
    if (html.includes(leftover)) {
        throw new Error(`Standalone HTML still contains Christmas asset reference: ${leftover}`);
    }
}

const outputDir = path.join(root, 'dist');
const outputFile = path.join(outputDir, 'drug-wars-standalone.html');
fs.mkdirSync(outputDir, { recursive: true });
fs.writeFileSync(outputFile, html);

console.log(`Built dist/drug-wars-standalone.html (${(Buffer.byteLength(html) / 1024).toFixed(0)} KB, ${fontDataUrls.size} embedded fonts)`);
