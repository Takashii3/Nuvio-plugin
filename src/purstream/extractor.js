import { fetchJson, setCurrentSignal } from './http.js';
import { TIMEOUTS, MAX_STREAMS } from './config.js';
import { getTmdbTitleYear } from '../utils/search-fallback.js';

/** Normalisation légère pour comparer des titres (accents, ponctuation). */
function normalizeForMatch(s) {
    return String(s || '')
        .toLowerCase()
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function yearOf(item) {
    return parseInt(String(item.release_date || '').slice(0, 4), 10) || null;
}

/**
 * Score de correspondance titre+année+type. L'API de recherche ne renvoie
 * pas d'ID TMDB : on exige une correspondance de titre (exact ou inclus)
 * pour ne jamais mélanger deux œuvres (ex. "Dune" vs "Dune : Deuxième
 * partie"). La recherche est faite par titre TMDB français.
 */
function scoreCandidate(item, title, year, mediaType) {
    if (!item || item.type !== mediaType) return -1;
    const a = normalizeForMatch(title);
    const b = normalizeForMatch(item.title);
    if (!a || !b) return -1;
    let score = 0;
    if (a === b) score += 100;
    else if (b.startsWith(a) || a.startsWith(b)) score += 60;
    else if (b.includes(a) || a.includes(b)) score += 30;
    else return -1;
    if (year && yearOf(item) === year) score += 20;
    return score;
}

async function resolveInternalId(tmdbId, mediaType) {
    const { title, year } = await getTmdbTitleYear(tmdbId, mediaType);
    if (!title) {
        console.warn(`[Purstream] No TMDB title for ${mediaType} ${tmdbId}`);
        return null;
    }
    const data = await fetchJson(`/search-bar/search/${encodeURIComponent(title)}`, { timeout: TIMEOUTS.SEARCH });
    const items = data?.data?.items?.movies?.items;
    if (!Array.isArray(items) || items.length === 0) {
        console.log(`[Purstream] Search returned no candidates for "${title}"`);
        return null;
    }
    let best = null;
    let bestScore = 29; // seuil : correspondance de titre requise (30+)
    for (const item of items) {
        const s = scoreCandidate(item, title, year, mediaType);
        if (s > bestScore) { bestScore = s; best = item; }
    }
    if (!best) {
        console.log(`[Purstream] No title match for "${title}" (${mediaType} ${tmdbId})`);
        return null;
    }
    console.log(`[Purstream] "${title}" -> internal id ${best.id} (score ${bestScore})`);
    return best.id;
}

/** Langue déclarée par le nom de source ("pulse | 1080p | MULTI"). */
function languageFromSourceName(name) {
    const n = String(name || '').toUpperCase();
    if (n.includes('VOSTFR')) return 'VOSTFR';
    if (n.includes('VFQ')) return 'VFQ';
    if (n.includes('VFF')) return 'VFF';
    if (/\bVF\b/.test(n)) return 'VF';
    if (n.includes('MULTI')) return 'MULTI';
    if (n.includes('VO')) return 'VO';
    return 'MULTI';
}

function qualityFromSourceName(name) {
    const m = String(name || '').match(/(\d{3,4}p)/i);
    return m ? m[1].toUpperCase() : null;
}

export async function extractStreams(tmdbId, mediaType, season, episode, { signal } = {}) {
    setCurrentSignal(signal);
    const isTv = mediaType === 'tv' || mediaType === 'series';
    if (isTv && (!season || !episode)) return [];

    const internalId = await resolveInternalId(tmdbId, mediaType);
    if (!internalId) return [];

    const path = isTv
        ? `/stream/${internalId}/episode?season=${Number(season)}&episode=${Number(episode)}`
        : `/stream/${internalId}`;
    const data = await fetchJson(path);
    const sources = data?.data?.items?.sources;
    if (!Array.isArray(sources) || sources.length === 0) {
        console.log(`[Purstream] No sources for ${path}`);
        return [];
    }

    const streams = [];
    for (const s of sources.slice(0, MAX_STREAMS)) {
        if (!s || typeof s.stream_url !== 'string' || !s.stream_url.startsWith('http')) continue;
        const quality = qualityFromSourceName(s.source_name);
        streams.push({
            url: s.stream_url,
            name: `Purstream · ${s.source_name || 'pulse'}`,
            title: s.source_name || 'Purstream',
            language: languageFromSourceName(s.source_name),
            quality: quality || undefined,
        });
    }
    console.log(`[Purstream] ${mediaType} ${tmdbId} -> ${streams.length} flux`);
    return streams;
}
