// S1: one of the island's data files as an ArrayBuffer. The game reads public/island/<name>.bin; the share build (vite --mode share) ships it as base64 <name>.txt, because its host refuses .bin.
export async function islandBin(name) {
  const share = import.meta.env.MODE === 'share', r = await fetch(`${import.meta.env.BASE_URL}island/${name}.${share ? 'txt' : 'bin'}`);
  if (!r.ok) throw new Error('island data ' + name + ': ' + r.status);
  if (!share) return r.arrayBuffer();
  const s = atob(await r.text()), u = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
  return u.buffer;
}
