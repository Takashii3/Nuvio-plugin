/**
 * Coflix (coflix.quest) — migrated to the movies.codes player registry.
 *
 * The old catalogue API (/ajax/search/suggest, /ajax/episode/list-episode,
 * /ajax/episode/player) now returns HTML on every live domain. The current
 * site is a static shell whose players come from
 * https://movies.codes/fr/server.js (defs indexed by TMDB id) plus a
 * premium CSV (https://movies.codes/mc-fr/films.csv) mapping TMDB ids to
 * sharecloudy iframes. No catalogue search is needed: Nuvio already knows
 * the TMDB id, season and episode.
 *
 * The "hd" def (fluxora/Zenix) is intentionally not emitted here: its
 * SID/play flow needs a dedicated resolver (already implemented by the
 * webflix provider) and the generic resolver fails on it.
 */

export const PROVIDER_NAME = 'Coflix';

export const MOVIES_CODES = {
  BASE_URL: 'https://movies.codes',
  SERVER_JS: 'https://movies.codes/fr/server.js',
  FILMS_CSV: 'https://movies.codes/mc-fr/films.csv',
};

export const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

export const HEADERS = {
  'User-Agent': USER_AGENT,
  Accept: '*/*',
  'Accept-Language': 'fr-FR,fr;q=0.9,en;q=0.8',
};

/** Stream headers: the CDN that serves the final file needs a referer. */
export const STREAM_HEADERS = {
  'User-Agent': USER_AGENT,
};

export const TIMEOUTS = {
  SERVER_JS: 10000,
  CSV: 12000,
  EMBED: 12000,
  RESOLVE: 15000,
  PROVIDER: 40000,
};

export const BUDGET_MS = 36000;
export const MAX_STREAMS = 6;
