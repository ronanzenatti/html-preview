import { RENDER_ORIGIN } from '../shared/config.js';
import { start } from './main.js';

start({ document, location, fetch: (u) => fetch(u), renderOrigin: RENDER_ORIGIN });
