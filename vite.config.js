import { readdirSync, readFileSync } from 'node:fs';
import { netRelay } from './scripts/netRelay.mjs';   // M1: rooms for two players on the dev server's WebSocket
// Dead-code cut (G12 item 0): the game only draws with MeshBasic, MeshToon, custom ShaderMaterial and the shadow depth pass.
// three keeps every built-in shader and the PBR lookup table in the bundle anyway, so the build empties the unused ones.
// Adding a Standard / Physical / Phong / Lambert / Matcap / Normal / Points / Sprite / Shadow material, a texture or env-map background, or point-light shadows means removing it here.
const CHUNKS = ['lights_physical_pars_fragment', 'lights_physical_fragment', 'transmission_pars_fragment', 'transmission_fragment', 'iridescence_fragment', 'iridescence_pars_fragment',
  'envmap_physical_pars_fragment', 'clearcoat_pars_fragment', 'clearcoat_normal_fragment_begin', 'clearcoat_normal_fragment_maps', 'lights_phong_pars_fragment', 'lights_phong_fragment', 'lights_lambert_pars_fragment', 'lights_lambert_fragment'];
const PROGRAMS = ['meshphysical', 'meshphong', 'meshlambert', 'meshmatcap', 'meshnormal', 'linedashed', 'points', 'sprite', 'shadow', 'cube', 'backgroundCube', 'equirect', 'background', 'distance'];
const slimThree = {
  name: 'slim-three', apply: 'build',
  transform(code, id) {
    if (!/three[\\/]build[\\/]three\.module\.js/.test(id)) return;
    const names = [...CHUNKS];
    for (const p of PROGRAMS) for (const s of ['vert', 'frag']) { const m = code.match(new RegExp('\\b' + p + '_' + s + ': ([\\w$]+)')); if (!m) this.error(`slim-three: program ${p}_${s} not found`); names.push(m[1]); }
    const empty = (re, to, what) => { if (!re.test(code)) this.error(`slim-three: ${what} not found`); code = code.replace(re, to); };
    for (const n of names) empty(new RegExp('^((?:const|var) ' + n.replace('$', '\\$') + ' = )".*";', 'm'), '$1"";', n);
    empty(/(const DATA = new Uint16Array\( )\[[\s\S]*?\]( \);)/, '$1 512 $2', 'DFG table');
    return { code, map: null };
  },
};
// S1 share build (npm run build:share): a static page testers open by link, hosted under a sub-path in a sandboxed iframe, by a host that serves only some file types.
// base './' keeps every path relative; the output is .cache/share (never dist/). public/ is not copied as it is: the island's .bin files go out as base64 .txt (src/world/islandBin.js reads them back).
const SERVED = /\.(html|css|js|mjs|wasm|json|txt|csv|png|jpg|webp|svg|gif|mp3|ogg|wav|mp4|webm|woff2|ttf)$/;
const shareData = {
  name: 'share-data', apply: 'build', enforce: 'post',
  generateBundle(_, bundle) {
    const dir = new URL('./public/island/', import.meta.url);
    for (const f of readdirSync(dir)) { const bin = f.endsWith('.bin'), data = readFileSync(new URL(f, dir)); this.emitFile({ type: 'asset', fileName: 'island/' + (bin ? f.slice(0, -4) + '.txt' : f), source: bin ? data.toString('base64') : data }); }
    const hm = new URL('./public/hero/', import.meta.url);   // HM1: the hero model, base64 .txt as well (src/char/heroModel.js reads it back)
    for (const f of readdirSync(hm)) this.emitFile({ type: 'asset', fileName: 'hero/' + f.replace(/\.glb$/, '.txt'), source: readFileSync(new URL(f, hm)).toString('base64') });
    for (const f of Object.keys(bundle)) if (!SERVED.test(f)) this.error(`share build: ${f} is not a file type the host serves`);
  },
};
const config = { server: { port: 5188, strictPort: true, watch: { ignored: ['**/.cache/**'] } },   // O1b: the suites' scratch files (.cache) never reload the page mid-run
  build: { modulePreload: { polyfill: false }, chunkSizeWarningLimit: 900, rollupOptions: { output: { codeSplitting: { groups: [{ name: 'three', test: /node_modules[\\/]three[\\/]/, priority: 2 }, { name: 'start', tags: ['$initial'], priority: 1 }] } } } }, plugins: [slimThree, netRelay()] };
export default ({ mode }) => (mode !== 'share' ? config : { ...config, base: './', publicDir: false, build: { ...config.build, outDir: '.cache/share', emptyOutDir: true }, plugins: [slimThree, shareData] });
