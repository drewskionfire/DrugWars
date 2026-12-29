import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function git(args, options = {}) {
    return execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], ...options });
}

function tryGit(args) {
    try {
        return git(args).trim();
    } catch {
        return null;
    }
}

function parseServiceWorker(source) {
    const cacheMatch = source.match(/const CACHE_NAME = ['"]([^'"]+)['"];/);
    const assetsMatch = source.match(/const CORE_ASSETS = \[([\s\S]*?)\];/);
    if (!cacheMatch || !assetsMatch) {
        throw new Error('Could not read CACHE_NAME or CORE_ASSETS from sw.js');
    }
    const assets = [...assetsMatch[1].matchAll(/['"]\.\/([^'"]+)['"]/g)].map(match => match[1]);
    return { cacheName: cacheMatch[1], assets: new Set(assets) };
}

function baseFileHash(ref, filePath) {
    return tryGit(['rev-parse', '--verify', `${ref}:${filePath}`]);
}

function currentFileHash(filePath) {
    if (!fs.existsSync(path.join(root, filePath))) return null;
    return tryGit(['hash-object', '--', filePath]);
}

function resolveBaseRef(rawBase) {
    const base = rawBase && !/^0+$/.test(rawBase) ? rawBase : null;
    if (base) {
        if (tryGit(['rev-parse', '--verify', `${base}^{commit}`])) return base;
        throw new Error(`Base commit not found: ${base}. Fetch it before running this check.`);
    }
    if (tryGit(['rev-parse', '--verify', 'HEAD^'])) return 'HEAD^';
    return null;
}

const rawBase = process.argv[2] || process.env.BASE_SHA || 'origin/main';
const baseRef = resolveBaseRef(rawBase);
if (!baseRef) {
    console.log('No previous commit to compare against. Skipping service worker cache check.');
    process.exit(0);
}

const mergeBase = tryGit(['merge-base', baseRef, 'HEAD']) || baseRef;
const currentSw = parseServiceWorker(fs.readFileSync(path.join(root, 'sw.js'), 'utf8'));
const baseSwSource = tryGit(['show', `${mergeBase}:sw.js`]);
if (!baseSwSource) {
    console.error(`Could not read sw.js at ${mergeBase}.`);
    process.exit(1);
}
const baseSw = parseServiceWorker(baseSwSource);

const allAssets = new Set([...currentSw.assets, ...baseSw.assets]);
const changedAssets = [...allAssets].filter(asset => baseFileHash(mergeBase, asset) !== currentFileHash(asset)).sort();

if (changedAssets.length === 0) {
    console.log(`Service worker cache check passed: no cached files changed since ${mergeBase.slice(0, 12)}.`);
    process.exit(0);
}

const baseNames = new Set([baseSw.cacheName]);
const baseRefSwSource = baseRef === mergeBase ? null : tryGit(['show', `${baseRef}:sw.js`]);
if (baseRefSwSource) {
    try {
        baseNames.add(parseServiceWorker(baseRefSwSource).cacheName);
    } catch {
        // The base branch sw.js may not parse; the merge-base check still applies.
    }
}

if (baseNames.has(currentSw.cacheName)) {
    const previousName = [...baseNames].join(' or ');
    console.error('Cached files changed, but CACHE_NAME in sw.js did not.');
    console.error(`Current cache name: ${currentSw.cacheName} (same as base: ${previousName})`);
    console.error('Changed cached files:');
    for (const asset of changedAssets) console.error(`  - ${asset}`);
    console.error('Bump CACHE_NAME in sw.js so installed players replace old cached files.');
    process.exit(1);
}

console.log(`Service worker cache check passed: CACHE_NAME changed from ${[...baseNames].join(' / ')} to ${currentSw.cacheName}.`);
