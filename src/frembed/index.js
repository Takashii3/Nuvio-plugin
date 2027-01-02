import { extractStreams } from './extractor.js';
import { createProvider } from '../utils/resolvers.js';
import { TIMEOUTS } from './config.js';

module.exports = {
    getStreams: createProvider('Frembed', extractStreams, {
        timeout: TIMEOUTS.PROVIDER,
    }),
};
