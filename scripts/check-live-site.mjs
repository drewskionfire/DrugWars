import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Files that make up the site shell. The service worker cache name covers the
// rest: a cached asset change must bump CACHE_NAME, and this check compares it.
const SITE_FILES = ['index.html', 'styles.css', ...['data','rules','saves','prices','jobs','market','travel','services','factions','traphouse','boot'].map(name => `js/${name}.js`), 'sw.js', 'manifest.webmanifest', 'favicon.svg'];

function defaultSiteUrl() {
    const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
    const match = html.match(/<meta property="og:url" content="(https?:\/\/[^"]+)"/);
    if (!match) {
        throw new Error('Could not read the live site URL from the og:url tag in index.html');
    }
    return match[1];
}

function sha256(buffer) {
    return crypto.createHash('sha256').update(buffer).digest('hex');
}

function readCacheName(source) {
    const match = source.match(/const CACHE_NAME = ['"]([^'"]+)['"];/);
    return match ? match[1] : null;
}

async function fetchLive(siteUrl, file) {
    const response = await fetch(`${siteUrl}/${file}`, {
        headers: { 'Cache-Control': 'no-cache' },
        signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
    }
    return Buffer.from(await response.arrayBuffer());
}

const siteUrl = (process.env.LIVE_SITE_URL || defaultSiteUrl()).replace(/\/+$/, '');
console.log(`Checking live site: ${siteUrl}`);

const results = await Promise.all(SITE_FILES.map(async file => {
    const localPath = path.join(root, file);
    const local = fs.readFileSync(localPath);
    const localHash = sha256(local);
    try {
        const live = await fetchLive(siteUrl, file);
        const liveHash = sha256(live);
        return {
            file,
            ok: liveHash === localHash,
            localHash,
            liveHash,
            localText: local.toString('utf8'),
            liveText: live.toString('utf8'),
        };
    } catch (error) {
        return { file, ok: false, localHash, error: error.message };
    }
}));

let drift = 0;
for (const result of results) {
    if (result.error) {
        drift += 1;
        console.error(`  error ${result.file}: ${result.error}`);
        continue;
    }
    if (result.ok) {
        console.log(`  ok    ${result.file} (${result.localHash.slice(0, 12)})`);
        continue;
    }
    drift += 1;
    console.error(`  DIFF  ${result.file}: live ${result.liveHash.slice(0, 12)} != main ${result.localHash.slice(0, 12)}`);
    if (result.file === 'sw.js') {
        const liveCache = readCacheName(result.liveText);
        const mainCache = readCacheName(result.localText);
        if (liveCache !== mainCache) {
            console.error(`        cache name live ${liveCache} != main ${mainCache}`);
        }
    }
}

if (drift > 0) {
    console.error('');
    console.error(`Live site differs from main in ${drift} file(s).`);
    console.error('Deploy the built site to production, then run this check again.');
    process.exit(1);
}

console.log('Live site matches main.');
