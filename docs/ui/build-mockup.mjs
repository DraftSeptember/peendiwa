// node docs/ui/build-mockup.mjs : inlines shots/*.jpg into mockup.html (single file)
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
const d = new URL('.', import.meta.url);
const shots = readdirSync(new URL('shots/', d)).filter(f => f.endsWith('.jpg')).map(f => `'${f.slice(0, -4)}':'data:image/jpeg;base64,${readFileSync(new URL('shots/' + f, d)).toString('base64')}'`).join(',');
writeFileSync(new URL('mockup.html', d), readFileSync(new URL('mockup.src.html', d), 'utf8').replace('/*SHOTS*/', () => shots));
