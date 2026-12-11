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
export default { server: { port: 5188, strictPort: true, watch: { ignored: ['**/.cache/**'] } },   // O1b: the suites' scratch files (.cache) never reload the page mid-run
  build: { modulePreload: { polyfill: false }, chunkSizeWarningLimit: 900, rollupOptions: { output: { codeSplitting: { groups: [{ name: 'three', test: /node_modules[\\/]three[\\/]/, priority: 2 }, { name: 'start', tags: ['$initial'], priority: 1 }] } } } }, plugins: [slimThree] };
