/**
 * Coflix extractor — TMDB-id direct embeds from the movies.codes registry.
 *
 * Flow:
 *  1. Premium (movies only): films.csv maps tmdbId -> sharecloudy iframe.
 *     The iframe page publishes its HLS master in clear text
 *     (verified live: `file: "https://…vrodaz.com/…/…​.m3u8"`), so the
 *     stream is emitted directly without resolution.
 *  2. Player defs from https://movies.codes/fr/server.js (fallback: the
 *     hardcoded set below, verified live 2027-01-01). Each def is turned
 *     into an embed URL and resolved through the shared `resolveStream`
 *     (iframe peeling to the final host).
 *
 * Hosts already covered elsewhere: fluxora/Zenix ("hd") is skipped here —
 * the webflix provider owns its dedicated SID/play resolver.
 */

import {
  dedupeStreams,
  isBudgetExhausted,
  normalizeLanguageCode,
  resolveStream,
} from '../utils/resolvers.js';
import { fetchText } from './http.js';
import { extractStreams as extractFrembedStreams } from '../frembed/extractor.js';
import {
  BUDGET_MS,
  HEADERS,
  MAX_STREAMS,
  MOVIES_CODES,
  STREAM_HEADERS,
  TIMEOUTS,
} from './config.js';

/**
 * Fallback player defs (movies.codes/fr/server.js, verified live).
 * `template` uses {id} / {s} / {e} / {ss} / {ee} placeholders; the live
 * parser produces the same shape from the remote file.
 */
const FALLBACK_DEFS = [
  {
    id: 'pandora',
    label: 'Pandora',
    language: 'VF',
    movie: 'https://heiwastream.fr/embed/movie/{id}?lang=vf&autoplay=1',
    tv: 'https://heiwastream.fr/embed/tv/{id}/s{ss}e{ee}?lang=vf&autoplay=1',
  },
  {
    id: 'viper',
    label: 'Viper',
    language: 'VF',
    movie: 'https://wwembed.wavewatch.bond/api/v1/streaming/ww-movie-{id}',
    tv: 'https://wwembed.wavewatch.bond/api/v1/streaming/ww-tv-{id}-s{s}-e{e}',
  },
  {
    id: 'frembed',
    label: 'Frembed',
    language: 'VF',
    movie: 'https://frembed.cyou/api/film.php?id={id}',
    tv: 'https://frembed.cyou/api/serie.php?id={id}&sa={s}&epi={e}',
  },
  {
    id: 'vostfr1',
    label: 'VOSTFR 1',
    language: 'VOSTFR',
    movie: 'https://cinesrc.st/embed/movie/{id}',
    tv: 'https://cinesrc.st/embed/tv/{id}?s={s}&e={e}',
  },
];

const KNOWN_LANGUAGES = { pandora: 'VF', viper: 'VF', frembed: 'VF', vostfr1: 'VOSTFR', hd: 'VF' };
const SKIPPED_IDS = new Set(['hd']); // Zenix: dedicated resolver in webflix.

function isNumericId(id) {
  return /^\d+$/.test(String(id == null ? '' : id).trim());
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

function fillTemplate(template, { id, s, e }) {
  return String(template)
    .replace(/\{ss\}/g, pad2(s))
    .replace(/\{ee\}/g, pad2(e))
    .replace(/\{id\}/g, encodeURIComponent(id))
    .replace(/\{s\}/g, String(s))
    .replace(/\{e\}/g, String(e));
}

/**
 * Turn a JS template literal from server.js into a {id}/{s}/{e}/{ss}/{ee}
 * template. Only the placeholder shapes the registry actually uses are
 * understood; anything else makes the def unusable (fallback applies).
 */
function convertTemplateLiteral(literal) {
  if (!literal) return null;
  let out = literal;
  out = out.replace(/\$\{String\((s|e)\|\|1\)\.padStart\(2,'0'\)\}/g, (m, v) => (v === 's' ? '{ss}' : '{ee}'));
  out = out.replace(/\$\{(s|e)\|\|1\}/g, (m, v) => (v === 's' ? '{s}' : '{e}'));
  out = out.replace(/\$\{id\}/g, '{id}');
  if (out.includes('${')) return null;
  return out;
}

/**
 * Parse the `defs` array of movies.codes/fr/server.js. Each entry has the
 * shape `{id:'x',name:'…',url:(id,imdb,s,e,t)=>t==='tv'?`…`:`…`}`.
 * Returns defs in the same shape as FALLBACK_DEFS, or null on any anomaly.
 */
export function parseServerDefs(jsText) {
  if (!jsText || typeof jsText !== 'string') return null;
  const defs = [];
  const entryRe = /\{\s*id\s*:\s*'([^']+)'[^}]*?url\s*:\s*\([^)]*\)\s*=>\s*t\s*===\s*'tv'\s*\?\s*`([^`]*)`\s*:\s*`([^`]*)`/g;
  let m;
  while ((m = entryRe.exec(jsText)) !== null) {
    const id = m[1];
    if (SKIPPED_IDS.has(id) || !KNOWN_LANGUAGES[id]) continue;
    const tv = convertTemplateLiteral(m[2]);
    const movie = convertTemplateLiteral(m[3]);
    if (!tv || !movie) return null;
    defs.push({
      id,
      label: id.charAt(0).toUpperCase() + id.slice(1),
      language: KNOWN_LANGUAGES[id],
      movie,
      tv,
    });
  }
  if (defs.length < 2) return null;
  return defs;
}

