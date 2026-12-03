// Current language (en | th): saved as `lang` in peendiwa.v1, first visit follows the browser. Switching is instant (onLang subscribers) and sets <html lang>.
import { getLang, setSavedLang } from '../core/save.js';
import { S } from './strings.js';
export let lang = getLang() || (/^th/i.test(navigator.language || '') ? 'th' : 'en');
document.documentElement.lang = lang;
const subs = [];
export const onLang = f => subs.push(f);
export function setLang(l) { if (l === lang || !S[l]) return; lang = l; document.documentElement.lang = l; setSavedLang(l); subs.forEach(f => f(l)); }
export const pname = b => (lang === 'th' && b.nameTh) || b.name; // generated problems have a Thai name; the hub's three do not
export const t = (k, ...a) => { const v = S[lang][k] ?? S.en[k] ?? k; return typeof v === 'function' ? v(...a) : v; };
