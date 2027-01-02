import { safeFetch, isAborted } from '../utils/resolvers.js';
import { SITE, TIMEOUTS } from './config.js';

let _currentSignal = null;
export function setCurrentSignal(signal) { _currentSignal = signal; }

const BASE_HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Safari/537.36',
    'Accept': 'application/json, text/plain, */*',
    'Accept-Language': 'fr-FR,fr;q=0.9,en;q=0.8',
    'Origin': SITE.BASE_URL,
};

/** GET JSON avec Referer same-origin (requis par l'API, sinon 403). */
export async function fetchJson(path, refererPath) {
    const signal = _currentSignal;
    if (isAborted(signal)) return null;
    const url = `${SITE.BASE_URL}${path}`;
    console.log(`[Frembed] Fetching: ${url}`);
    try {
        const res = await safeFetch(url, {
            headers: { ...BASE_HEADERS, Referer: `${SITE.BASE_URL}${refererPath}` },
            timeout: TIMEOUTS.API,
            signal,
        });
        if (!res || !res.ok) {
            console.log(`[Frembed] HTTP ${res ? res.status : 'no-response'} for ${url}`);
            return null;
        }
        return await res.json();
    } catch (e) {
        console.warn(`[Frembed] fetchJson error for ${url}: ${e.message}`);
        return null;
    }
}

/**
 * Résout /api/stream : safeFetch suit le 302 et expose l'URL finale
 * (l'embed du host : voe, uqload, dood…). Renvoie null si l'URL n'a pas
 * changé (pas de redirection) ou en cas d'erreur.
 */
export async function fetchStreamTarget(streamPath, refererPath) {
    const signal = _currentSignal;
    if (isAborted(signal)) return null;
    const url = `${SITE.BASE_URL}${streamPath}`;
    try {
        const res = await safeFetch(url, {
            headers: { ...BASE_HEADERS, Referer: `${SITE.BASE_URL}${refererPath}` },
            timeout: TIMEOUTS.STREAM,
            signal,
        });
        if (!res || !res.ok || typeof res.url !== 'string') return null;
        if (res.url === url || !res.url.startsWith('http')) return null;
        return res.url;
    } catch (e) {
        console.warn(`[Frembed] stream redirect failed for ${streamPath}: ${e.message}`);
        return null;
    }
}
