// V2: lets node read src/data/island.json the way vite does (an import without the `with { type: 'json' }`): node --import ./scripts/v2Json.mjs scripts/v2Data.mjs
import { register } from 'node:module';
register('data:text/javascript,' + encodeURIComponent("export async function resolve(s, c, n) { const r = await n(s, c); return r.url.endsWith('.json') ? { ...r, importAttributes: { type: 'json' } } : r; }"));
