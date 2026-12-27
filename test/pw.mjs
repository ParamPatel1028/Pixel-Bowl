// Finds Playwright in the project first, then in a machine-wide install under /opt. Null when there is none.
import { createRequire } from 'node:module';
export const playwright = (() => { for (const base of [import.meta.url, '/opt/']) { try { return createRequire(base)('playwright'); } catch { /* try the next place */ } } return null; })();
