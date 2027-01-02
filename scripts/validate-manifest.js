#!/usr/bin/env node
/**
 * Validate manifest.json against src/ and providers/.
 *
 * Checks (exit 1 on any error):
 *  - manifest parses, has name/version and a non-empty scrapers array;
 *  - every scraper has id, name, description, version (semver-ish),
 *    supportedTypes subset of {movie, tv, series}, filename, enabled (bool),
 *    contentLanguage and formats arrays;
 *  - ids are unique; filename === `providers/<id>.js`;
 *  - src/<id>/index.js exists for every scraper, and every src/ provider
 *    folder (except utils) is listed in the manifest;
 *  - when providers/ exists, the compiled file exists for every scraper.
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const errors = [];
const warnings = [];

function fail(msg) { errors.push(msg); }
function warn(msg) { warnings.push(msg); }

let manifest;
try {
    manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf-8'));
} catch (e) {
    console.error('manifest.json is not valid JSON:', e.message);
    process.exit(1);
}

if (!manifest.name || typeof manifest.name !== 'string') fail('manifest.name missing');
if (!manifest.version || !/^\d+\.\d+\.\d+$/.test(manifest.version)) fail('manifest.version must be x.y.z');
if (!Array.isArray(manifest.scrapers) || manifest.scrapers.length === 0) {
    fail('manifest.scrapers must be a non-empty array');
    process.exit(1);
}

const seen = new Set();
for (const s of manifest.scrapers) {
    const label = s && s.id ? s.id : '(no id)';
    if (!s || typeof s !== 'object') { fail(`scraper entry is not an object: ${JSON.stringify(s)}`); continue; }
    for (const field of ['id', 'name', 'description', 'version', 'filename']) {
        if (!s[field] || typeof s[field] !== 'string') fail(`${label}: missing/invalid ${field}`);
    }
    if (s.id) {
        if (seen.has(s.id)) fail(`duplicate scraper id: ${s.id}`);
        seen.add(s.id);
        if (s.filename !== `providers/${s.id}.js`) fail(`${label}: filename must be providers/${s.id}.js, got ${s.filename}`);
        if (!fs.existsSync(path.join(ROOT, 'src', s.id, 'index.js'))) fail(`${label}: src/${s.id}/index.js missing`);
    }
    if (s.version && !/^\d+\.\d+\.\d+$/.test(s.version)) fail(`${label}: version must be x.y.z, got ${s.version}`);
    if (!Array.isArray(s.supportedTypes) || s.supportedTypes.length === 0 ||
        !s.supportedTypes.every((t) => ['movie', 'tv', 'series'].includes(t))) {
        fail(`${label}: supportedTypes must be a non-empty subset of {movie, tv, series}`);
    }
    if (typeof s.enabled !== 'boolean') fail(`${label}: enabled must be a boolean`);
    if (!Array.isArray(s.contentLanguage) || s.contentLanguage.length === 0) fail(`${label}: contentLanguage must be a non-empty array`);
    if (!Array.isArray(s.formats) || s.formats.length === 0) fail(`${label}: formats must be a non-empty array`);
    if (s.hasSettings && !fs.existsSync(path.join(ROOT, 'src', s.id, 'index.js'))) fail(`${label}: hasSettings but no source`);
}

const srcDir = path.join(ROOT, 'src');
const srcProviders = fs.existsSync(srcDir)
    ? fs.readdirSync(srcDir, { withFileTypes: true }).filter((d) => d.isDirectory() && d.name !== 'utils').map((d) => d.name)
    : [];
for (const name of srcProviders) {
    if (!seen.has(name)) fail(`src/${name}/ exists but is not listed in manifest.json`);
}

const providersDir = path.join(ROOT, 'providers');
if (fs.existsSync(providersDir)) {
    for (const id of seen) {
        if (!fs.existsSync(path.join(providersDir, `${id}.js`))) warn(`providers/${id}.js not built yet (run npm run build)`);
    }
    for (const file of fs.readdirSync(providersDir)) {
        if (file.endsWith('.js') && !seen.has(file.slice(0, -3))) warn(`providers/${file} has no manifest entry`);
    }
} else {
    warn('providers/ not built yet (run npm run build)');
}

for (const w of warnings) console.warn('⚠️ ', w);
if (errors.length) {
    for (const e of errors) console.error('❌', e);
    process.exit(1);
}
console.log(`✅ manifest.json OK — ${manifest.scrapers.length} scrapers, version ${manifest.version}`);
