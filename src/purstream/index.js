import { extractStreams } from './extractor.js';
import { createProvider } from '../utils/resolvers.js';
import { TIMEOUTS } from './config.js';

module.exports = {
    getStreams: createProvider('Purstream', extractStreams, {
        timeout: TIMEOUTS.PROVIDER,
        probePlayable: true,
        maxProbes: 4,
    }),
};
