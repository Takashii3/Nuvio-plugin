/**
 * HTTP layer for Coflix / movies.codes.
 *
 * Raw fetch on purpose (no shared GET cache): the player registry and the
 * premium CSV must be re-read when they rotate, and a cached 404/HTML page
 * would silently disable the provider.
 */

import { isAborted } from '../utils/resolvers.js';
import { HEADERS, MOVIES_CODES, TIMEOUTS } from './config.js';

function timeoutSignal(ms) {
  try {
    if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
      return AbortSignal.timeout(ms);
    }
  } catch (e) {}
  return undefined;
}

/**
 * GET a text body. Returns { status, text } or null on network error.
 */
export async function request(url, { timeout = TIMEOUTS.EMBED, signal } = {}) {
  if (isAborted(signal)) return null;
  const effective = signal || timeoutSignal(timeout);
  let res;
  try {
    res = await fetch(url, { headers: HEADERS, redirect: 'follow', signal: effective });
  } catch (e) {
    if (isAborted(signal)) return null;
    return null;
  }
  if (!res) return null;
  let text = '';
  try {
    text = await res.text();
  } catch (e) {
    text = '';
  }
  return { status: typeof res.status === 'number' ? res.status : 0, text: text || '' };
}

/** Fetch a URL as text; null on any failure or non-200 status. */
export async function fetchText(url, options = {}) {
  const res = await request(url, options);
  if (!res || res.status !== 200 || !res.text) return null;
  return res.text;
}

export { MOVIES_CODES };
