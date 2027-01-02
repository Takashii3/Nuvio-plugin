#!/usr/bin/env node
/**
 * Smoke-test the compiled providers against live sources.
 *
 * Usage:
 *   npm run build            # providers/ must exist first
 *   node test_providers.js [provider ...]
 *
 * Each provider is called with a well-known TMDB id (Fight Club, 550) for a
 * movie and a TV episode (Breaking Bad, 1399, S1E1). A provider returning 0
 * streams is reported as FAIL but does not abort the run: several sources
 * are legitimately down from datacenter IPs (see docs/AUDIT.md). Exit code
 * is 1 only when a provider throws / times out / returns malformed data.
 */

const path = require('path');

const CASES = [
    { tmdbId: '550', mediaType: 'movie', season: undefined, episode: undefined, label: 'movie 550 (Fight Club)' },
    { tmdbId: '1399', mediaType: 'tv', season: 1, episode: 1, label: 'tv 1399 S1E1 (Breaking Bad)' },
];

const PER_CALL_TIMEOUT_MS = 70000;

async function withTimeout(promise, ms, label) {
    let timer;
    const timeout = new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(`timeout ${ms} ms: ${label}`)), ms);
    });
    try {
        return await Promise.race([promise, timeout]);
    } finally {
        clearTimeout(timer);
    }
}

function validateStreams(streams, provider, label) {
    if (!Array.isArray(streams)) throw new Error(`${provider} ${label}: getStreams did not return an array`);
    for (const s of streams) {
        if (!s || typeof s.url !== 'string' || !s.url.startsWith('http')) {
            throw new Error(`${provider} ${label}: malformed stream ${JSON.stringify(s).slice(0, 120)}`);
        }
        if (s.url.includes('[object')) throw new Error(`${provider} ${label}: stream url contains [object`);
    }
    return streams;
}

async function main() {
    const only = process.argv.slice(2);
    const manifest = require('./manifest.json');
    const ids = only.length ? only : manifest.scrapers.map((s) => s.id);
    let hardFailures = 0;
    let empty = 0;

    for (const id of ids) {
        const file = path.join(__dirname, 'providers', `${id}.js`);
        let mod;
        try {
            mod = require(file);
        } catch (e) {
            console.error(`❌ ${id}: cannot require ${file}: ${e.message}`);
            hardFailures++;
            continue;
        }
        if (typeof mod.getStreams !== 'function') {
            console.error(`❌ ${id}: no getStreams export`);
            hardFailures++;
            continue;
        }
        for (const c of CASES) {
            const started = Date.now();
            try {
                const streams = validateStreams(
                    await withTimeout(mod.getStreams(c.tmdbId, c.mediaType, c.season, c.episode), PER_CALL_TIMEOUT_MS, `${id} ${c.label}`),
                    id, c.label
                );
                const ms = Date.now() - started;
                if (streams.length === 0) {
                    empty++;
                    console.log(`⚠️  ${id} ${c.label}: 0 streams (${ms} ms)`);
                } else {
                    console.log(`✅ ${id} ${c.label}: ${streams.length} streams (${ms} ms) — ${streams[0].url.slice(0, 90)}`);
                }
            } catch (e) {
                hardFailures++;
                console.error(`❌ ${id} ${c.label}: ${e.message}`);
            }
        }
    }
    console.log(`\nDone: ${hardFailures} hard failure(s), ${empty} empty result(s).`);
    process.exit(hardFailures ? 1 : 0);
}

main();