/** Live defs from server.js, with the hardcoded set as fallback. */
async function loadDefs(ctx) {
  try {
    const text = await fetchText(MOVIES_CODES.SERVER_JS, { timeout: TIMEOUTS.SERVER_JS, signal: ctx.signal });
    const parsed = parseServerDefs(text);
    if (parsed) return parsed;
  } catch (e) {
    // Fall through to the hardcoded set.
  }
  return FALLBACK_DEFS;
}

/** Parse films.csv into a Map<tmdbId, sharecloudy iframe url>. */
export function parseFilmsCsv(text) {
  const map = new Map();
  if (!text || typeof text !== 'string') return map;
  const rows = text.trim().split(/\r\n?|\n/);
  const header = (rows.shift() || '').split(',').map((x) => x.trim().replace(/^"|"$/g, '').toLowerCase());
  const idCol = header.indexOf('tmdb_id');
  const urlCol = header.indexOf('url_iframe');
  if (idCol < 0 || urlCol < 0) return map;
  for (const row of rows) {
    const fields = row.split(',');
    if (fields.length !== 2) continue;
    const id = fields[idCol].trim().replace(/^"|"$/g, '').replace(/^0+(?=\d)/, '');
    const url = fields[urlCol].trim().replace(/^"|"$/g, '');
    if (!/^[1-9]\d{0,14}$/.test(id)) continue;
    if (!/^https:\/\/sharecloudy\.com\/iframe\/[a-zA-Z0-9_-]{8,64}$/.test(url)) continue;
    // Ambiguous duplicate ids are dropped, mirroring the registry itself.
    if (map.has(id) && map.get(id) !== url) map.delete(id);
    else map.set(id, url);
  }
  return map;
}

