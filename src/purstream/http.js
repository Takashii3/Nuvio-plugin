import { safeFetch, isAborted } from '../utils/resolvers.js';
import { SITE, TIMEOUTS } from './config.js';

let _currentSignal = null;
export function setCurrentSignal(signal) { _currentSignal = signal; }

export const HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Safari/537.36',
    'Accept': 'application/json, text/plain, */*',
    'Accept-Language': 'fr-FR,fr;q=0.9,en;q=0.8',
    'Referer': `${SITE.BASE_URL}/`,
    'Origin': SITE.BASE_URL,
};

/** GET JSON sur l'API Purstream. Renvoie null sur erreur (jamais d'exception). */
export async function fetchJson(path, { timeout = TIMEOUTS.STREAM } = {}) {
    const signal = _currentSignal;
    if (isAborted(signal)) return null;
    const url = `${SITE.API_BASE}${path}`;
    console.log(`[Purstream] Fetching: ${url}`);
    try {
        const res = await safeFetch(url, { headers: HEADERS, timeout, signal });
        if (!res || !res.ok) {
            console.log(`[Purstream] HTTP ${res ? res.status : 'no-response'} for ${url}`);
            return null;
        }
        const data = await res.json();
        return data && data.type === 'success' ? data : null;
    } catch (e) {
        console.warn(`[Purstream] fetchJson error for ${url}: ${e.message}`);
        return null;
    }
}
