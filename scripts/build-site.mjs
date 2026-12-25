import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'site');

// Files and folders that make up the deployable static site.
const entries = [
    'index.html',
    'styles.css',
    'game.js',
    'sw.js',
    'manifest.webmanifest',
    'favicon.svg',
    'assets',
    'fonts',
];

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

for (const entry of entries) {
    const source = path.join(root, entry);
    if (!fs.existsSync(source)) {
        throw new Error(`Missing site file: ${entry}`);
    }
    fs.cpSync(source, path.join(outDir, entry), { recursive: true });
}

// Every asset listed in the service worker cache must be present in the site.
const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
const cached = [...sw.matchAll(/'\.\/([^']+)'/g)].map(match => match[1]);
const missing = cached.filter(asset => !fs.existsSync(path.join(outDir, asset)));
if (missing.length > 0) {
    throw new Error(`Missing cached site assets: ${missing.join(', ')}`);
}

console.log(`Built site/ (${cached.length + 1} files checked)`);
