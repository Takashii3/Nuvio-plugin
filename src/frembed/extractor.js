import { fetchJson, fetchStreamTarget, setCurrentSignal } from './http.js';
import { MAX_LINKS } from './config.js';
import { resolveStream, isBudgetExhausted } from '../utils/resolvers.js';

const LANG_MAP = { vf: 'VF', vostfr: 'VOSTFR', vo: 'VO' };

function languageFromLink(link) {
    return LANG_MAP[String(link.lang || '').toLowerCase()] || 'VF';
}

export async function extractStreams(tmdbId, mediaType, season, episode, { signal } = {}) {
    setCurrentSignal(signal);
    const startTime = Date.now();
    const isTv = mediaType === 'tv' || mediaType === 'series';
    if (isTv && (!season || !episode)) return [];

    const id = String(tmdbId);
    const path = isTv
        ? `/api/series?id=${encodeURIComponent(id)}&sa=${Number(season)}&epi=${Number(episode)}&idType=tmdb`
        : `/api/films?id=${encodeURIComponent(id)}&idType=tmdb`;
    const refererPath = isTv
        ? `/series?id=${id}&sa=${Number(season)}&epi=${Number(episode)}`
        : `/films?id=${id}`;

    const data = await fetchJson(path, refererPath);
    const links = Array.isArray(data?.links) ? data.links : [];
    if (links.length === 0) {
        console.log(`[Frembed] No links for ${mediaType} ${id}`);
        return [];
    }

    // VF d'abord, puis VOSTFR, puis VO — position fournie par l'API.
    const ordered = [...links].sort((a, b) => {
        const rank = (l) => (l.lang === 'vf' ? 0 : l.lang === 'vostfr' ? 1 : 2);
        return rank(a) - rank(b) || (a.position || 0) - (b.position || 0);
    });

    const streams = [];
    for (const link of ordered.slice(0, MAX_LINKS)) {
        if (isBudgetExhausted(startTime, 40000)) break;
        if (!link || typeof link.url !== 'string' || !link.url.startsWith('/api/stream')) continue;

        const target = await fetchStreamTarget(link.url, refererPath);
        if (!target) continue;

        const hostName = link.host?.name || link.label || 'Frembed';
        const resolved = await resolveStream({
            url: target,
            name: `Frembed · ${hostName}`,
            title: hostName,
            language: languageFromLink(link),
        });
        // Ne garder que les flux réellement résolus en direct : un embed
        // non résolu ne serait pas jouable par le lecteur Nuvio.
        if (resolved && resolved.isDirect === true && typeof resolved.url === 'string') {
            streams.push(resolved);
        }
    }
    console.log(`[Frembed] ${mediaType} ${id} -> ${streams.length} flux`);
    return streams;
}
