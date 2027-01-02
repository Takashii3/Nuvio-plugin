// Frembed — API JSON du site (découverte dans le chunk joueur Next.js).
//   GET /api/films?id={tmdb}&idType=tmdb                       -> { links: [...] }
//   GET /api/series?id={tmdb}&sa={s}&epi={e}&idType=tmdb       -> { links: [...] }
//   GET /api/stream?type=...&server=id:{linkId}                -> 302 vers l'embed
// L'API exige un Referer same-origin (sinon 403 "Direct access restricted").
// frembed.cyou redirige en 308 vers frembed.blog : .blog est canonique.
export const SITE = {
    BASE_URL: 'https://frembed.blog',
    DOMAIN: 'frembed.blog',
};

export const TIMEOUTS = {
    API: 15000,
    STREAM: 15000,
    PROVIDER: 45000,
};

export const MAX_LINKS = 6;
