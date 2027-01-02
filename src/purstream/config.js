// Purstream — API publique du site (découverte dans le bundle JS du SPA).
// L'API indexe les médias par un ID interne (pas l'ID TMDB) : il faut d'abord
// résoudre le titre TMDB via /search-bar/search/{titre}, puis appeler
// /stream/{id} (film) ou /stream/{id}/episode?season&episode (série).
// Les sources renvoyées sont des URLs HLS signées prêtes à jouer.
export const SITE = {
    BASE_URL: 'https://purstream.bot',
    API_BASE: 'https://api.purstream.bot/api/v1',
};

export const TIMEOUTS = {
    SEARCH: 12000,
    STREAM: 15000,
    PROVIDER: 30000,
};

export const MAX_STREAMS = 6;
