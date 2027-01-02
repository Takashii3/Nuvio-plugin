import { extractStreams } from './extractor.js';
import { createProvider } from '../utils/resolvers.js';
import { TIMEOUTS } from './config.js';

module.exports = {
  // probePlayable: the static tnmr.org filter is blind to CDN variants;
  // the probe decides on the final URL after HLS expansion.
  getStreams: createProvider('Coflix', extractStreams, { timeout: TIMEOUTS.PROVIDER, probePlayable: true }),
};