/** Extract the HLS master published in clear text by a sharecloudy page. */
export function extractSharecloudyStream(html) {
  if (!html || typeof html !== 'string') return null;
  const preferred = html.match(/file\s*:\s*"(https?:\/\/[^"]+\.m3u8[^"]*)"/);
  if (preferred) return preferred[1];
  const any = html.match(/https?:\/\/[^\s"'\\<>]+\.m3u8[^\s"'\\<>]*/);
  return any ? any[0] : null;
}

async function resolvePremium(tmdbId, ctx) {
  const csv = await fetchText(MOVIES_CODES.FILMS_CSV, { timeout: TIMEOUTS.CSV, signal: ctx.signal });
  const iframeUrl = parseFilmsCsv(csv).get(String(tmdbId));
  if (!iframeUrl) return null;
  const html = await fetchText(iframeUrl, { timeout: TIMEOUTS.EMBED, signal: ctx.signal });
  const streamUrl = extractSharecloudyStream(html);
  if (!streamUrl) return null;
  return {
    url: streamUrl,
    name: 'Coflix · Premium',
    title: 'Premium (VF)',
    quality: 'HD',
    language: normalizeLanguageCode('VF') || 'fr',
    type: 'hls',
    provider: 'Coflix',
    headers: {
      ...STREAM_HEADERS,
      Referer: 'https://sharecloudy.com/',
      Origin: 'https://sharecloudy.com',
    },
  };
}

function originOf(url, fallback) {
  try {
    return new URL(url).origin;
  } catch (e) {
    return fallback;
  }
}

async function resolveEmbed(def, embedUrl, ctx, startTime) {
  let r = null;
  try {
    r = await resolveStream({
      url: embedUrl,
      name: `Coflix · ${def.label}`,
      title: `${def.label} (${def.language})`,
      language: def.language,
      headers: { ...HEADERS, Referer: `${originOf(embedUrl, MOVIES_CODES.BASE_URL)}/` },
    });
  } catch (e) {
    return null;
  }
  if (!r || !r.url || typeof r.url !== 'string' || !/^https?:\/\//.test(r.url)) return null;
  if (r.url.includes('[object')) return null;
  if (r.isDirect !== true) return null;
  const origin = originOf(r.url, originOf(embedUrl, MOVIES_CODES.BASE_URL));
  return {
    url: r.url,
    name: r.name || `Coflix · ${def.label}`,
    title: r.title || `${def.label} (${def.language})`,
    quality: r.quality || 'HD',
    language: normalizeLanguageCode(r.language || def.language) || (def.language === 'VOSTFR' ? 'ja' : 'fr'),
    ...(r.size ? { size: r.size } : {}),
    ...(r.type ? { type: r.type } : {}),
    provider: 'Coflix',
    headers: {
      ...(r.headers || {}),
      Referer: (r.headers && r.headers.Referer) || `${origin}/`,
      Origin: (r.headers && r.headers.Origin) || origin,
      'User-Agent': STREAM_HEADERS['User-Agent'],
    },
  };
}

/**
 * @param {string|number} tmdbId
 * @param {'movie'|'tv'} mediaType
 * @param {number} [season]
 * @param {number} [episode]
 * @param {{signal?:any}} [ctx]
 * @returns {Promise<Array>}
 */
export async function extractStreams(tmdbId, mediaType, season, episode, ctx = {}) {
  if (!isNumericId(tmdbId)) {
    console.log(`[Coflix] id non numérique ignoré: ${tmdbId}`);
    return [];
  }
  const type = mediaType === 'movie' ? 'movie' : 'tv';
  const id = String(tmdbId).trim();
  const s = type === 'movie' ? 1 : Math.max(1, parseInt(season, 10) || 1);
  const e = type === 'movie' ? 1 : Math.max(1, parseInt(episode, 10) || 1);
  const startTime = Date.now();
  const streams = [];

  // 1) Premium sharecloudy (movies only) — direct HLS, no resolution needed.
  if (type === 'movie') {
    try {
      const premium = await resolvePremium(id, ctx);
      if (premium) streams.push(premium);
    } catch (err) {
      console.log(`[Coflix] premium en échec: ${err && err.message}`);
    }
  }

  // 2) Registry embeds, resolved sequentially (VF first, VOSTFR last).
  if (!isBudgetExhausted(startTime, BUDGET_MS)) {
    const defs = await loadDefs(ctx);
    for (const def of defs) {
      if (streams.length >= MAX_STREAMS) break;
      if (isBudgetExhausted(startTime, BUDGET_MS)) break;
      try {
        // Frembed : la def pointe vers une page SPA (frembed.cyou/films) que
        // le peeler ne sait pas résoudre. Déléguer à l'API JSON du provider
        // Frembed, qui renvoie les flux directs directement.
        if (def.id === 'frembed') {
          const frembedStreams = await extractFrembedStreams(id, type, s, e, { signal: ctx.signal });
          for (const fs of frembedStreams) {
            if (streams.length >= MAX_STREAMS) break;
            streams.push({
              ...fs,
              name: `Coflix · ${String(fs.name || 'Frembed').replace(/^Frembed\s*·\s*/, '')}`,
              provider: 'Coflix',
            });
          }
          continue;
        }
        const template = type === 'tv' ? def.tv : def.movie;
        if (!template) continue;
        const embedUrl = fillTemplate(template, { id, s, e });
        const resolved = await resolveEmbed(def, embedUrl, ctx, startTime);
        if (resolved) streams.push(resolved);
      } catch (err) {
        console.log(`[Coflix] ${def.id} en échec: ${err && err.message}`);
      }
    }
  }

  const final = dedupeStreams(streams).slice(0, MAX_STREAMS);
  console.log(`[Coflix] ${type} ${id}${type === 'tv' ? ` S${s}E${e}` : ''} → ${final.length} flux`);
  return final;
}

export const __test = { parseServerDefs, parseFilmsCsv, extractSharecloudyStream, fillTemplate };
